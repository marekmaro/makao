// Testy Remika: układy, punkty, otwarcie, dokładanie, podmiana jokera, cofanie, koniec rundy, bot i podpowiedź.
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = html.indexOf("    const SUITS = ['hearts'"), b = html.indexOf('    // 4. UI COMPONENTS');
const names = ['rummyArrange', 'rummyExtend', 'rummyJokerSlot', 'rummySplit', 'rummyPlan', 'rummyOpening', 'initRummyState', 'applyRummyMove', 'applyRummyDraw', 'applyRummyMeld', 'applyRummyLayoff', 'applyRummySwap',
  'applyRummyUndo', 'applyRummyDiscard', 'applyRummyTimeout', 'chooseRummyBotMove', 'rummyHint', 'rummyHandPoints', 'rummySortByMelds', 'rummyNames', 'RUMMY_PRESETS', 'RUMMY_STYLE', 'DEFAULT_RUMMY_SETTINGS', 'loadRummySettings', 'rummySettingsOf'];
const E = new Function('localStorage', html.slice(a, b) + `\nreturn { ${names.join(', ')} };`)({ getItem: () => null, setItem() {} });
let groups = 0, uid = 0; const t = (name, fn) => { fn(); groups++; console.log('ok  ' + name); };
const C = txt => txt.split(' ').filter(Boolean).map(x => (x === '*' ? { id: 'j' + uid++, rank: 'JOKER', suit: 'joker' } : { id: x + uid++, rank: x.slice(0, -1), suit: { h: 'hearts', d: 'diamonds', s: 'spades', c: 'clubs' }[x.slice(-1)] }));
const M = txt => ({ id: 'm' + uid++, ownerId: 'p1', ownerName: 'P1', ...E.rummyArrange(C(txt)) });
const P = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, isBot: true, score: 0 }));
const QUICK = E.RUMMY_PRESETS.find(p => p.id === 'quick').patch, CLASSIC = E.RUMMY_PRESETS.find(p => p.id === 'classic').patch;
const table = (hand, melds = [], o = {}) => {
  const h = Array.isArray(hand) ? hand : C(hand);
  return { status: 'playing', gameType: 'rummy', players: P(2), rummySettings: { ...QUICK, ...(o.settings || {}) }, rummy: {
    deck: C('2c 3c 4c'), discardPile: C('9s'), hands: { p0: h, p1: C(o.rival || 'Kd 5s') }, melds, opened: { p0: o.opened !== false, p1: true }, currentTurnIdx: 0, hasDrawn: o.drawn !== false,
    tookId: null, mustUse: [], openedNow: false, reshuffles: 0, turnNo: 1, undo: { hand: h, melds, opened: o.opened !== false, moves: 0 }, lastEvent: '' } };
};
const ids = (room, txt) => { const left = room.rummy.hands.p0.slice(); return txt.split(' ').map(x => { const i = left.findIndex(c => (x === '*' ? c.rank === 'JOKER' : c.rank === x.slice(0, -1) && c.suit[0] === x.slice(-1))); assert(i !== -1, 'no card ' + x); return left.splice(i, 1)[0].id; }); };
const show = m => m && E.rummyNames(m.cards);

t('melds: groups, runs, jokers and what is not a meld', () => {
  assert.strictEqual(E.rummyArrange(C('7h 7s 7c')).type, 'group');
  assert.strictEqual(E.rummyArrange(C('7h 7h 7c')), null, 'same card twice is not a group');
  assert.strictEqual(E.rummyArrange(C('7h 6h 5h')).lo, 5, 'order of selection does not matter');
  assert.strictEqual(E.rummyArrange(C('5h 6s 7h')), null);
  assert.strictEqual(E.rummyArrange(C('Kh Ah 2h')), null, 'no wrap-around');
  assert.strictEqual(show(E.rummyArrange(C('5h * 7h'))), '5♥ ★6♥ 7♥', 'joker fills the gap');
  assert.strictEqual(show(E.rummyArrange(C('Qh Kh *'))), 'Q♥ K♥ ★A♥', 'spare joker goes on top');
  assert.strictEqual(show(E.rummyArrange(C('Kh Ah *'))), '★Q♥ K♥ A♥', 'or at the bottom when the top is full');
  assert.strictEqual(E.rummyArrange(C('5h * *')), null, 'jokers must be fewer than natural cards');
  assert.strictEqual(E.rummyArrange(C('5h 6h * * 9h')).cards.length, 5);
});

