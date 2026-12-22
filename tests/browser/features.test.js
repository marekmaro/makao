// Funkcje Makao i aplikacji: warianty (włącz/wyłącz), dwa asy, żądanie koloru, podpowiedź, stos, zasady domowe,
// MAKAO, profil (zakładki, motyw, koszulka), kopia zapasowa.
const { serve, setup, wipeSession, chromium, S, APP } = require('./harness');
(async () => {
  const srv = await serve(APP, 8311);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  await setup(ctx, APP + '/index.html');
  const page = await ctx.newPage(); const errs = []; let ok = true;
  page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource|vibrate|BABEL\] Note/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 200)); });
  const check = (cond, label) => { console.log(`  ${cond ? '✓' : '✗'} ${label}`); if (!cond) ok = false; };
  const KEY = 'paw_deck_active_session_v1';
  const fresh = async (rules) => {
    await page.goto('http://localhost:8311/');
    await page.evaluate(r => { localStorage.removeItem('paw_deck_active_session_v1'); if (r) localStorage.setItem('paw_deck_makao_rules_v2', JSON.stringify(r)); else localStorage.removeItem('paw_deck_makao_rules_v2'); }, rules || null);
    await wipeSession(page);
    await page.reload(); await page.waitForSelector('#root header', { timeout: 60000 });
  };
  const setHand = async (hand, extra = '') => {
    await page.evaluate(([k, hand, extra]) => { const s = JSON.parse(localStorage.getItem(k)); const ms = s.room.makao; const me = s.room.players[0].id;
      ms.discardPile.push({ id: 'top', rank: '7', suit: 'clubs' }); ms.hands[me] = hand;
      ms.currentTurnIdx = 0; ms.pendingDraw = 0; ms.pendingSkip = 0; ms.demandedSuit = null; ms.demandedRank = null; ms.drawnCardId = null;
      (new Function('ms', 's', extra))(ms, s);
      localStorage.setItem(k, JSON.stringify(s)); location.reload(); }, [KEY, hand, extra]);
    await page.waitForTimeout(1500);
  };

  console.log('Warianty');
  await fresh();
  await page.getByRole('button', { name: 'Zasady', exact: true }).first().click(); await page.waitForTimeout(300);
  for (const name of ['Piątka na wszystko', 'Po jednej karcie', 'Bez jokerów', 'Chaos', 'Mau-Mau', 'Pesten']) {
    const btn = page.getByRole('button', { name: new RegExp(name) }).first();
    await btn.click(); await page.waitForTimeout(120); const on = await btn.getAttribute('aria-pressed');
    await btn.click(); await page.waitForTimeout(120); const off = await btn.getAttribute('aria-pressed');
    check(on === 'true' && off === 'false', `${name}: włącza się i wyłącza`);
  }
  const r = await page.evaluate(() => JSON.parse(localStorage.getItem('paw_deck_makao_rules_v2') || '{}'));
  check(r.queenAll === true && r.multiPlay === true && r.useJokers === true && !r.chaos && JSON.stringify(r.customEffects || {}) === '{}', 'po wyłączeniu wszystko wraca do klasycznych');
  await page.getByLabel('Działanie figury 7').selectOption('reverse'); await page.waitForTimeout(150);
  check((await page.locator('.rule-row', { hasText: 'Zmiana kierunku' }).count()) > 0, 'ściąga pokazuje własną zasadę (7 = zmiana kierunku)');
  await page.getByRole('button', { name: 'Wyczyść własne' }).click();
  await page.getByRole('button', { name: 'Zamknij' }).first().click();

  console.log('Makao: dwa asy, żądanie koloru, podpowiedź, stos');
  await fresh();
  await page.getByText('Graj z botem').click(); await page.waitForTimeout(1400);
  await setHand([{ id: 'a1', rank: 'A', suit: 'clubs' }, { id: 'a2', rank: 'A', suit: 'hearts' }, { id: 'h3', rank: '3', suit: 'hearts' }, { id: 's9', rank: '9', suit: 'spades' }],
    "const bot = s.room.players[1].id; ms.hands[bot] = [{ id: 'b1', rank: '5', suit: 'clubs' }, { id: 'b2', rank: '6', suit: 'spades' }, { id: 'b3', rank: '8', suit: 'diamonds' }]; ms.deck = ms.deck.filter(c => c.suit !== 'hearts' && !['A', 'Q', 'J'].includes(c.rank));");
  await page.locator('.hand-fit .playing-card.playable', { hasText: 'A' }).first().click({ force: true }); await page.waitForTimeout(250);
  check((await page.getByRole('button', { name: /^Zagraj \d/ }).count()) > 0 && (await page.getByText('Jaki kolor?').count()) === 0, 'pierwszy as nie wymusza koloru, można dołożyć drugiego');
  await page.locator('.hand-fit .playing-card.playable', { hasText: 'A' }).first().click({ force: true }); await page.waitForTimeout(150);
  await page.getByRole('button', { name: /^Zagraj 2/ }).click(); await page.waitForTimeout(300);
  check((await page.getByText('Jaki kolor?').count()) === 1, 'po dwóch asach jedno pytanie o kolor');
  await page.getByRole('button', { name: /Kier/ }).click(); await page.waitForTimeout(300);
  const dem = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).room.makao.demandedSuit, KEY);
  check(dem === 'hearts', 'żądanie kier ustawione');
  // rywal tylko dobiera — żądanie zostaje
  for (let i = 0; i < 30; i++) { const t = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).room.makao.currentTurnIdx, KEY); if (t === 0) break; await page.waitForTimeout(300); }
  const after = await page.evaluate(k => { const m = JSON.parse(localStorage.getItem(k)).room.makao; return { d: m.demandedSuit, top: m.discardPile[m.discardPile.length - 1] }; }, KEY);
  if (after.top.rank === 'A') check(after.d === 'hearts' && (await page.locator('.hand-fit .playing-card.playable', { hasText: '3' }).count()) > 0, 'rywal dobrał — 3♥ nadal pasuje do żądanego kiera');
  else console.log('  · rywal zagrał kartę (żądanie spełnione), pomijam sprawdzenie dobierania');
  await page.getByRole('button', { name: 'Podpowiedź: najlepszy zestaw kart' }).click().catch(() => {}); await page.waitForTimeout(250);
  check((await page.getByRole('status').innerText().catch(() => '')).length > 0, 'podpowiedź pokazuje komunikat');
  await page.getByRole('button', { name: /^Stos, \d+ kart/ }).click(); await page.waitForTimeout(250);
  check((await page.locator('.pile-count').count()) >= 10, 'podgląd stosu z licznikiem figur');
  await page.getByRole('dialog', { name: 'Wyrzucone karty' }).getByRole('button', { name: 'Zamknij' }).click();

  console.log('Po jednej karcie');
  await fresh({ multiPlay: false });
  await page.getByText('Graj z botem').click(); await page.waitForTimeout(1400);
  await setHand([{ id: 'a1', rank: 'A', suit: 'clubs' }, { id: 'a2', rank: 'A', suit: 'hearts' }, { id: 'h3', rank: '3', suit: 'hearts' }]);
  await page.locator('.hand-fit .playing-card.playable', { hasText: 'A' }).first().click({ force: true }); await page.waitForTimeout(250);
  check((await page.getByText('Jaki kolor?').count()) === 1, 'bez ciągów: as od razu pyta o kolor');
  check(/Po jednej karcie/.test(await page.locator('.rule-chips').innerText().catch(() => '')), 'plakietka „Po jednej karcie” na stole');

  console.log('MAKAO');
  await fresh();
  await page.getByText('Graj z botem').click(); await page.waitForTimeout(1400);
  await setHand([{ id: 'c8', rank: '8', suit: 'clubs' }, { id: 'h5', rank: '5', suit: 'hearts' }]);
  check((await page.getByRole('button', { name: /MAKAO!/ }).count()) === 1, 'przy 2 kartach (jedna zagrywalna) jest przycisk MAKAO');
  await setHand([{ id: 'c8', rank: '8', suit: 'clubs' }, { id: 'h5', rank: '5', suit: 'hearts' }, { id: 'd9', rank: '9', suit: 'diamonds' }]);
  check((await page.getByRole('button', { name: /MAKAO!/ }).count()) === 0, 'przy 3 kartach bez ciągu nie ma MAKAO');

  console.log('Profil, motyw, kopia');
  await fresh();
  await page.getByRole('button', { name: 'Profil gracza' }).click(); await page.waitForTimeout(250);
  await page.getByLabel('Motto').fill('Test motto');
  for (const tab of ['Styl', 'Statystyki', 'Ustawienia']) { await page.getByRole('tab', { name: tab }).click(); await page.waitForTimeout(100); }
  check((await page.getByText('Poker (turnieje)').count()) === 0, 'zakładka Ustawienia nie pokazuje statystyk');
  await page.getByRole('tab', { name: 'Statystyki' }).click();
  check((await page.getByText('💰 Poker (turnieje)').count()) === 1, 'statystyki mają Pokera');
  await page.getByRole('tab', { name: 'Styl' }).click();
  await page.getByRole('radio', { name: /Jasny salon/ }).click(); await page.getByRole('button', { name: /Kratka/ }).click();
  check(await page.evaluate(() => !document.documentElement.classList.contains('theme-night') && document.documentElement.getAttribute('data-back') === 'plaid'), 'jasny motyw i koszulka „Kratka” działają');
  await page.getByRole('radio', { name: /Nocny stół/ }).click();
  await page.getByRole('tab', { name: 'Ustawienia' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Eksportuj do pliku' }).click()]);
  check(/asy-wasy-kopia-\d{4}-\d{2}-\d{2}\.json/.test(dl.suggestedFilename()), 'eksport kopii zapasowej');
  await page.reload(); await page.waitForSelector('#root header');
  check(await page.evaluate(() => localStorage.getItem('paw_deck_motto') === 'Test motto' && document.documentElement.classList.contains('theme-night')), 'motto i motyw zapamiętane po odświeżeniu');

  console.log('Zasady każdej gry');
  for (const g of ['Makao', 'Kocia Ekipa vs Psy', 'Remik Klubowy', "Poker Texas Hold'em"]) {
    await page.getByRole('button', { name: g, exact: true }).click(); await page.waitForTimeout(250);
    const slide = page.locator('.game-slide.is-active .rules-chip');
    await slide.click(); await page.waitForTimeout(250);
    check((await page.locator('.sheet-panel').count()) === 1, `okno zasad: ${g}`);
    await page.locator('.sheet-panel').getByRole('button', { name: 'Zamknij' }).first().click(); await page.waitForTimeout(150);
  }
  console.log('  overflow-x:', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  console.log(errs.length ? errs.slice(0, 8).join('\n') : 'no errors');
  console.log(ok && !errs.length ? 'ALL OK' : 'PROBLEMS FOUND');
  await b.close(); srv.close();
})().catch(e => { console.error('FEATURES FAILED', e.message.slice(0, 600)); process.exit(1); });
