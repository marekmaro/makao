// Pełny turniej pokera w interfejsie: człowiek gra (sugestie, sprawdzanie, podbicia), boty odpowiadają, aż do końca.
const { serve, setup, chromium, S, APP } = require('./harness');
(async () => {
  const mode = process.argv[2] || 'tournament';
  const srv = await serve(APP, mode === 'cash' ? 8305 : 8302);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await setup(ctx, APP + '/index.html');
  await ctx.addInitScript(m => {
    try {
      localStorage.removeItem('paw_deck_active_session_v1');
      localStorage.setItem('asy_wasy_poker_v1', JSON.stringify({ mode: m, startChips: 500, blindSpeed: 'fast' }));
    } catch (e) {}
    const st = window.setTimeout, si = window.setInterval;
    window.setTimeout = (f, d, ...a) => st(f, d >= 300 ? d / 10 : d, ...a);
    window.setInterval = (f, d, ...a) => si(f, d >= 300 ? d / 10 : d, ...a);
  }, mode);
  const page = await ctx.newPage(); const errs = []; let sawLive = false;
  page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource|vibrate|BABEL\] Note/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 300)); });
  await page.goto(`http://localhost:${mode === 'cash' ? 8305 : 8302}/`); await page.waitForSelector('#root header', { timeout: 60000 });
  await page.getByRole('button', { name: "Poker Texas Hold'em" }).click(); await page.waitForTimeout(300);
  await page.getByText(/^Graj z bot/).click(); await page.waitForTimeout(1500);
  const seen = { fold: 0, check: 0, call: 0, raise: 0, allin: 0, next: 0, showdown: 0, sidepot: 0 };
  let shots = 0, finished = false;
  const t0 = Date.now();
  for (let i = 0; i < 4000 && Date.now() - t0 < 420000; i++) {
    if (await page.getByText(/Koniec rundy!|Koniec meczu!|Koniec turnieju!|Koniec gry!/).count()) { finished = true; break; }
    if (await page.locator('.poker-live').count()) sawLive = true;
    if (await page.locator('.poker-result').count()) {
      if (await page.locator('.poker-result', { hasText: 'boczna' }).count()) seen.sidepot++;
      if (await page.locator('.poker-reveal').count()) seen.showdown++;
      if (shots < 1 && await page.locator('.poker-reveal').count()) { shots++; await page.screenshot({ path: S + '/pk-showdown.png' }); }
      if (mode === 'cash' && seen.next >= 8) { /* zegar testu jest 10× szybszy: następne rozdanie może ruszyć w trakcie kliknięcia, wtedy próbujemy po kolejnym */ await page.getByRole('button', { name: 'Zakończ i podsumuj' }).click({ timeout: 400 }).catch(() => {}); await page.waitForTimeout(400); continue; }
      const nx = page.getByRole('button', { name: /Następne rozdanie|Koniec turnieju/ });
      if (await nx.count() && Math.random() < 0.5) { await nx.click().catch(() => {}); seen.next++; }
      await page.waitForTimeout(120);
      continue;
    }
    const acts = page.locator('.poker-actions');
    if (await acts.count()) {
      const r = Math.random();
      const sug = page.locator('.poker-actions .is-suggested');
      if (r < 0.45 && await sug.count()) {
        const txt = await sug.innerText();
        if (/Podbij|Postaw/.test(txt)) { await sug.click(); await page.waitForTimeout(80); await page.locator('.poker-raise .btn-coral').click(); seen.raise++; }
        else { await sug.click(); if (/Pas/.test(txt)) seen.fold++; else if (/Czekam/.test(txt)) seen.check++; else seen.call++; }
      } else if (r < 0.75) {
        const c = page.locator('.poker-actions button', { hasText: /Sprawdzam|Czekam|Va banque/ });
        if (await c.count()) { await c.first().click(); seen.call++; }
      } else if (r < 0.9) {
        const rb = page.locator('.poker-actions button', { hasText: /Podbij|Postaw/ });
        if (await rb.count()) {
          await rb.click(); await page.waitForTimeout(80);
          if (shots < 2) { shots = 2; await page.screenshot({ path: S + '/pk-raise.png' }); }
          const chips = page.locator('.poker-raise .shout-chip');
          const n = await chips.count();
          if (n) await chips.nth(Math.floor(Math.random() * n)).click();
          const label = await page.locator('.poker-raise .btn-coral').innerText();
          if (/Va banque/.test(label)) seen.allin++; else seen.raise++;
          await page.locator('.poker-raise .btn-coral').click();
        }
      } else {
        await page.locator('.poker-actions button', { hasText: 'Pas' }).click(); seen.fold++;
      }
      await page.waitForTimeout(100);
      continue;
    }
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: S + `/pk-end-${mode}.png` });
  const modal = await page.locator('.bento-card h2').first().innerText().catch(() => '');
  const why = await page.locator('.bento-card h2 + p').first().innerText().catch(() => '');
  const progress = await page.evaluate(() => JSON.parse(localStorage.getItem('asy_wasy_progress_v1') || '{}').games?.poker);
  const hist = await page.evaluate(() => (JSON.parse(localStorage.getItem('asy_wasy_history_v1') || '[]')[0] || {}).game);
  console.log('odkrywanie kart przy va banque widziane:', sawLive);
  console.log(mode, { finished, secs: Math.round((Date.now() - t0) / 1000), ...seen }, '| modal:', modal, '—', why, '| stats:', JSON.stringify(progress), '| history:', hist);
  console.log(errs.join('\n') || 'no errors');
  await b.close(); srv.close();
})().catch(e => { console.error('FAILED', e.message.slice(0, 400)); process.exit(1); });