t('settings: classic 51 is the default, an untouched old default moves to it, own rules stay', () => {
  const rules = x => [x.opening, x.cleanRun, x.handSize];
  assert.deepStrictEqual(rules(E.DEFAULT_RUMMY_SETTINGS), [51, true, 13]); assert.deepStrictEqual(rules(E.loadRummySettings(null)), [51, true, 13]); assert.deepStrictEqual(rules(E.loadRummySettings('{zepsute')), [51, true, 13]);
  const old = E.loadRummySettings(JSON.stringify({ opening: 30, cleanRun: false, handSize: 10, mode: 'points', limit: 100, turnTime: 45 }));
  assert.deepStrictEqual(rules(old), [51, true, 13]); assert.deepStrictEqual([old.mode, old.limit, old.turnTime], ['points', 100, 45], 'other choices are kept');
  assert.deepStrictEqual(rules(E.loadRummySettings(JSON.stringify({ opening: 30, cleanRun: false, handSize: 13 }))), [30, false, 13], 'own rules are kept');
  assert.deepStrictEqual(rules(E.loadRummySettings(JSON.stringify({ ...old, ...QUICK }))), [30, false, 10], 'choosing Szybki from now on is remembered');
  assert.deepStrictEqual(rules(E.rummySettingsOf({})), [30, false, 10], 'a table saved before 6.7 is finished under its old rules');
});

t('points: joker counts as the card it replaces, ace is 11 or 1', () => {
  assert.strictEqual(E.rummyArrange(C('5h * 7h')).points, 18);
  assert.strictEqual(E.rummyArrange(C('Ah 2h 3h')).points, 6);
  assert.strictEqual(E.rummyArrange(C('Qh Kh Ah')).points, 31);
  assert.strictEqual(E.rummyArrange(C('Ah Ad As')).points, 33);
  assert.strictEqual(E.rummyArrange(C('Kh Kd *')).points, 30);
  assert.strictEqual(E.rummyHandPoints(C('* Ah Kd 7c')), 25 + 11 + 10 + 7);
});

t('laying off: both ends, several cards at once, jokers, full melds', () => {
  assert.strictEqual(show(E.rummyExtend(M('5h 6h 7h'), C('4h'))), '4♥ 5♥ 6♥ 7♥');
  assert.strictEqual(show(E.rummyExtend(M('5h 6h 7h'), C('9h 8h'))), '5♥ 6♥ 7♥ 8♥ 9♥');
  assert.strictEqual(show(E.rummyExtend(M('5h 6h 7h'), C('4h 8h'))), '4♥ 5♥ 6♥ 7♥ 8♥');
  assert.strictEqual(show(E.rummyExtend(M('5h 6h 7h'), C('9h *'))), '5♥ 6♥ 7♥ ★8♥ 9♥', 'joker bridges the gap');
  assert.strictEqual(E.rummyExtend(M('5h 6h 7h'), C('9h')), null, 'gap');
  assert.strictEqual(E.rummyExtend(M('5h 6h 7h'), C('6h')), null, 'already there');
  assert.strictEqual(E.rummyExtend(M('5h 6h 7h'), C('8s')), null, 'other suit');
  assert.strictEqual(show(E.rummyExtend(M('2h 3h 4h'), C('Ah'))), 'A♥ 2♥ 3♥ 4♥', 'ace before the two');
  assert.strictEqual(show(E.rummyExtend(M('Jh Qh Kh'), C('Ah'))), 'J♥ Q♥ K♥ A♥', 'ace after the king');
  assert.strictEqual(E.rummyExtend(M('Qh Kh Ah'), C('2h')), null);
  assert.strictEqual(E.rummyExtend(M('7h 7s 7c'), C('7d')).cards.length, 4);
  assert.strictEqual(E.rummyExtend(M('7h 7s 7c'), C('7h')), null, 'suit already in the group');
  assert.strictEqual(E.rummyExtend(M('7h 7s 7c 7d'), C('*')), null, 'a group has at most four cards');
  assert.strictEqual(E.rummyExtend({ id: 'old', cards: C('5h 6h 7h') }, C('8h')), null, 'melds saved by an older version stay closed, no crash');
});

