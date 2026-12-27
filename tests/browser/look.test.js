const { serve, setup, chromium, S, APP } = require('./harness');
const AUDIT = () => {
  const parse = c => { const k = c.match(/color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)/); if (k) return { r: k[1] * 255, g: k[2] * 255, b: k[3] * 255, a: k[4] === undefined ? 1 : +k[4] }; const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e.classList.contains('pk-table') ? e.querySelector('.pk-felt') : e); const c = parse(cs.backgroundColor); if (c && c.a > 0.55) return c; if (cs.backgroundImage && cs.backgroundImage.includes('gradient')) { const g = parse(cs.backgroundImage); if (g && g.a > 0.5) return g; } } return document.documentElement.classList.contains('theme-night') ? { r: 17, g: 19, b: 21 } : { r: 244, g: 246, b: 243 }; };
  const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const seen = new Set();
  while (w.nextNode()) {
    const el = w.currentNode.parentElement; if (!el || seen.has(el) || !w.currentNode.textContent.trim()) continue; seen.add(el);
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.bottom < 0 || r.top > innerHeight) continue;
    if (el.closest('[aria-hidden="true"]') || el.closest('.playing-card') || el.closest('svg') || el.closest('button:disabled')) continue;
    let o = 1; for (let e = el; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; if (o < 0.5) continue;
    if (/\p{Extended_Pictographic}/u.test(w.currentNode.textContent.trim()) && w.currentNode.textContent.trim().length <= 2) continue;
    const fg = parse(getComputedStyle(el).color); const bg = bgOf(el);
    const cr = (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05);
    if (cr < 3) out.push(`${cr.toFixed(2)} "${w.currentNode.textContent.trim().slice(0, 40)}" <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 50)}">`);
  }
  return out;
};
(async () => {
  const srv = await serve(APP, 8304);
  const b = await chromium.launch();
  for (const theme of ['night', 'light']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await setup(ctx, APP + '/index.html');
    await ctx.addInitScript(th => { try { localStorage.setItem('paw_deck_theme', th); localStorage.setItem('asy_wasy_poker_details', '1'); } catch (e) {} }, theme);
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.goto('http://localhost:8304/'); await page.waitForSelector('#root header', { timeout: 60000 });
    await page.getByRole('button', { name: "Poker Texas Hold'em" }).click(); await page.waitForTimeout(400);
    const rep = async name => { const r = await page.evaluate(AUDIT); console.log(`  ${theme} ${name}: ${r.length ? r.join(' | ') : 'ok'}`); };
    await rep('home'); await page.screenshot({ path: `${S}/pl-${theme}-home.png` });
    await page.getByRole('button', { name: 'Zasady', exact: true }).nth(3).click().catch(async () => { await page.getByRole('button', { name: 'Zasady', exact: true }).first().click(); });
    await page.waitForTimeout(400);
    const panel = page.locator('.sheet-panel');
    for (let y = 0; y < 2400; y += 650) { await panel.evaluate((e, y) => { e.scrollTop = y; }, y); await page.waitForTimeout(80); await rep(`rules@${y}`); if (y === 650) await page.screenshot({ path: `${S}/pl-${theme}-rules.png` }); }
    await page.getByRole('button', { name: 'Zamknij' }).first().click(); await page.waitForTimeout(200);
    await page.getByText(/^Graj z bot/).click(); await page.waitForTimeout(2200);
    for (let i = 0; i < 30 && !(await page.locator('.poker-actions').count()); i++) await page.waitForTimeout(300);
    await rep('table'); await page.evaluate(() => window.scrollTo(0, 9999)); await page.waitForTimeout(150); await rep('details'); await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `${S}/pl-${theme}-table.png`, fullPage: true });
    // dojdź do flopu i zobacz outy
    for (let i = 0; i < 60; i++) {
      const st = await page.evaluate(() => JSON.parse(localStorage.getItem('paw_deck_active_session_v1') || 'null')?.room?.poker?.street);
      if (st === 'flop' && await page.locator('.poker-actions').count()) break;
      const c = page.locator('.poker-actions button', { hasText: /Sprawdzam|Czekam|Va banque/ });
      if (await c.count()) await c.first().click();
      const nx = page.getByRole('button', { name: /Następne rozdanie/ }); if (await nx.count()) await nx.click().catch(() => {});
      await page.waitForTimeout(500);
    }
    await rep('flop'); await page.screenshot({ path: `${S}/pl-${theme}-flop.png`, fullPage: true });
    // Powtórka rozdania: start, ocena ruchu, karty rywali.
    if (await page.locator('.poker-actions').count()) await page.locator('.poker-actions button', { hasText: 'Pas' }).click();
    await page.locator('.poker-result').waitFor({ timeout: 60000 }); await rep('wynik'); await page.locator('.rp-open').click(); await page.waitForTimeout(500); await rep('powtórka');
    await page.getByRole('button', { name: /Mój ruch/ }).click(); await page.waitForTimeout(500); await rep('powtórka ruch');
    await page.getByRole('button', { name: 'Karty rywali' }).click(); await page.waitForTimeout(500); await rep('powtórka karty');
    // Remik: stół z układami, zaznaczona karta i okno zasad.
    await page.evaluate(() => sessionStorage.setItem('__wipe', '1')); await page.goto('http://localhost:8304/'); await page.waitForSelector('#root header', { timeout: 60000 });
    await page.getByRole('button', { name: 'Remik Klubowy', exact: true }).click(); await page.waitForTimeout(250);
    await page.locator('.game-slide.is-active .rules-chip').click(); await page.waitForTimeout(300);
    for (let y = 0; y < 1200; y += 600) { await page.locator('.sheet-panel').evaluate((e, y) => { e.scrollTop = y; }, y); await page.waitForTimeout(80); await rep(`remik zasady@${y}`); }
    await page.locator('.sheet-panel').getByRole('button', { name: 'Gotowe' }).click(); await page.getByText(/^Graj z bot/).click(); await page.waitForTimeout(1700); await rep('remik dobieranie');
    await page.evaluate(() => { const k = 'paw_deck_active_session_v1', s = JSON.parse(localStorage.getItem(k)), rs = s.room.rummy, me = s.room.players[0].id, bot = s.room.players[1].id; const c = (r, u, i) => ({ id: 'z' + i, rank: r, suit: u });
      rs.hands[me] = [c('4', 'hearts', 1), c('K', 'spades', 2), c('9', 'clubs', 3)]; rs.opened = { [me]: true, [bot]: true }; rs.hasDrawn = true; rs.currentTurnIdx = 0; rs.undo = { hand: rs.hands[me], melds: [], opened: true, moves: 1 };
      rs.melds = [{ id: 'm1', type: 'run', suit: 'hearts', lo: 5, points: 0, clean: false, ownerId: bot, ownerName: 'Bot Azor', cards: [c('5', 'hearts', 4), { id: 'z5', rank: 'JOKER', suit: 'joker', as: { rank: '6', suit: 'hearts' } }, c('7', 'hearts', 6)] }, { id: 'm2', type: 'group', rank: 'Q', points: 0, clean: true, ownerId: me, ownerName: 'Ja', cards: [c('Q', 'spades', 7), c('Q', 'clubs', 8), c('Q', 'hearts', 9)] }];
      localStorage.setItem(k, JSON.stringify(s)); location.reload(); });
    await page.locator('.rummy-meld').first().waitFor({ timeout: 60000 }); await page.waitForTimeout(300);
    await page.locator('.rummy-hand .playing-card').first().click({ position: { x: 14, y: 14 } }); await page.waitForTimeout(150); await rep('remik układy');
    console.log(`  ${theme}:`, errs.join('\n') || 'no errors');
    await ctx.close();
  }
  await b.close(); srv.close();
})().catch(e => { console.error('FAILED', e.message.slice(0, 400)); process.exit(1); });
