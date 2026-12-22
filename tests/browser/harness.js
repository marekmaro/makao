// Test harness: serves the app over http, replaces CDNs with local copies (node_modules) and
// fakes Firebase with an in-memory store on the same server, so two browsers can play online.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { chromium } = require('playwright');

const S = __dirname;
const APP = path.resolve(__dirname, '..', '..');
const NM = path.join(S, 'node_modules');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css' };

function serve(dir, port) {
  const store = { docs: {}, cols: {} };
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      if (req.url.startsWith('/__fb/')) {
        const u = new URL(req.url, 'http://x');
        const op = u.pathname.slice(6);
        const send = obj => { rsp.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); rsp.end(JSON.stringify(obj)); };
        if (op === 'get') { const p = u.searchParams.get('path'); return send({ exists: p in store.docs, data: store.docs[p] || null }); }
        if (op === 'list') { const p = u.searchParams.get('path'); return send({ docs: (store.cols[p] || []).slice(-60) }); }
        let body = '';
        req.on('data', c => { body += c; });
        req.on('end', () => {
          const b = JSON.parse(body || '{}');
          if (op === 'set') { store.docs[b.path] = b.data; return send({ ok: true }); }
          if (op === 'add') { const id = 'm' + Math.random().toString(36).slice(2, 9); (store.cols[b.path] = store.cols[b.path] || []).push({ id, data: b.data }); return send({ id }); }
          send({ error: 'unknown' });
        });
        return;
      }
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(dir, p);
      if (!f.startsWith(dir) || !fs.existsSync(f)) { rsp.writeHead(404); return rsp.end('nf'); }
      rsp.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
      rsp.end(fs.readFileSync(f));
    }).listen(port, () => res(srv));
  });
}

let cssCache = null;
function buildCss(htmlFile) {
  if (cssCache) return cssCache;
  const id = `tw-${process.pid}`; // osobne pliki na proces: testy mogą działać równolegle
  const out = path.join(S, `${id}.css`), cfg = path.join(S, `${id}.config.js`), inp = path.join(S, `${id}.in.css`);
  fs.writeFileSync(cfg, `module.exports={content:[${JSON.stringify(htmlFile)}],theme:{extend:{borderColor:{DEFAULT:"var(--line-default, #E5E7EB)"}}}}`);
  fs.writeFileSync(inp, '@tailwind base;@tailwind components;@tailwind utilities;');
  execSync(`cd ${S} && npx tailwindcss -c ${cfg} -i ${inp} -o ${out} 2>/dev/null`);
  cssCache = fs.readFileSync(out, 'utf8');
  [out, cfg, inp].forEach(f => fs.unlinkSync(f));
  return cssCache;
}

function fontCss() {
  const fams = [['Playfair Display', 'playfair-display', [700, 900]], ['Plus Jakarta Sans', 'plus-jakarta-sans', [500, 600, 700, 800]], ['JetBrains Mono', 'jetbrains-mono', [600, 700, 800]]];
  let css = '';
  for (const [name, pkg, ws] of fams) for (const w of ws) for (const sub of ['latin', 'latin-ext']) {
    const f = path.join(NM, '@fontsource', pkg, 'files', `${pkg}-${sub}-${w}-normal.woff2`);
    if (fs.existsSync(f)) css += `@font-face{font-family:'${name}';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')}) format('woff2');${sub === 'latin-ext' ? 'unicode-range:U+0100-02AF,U+1E00-1EFF,U+2020,U+20A0-20AB;' : ''}}\n`;
  }
  return css;
}

// Kasowanie zapisanej partii musi się stać na starcie strony: zrobione wcześniej przegrywa z zapisem
// ruchu bota tuż przed przeładowaniem i aplikacja (słusznie) wznawia partię.
async function wipeSession(page) {
  await page.evaluate(() => sessionStorage.setItem('__wipe', '1'));
}

async function setup(context, htmlFile, { fakeFb = false } = {}) {
  await context.addInitScript(() => { try { if (sessionStorage.getItem('__wipe')) { sessionStorage.removeItem('__wipe'); localStorage.removeItem('paw_deck_active_session_v1'); } } catch (e) {} });
  const css = buildCss(htmlFile);
  const fonts = fontCss();
  const local = {
    'react.production.min.js': path.join(NM, 'react/umd/react.production.min.js'),
    'react-dom.production.min.js': path.join(NM, 'react-dom/umd/react-dom.production.min.js'),
    'babel.min.js': path.join(NM, '@babel/standalone/babel.min.js'),
    'qrcode.min.js': path.join(NM, 'qrcodejs/qrcode.min.js')
  };
  await context.route(u => !/^http:\/\/localhost/.test(u.href), route => {
    const url = route.request().url();
    for (const k of Object.keys(local)) if (url.includes(k)) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(local[k]) });
    if (url.includes('cdn.tailwindcss.com')) return route.fulfill({ contentType: 'text/javascript', body: `(()=>{const s=document.createElement('style');s.textContent=${JSON.stringify(css)};document.head.prepend(s);})();` });
    if (url.includes('fonts.googleapis.com')) return route.fulfill({ contentType: 'text/css', body: fonts });
    if (url.includes('firebasejs') && fakeFb) return route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(S, 'fake-fb', path.basename(url.split('?')[0]))) });
    return route.abort();
  });
}

module.exports = { serve, setup, wipeSession, chromium, S, APP };