t('joker swap: only the exact card in a run, a missing suit in a group', () => {
  assert.strictEqual(E.rummyJokerSlot(M('5h * 7h'), C('6h')[0]), 1);
  assert.strictEqual(E.rummyJokerSlot(M('5h * 7h'), C('6s')[0]), -1);
  assert.strictEqual(E.rummyJokerSlot(M('5h * 7h'), C('8h')[0]), -1);
  assert.strictEqual(E.rummyJokerSlot(M('Kh Kd *'), C('Kc')[0]), 2);
  assert.strictEqual(E.rummyJokerSlot(M('Kh Kd *'), C('Kd')[0]), -1);
  assert.strictEqual(E.rummyJokerSlot(M('5h 6h 7h'), C('6h')[0]), -1);
});

t('opening: sum of several melds, clear messages, clean run in classic 51', () => {
  let room = table('5h 6h 7h 4s 4d 4c Ks', [], { opened: false });
  assert(/30 pkt.*18/.test(E.applyRummyMeld(room, 'p0', ids(room, '5h 6h 7h')).error));
  const done = E.applyRummyMeld(room, 'p0', ids(room, '5h 4s 6h 4d 7h 4c'));
  assert.strictEqual(done.room.rummy.melds.length, 2); assert.strictEqual(done.room.rummy.opened.p0, true);
  assert(E.applyRummyMeld(room, 'p0', ids(room, '5h 6h 4s')).error, 'not a full set of melds');
  const classic = { settings: CLASSIC, opened: false };
  room = table('Kh Kd Ks Qh Qd Qs 2c', [], classic); assert(/bez jokera/.test(E.applyRummyMeld(room, 'p0', ids(room, 'Kh Kd Ks Qh Qd Qs')).error));
  room = table('Kh Kd Ks 6h 7h 8h 2c', [], classic); assert(E.applyRummyMeld(room, 'p0', ids(room, 'Kh Kd Ks 6h 7h 8h')).room, '30 + 21 with a clean run opens');
  assert(E.applyRummyLayoff(table('8h Ks', [M('5h 6h 7h')], { opened: false }), 'p0', 'x', ['y']).error, 'no laying off before opening');
});

t('swap: the joker must return to the table in the same turn, undo gives everything back', () => {
  const m = M('5s * 7s'); let room = table('6s Ks Kh 2d', [m]);
  const before = JSON.stringify(room.rummy.hands.p0);
  let r = E.applyRummySwap(room, 'p0', m.id, ids(room, '6s')[0]).room;
  assert.strictEqual(show(r.rummy.melds[0]), '5♠ 6♠ 7♠'); assert.strictEqual(r.rummy.mustUse.length, 1);
  assert(r.rummy.hands.p0.every(c => !c.as), 'a joker in hand is a plain joker again');
  assert(/jokera trzeba/.test(E.applyRummyDiscard(r, 'p0', ids(r, '2d')[0]).error));
  const laid = E.applyRummyMeld(r, 'p0', ids(r, '* Ks Kh')).room; assert.strictEqual(laid.rummy.mustUse.length, 0);
  assert(E.applyRummyDiscard(laid, 'p0', ids(laid, '2d')[0]).room, 'now the turn can end');
  const back = E.applyRummyUndo(laid, 'p0').room; assert.strictEqual(JSON.stringify(back.rummy.hands.p0), before); assert.strictEqual(show(back.rummy.melds[0]), '5♠ ★6♠ 7♠');
  assert(E.applyRummyUndo(back, 'p0').error, 'nothing more to undo');
  const full = { id: 'f', ownerId: 'p1', ownerName: 'P1', ...E.rummyArrange(C('7h 7s 7c *')) }; room = table('7d 2c 9h', [full]);
  assert(/gdzie wyłożyć/.test(E.applyRummySwap(room, 'p0', 'f', ids(room, '7d')[0]).error), 'no swap when the joker would have nowhere to go');
});

t('turn rules: a card taken from the pile cannot be thrown back at once', () => {
  let room = table('5h 6h Ks', [], { drawn: false }); room = E.applyRummyDraw(room, 'p0', true).room;
  const took = room.rummy.tookId; assert(/od razu odrzucić/.test(E.applyRummyDiscard(room, 'p0', took).error));
  assert(E.applyRummyDraw(room, 'p0').error, 'one draw per turn');
  const next = E.applyRummyDiscard(room, 'p0', ids(room, 'Ks')[0]).room; assert.strictEqual(next.rummy.currentTurnIdx, 1); assert.strictEqual(next.rummy.turnNo, 2);
  assert(E.applyRummyDiscard(next, 'p0', ids(next, '5h')[0]).error, 'not my turn any more');
});

