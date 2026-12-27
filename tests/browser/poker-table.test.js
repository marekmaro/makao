// Stół pokerowy dla 2–8 osób na telefonie 360×698: kolejność miejsc, brak nachodzenia, wszystko widoczne także w pełnych stanach.
const { serve, setup, chromium, S, APP } = require('./harness');
const KEY = 'paw_deck_active_session_v1';
const SHOT = process.env.SHOTS || S;
(async () => {
  const srv = await serve(APP, 8351); const b = await chromium.launch(); let ok = true;
  const line = (good, t) => { if (!good) ok = false; console.log(`  ${good ? '✓' : '✗'} ${t}`); };
  const measure = page => page.evaluate(() => {
    const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; };
    const hit = (a, b, m = 1) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > m && Math.min(a.b, b.b) - Math.max(a.t, b.t) > m;
    const all = s => [...document.querySelectorAll(s)];
    const bad = [];
    const seats = all('.pk-seat').map(e => ({ el: e, name: e.querySelector('b').innerText.replace('🤖', '').trim(), plate: box(e.querySelector('.pk-plate')), top: box(e.querySelector('.poker-reveal, .pk-av')), tag: e.querySelector('.pk-tag') && box(e.querySelector('.pk-tag')), bet: e.querySelector('.pk-bet') && box(e.querySelector('.pk-bet')), dealer: e.querySelector('.dealer-btn') && box(e.querySelector('.dealer-btn')) }));
    const cards = all('.poker-board > *').map(box), pot = box(document.querySelector('.poker-pot'));
    seats.forEach((s, i) => {
      if (s.plate.l < 2 || s.plate.r > 358) bad.push(`${s.name}: poza ekranem`);
      if (s.dealer && s.el.querySelector('.poker-reveal') && hit(s.dealer, s.top, 2)) bad.push(`${s.name}: D na kartach`);
      if (s.tag && (s.tag.l < 0 || s.tag.r > 360)) bad.push(`${s.name}: etykieta poza ekranem`);
      if (s.el.querySelector('.pk-stack').scrollWidth > s.el.querySelector('.pk-plate').clientWidth) bad.push(`${s.name}: ucięte żetony`);
      cards.forEach(c => { if (hit(s.plate, c, 2) || hit(s.top, c, 2)) bad.push(`${s.name}: na kartach stołu`); if (s.bet && hit(s.bet, c, 3)) bad.push(`${s.name}: zakład na kartach`); });
      if (hit(s.plate, pot) || hit(s.top, pot) || (s.bet && hit(s.bet, pot))) bad.push(`${s.name}: na puli`);
      seats.forEach((o, j) => { if (j === i) return;
        if (j > i && (hit(s.plate, o.plate) || hit(s.top, o.top) || hit(s.plate, o.top) || hit(s.top, o.plate))) bad.push(`${s.name} × ${o.name}`);
        if (s.bet && (hit(s.bet, o.plate) || hit(s.bet, o.top) || (o.bet && j > i && hit(s.bet, o.bet, 2)))) bad.push(`zakład ${s.name} × ${o.name}`);
        if (s.tag && o.tag && j > i && hit(s.tag, o.tag)) bad.push(`etykiety ${s.name} × ${o.name}`); });
    });
    // Kąt od Twojego miejsca, zgodnie z ruchem wskazówek zegara — ma rosnąć w kolejności licytacji.
    const felt = box(document.querySelector('.pk-felt'));
    const me = seats.find(s => s.name === 'Ty');
    const ang = s => { const a = Math.atan2(-(s.plate.x - felt.x), s.plate.y - felt.y); return s === me ? 0 : (a + Math.PI * 2) % (Math.PI * 2); };
    const byAngle = seats.slice().sort((x, y) => ang(x) - ang(y)).map(s => s.name);
    const low = all('.poker-hole .playing-card, .poker-actions, .poker-raise, .poker-next, .poker-result').map(box);
    return { bad, byAngle, bottom: Math.round(Math.max(...low.map(x => x.b))), wide: document.documentElement.scrollWidth, scroll: scrollY };
  });
  const roomOrder = page => page.evaluate(k => { const r = JSON.parse(localStorage.getItem(k)).room; const at = r.players.findIndex(p => !p.isBot); return r.players.map((_, i) => r.players[(i + at) % r.players.length]).map(p => (p.isBot ? p.name.replace(/^Bot /, '') : 'Ty')); }, KEY);
  const open = async (n, theme) => {
    const ctx = await b.newContext({ viewport: { width: 360, height: 698 }, deviceScaleFactor: Number(process.env.DPR) || 1, serviceWorkers: 'block' });
    await setup(ctx, APP + '/index.html');
    await ctx.addInitScript(t => { localStorage.setItem('paw_deck_name', 'WielkiMistrzMakao'); if (t) localStorage.setItem('paw_deck_theme', t); }, theme);
    const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load|BABEL/.test(m.text())) page.errs.push(m.text().slice(0, 200)); });
    await page.goto('http://localhost:8351/'); await page.waitForSelector('#root header', { timeout: 60000 });
    await page.getByRole('button', { name: "Poker Texas Hold'em", exact: true }).click();
    await page.locator('.table-size').getByRole('button', { name: `${n} graczy` }).click(); await page.waitForTimeout(300);
    return page;
  };
  const shot = (page, name) => page.screenshot({ path: `${SHOT}/table-${name}.png` });
  const jobs = [2, 3, 4, 5, 6, 7, 8].map(n => async () => {
    const page = await open(n);
    await page.getByText(/^Graj z bot/).click(); await page.locator('.pk-table').waitFor();
    for (let i = 0; i < 80 && !(await page.locator('.poker-actions').count()); i++) await page.waitForTimeout(250);
    const m = await measure(page), order = await roomOrder(page);
    await shot(page, n);
    line(!m.bad.length && order.length === n && order.join() === m.byAngle.join() && m.bottom <= 698 && m.wide <= 360 && new Set(order).size === n, `${n} graczy: miejsca ${m.byAngle.join(' → ')}, dół ${m.bottom}/698 ${m.bad.join('; ')}`);
    // Pełne stany: duże zakłady, dymki, odkryte karty i kilka pul naraz.
    const put = async (name, f, extra) => {
      await page.evaluate(([k, f]) => { const s = JSON.parse(localStorage.getItem(k)); new Function('r', 'ps', 'ids', f)(s.room, s.room.poker, s.room.players.map(p => p.id)); s.savedAt = Date.now(); localStorage.setItem(k, JSON.stringify(s)); location.reload(); }, [KEY, f]);
      await page.locator('.pk-table').waitFor({ timeout: 60000 }); await page.waitForTimeout(350);
      if (extra) await extra();
      const m = await measure(page); await shot(page, `${n}-${name}`);
      line(!m.bad.length && m.bottom <= 698 && m.wide <= 360, `${n} graczy, ${name}: dół ${m.bottom}/698 ${m.bad.join('; ')}`);
    };
    await put('zakłady', `ps.board = ps.deck.splice(0, 5); ps.street = 'river'; ps.currentTurnIdx = 0; ps.dealerIdx = ids.length - 1; ps.folded = {}; ids.forEach((id, i) => { ps.chips[id] = 5000 + i; ps.bets[id] = 1100 + i; ps.total[id] = 1100 + i; ps.lastActions[id] = ['Podbija 1100', 'Sprawdza 1100', 'Va banque 1100', 'Czeka'][i % 4]; }); ps.currentBet = 1200; if (ids.length > 2) ps.allIn = { [ids[2]]: true };`,
      async () => { await page.locator('.poker-actions .btn-gold').click(); });
    await put('odkrycie', `ps.currentTurnIdx = -1; ps.runout = true; ps.bets = {}; ps.lastActions = {}; ps.street = 'turn'; ps.board = ps.board.slice(0, 4); if (ids.length > 4) ps.folded = { [ids[4]]: true };`);
    await put('koniec', `ps.runout = false; ps.street = 'handEnd'; ps.allIn = {}; const w = ids[ids.length > 3 ? 3 : 1], names = ['Para: damy', 'Dwie pary: asy i króle', 'Kolor, najwyżej as', 'Full: asy i króle', '', 'Wysoka karta: as', 'Strit do króla', 'Kareta asów'];
      ps.result = { kind: 'showdown', winnings: { [w]: 8800, [ids[1]]: 600 }, shown: Object.fromEntries(ids.filter((_, i) => i !== 4).map(i => [i, true])), pots: [{ amount: 8000, winners: [w], hand: 'Full: dziesiątki i dziewiątki' }, { amount: 800, winners: [ids[1]], hand: 'Dwie pary: asy i króle' }, { amount: 600, winners: [w, ids[1]], hand: 'Wysoka karta: as' }, { amount: 100, winners: [w], hand: 'Full: asy i króle' }], handNames: Object.fromEntries(ids.map((id, i) => [id, names[i]]).filter(x => x[1])), best: {} };`);
    if (page.errs.length) line(false, page.errs.join(' | '));
    await page.context().close();
  });
  // Dymki czatu nad każdym miejscem, jasny motyw i stuknięcie w rywala.
  jobs.push(async () => {
    const page = await open(8, 'light'); await shot(page, 'menu');
    // Najdłuższy nick nie może wypchnąć przycisku menu poza ekran.
    const head = await page.evaluate(() => { const r = [...document.querySelectorAll('header .icon-btn')].map(e => e.getBoundingClientRect().right); return { r: Math.max(...r), wide: document.documentElement.scrollWidth }; });
    line(head.r <= 356 && head.wide <= 360, `menu z długim nickiem: prawy brzeg ${Math.round(head.r)}/360`);
    await page.getByText(/^Graj z bot/).click(); await page.locator('.pk-table').waitFor();
    for (let i = 0; i < 80 && !(await page.locator('.poker-actions').count()); i++) await page.waitForTimeout(250);
    await shot(page, '8-jasny');
    await page.locator('.pk-seat.spot-a1').click();
    line(await page.locator('.sheet-panel').getByText(/Bot /).count() > 0, 'stuknięcie w rywala otwiera zaczepki');
    if (page.errs.length) line(false, page.errs.join(' | '));
    await page.context().close();
  });
  let next = 0;
  await Promise.all([0, 1, 2].map(async () => { while (next < jobs.length) { const i = next++; await jobs[i]().catch(e => line(false, `scenariusz ${i}: ${e.message.slice(0, 300)}`)); } }));
  console.log(ok ? 'ALL OK' : 'PROBLEMS FOUND'); await b.close(); srv.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.error('POKER-TABLE FAILED', e.message.slice(0, 400)); process.exit(1); });
