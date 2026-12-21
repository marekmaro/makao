// Poker online: dwóch ludzi w osobnych przeglądarkach + bot, wspólny stół przez atrapę Firebase.
const { serve, setup, chromium, S, APP } = require('./harness');
(async () => {
  const srv = await serve(APP, 8303);
  const b = await chromium.launch();
  const mk = async (name) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await setup(ctx, APP + '/index.html', { fakeFb: true });
    await ctx.addInitScript(n => {
      try { if (!localStorage.getItem('paw_deck_name')) localStorage.setItem('paw_deck_name', n); localStorage.removeItem('paw_deck_active_session_v1'); localStorage.setItem('asy_wasy_poker_v1', JSON.stringify({ mode: 'tournament', startChips: 1000, blindSpeed: 'fast' })); } catch (e) {}
    }, name);
    const page = await ctx.newPage();
    page.errs = [];
    page.on('pageerror', e => page.errs.push(`${name} PAGEERROR ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource|vibrate/.test(m.text())) page.errs.push(`${name} CONSOLE ${m.text().slice(0, 200)}`); });
    await page.goto('http://localhost:8303/'); await page.waitForSelector('#root header', { timeout: 60000 });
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
  await A.getByText('+ Dodaj Bota AI').click(); await A.waitForTimeout(500);
  console.log('lobby pills (B):', (await B.locator('main').innerText()).match(/Turniej do ostatniego|1000 żetonów na start/g));
  await A.getByText('Rozpocznij grę teraz').click(); await A.waitForTimeout(1500);
  const hands = new Set(); let leak = false, helperB = 0, actions = { A: 0, B: 0 }, nexts = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 150000) {
    const st = await A.evaluate(() => { try { return JSON.parse(localStorage.getItem('paw_deck_active_session_v1')).room; } catch (e) { return null; } });
    if (st && st.poker) {
      hands.add(st.poker.handNo);
      const sum = Object.values(st.poker.chips).reduce((s, v) => s + v, 0) + Object.values(st.poker.total || {}).reduce((s, v) => s + v, 0) * (['handEnd', 'over'].includes(st.poker.street) ? 0 : 1);
      if (sum !== 3000) { console.log('CHIP SUM MISMATCH', sum, st.poker.street); }
      if (st.status === 'finished' || hands.size >= 7) break;
    }
    for (const [P, who] of [[A, 'A'], [B, 'B']]) {
      if (who === 'B' && await P.locator('.poker-helper').count()) helperB++;
      // B nie może widzieć kart rywali przed sprawdzeniem.
      if (who === 'B' && !(await P.locator('.poker-result').count()) && await P.locator('.poker-reveal').count()) leak = true;
      const acts = P.locator('.poker-actions');
      if (await acts.count()) {
        // Na cudze va banque pasujemy — tak turniej trwa dłużej i sprawdza więcej rozdań.
        const c = P.locator('.poker-actions button', { hasText: /Sprawdzam|Czekam/ });
        if (!(await c.count())) { await P.locator('.poker-actions button', { hasText: 'Pas' }).click(); actions[who]++; continue; }
        if (Math.random() < 0.15) { const r = P.locator('.poker-actions button', { hasText: /Podbij|Postaw/ }); if (await r.count()) { await r.click(); await P.locator('.poker-raise .btn-coral').click(); actions[who]++; continue; } }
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
  console.log('chips at the end:', chipsNow, '| status:', finalState && finalState.status);
  console.log({ hands: [...hands].sort((x, y) => x - y).join(','), actions, nexts, helperShownToB: helperB > 0, leakToB: leak, handNoA: ra });
  console.log('B sees hand no. in header:', /Rozdanie \d+/i.test(await B.locator('main').first().innerText()));
  await A.screenshot({ path: S + '/pk-online-A.png' }); await B.screenshot({ path: S + '/pk-online-B.png' });
  console.log([...A.errs, ...B.errs].join('\n') || 'no errors');
  await b.close(); srv.close();
})().catch(e => { console.error('FAILED', e.message.slice(0, 500)); process.exit(1); });