t('end of the round: points in hand, rummy from the hand doubles, points match', () => {
  let room = table('8h', [M('5h 6h 7h')], { rival: '* Ah Kd' });
  let end = E.applyRummyLayoff(room, 'p0', room.rummy.melds[0].id, ids(room, '8h')).room;
  assert.strictEqual(end.status, 'finished'); assert.deepStrictEqual(end.winnerInfo.handPoints, { p0: 0, p1: 46 }); assert.strictEqual(end.winnerInfo.fromHand, false);
  room = table('Kh Kd Ks 5c', [], { opened: false, rival: '9h' }); let r = E.applyRummyMeld(room, 'p0', ids(room, 'Kh Kd Ks')).room; end = E.applyRummyDiscard(r, 'p0', ids(r, '5c')[0]).room;
  assert.strictEqual(end.winnerInfo.fromHand, true); assert.strictEqual(end.winnerInfo.handPoints.p1, 18, 'doubled');
  room = table('Kh Kd Ks 8h', [M('5h 6h 7h')], { opened: false, rival: '9h' }); r = E.applyRummyMeld(room, 'p0', ids(room, 'Kh Kd Ks')).room; end = E.applyRummyLayoff(r, 'p0', r.rummy.melds[0].id, ids(r, '8h')).room;
  assert.strictEqual(end.status, 'finished'); assert.strictEqual(end.winnerInfo.fromHand, false, 'laying off on the table is not a rummy from the hand'); assert.strictEqual(end.winnerInfo.handPoints.p1, 9);
  room = table('8h', [M('5h 6h 7h')], { rival: 'Kd Ks', settings: { mode: 'points', limit: 100 } }); room.players = room.players.map(p => ({ ...p, penalty: p.id === 'p1' ? 70 : 85 }));
  end = E.applyRummyLayoff(room, 'p0', room.rummy.melds[0].id, ids(room, '8h')).room; assert.strictEqual(end.winnerInfo.matchOver, false, '90 < 100, match goes on'); assert.strictEqual(end.players[1].penalty, 90);
  room.players = room.players.map(p => ({ ...p, penalty: p.id === 'p1' ? 95 : 10 })); end = E.applyRummyLayoff(room, 'p0', room.rummy.melds[0].id, ids(room, '8h')).room;
  assert.strictEqual(end.winnerInfo.matchOver, true); assert.strictEqual(end.winnerInfo.winnerId, 'p0');
});

t('planner finds the exact best split (checked against brute force)', () => {
  const deck = []; for (const s of 'hdsc') for (const r of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) deck.push(r + s, r + s);
  const brute = cards => { let best = 0; const go = (left, pts) => { best = Math.max(best, pts); const n = left.length; for (let m = 7; m < 1 << n; m++) { let k = 0; for (let x = m; x; x &= x - 1) k++; if (k < 3 || !(m & 1)) continue; const g = E.rummyArrange(left.filter((_, i) => m & (1 << i))); if (g) go(left.filter((_, i) => !(m & (1 << i))), pts + g.points); } if (n > 3) go(left.slice(1), pts); }; go(cards, 0); return best; };
  assert.strictEqual(E.rummySplit(C('10h Jh Qh Kh 10h * Qh')).melds.length, 2, 'the joker stands for a jack that is needed in the other run');
  for (let i = 0; i < Number(process.env.PLANS || 400); i++) {
    const suits = 'hdsc'.slice(0, 1 + (i % 4)); const pool = deck.filter(c => suits.includes(c.slice(-1))); const pick = []; while (pick.length < 7) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    const hand = C(pick.join(' ') + ' *'.repeat(i % 3)); assert.strictEqual(E.rummyPlan(hand).points, brute(hand), pick.join(' '));
  }
});

t('timeout: draws and discards for an absent player without laying anything', () => {
  const room = table('5h 6h 7h Ks 2d', [M('Qh Kh Ah')], { drawn: false }); const r = E.applyRummyTimeout(room, 'p0').room;
  assert.strictEqual(r.rummy.currentTurnIdx, 1); assert.strictEqual(r.rummy.hands.p0.length, 5); assert.strictEqual(r.rummy.melds.length, 1);
  const m = M('5s * 7s'); const mid = E.applyRummySwap(table('6s Ks Kh 2d', [m]), 'p0', m.id, null).error; assert(mid);
  const own = table('6s Ks Kh 2d', [m]); const sw = E.applyRummySwap(own, 'p0', m.id, ids(own, '6s')[0]).room; const out = E.applyRummyTimeout(sw, 'p0').room;
  assert.strictEqual(out.rummy.currentTurnIdx, 1); assert.strictEqual(show(out.rummy.melds[0]), '5♠ ★6♠ 7♠', 'the unfinished swap is taken back');
});

