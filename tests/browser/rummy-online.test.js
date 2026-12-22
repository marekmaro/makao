// Remik online: dwóch ludzi w osobnych przeglądarkach. Najpierw zwykłe tury (wspólny stół), potem nikt nic nie klika:
// ruch kończy limit czasu, a za gościa, który zamknął aplikację — gospodarz.
const { serve, setup, chromium, S, APP } = require('./harness');
(async () => {
  const srv = await serve(APP, 8309); const b = await chromium.launch(); let ok = true;
  const check = (c, l) => { console.log(`  ${c ? '✓' : '✗'} ${l}`); if (!c) ok = false; };
  const mk = async name => {
    const ctx = await b.newContext({ viewport: { width: 360, height: 698 }, serviceWorkers: 'block' });
    await setup(ctx, APP + '/index.html', { fakeFb: true });
    await ctx.addInitScript(([n, cfg]) => { try { localStorage.setItem('paw_deck_name', n); localStorage.setItem('asy_wasy_rummy_v1', cfg); } catch (e) {} }, [name, JSON.stringify({ turnTime: 7 })]);
    const page = await ctx.newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(`${name} PAGEERROR ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && /Firestore/.test(m.text())) page.errs.push(`${name} ${m.text()}`); });
    await page.goto('http://localhost:8309/'); await page.waitForSelector('#root header', { timeout: 60000 }); return page;
  };
  const [A, B] = [await mk('Ania'), await mk('Bartek')];
  const st = P => P.evaluate(() => JSON.parse(localStorage.getItem('paw_deck_active_session_v1')).room);
  await A.getByRole('button', { name: 'Remik Klubowy', exact: true }).click(); await A.getByText('Ze znajomymi').click(); await A.getByText('Załóż stół').click(); await A.waitForTimeout(600);
  const code = (await A.locator('.font-mono-code').filter({ hasText: /^[A-Z0-9]{4}$/ }).first().innerText()).trim();
  await B.getByText('Ze znajomymi').click(); await B.getByLabel('Kod stołu').fill(code); await B.getByRole('button', { name: 'Dołącz' }).click(); await B.waitForTimeout(900);
  check(/Otwarcie: 51 pkt, w tym sekwens bez jokera/.test(await B.locator('main').innerText()), 'gość widzi zasady stołu w poczekalni');
  await A.getByText('Rozpocznij grę teraz').click(); await A.waitForTimeout(1200);
  for (const P of [A, B, A, B]) {
    await P.getByRole('button', { name: 'Dobierz z talii' }).click({ timeout: 6000 }); await P.waitForTimeout(150);
    await P.locator('.rummy-hand .playing-card').first().click({ force: true, position: { x: 14, y: 20 } }); await P.getByRole('button', { name: /^Odrzuć/ }).click(); await P.waitForTimeout(450);
  }
  const [ra, rb] = [await st(A), await st(B)];
  check(ra.rummy.turnNo === 5 && ra.version === rb.version && ra.rummy.lastEvent === rb.rummy.lastEvent, `cztery tury zagrane, oba telefony widzą to samo (tura ${ra.rummy.turnNo})`);
  check((await A.locator('.poker-clock').count()) === 1, 'gracz przy ruchu widzi zegar');
  const wait = async (n, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await st(A)).rummy.turnNo >= n) return true; await A.waitForTimeout(400); } return false; };
  check(await wait(7, 20000), 'bez klikania: po czasie karta dobiera się i odrzuca sama, u obu graczy');
  await B.close(); const n0 = (await st(A)).rummy.turnNo;
  check(await wait(n0 + 2, 26000), 'po zamknięciu aplikacji przez gościa gospodarz prowadzi grę dalej');
  const fin = await st(A); const R = fin.rummy, all = [...R.deck, ...R.discardPile, ...Object.values(R.hands).flat(), ...R.melds.flatMap(m => m.cards)];
  check(all.length === 108 && new Set(all.map(c => c.id)).size === 108, 'żadna karta nie zginęła');
  const errs = [...A.errs, ...B.errs]; console.log(errs.slice(0, 5).join('\n') || 'no errors'); console.log(ok && !errs.length ? 'ALL OK' : 'PROBLEMS FOUND');
  await b.close(); srv.close(); process.exit(ok && !errs.length ? 0 : 1);
})().catch(e => { console.error('RUMMY-ONLINE FAILED', e.message.slice(0, 400)); process.exit(1); });
