// Remik w przeglądarce: otwarcie sumą układów, cofanie, dokładanie, podmiana jokera, wybór przy dwóch możliwościach,
// podpowiedź, koniec rundy z punktami i ustawienia. Karty są podstawione, żeby każdy krok był pewny.
const { serve, setup, chromium, S, APP } = require('./harness');
(async () => {
  const srv = await serve(APP, 8308); const b = await chromium.launch(); let ok = true;
  const ctx = await b.newContext({ viewport: { width: 360, height: 698 }, serviceWorkers: 'block' });
  await setup(ctx, APP + '/index.html');
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource|vibrate|BABEL\] Note/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 200)); });
  const check = (c, l) => { console.log(`  ${c ? '✓' : '✗'} ${l}`); if (!c) ok = false; };
  const KEY = 'paw_deck_active_session_v1';
  const state = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).room, KEY);
  const shot = n => page.screenshot({ path: `${S}/rm-${n}.png` });
  const card = t => (t === '*' ? { rank: 'JOKER', suit: 'joker' } : { rank: t.slice(0, -1), suit: { h: 'hearts', d: 'diamonds', s: 'spades', c: 'clubs' }[t.slice(-1)] });
  // Ustawia stół: moja ręka, układy na stole, czy jestem otwarty i czy mam już dobraną kartę.
  const put = async ({ hand, melds = [], opened = true, drawn = true, rival = '2s 9d Kc' }) => {
    const mk = (txt, p) => txt.split(' ').filter(Boolean).map((t, i) => ({ id: `${p}${i}`, ...card(t) }));
    const cfg = { hand: mk(hand, 'h'), rival: mk(rival, 'r'), melds, opened, drawn };
    await page.evaluate(([k, c]) => {
      const s = JSON.parse(localStorage.getItem(k)), rs = s.room.rummy, me = s.room.players[0].id, bot = s.room.players[1].id;
      Object.assign(rs, { hands: { [me]: c.hand, [bot]: c.rival }, melds: c.melds.map(m => ({ ownerId: bot, ownerName: 'Bot Azor', ...m })), opened: { [me]: c.opened, [bot]: true }, currentTurnIdx: 0, hasDrawn: c.drawn, tookId: null, mustUse: [], openedNow: false, undo: c.drawn ? { hand: c.hand, melds: c.melds.map(m => ({ ownerId: bot, ownerName: 'Bot Azor', ...m })), opened: c.opened, moves: 0 } : null });
      s.savedAt = Date.now(); localStorage.setItem(k, JSON.stringify(s)); location.reload();
    }, [KEY, cfg]);
    await page.locator('.rummy-table').waitFor({ timeout: 60000 }); await page.waitForTimeout(350);
  };
  const tap = async names => { for (const n of names) { const c = card(n); const sym = { hearts: '♥', diamonds: '♦', spades: '♠', clubs: '♣' }[c.suit]; await page.locator('.rummy-hand .playing-card:not(.selected)', { hasText: n === '*' ? 'JOKER' : new RegExp(`^\\s*${c.rank}\\s*${sym}`) }).first().click({ position: { x: 14, y: 14 }, force: true }); } await page.waitForTimeout(120); };
  const btn = re => page.locator('.rummy-actions').getByRole('button', { name: re });
  const run = (id, suit, lo, list) => ({ id, type: 'run', suit, lo, points: 0, clean: !list.includes('*'), cards: list.map((t, i) => ({ id: `${id}${i}`, ...card(t), ...(t === '*' ? { as: { rank: ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'][lo + i], suit } } : {}) })) });
  const group = (id, rank, list) => ({ id, type: 'group', rank, points: 0, clean: !list.includes('*'), cards: list.map((t, i) => ({ id: `${id}${i}`, ...card(t), ...(t === '*' ? { as: { rank, suit: 'diamonds' } } : {}) })) });

  // Zapis z wersji 6.7.0 z nietkniętym zestawem Szybki: gra przechodzi na nowy domyślny Klasyczny 51.
  await page.goto('http://localhost:8308/'); await page.waitForSelector('#root header', { timeout: 60000 });
  await page.evaluate(() => { localStorage.setItem('asy_wasy_rummy_v1', JSON.stringify({ opening: 30, cleanRun: false, handSize: 10, mode: 'round', limit: 200, turnTime: 60 })); });
  await page.reload(); await page.waitForSelector('#root header', { timeout: 60000 });
  console.log('Domyślne zasady');
  await page.getByRole('button', { name: 'Remik Klubowy', exact: true }).click(); await page.getByText('Graj z botem').click(); await page.waitForTimeout(1600);
  let d = await state(); check(d.rummy.hands[d.players[0].id].length === 13 && d.rummySettings.opening === 51 && d.rummySettings.cleanRun, 'Klasyczny 51 jest domyślny, także po wersji 6.7.0');
  await shot('classic');
  await put({ hand: 'Kh Kd Ks Qh Qd Qs 2d 4c 7c 9h', opened: false });
  check(/brak czystego sekwensu/.test(await page.locator('.rummy-open').innerText()) && (await btn(/Otwórz się/).count()) === 0, '60 pkt bez czystego sekwensu nie otwiera, a licznik mówi dlaczego'); await shot('noclean');
  await put({ hand: 'Kh Kd Ks 6h 7h 8h 2d 4c 7c 9s', opened: false });
  check(/51 z 51/.test(await page.locator('.rummy-open').innerText()) && (await btn(/Otwórz się · 51 pkt/).count()) === 1, 'trójka króli i czysty sekwens 6-7-8 otwierają za 51');
  // Dalsze kroki na zestawie Szybki, wybranym przyciskiem w zasadach.
  await page.evaluate(() => sessionStorage.setItem('__wipe', '1')); await page.reload(); await page.waitForSelector('#root header', { timeout: 60000 });
  await page.getByRole('button', { name: 'Remik Klubowy', exact: true }).click(); await page.waitForTimeout(200); await page.locator('.game-slide.is-active .rules-chip').click(); await page.waitForTimeout(250);
  await page.getByRole('button', { name: /^Szybki/ }).click(); await page.waitForTimeout(150); await page.reload(); await page.waitForSelector('#root header', { timeout: 60000 });
  await page.getByRole('button', { name: 'Remik Klubowy', exact: true }).click(); await page.getByText('Graj z botem').click(); await page.waitForTimeout(1600);
  await shot('start');

  console.log('Otwarcie sumą i cofanie');
  await put({ hand: '5h 6h 7h 4s 4d 4c Ks 9c 2d Jh Qd', opened: false });
  await shot('open');
  check(/30 z 30/.test(await page.locator('.rummy-open').innerText()), 'widać punkty gotowych układów (30 z 30)');
  await tap(['5h', '6h', '7h']);
  check(/18 z 30/.test(await page.locator('.rummy-actions').innerText()) && (await btn(/Wyłóż/).count()) === 0, 'sam sekwens za 18 pkt nie wystarcza — jest wyjaśnienie');
  await tap(['4s', '4d', '4c']); await btn(/Wyłóż · 30 pkt/).click(); await page.waitForTimeout(200);
  let r = await state(); const me = r.players[0].id;
  check(r.rummy.melds.length === 2 && r.rummy.opened[me] && r.rummy.hands[me].length === 5, 'dwa układy naraz otwierają grę');
  await page.getByRole('button', { name: /^Cofnij/ }).click(); await page.waitForTimeout(200); r = await state();
  check(r.rummy.melds.length === 0 && !r.rummy.opened[me] && r.rummy.hands[me].length === 11, 'cofnięcie przywraca rękę i zamyka otwarcie');
  await btn(/Otwórz się · 30 pkt/).click(); await page.waitForTimeout(200);
  check((await page.locator('.rummy-meld').count()) === 2, 'jedno dotknięcie wykłada wszystko, co gotowe');

  console.log('Dokładanie do cudzego układu');
  await put({ hand: '4h 8h 9h Ks 2d', melds: [run('m1', 'hearts', 5, ['5h', '6h', '7h']), group('m2', 'Q', ['Qh', 'Qs', 'Qc'])] });
  await tap(['8h', '9h']);
  check((await page.locator('.rummy-meld.fits').count()) === 1, 'świeci tylko układ, do którego karty pasują');
  await shot('layoff'); await page.locator('.rummy-meld.fits').click(); await page.waitForTimeout(200); r = await state();
  check(r.rummy.melds[0].cards.map(c => c.rank).join('') === '56789' && r.rummy.hands[me].length === 3, 'dwie karty dołożone naraz: 5-6-7-8-9');
  await tap(['Ks']); check((await page.locator('.rummy-meld.fits').count()) === 0 && (await btn(/Odrzuć K♠/).count()) === 1, 'niepasująca karta: tylko odrzucenie');

  console.log('Podmiana jokera');
  await put({ hand: '6s Ks Kh 2d', melds: [run('m1', 'spades', 5, ['5s', '*', '7s'])] });
  await tap(['6s']); await shot('swap'); check(/żeby wziąć jokera/.test(await page.locator('.rummy-actions').innerText()), 'napis mówi, że dotknięcie układu odda jokera'); await page.locator('.rummy-meld.fits').click(); await page.waitForTimeout(250); r = await state();
  check(r.rummy.hands[me].some(c => c.rank === 'JOKER' && !c.as) && r.rummy.melds[0].cards.every(c => c.rank !== 'JOKER'), 'szóstka pik zastąpiła jokera, joker jest w ręce');
  check((await page.locator('.playing-card.must-use').count()) === 1, 'joker do wyłożenia jest podświetlony');
  await shot('must'); await tap(['2d']); await btn(/Odrzuć/).click(); await page.waitForTimeout(200);
  check((await state()).rummy.hasDrawn && /jokera trzeba wyłożyć/.test(await page.getByRole('status').innerText()), 'bez wyłożenia jokera nie da się skończyć tury');
  await page.getByRole('button', { name: 'Odznacz karty' }).click(); await tap(['*', 'Ks', 'Kh']); await btn(/Wyłóż · 30 pkt/).click(); await page.waitForTimeout(200); r = await state();
  check(r.rummy.melds.length === 2 && r.rummy.mustUse.length === 0, 'joker wrócił na stół z dwoma królami (liczy się za 10, nie 25)');

  console.log('Dwie możliwości: dołóż albo weź jokera');
  await put({ hand: '7d 3c 3s 9h', melds: [group('m1', '7', ['7h', '7s', '*'])] });
  await tap(['7d']); await page.locator('.rummy-meld.fits').click(); await page.waitForTimeout(150);
  check((await btn(/Podmień jokera/).count()) === 1 && (await btn(/Dołóż do układu/).count()) === 1, 'gra pyta, co zrobić');
  await btn(/Podmień jokera/).click(); await page.waitForTimeout(200); await tap(['*', '3c', '3s']); await btn(/Wyłóż/).click(); await page.waitForTimeout(200);
  await tap(['9h']); await btn(/Odrzuć 9♥/).click(); await page.waitForTimeout(500);
  const modal = await page.locator('.bento-card h2').first().locator('xpath=ancestor::div[contains(@class,"bento-card")]').innerText();
  check(/Wygrywasz/.test(modal) && /22 pkt w ręce|21 pkt w ręce/.test(modal), `koniec rundy pokazuje punkty rywala (${(modal.match(/\d+ pkt w ręce/) || [''])[0]})`);
  await shot('end');
  await page.getByRole('button', { name: /Rewanż|Następna runda/ }).click(); await page.waitForTimeout(500);
  check((await state()).rummy.currentTurnIdx === 1 || (await state()).rummy.turnNo > 1, 'następną rundę zaczyna kolejny gracz');

  console.log('Podpowiedź');
  await put({ hand: '4h Ks 2d 9c', melds: [run('m1', 'hearts', 5, ['5h', '6h', '7h'])] });
  await page.getByRole('button', { name: 'Podpowiedź' }).click(); await page.waitForTimeout(200);
  check(/Dołóż 4♥ do układu 5♥ 6♥ 7♥/.test(await page.getByRole('status').innerText()) && (await page.locator('.rummy-meld.fits').count()) === 1, 'podpowiedź zaznacza kartę i układ');
  await shot('hint');

  console.log('Pełny stół: 6 graczy, 10 układów, 14 kart');
  await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)), r = s.room, rs = r.rummy; let n = 0; const c = (rank, suit) => ({ id: 'q' + n++, rank, suit });
    while (r.players.length < 6) { const id = 'bx' + r.players.length; r.players.push({ ...r.players[1], id, name: 'Bot Długa Nazwa ' + r.players.length }); rs.hands[id] = Array.from({ length: 12 }, () => c('9', 'clubs')); rs.opened[id] = true; }
    const own = i => ({ ownerId: r.players[i % 6].id, ownerName: r.players[i % 6].name });
    rs.melds = [{ id: 'a', type: 'run', suit: 'hearts', lo: 1, points: 0, clean: true, ...own(1), cards: ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].map(x => c(x, 'hearts')) },
      ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => ({ id: 'g' + i, type: 'group', rank: String(i), points: 0, clean: true, ...own(i), cards: ['hearts', 'clubs', 'diamonds'].map(u => c(String(i), u)) }))];
    const me = r.players[0].id; rs.hands[me] = '10 A 2 3 4 5 6 7 8 9 J Q K A'.split(' ').map((x, i) => c(x, i % 2 ? 'diamonds' : 'spades')); rs.opened[me] = true; rs.hasDrawn = true; rs.currentTurnIdx = 0; rs.undo = null; rs.tookId = null; rs.mustUse = [];
    s.savedAt = Date.now(); localStorage.setItem(k, JSON.stringify(s)); location.reload(); }, KEY);
  await page.locator('.rummy-table').waitFor({ timeout: 60000 }); await page.waitForTimeout(400);
  await tap(['10s']); await page.waitForTimeout(200); await shot('full');
  const full = await page.evaluate(() => {
    const box = e => e.getBoundingClientRect(), cards = [...document.querySelectorAll('.rummy-hand .playing-card')].map(box), m = box(document.querySelector('.rummy-melds')), f = document.querySelector('.rummy-meld.fits');
    const clash = [...document.querySelectorAll('.seat')].filter(s => { const a = s.querySelector('.seat-count'), b = s.querySelector('.seat-status'); return a && b && b.textContent && box(a).right > box(b).left + 1; }).length;
    return { bottom: Math.round(Math.max(...cards.map(c => c.bottom))), clash, seen: Boolean(f) && box(f).top >= m.top - 1 && box(f).bottom <= m.bottom + 1, wide: document.documentElement.scrollWidth };
  });
  check(full.bottom <= 698 && full.wide <= 360, `wszystko mieści się na ekranie (${full.bottom}/698)`);
  check(full.clash === 0, 'napisy przy graczach nie nachodzą na liczbę kart');
  check(full.seen, 'stół sam przewija się do układu, do którego pasuje karta');

  console.log('Na jednym telefonie');
  await page.evaluate(() => sessionStorage.setItem('__wipe', '1')); await page.reload(); await page.waitForSelector('#root header', { timeout: 60000 });
  await page.getByRole('button', { name: 'Remik Klubowy', exact: true }).click(); await page.waitForTimeout(200); await page.getByText('Jeden telefon').first().click(); await page.waitForTimeout(1500);
  const seenHands = [];
  for (let i = 0; i < 4; i++) {
    const cover = page.getByRole('button', { name: /Odsłoń moje karty/ }); if (await cover.count()) { await cover.click(); await page.waitForTimeout(300); }
    seenHands.push(await page.locator('.rummy-hand').innerText());
    await page.getByRole('button', { name: 'Dobierz z talii' }).click({ timeout: 6000 }); await page.waitForTimeout(200);
    await page.locator('.rummy-hand .playing-card').last().click({ position: { x: 14, y: 14 }, force: true }); await page.getByRole('button', { name: /^Odrzuć/ }).click(); await page.waitForTimeout(500);
  }
  r = await state(); check(r.rummy.turnNo === 5 && seenHands[0] !== seenHands[1], 'cztery tury na zmianę, każdy widzi swoje karty');

  console.log('Ustawienia');
  await page.evaluate(() => sessionStorage.setItem('__wipe', '1')); await page.reload(); await page.waitForSelector('#root header', { timeout: 60000 });
  await page.getByRole('button', { name: 'Remik Klubowy', exact: true }).click(); await page.waitForTimeout(200);
  await page.locator('.game-slide.is-active .rules-chip').click(); await page.waitForTimeout(250);
  await page.getByRole('button', { name: /Klasyczny 51/ }).click(); await page.getByRole('button', { name: 'Do 100 pkt' }).click(); await page.waitForTimeout(150);
  await page.locator('.sheet-panel').evaluate(e => { e.scrollTop = 560; }); await shot('rules');
  await page.locator('.sheet-panel').getByRole('button', { name: 'Gotowe' }).click(); await page.getByText('Graj z botem').click(); await page.waitForTimeout(1600);
  r = await state();
  check(r.rummy.hands[me].length === 13 && r.rummySettings.opening === 51 && r.rummySettings.cleanRun && r.rummySettings.mode === 'points', 'Klasyczny 51: 13 kart, 51 pkt, czysty sekwens, mecz do 100');
  const fit = await page.evaluate(() => Math.round(Math.max(...[...document.querySelectorAll('.rummy-hand .playing-card')].map(e => e.getBoundingClientRect().bottom))));
  check(fit <= 698, `13 kart mieści się na ekranie telefonu (${fit}/698)`); await shot('13');
  console.log(errs.length ? errs.slice(0, 6).join('\n') : 'no errors'); console.log(ok && !errs.length ? 'ALL OK' : 'PROBLEMS FOUND');
  await b.close(); srv.close(); process.exit(ok && !errs.length ? 0 : 1);
})().catch(e => { console.error('RUMMY FAILED', e.message.slice(0, 500)); process.exit(1); });