t('hint explains the move', () => {
  const say = room => E.rummyHint(room, 'p0').text;
  assert(/Dołóż 4♥ do układu 5♥ 6♥ 7♥/.test(say(table('4h Ks 2d 9c', [M('5h 6h 7h')]))));
  assert(/Podmień jokera kartą 6♠/.test(say(table('6s Ks 2d 9c', [M('5s * 7s')]))));
  assert(/Możesz się otworzyć: .*30 pkt/.test(say(table('Kh Kd Ks 2d 9c', [], { opened: false }))));
  assert(/Odrzuć K♠/.test(say(table('4h 5h Ks 8c 9c', [])))); assert(/Dobierz z talii/.test(say(table('2h 7c Kd', [], { drawn: false }))));
});

const sim = (n, settings, games, pick) => {
  const s = { win: 0, max: 0, stock: 0, layoff: 0, swap: 0, fromHand: 0, turns: 0 };
  for (let g = 0; g < games; g++) {
    const pl = P(n); let room = { status: 'playing', players: pl, gameType: 'rummy', rummySettings: settings, rummy: E.initRummyState(pl, settings, g + 1) }, k = 0;
    while (room.status === 'playing') {
      assert(++k < 6000, 'game stalled'); const id = pl[room.rummy.currentTurnIdx].id, mv = pick(room, id), r = E.applyRummyMove(room, id, mv);
      assert(r.room, `illegal move ${JSON.stringify(mv)}: ${r.error}`); if (mv.type === 'discard') { const h = room.rummy.hands[id]; assert(h.find(c => c.id === mv.cardId).rank !== 'JOKER' || h.every(c => c.rank === 'JOKER'), 'a joker was thrown away'); } if (s[mv.type] !== undefined) s[mv.type]++; if (mv.type === 'discard') s.turns++; room = r.room;
      const R = room.rummy, all = [...R.deck, ...R.discardPile, ...Object.values(R.hands).flat(), ...R.melds.flatMap(m => m.cards)];
      assert(all.length === 108 && new Set(all.map(c => c.id)).size === 108, 'cards lost or duplicated after ' + mv.type);
      R.melds.forEach(m => assert(E.rummyArrange(m.cards.map(c => { const x = { ...c }; delete x.as; return x; })), 'broken meld on the table: ' + show(m)));
    }
    s.max = Math.max(s.max, k); if (/Talia/.test(room.winnerInfo.reason)) s.stock++; if (room.winnerInfo.fromHand) s.fromHand++; if (room.winnerInfo.winnerId === 'p0') s.win++;
  }
  return s;
};
t('simulation: full bot games in both presets, 2–6 players, only legal moves', () => {
  for (const preset of E.RUMMY_PRESETS) for (const n of [2, 3, 4, 6]) {
    const N = 400, s = sim(n, preset.patch, N, (r, id) => E.chooseRummyBotMove(r, id));
    console.log(`     ${preset.name}, ${n} os.: śr. ${(s.turns / N).toFixed(0)} tur, dołożeń ${(s.layoff / N).toFixed(1)}, podmian ${(s.swap / N).toFixed(1)} na rundę, z ręki ${(100 * s.fromHand / N).toFixed(0)}%, koniec talii ${(100 * s.stock / N).toFixed(0)}%`);
    assert(s.layoff > 0 && s.swap > 0); assert(s.stock < N * 0.1, 'rounds should end by going out');
  }
});
t('following the hint beats random discards', () => {
  const rnd = (r, id) => { const mv = E.chooseRummyBotMove(r, id); if (mv.type !== 'discard') return mv; const h = r.rummy.hands[id].filter(c => c.id !== r.rummy.tookId && c.rank !== 'JOKER'); return h.length ? { type: 'discard', cardId: h[Math.floor(Math.random() * h.length)].id } : mv; };
  const N = 700, s = sim(4, CLASSIC, N, (r, id) => (id === 'p0' ? E.rummyHint(r, id).mv : rnd(r, id)));
  console.log(`     podpowiedź kontra 3 graczy odrzucających losowo: ${Math.round((100 * s.win) / N)}% wygranych (przypadek 25%)`); assert(s.win / N > 0.33);
});
console.log(`\n${groups} test groups passed`);
