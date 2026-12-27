// Poker online: dwóch ludzi w osobnych przeglądarkach + bot, wspólny stół przez atrapę Firebase.
const { serve, setup, chromium, S, APP } = require('./harness');
const PORT = process.argv[2] === 'timer' ? 8306 : 8303;
(async () => {
  const srv = await serve(APP, PORT);
  const b = await chromium.launch();
  const mk = async (name) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await setup(ctx, APP + '/index.html', { fakeFb: true });
    const settings = JSON.stringify({ mode: 'tournament', startChips: 1000, blindSpeed: 'fast', turnTime: process.argv[2] === 'timer' ? 4 : 0 });
    await ctx.addInitScript(([n, cfg]) => {
      try { if (!localStorage.getItem('paw_deck_name')) localStorage.setItem('paw_deck_name', n); localStorage.removeItem('paw_deck_active_session_v1'); localStorage.setItem('asy_wasy_poker_v1', cfg); } catch (e) {}
    }, [name, settings]);
    const page = await ctx.newPage();
    page.errs = [];
    page.on('pageerror', e => page.errs.push(`${name} PAGEERROR ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource|vibrate|BABEL\] Note/.test(m.text())) page.errs.push(`${name} CONSOLE ${m.text().slice(0, 200)}`); });
    await page.goto(`http://localhost:${PORT}/`); await page.waitForSelector('#root header', { timeout: 60000 });
    return page;
  };
  const A = await mk('Ania'), B = await mk('Bartek');
  await A.getByRole('button', { name: "Poker Texas Hold'em" }).click(); await A.waitForTimeout(200);
  await A.getByText('Ze znajomymi').click(); await A.waitForTimeout(800);
  await A.getByText('Załóż stół').click(); await A.waitForTimeout(800);
  const code = (await A.locator('.font-mono-code.text-4xl, .font-mono-code').filter({ hasText: /^[A-Z0-9]{4}$/ }).first().innerText()).trim();
  console.log('room code:', code);
  await B.getByText('Ze znajomymi').click(); await B.waitForTimeout(800);
  await B.getByLabel('Kod stołu').fill(code); await B.getByRole('button', { name: 'Dołącz' }).click(); await B.waitForTimeout(1200);
  // Zwykły przebieg: pełny stół (2 osoby + 6 botów); test zegara: 2 osoby + 1 bot.
  const full = process.argv[2] === 'timer' ? 3 : 8;
  for (let i = 2; i < full; i++) { await A.getByText('+ Dodaj Bota AI').click(); await A.waitForTimeout(300); }
  if (full === 8) console.log('full lobby:', /8\/8/.test(await A.locator('main').innerText()) && !(await A.getByText('+ Dodaj Bota AI').count()) ? 'OK' : 'FAILED');
  console.log('lobby pills (B):', (await B.locator('main').innerText()).match(/Turniej do ostatniego|1000 żetonów na start/g));
  await A.getByText('Rozpocznij grę teraz').click(); await A.waitForTimeout(1500);
  if (process.argv[2] === 'timer') {
    // Nikt nic nie klika: po limicie czasu ruch wykonuje telefon gracza, a za nieobecnego — gospodarz.
    const hand = () => A.evaluate(() => { const p = JSON.parse(localStorage.getItem('paw_deck_active_session_v1')).room.poker; return p.handNo * 10 + ['preflop', 'flop', 'turn', 'river', 'handEnd'].indexOf(p.street); });
    const clock = await Promise.race([A.locator('.poker-clock').waitFor({ timeout: 9000 }), B.locator('.poker-clock').waitFor({ timeout: 9000 })]).then(() => true, () => false);
    const h0 = await hand(); let h1 = h0;
    for (let i = 0; i < 50 && h1 <= h0; i++) { await A.waitForTimeout(500); h1 = await hand(); }
    await B.close(); const h2 = await hand(); let h3 = h2;
    for (let i = 0; i < 80 && h3 < h2 + 10; i++) { await A.waitForTimeout(500); h3 = await hand(); }
    const ok = clock && h1 > h0 && h3 > h2;
    console.log(`  ${ok ? '✓' : '✗'} zegar widoczny: ${clock}, bez klikania gra idzie dalej: ${h0} → ${h1}, po wyjściu gościa: ${h2} → ${h3}`);
    console.log(A.errs.join('\n') || 'no errors'); console.log(ok && !A.errs.length ? 'ALL OK' : 'PROBLEMS FOUND');
    await b.close(); srv.close(); process.exit(ok ? 0 : 1);
  }
  // Ten sam stół z dwóch stron: każdy widzi siebie na dole, a reszta siedzi w tej samej kolejności.
  const ring = P => P.evaluate(() => { const at = s => { const e = document.querySelector(`.pk-seat.spot-${s} b`); return e && e.innerText.replace('🤖', '').trim(); }; return ['me', 'd1', 'b1', 'a1', 'a2', 'a3', 'b3', 'd3'].map(at); });
  const rA = await ring(A), rB = await ring(B), iB = rA.indexOf('Bartek'), iA = rB.indexOf('Ania');
  const turned = rA.map((_, i) => rA[(i + iB) % 8]).map(n => (n === 'Ty' ? 'Ania' : n === 'Bartek' ? 'Ty' : n));
  console.log('seats:', rA.join(' → '), '|', rB.join(' → '), new Set(rA).size === 8 && iB > 0 && iA > 0 && turned.join() === rB.join() ? 'OK' : 'SEATS FAILED');
  // Powtórka u gościa: bez kart, których nikt nie pokazał, stół gra dalej, a na jego kolej pojawia się przypomnienie.
  const replayCheck = async () => {
    await B.locator('.rp-open').click(); await B.locator('.rp-screen').waitFor();
    const peek = await B.getByRole('button', { name: 'Karty rywali' }).count();
    const rec = await B.evaluate(() => { const h = JSON.parse(localStorage.getItem('asy_wasy_hands_v1')), me = localStorage.getItem('paw_deck_pid'), r = h[h.length - 1]; return { mine: Boolean(r.hands[me]), others: Object.keys(r.hands).filter(id => id !== me && r.acts.some(a => a.id === id && a.type === 'fold')).length }; });
    const no = () => A.evaluate(() => { const p = JSON.parse(localStorage.getItem('paw_deck_active_session_v1')).room.poker; return `${p.handNo}${p.street}${p.currentTurnIdx}`; });
    const before = await no(); let alert = false, moved = false;
    for (let i = 0; i < 160 && !alert; i++) {
      alert = (await B.locator('.rp-alert').count()) > 0; moved = moved || (await no()) !== before;
      const c = A.locator('.poker-actions button', { hasText: /Sprawdzam(?![\s\S]*całość)|Czekam/ }), p = A.locator('.poker-actions button', { hasText: 'Pas' });
      if (await c.count()) await c.first().click().catch(() => {}); else if (await p.count()) await p.click().catch(() => {});
      const nx = A.getByRole('button', { name: /Następne rozdanie/ }); if (await nx.count()) await nx.click().catch(() => {});
      await A.waitForTimeout(250);
    }
    if (alert) { await B.screenshot({ path: S + '/pk-online-replay.png' }); await B.locator('.rp-alert').click(); }
    const back = !(await B.locator('.rp-screen').count()) && (await B.locator('.poker-actions').count()) > 0;
    const good = !peek && rec.mine && rec.others === 0 && moved && alert && back;
    console.log('guest replay:', JSON.stringify({ peekButton: peek, ...rec, tableMoved: moved, alert, back }), good ? 'OK' : 'REPLAY FAILED');
  };
  let replayed = false;
  const hands = new Set(); let leak = false, helperB = 0, actions = { A: 0, B: 0 }, nexts = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 150000) {
    const st = await A.evaluate(() => { try { return JSON.parse(localStorage.getItem('paw_deck_active_session_v1')).room; } catch (e) { return null; } });
    if (st && st.poker) {
      hands.add(st.poker.handNo);
      const sum = Object.values(st.poker.chips).reduce((s, v) => s + v, 0) + Object.values(st.poker.total || {}).reduce((s, v) => s + v, 0) * (['handEnd', 'over'].includes(st.poker.street) ? 0 : 1);
      if (sum !== 8000) { console.log('CHIP SUM MISMATCH', sum, st.poker.street); }
      if (st.status === 'finished' || hands.size >= 7) break;
    }
    if (!replayed && await B.locator('.rp-open').count() && await B.locator('.poker-result').count()) { replayed = true; await replayCheck(); }
    for (const [P, who] of [[A, 'A'], [B, 'B']]) {
      if (who === 'B' && await P.locator('.poker-helper').count()) helperB++;
      // B nie może widzieć kart rywali przed sprawdzeniem.
      if (who === 'B' && !(await P.locator('.poker-result').count()) && !(st && st.poker && st.poker.runout) && await P.locator('.poker-reveal').count()) { await P.waitForTimeout(400); const r = await A.evaluate(() => JSON.parse(localStorage.getItem('paw_deck_active_session_v1')).room.poker); if (!r.runout && r.street !== 'handEnd' && await P.locator('.poker-reveal').count()) leak = true; }
      const acts = P.locator('.poker-actions');
      if (await acts.count()) {
        // Na cudze va banque pasujemy — tak turniej trwa dłużej i sprawdza więcej rozdań.
        // Do pierwszej powtórki gramy ostrożnie, żeby obie osoby zostały przy stole.
        const c = P.locator('.poker-actions button', { hasText: replayed ? /Sprawdzam|Czekam/ : /Sprawdzam(?![\s\S]*całość)|Czekam/ });
        if (!(await c.count())) { await P.locator('.poker-actions button', { hasText: 'Pas' }).click(); actions[who]++; continue; }
        if (replayed && Math.random() < 0.15) { const r = P.locator('.poker-actions button', { hasText: /Podbij|Postaw/ }); if (await r.count()) { await r.click(); await P.locator('.poker-raise .btn-coral').click(); actions[who]++; continue; } }
        if (await c.count()) { await c.first().click(); actions[who]++; }
      }
      if (who === 'A') { const nx = A.getByRole('button', { name: /Następne rozdanie|Koniec turnieju/ }); if (await nx.count()) { await nx.click().catch(() => {}); nexts++; } }
    }
    await A.waitForTimeout(250);
  }
  const ra = await A.evaluate(() => JSON.parse(localStorage.getItem('paw_deck_active_session_v1') || 'null')?.room?.poker?.handNo);
  const viewB = await B.locator('header, main').first().innerText().catch(() => '');
  const finalState = await A.evaluate(() => JSON.parse(localStorage.getItem('paw_deck_active_session_v1') || 'null')?.room);
  const chipsNow = finalState && finalState.poker ? Object.values(finalState.poker.chips).reduce((s, v) => s + v, 0) : null;
  console.log('chips at the end:', chipsNow, '| status:', finalState && finalState.status, '| stacks:', finalState && finalState.poker ? Object.values(finalState.poker.chips).join('/') : '', '| places:', finalState && finalState.poker ? JSON.stringify(Object.values(finalState.poker.places || {})) : '');
  console.log({ hands: [...hands].sort((x, y) => x - y).join(','), actions, nexts, helperShownToB: helperB > 0, leakToB: leak, handNoA: ra });
  console.log('B sees hand no. in header:', /Rozdanie \d+/i.test(await B.locator('main').first().innerText()));
  await A.screenshot({ path: S + '/pk-online-A.png' }); await B.screenshot({ path: S + '/pk-online-B.png' });
  console.log([...A.errs, ...B.errs].join('\n') || 'no errors');
  await b.close(); srv.close();
})().catch(e => { console.error('FAILED', e.message.slice(0, 500)); process.exit(1); });
