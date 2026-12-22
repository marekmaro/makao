// Wszystkie gry w prawdziwym interfejsie: człowiek wykonuje ruch, potem zamienia się w bota, czas przyspieszony,
// partie do końca (po 2 rundy we dwoje i jedna przy 4 graczach). Sprawdza też, czy ruch wraca do gracza.
const { serve, setup, wipeSession, chromium, S, APP } = require('./harness');
(async () => {
  // Można podać gry w argumentach (np. „makao rummy”), żeby puścić je równolegle.
  const all = ['makao', 'saboteur', 'rummy', 'poker'];
  const pick = process.argv.slice(2).filter(g => all.includes(g));
  const port = 8310 + 10 * (all.indexOf(pick[0]) + 1);
  const srv = await serve(APP, port);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await setup(ctx, APP + '/index.html');
  await ctx.addInitScript(() => {
    const st = window.setTimeout, si = window.setInterval;
    window.setTimeout = (f, d, ...a) => st(f, d >= 300 ? d / 12 : d, ...a);
    window.setInterval = (f, d, ...a) => si(f, d >= 300 ? d / 12 : d, ...a);
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource|vibrate|BABEL\] Note/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 200)); });
  const KEY = 'paw_deck_active_session_v1';
  const edit = async (fn) => { await page.evaluate(([k, src]) => { const s = JSON.parse(localStorage.getItem(k)); (new Function('s', src))(s); s.savedAt = Date.now(); localStorage.setItem(k, JSON.stringify(s)); location.reload(); }, [KEY, fn]); await page.waitForTimeout(600); };
  const titles = { makao: 'Makao', saboteur: 'Kocia Ekipa vs Psy', rummy: 'Remik Klubowy', poker: "Poker Texas Hold'em" };
  const home = async () => { await page.goto(`http://localhost:${port}/`); await wipeSession(page); await page.goto(`http://localhost:${port}/`); await page.waitForSelector('#root header', { timeout: 60000 }); };
  const waitEnd = async (label) => {
    const t0 = Date.now();
    try { await page.getByText(/Koniec (rundy|meczu|turnieju|gry)!/).waitFor({ timeout: 120000 }); } catch (e) { await page.screenshot({ path: `${S}/g-stall-${label}.png` }); console.log(`  ✗ ${label}: NIE SKOŃCZYŁA SIĘ`); return false; }
    const who = await page.locator('.bento-card h2').first().innerText();
    const why = await page.locator('.bento-card h2 + p').first().innerText().catch(() => '');
    console.log(`  ✓ ${label}: ${who} — ${why.slice(0, 90)} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    return true;
  };
  let ok = true;
  for (const game of pick.length ? pick : all) {
    console.log(titles[game]);
    await home();
    if (game !== 'makao') await page.getByRole('button', { name: titles[game] }).click();
    await page.getByText('Graj z botem').click(); await page.waitForTimeout(600);
    if (game === 'saboteur') {
      await page.locator('.hand-fan > *').first().click(); await page.waitForTimeout(150);
      await page.getByText('Wymień kartę').click();
    } else if (game === 'rummy') {
      await page.getByRole('button', { name: 'Dobierz z talii' }).click(); await page.waitForTimeout(200);
      await page.locator('.rummy-hand .playing-card').first().click({ force: true, position: { x: 14, y: 20 } }); await page.waitForTimeout(150);
      await page.getByRole('button', { name: /^Odrzuć/ }).click();
    } else if (game === 'poker') {
      for (let i = 0; i < 20 && !(await page.locator('.poker-actions').count()); i++) await page.waitForTimeout(200);
      await page.locator('.poker-actions button', { hasText: /Sprawdzam|Czekam|Va banque/ }).first().click();
    } else {
      const p = page.locator('.hand-fit .playing-card.playable');
      if (await p.count()) { await p.first().click({ force: true }); const go = page.getByRole('button', { name: /^Zagraj \d/ }); if (await go.count()) await go.click(); } else await page.locator('.emerald-table .tactile-btn').first().click();
      await page.waitForTimeout(200);
      if (await page.getByText(/Jaki kolor|Jakiej figury/).count()) await page.locator('.sheet-panel .tactile-btn').first().click();
    }
    await page.waitForTimeout(1200);
    let back;
    if (game === 'poker') {
      back = (await page.locator('.poker-actions').count()) > 0 || (await page.locator('.poker-result').count()) > 0 || /Spasowałeś|Ruch:|Karty na stół/.test(await page.locator('.bento-card').last().innerText());
    } else {
      const hint = await page.locator('.bento-card').last().innerText();
      back = /Twój ruch|Wybierz kartę|Dobierz kartę z talii|Nic nie pasuje|zagraj|Obroń|bierzesz|czekasz|Dobrana|odpowiedzieć/.test(hint);
    }
    console.log(`  ${back ? '✓' : '✗'} człowiek zagrał, boty odpowiedziały, gra trwa dalej`); if (!back) { ok = false; await page.screenshot({ path: `${S}/g-turn-${game}.png` }); }
    await edit('s.room.players[0].isBot = true;');
    for (let round = 1; round <= 2; round++) {
      ok = await waitEnd(`boty, partia ${round}`) && ok;
      if (round < 2) { await page.getByRole('button', { name: /Następna runda|Rewanż/ }).click(); await page.waitForTimeout(400); }
    }
    // cztery osoby przez poczekalnię
    await home();
    if (game !== 'makao') await page.getByRole('button', { name: titles[game] }).click();
    await page.getByText('Graj z botem').click(); await page.waitForTimeout(500);
    await edit("s.room.status = 'lobby'; s.room.makao = null; s.room.saboteur = null; s.room.rummy = null; s.room.poker = null; s.room.players = s.room.players.slice(0, 1); s.screen = 'lobby';");
    for (let k = 0; k < 3; k++) await page.getByText('+ Dodaj Bota AI').click();
    await page.getByText('Rozpocznij grę teraz').click(); await page.waitForTimeout(500);
    await edit('s.room.players[0].isBot = true;');
    await page.waitForTimeout(500); await page.screenshot({ path: `${S}/g-4p-${game}.png` });
    ok = await waitEnd('4 graczy') && ok;
  }
  console.log(errs.length ? errs.slice(0, 8).join('\n') : 'no errors');
  console.log(ok && !errs.length ? 'ALL OK' : 'PROBLEMS FOUND');
  await b.close(); srv.close();
})().catch(e => { console.error('GAMES FAILED', e.message.slice(0, 600)); process.exit(1); });
