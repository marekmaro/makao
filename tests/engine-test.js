// Testy zasad Makao (nowe zasady: ciągi kart, jokery, obrona przed karami, żądania) + symulacja pełnych partii.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = html.indexOf("    const SUITS = ['hearts'");
const b = html.indexOf('    // --- KOCIA EKIPA VS PSY (SABOTEUR) LOGIC');
const names = ['SUITS', 'RANKS', 'SUIT_META', 'DEFAULT_MAKAO_RULES', 'createStandardDeck', 'canPlayMakaoCard', 'initMakaoState', 'applyMakaoPlay', 'applyMakaoDraw',
  'applyMakaoSayMakao', 'applyMakaoCatch', 'makaoCatchTargets', 'chooseMakaoBotMove', 'advanceMakaoTurn', 'makaoDeckCount', 'plCards', 'makaoLinked', 'chainValid',
  'jokerIdentities', 'resolveMakaoItems', 'makaoLongestChain', 'wildRank', 'MAKAO_VARIANTS', 'makaoEffectId', 'makaoTableFor', 'demandableRanks', 'makaoHandPoints', 'makaoTeamIndex', 'makaoChaosTick', 'MAKAO_EFFECT_CHOICES', 'isFunctional', 'attackValue', 'MAKAO_ORDER'];
const E = new Function('localStorage', html.slice(a, b) + `\nreturn { ${names.join(', ')} };`)({ getItem: () => null, setItem() {} });
const R = { ...E.DEFAULT_MAKAO_RULES };
const P = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, isBot: i !== 0 }));
const c = (rank, suit, id) => ({ id: id || `${rank}_${suit}_${Math.random().toString(36).slice(2, 7)}`, rank, suit });
const base = (players, top, hands, extra = {}) => ({
  deck: E.createStandardDeck({ includeJokers: false }), discardPile: [c('9', 'clubs', 'bottom'), top], hands,
  currentTurnIdx: 0, direction: 1, pendingDraw: 0, pendingSkip: 0, demandedSuit: null, demandSuitTurns: 0, demandedRank: null, demandRankTurns: 0,
  drawnCardId: null, skipTurns: Object.fromEntries(players.map(p => [p.id, 0])), saidMakao: Object.fromEntries(players.map(p => [p.id, false])),
  turnStartedAt: 0, lastEvent: '', ...extra
});
let groups = 0;
const t = (name, fn) => { fn(); groups++; console.log('ok  ' + name); };
const pl2 = P(2);

t('deck count grows with players (1 per 2–3 players, +1 per 3 more)', () => {
  assert.deepStrictEqual([2, 3, 4, 6, 7, 9, 10].map(n => E.makaoDeckCount(R, n)), [1, 1, 2, 2, 3, 3, 4]);
});

t('classic defence: 2 and 3 answer each other in any suit; kings only with kings or 2/3', () => {
  const st = base(pl2, c('2', 'hearts'), {}, { pendingDraw: 2 });
  assert(E.canPlayMakaoCard(c('3', 'spades'), st, R), '3 of spades must defend 2 of hearts');
  assert(E.canPlayMakaoCard(c('2', 'clubs'), st, R));
  assert(!E.canPlayMakaoCard(c('K', 'hearts'), st, R), 'king cannot defend a 2');
  assert(!E.canPlayMakaoCard(c('9', 'hearts'), st, R));
  const k = base(pl2, c('K', 'spades'), {}, { pendingDraw: 5 });
  assert(E.canPlayMakaoCard(c('K', 'hearts'), k, R), 'king defends king');
  assert(E.canPlayMakaoCard(c('2', 'clubs'), k, R), '2 defends king (7 cards in total)');
  assert(!E.canPlayMakaoCard(c('J', 'clubs'), k, R));
});

t('chains: same rank in any suit, or neighbouring rank in the same suit (the 5♠6♠7♠7♥8♥8♣7♣ example)', () => {
  const chain = [c('5', 'spades'), c('6', 'spades'), c('7', 'spades'), c('7', 'hearts'), c('8', 'hearts'), c('8', 'clubs'), c('7', 'clubs')];
  assert(E.chainValid(chain, R));
  assert(E.chainValid([c('7', 'hearts'), c('7', 'spades'), c('7', 'clubs')], R), 'three sevens of different suits');
  assert(!E.chainValid([c('5', 'spades'), c('7', 'spades')], R), 'skipping a rank is not a chain');
  assert(!E.chainValid([c('5', 'spades'), c('6', 'hearts')], R), 'neighbouring rank needs the same suit');
});

t('queens only chain like other cards: Q♦ with K♥ is not one move, Q♦ with Q♣ is', () => {
  assert(!E.chainValid([c('Q', 'diamonds'), c('K', 'hearts')], R), 'queen cannot link to a king of another suit');
  assert(!E.chainValid([c('Q', 'diamonds'), c('9', 'clubs')], R));
  assert(E.chainValid([c('Q', 'diamonds'), c('Q', 'clubs')], R), 'same rank is fine');
  assert(E.chainValid([c('J', 'diamonds'), c('Q', 'diamonds'), c('K', 'diamonds')], R), 'neighbours in the same suit');
  // ale dama nadal kładzie się na dowolną kartę jako pierwsza
  assert(E.canPlayMakaoCard(c('Q', 'clubs'), base(pl2, c('2', 'hearts'), {}), R), 'queen still answers any card');
});

t('play three cards of one rank in one move (the bug reported by the user)', () => {
  const hand = [c('7', 'hearts', 'a'), c('7', 'spades', 'b'), c('7', 'clubs', 'd'), c('9', 'diamonds', 'e')];
  const st = base(pl2, c('7', 'diamonds'), { p0: hand, p1: [c('5', 'clubs')] });
  const r = E.applyMakaoPlay(pl2, st, R, 'p0', ['a', 'b', 'd']);
  assert(r && !r.won, 'three sevens must be accepted');
  assert.strictEqual(r.state.hands.p0.length, 1);
  assert.strictEqual(r.state.discardPile[r.state.discardPile.length - 1].id, 'd');
});

t('play a chain 5♠ 6♠ 7♠ 7♥ 8♥ 8♣ 7♣ from the table 5♠ top', () => {
  const hand = [c('5', 'spades', 'a'), c('6', 'spades', 'b'), c('7', 'spades', 'c'), c('7', 'hearts', 'd'), c('8', 'hearts', 'e'), c('8', 'clubs', 'f'), c('7', 'clubs', 'g'), c('K', 'diamonds', 'h')];
  const st = base(pl2, c('5', 'spades'), { p0: hand, p1: [c('3', 'clubs')] });
  const r = E.applyMakaoPlay(pl2, st, R, 'p0', ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  assert(r && !r.won);
  assert.strictEqual(r.state.hands.p0.length, 1);
  assert.strictEqual(r.state.currentTurnIdx, 1);
  assert.throws(() => assert(E.applyMakaoPlay(pl2, st, R, 'p0', ['b', 'a']) === null));
});

t('jokers: take any value, bridge two neighbours and can be played together', () => {
  const st = base(pl2, c('7', 'hearts'), { p0: [{ id: 'j', rank: 'JOKER', suit: 'joker' }, c('9', 'clubs', 'x')], p1: [c('5', 'clubs')] });
  assert(E.canPlayMakaoCard({ id: 'j', rank: 'JOKER', suit: 'joker' }, st, R), 'a joker is always playable');
  const ids = E.jokerIdentities({ id: 'j', rank: 'JOKER', suit: 'joker' }, st, R, []);
  assert(ids.some(x => x.rank === '7' && x.suit === 'spades'), 'joker can be 7♠ on 7♥');
  assert(ids.some(x => x.rank === '7' && x.suit === 'hearts'), 'joker can be 7♥');
  assert(!ids.some(x => x.rank === '9' && x.suit === 'clubs'), 'joker cannot be a card that does not match the table');
  // joker as the bridge: 5♠ [joker as 6♠] 7♠
  const bridge = [c('5', 'spades'), { id: 'j', rank: '6', suit: 'spades', wild: true }, c('7', 'spades')];
  assert(E.chainValid(bridge, R));
  const hand = [c('5', 'spades', 'a'), { id: 'j', rank: 'JOKER', suit: 'joker' }, c('7', 'spades', 'b')];
  const st2 = base(pl2, c('5', 'spades'), { p0: hand, p1: [c('3', 'clubs')] });
  const r = E.applyMakaoPlay(pl2, st2, R, 'p0', ['a', { id: 'j', rank: '6', suit: 'spades' }, 'b']);
  assert(r && r.won, 'joker-bridged chain finishes the hand');
  assert.strictEqual(r.state.discardPile.find(x => x.id === 'j').rank, '6', 'joker keeps the chosen value on the table');
  // joker with a value that is not playable is refused
  assert(E.applyMakaoPlay(pl2, st2, R, 'p0', [{ id: 'j', rank: '9', suit: 'clubs' }]) === null);
});

t('2 and 3 accumulate; kings add 5; king of spades sends the penalty to the previous player', () => {
  const pl = P(3);
  let st = base(pl, c('7', 'hearts'), { p0: [c('2', 'hearts', 'a'), c('9', 'clubs')], p1: [c('3', 'hearts', 'b'), c('6', 'clubs')], p2: [c('K', 'spades', 'k'), c('6', 'spades')] }, { currentTurnIdx: 0 });
  st = E.applyMakaoPlay(pl, st, R, 'p0', ['a']).state; assert.strictEqual(st.pendingDraw, 2);
  st = E.applyMakaoPlay(pl, st, R, 'p1', ['b']).state; assert.strictEqual(st.pendingDraw, 5);
  let st2 = base(pl, c('7', 'spades'), { p0: [c('5', 'clubs')], p1: [c('5', 'spades')], p2: [c('K', 'spades', 'k'), c('6', 'spades')] }, { currentTurnIdx: 2 });
  const r = E.applyMakaoPlay(pl, st2, R, 'p2', ['k']);
  assert.strictEqual(r.state.pendingDraw, 5);
  assert.strictEqual(r.state.currentTurnIdx, 1, 'K♠ sends the penalty to the previous player (index 1)');
});

t('a penalty can be defended and then passed on: 2 on king adds up (7 cards)', () => {
  const pl = P(2);
  let st = base(pl2, c('7', 'hearts'), { p0: [c('K', 'hearts', 'k'), c('9', 'clubs')], p1: [c('2', 'clubs', 'two'), c('4', 'clubs')] });
  st = E.applyMakaoPlay(pl2, st, R, 'p0', ['k']).state; assert.strictEqual(st.pendingDraw, 5);
  st = E.applyMakaoPlay(pl2, st, R, 'p1', ['two']).state; assert.strictEqual(st.pendingDraw, 7);
  st = E.applyMakaoDraw(pl2, st, R, 'p0'); assert.strictEqual(st.hands.p0.length, 8, '1 card left + 7 drawn = 8');
});

t('fours block: each four waits one turn, blocks add up, a player with no four waits', () => {
  const pl = P(3);
  let st = base(pl, c('7', 'hearts'), { p0: [c('4', 'hearts', 'a'), c('5', 'clubs')], p1: [c('4', 'spades', 'b'), c('5', 'clubs')], p2: [c('9', 'clubs'), c('9', 'diamonds')] });
  st = E.applyMakaoPlay(pl, st, R, 'p0', ['a']).state; st = E.applyMakaoPlay(pl, st, R, 'p1', ['b']).state;
  assert.strictEqual(st.pendingSkip, 2);
  st = E.applyMakaoDraw(pl, st, R, 'p2');
  assert.strictEqual(st.currentTurnIdx, 0, 'player 2 lost two turns: back to player 0');
});

t('jack demands a rank for the whole round, ace a suit until someone plays a card', () => {
  const pl = P(3);
  let st = base(pl, c('7', 'hearts'), { p0: [c('J', 'hearts', 'j'), c('8', 'clubs', 'x'), c('2', 'clubs')], p1: [c('8', 'spades', 'y'), c('5', 'hearts')], p2: [c('9', 'spades'), c('5', 'spades')] });
  st = E.applyMakaoPlay(pl, st, R, 'p0', ['j'], '8').state;
  assert.strictEqual(st.demandedRank, '8');
  let visible = 0; let cur = st;
  for (let i = 0; i < 3; i++) { if (cur.demandedRank) visible++; cur = E.advanceMakaoTurn(pl, cur); }
  assert.strictEqual(visible, 3, 'demand is visible in the turns of all three players');
  assert.strictEqual(cur.demandedRank, null, 'and ends after the round');

  let st2 = base(pl2, c('7', 'hearts'), { p0: [c('A', 'hearts', 'a'), c('9', 'clubs')], p1: [c('5', 'clubs'), c('9', 'hearts')] });
  st2 = E.applyMakaoPlay(pl2, st2, R, 'p0', ['a'], 'clubs').state;
  assert.strictEqual(st2.demandedSuit, 'clubs');
  assert(E.canPlayMakaoCard(c('5', 'clubs'), st2, R), 'next player must follow the suit');
  assert(!E.canPlayMakaoCard(c('9', 'hearts'), st2, R), 'hearts does not match the demand');
  const after = E.advanceMakaoTurn(pl2, st2);
  assert.strictEqual(after.demandedSuit, 'clubs', 'a player who only draws passes the demand on');
  // Zgłoszony przypadek: as ♣, żądam ♥, rywal dobiera — teraz mogę zagrać 3♥.
  let s3 = base(pl2, c('7', 'clubs'), { p0: [c('A', 'clubs', 'ac'), c('3', 'hearts', 'h3'), c('9', 'spades')], p1: [c('5', 'spades'), c('6', 'spades')] });
  s3 = E.applyMakaoPlay(pl2, s3, R, 'p0', ['ac'], 'hearts').state;
  s3 = E.applyMakaoDraw(pl2, s3, R, 'p1');
  if (s3.currentTurnIdx !== 0) s3 = E.applyMakaoDraw(pl2, s3, R, 'p1');
  assert.strictEqual(s3.currentTurnIdx, 0, 'back to the ace player');
  assert.strictEqual(s3.demandedSuit, 'hearts', 'demand still on the table');
  assert(E.canPlayMakaoCard({ id: 'h3', rank: '3', suit: 'hearts' }, s3, R), '3♥ fits the demanded hearts');
  const s4 = E.applyMakaoPlay(pl2, s3, R, 'p0', ['h3'], null).state;
  assert.strictEqual(s4.demandedSuit, null, 'playing a heart fulfils the demand');
  // Dwa asy razem: ciąg tej samej figury, potem jeden wybór koloru.
  let s5 = base(pl2, c('7', 'clubs'), { p0: [c('A', 'clubs', 'a1'), c('A', 'hearts', 'a2'), c('5', 'diamonds')], p1: [c('5', 'spades'), c('6', 'spades')] });
  const r5 = E.applyMakaoPlay(pl2, s5, R, 'p0', ['a1', 'a2'], 'diamonds');
  assert(r5 && r5.state.demandedSuit === 'diamonds', 'two aces in one move, one suit choice');
});

t('jacks cannot be answered by queens while a rank is demanded', () => {
  const st = base(pl2, c('J', 'hearts'), {}, { demandedRank: '6', demandRankTurns: 3 });
  assert(!E.canPlayMakaoCard(c('Q', 'clubs'), st, R));
  assert(E.canPlayMakaoCard(c('6', 'clubs'), st, R));
  assert(E.canPlayMakaoCard(c('J', 'clubs'), st, R));
});

t('MAKAO: forgetting it lets the opponent say STOP and draw five; announcing protects', () => {
  const pl = [{ id: 'p0', name: 'H', isBot: false }, { id: 'p1', name: 'B', isBot: true }];
  const mk = () => base(pl, c('7', 'hearts'), { p0: [c('9', 'hearts', 'a'), c('5', 'clubs')], p1: [c('8', 'hearts', 'b'), c('6', 'clubs')] });
  let st = E.applyMakaoPlay(pl, mk(), R, 'p0', ['a']).state;
  assert.deepStrictEqual(E.makaoCatchTargets(pl, st, R, 'p1').map(p => p.id), ['p0']);
  const caught = E.applyMakaoCatch(pl, st, R, 'p0', 'B'); assert.strictEqual(caught.hands.p0.length, 6);
  st = E.applyMakaoPlay(pl, E.applyMakaoSayMakao(pl, mk(), 'p0'), R, 'p0', ['a']).state;
  assert.strictEqual(E.makaoCatchTargets(pl, st, R, 'p1').length, 0);
});

t('the first card on the table is never functional; functional ones go back into the deck', () => {
  for (let i = 0; i < 300; i++) {
    const st = E.initMakaoState(P(4), R);
    assert(!E.isFunctional(st.discardPile[0], R), 'start card is not functional');
    const total = st.deck.length + st.discardPile.length + Object.values(st.hands).reduce((s, h) => s + h.length, 0);
    assert.strictEqual(total, 2 * 54, 'four players use two decks with jokers');
  }
});

t('MAKAO button logic: only when a legal move can leave one card', () => {
  const k = c('K', 'clubs', 'k'); const four = c('4', 'spades', 'f'); const nine = c('9', 'diamonds', 'n');
  const st = base(pl2, c('K', 'diamonds'), { p0: [k, four, nine], p1: [c('5', 'clubs')] });
  assert.strictEqual(E.makaoLongestChain(st, R, [k, four, nine]), 1, 'three cards, only one can go: no MAKAO yet');
  assert(E.makaoLongestChain(st, R, [k, four]) >= 1, 'two cards: a playable card leaves one');
  const st2 = base(pl2, c('5', 'spades'), { p0: [c('5', 'spades', 'a'), c('6', 'spades', 'b'), c('9', 'clubs', 'x')], p1: [c('5', 'clubs')] });
  assert.strictEqual(E.makaoLongestChain(st2, R, [c('5', 'spades', 'a'), c('6', 'spades', 'b'), c('9', 'clubs', 'x')]), 2, '5♠ and 6♠ make a chain of two');
  assert.strictEqual(E.makaoLongestChain(st2, R, [c('5', 'hearts', 'a'), c('6', 'spades', 'b')]), 1, '5♥ and 6♠ do not link');
});

t('variants: piątka na wszystko works like the queen rule; every preset is a valid rule set', () => {
  const five = { ...R, queenAll: false, fiveAll: true };
  const st = base(pl2, c('5', 'hearts'), {});
  assert(E.canPlayMakaoCard(c('Q', 'clubs'), base(pl2, c('2', 'hearts'), {}), five) === false, 'queen is no longer wild');
  assert(E.canPlayMakaoCard(c('K', 'clubs'), base(pl2, c('5', 'hearts'), {}), five), 'a five on top takes any card');
  assert(E.canPlayMakaoCard(c('5', 'clubs'), base(pl2, c('K', 'hearts'), {}), five), 'any card takes a five');
  assert.strictEqual(E.wildRank(R), 'Q'); assert.strictEqual(E.wildRank(five), '5');
  for (const v of E.MAKAO_VARIANTS) {
    const rules = { ...R, ...v.patch };
    const pl = P(3);
    const st = E.initMakaoState(pl, rules);
    assert(st.discardPile.length === 1);
  }
});


t('effect table: classic entries and rule toggles map to card effects', () => {
  const id = (rank, suit, rules = R) => E.makaoEffectId(c(rank, suit), rules);
  assert.deepStrictEqual([id('2', 'clubs'), id('3', 'hearts'), id('4', 'spades'), id('J', 'clubs'), id('A', 'hearts'), id('Q', 'clubs'), id('K', 'hearts'), id('K', 'spades'), id('K', 'clubs'), id('7', 'hearts')],
    ['draw2', 'draw3', 'skip', 'demandRank', 'demandSuit', 'wild', 'draw5', 'draw5prev', 'none', 'none']);
  assert.strictEqual(id('4', 'spades', { ...R, skipFour: false }), 'none');
  assert.strictEqual(id('K', 'hearts', { ...R, warKings: false }), 'none');
  assert.strictEqual(id('Q', 'spades', { ...R, queenSpadesShield: true }), 'wildShield');
  assert.deepStrictEqual(E.demandableRanks(R), ['5', '6', '7', '8', '9', '10']);
});

t('house rules: a figure can get any effect; it overrides colour exceptions', () => {
  const H = { ...R, customEffects: { '7': 'reverse', K: 'none', '9': 'extraTurn', '10': 'swapNext', '6': 'allDraw1', '8': 'skip' } };
  assert.strictEqual(E.makaoEffectId(c('K', 'hearts'), H), 'none', 'custom K removes the war king exception');
  assert(!E.demandableRanks(H).includes('7'), 'a figure with an effect cannot be demanded');
  assert(E.demandableRanks({ ...R, customEffects: { Q: 'none', '4': 'none' } }).includes('Q'), 'a figure set to an ordinary card can be demanded');
  assert(E.demandableRanks({ ...R, customEffects: { '4': 'none' } }).includes('4'));
  const pl = P(3);
  // zmiana kierunku: po 7 gra przechodzi do poprzedniego gracza
  let st = base(pl, c('7', 'clubs'), { p0: [c('7', 'hearts', 'a'), c('5', 'clubs')], p1: [c('5', 'spades')], p2: [c('5', 'hearts')] });
  let r = E.applyMakaoPlay(pl, st, H, 'p0', ['a']);
  assert.strictEqual(r.state.direction, -1); assert.strictEqual(r.state.currentTurnIdx, 2);
  // dodatkowy ruch
  st = base(pl, c('9', 'clubs'), { p0: [c('9', 'hearts', 'a'), c('5', 'clubs')], p1: [c('5', 'spades')], p2: [c('5', 'hearts')] });
  r = E.applyMakaoPlay(pl, st, H, 'p0', ['a']); assert.strictEqual(r.state.currentTurnIdx, 0, 'extra turn keeps the turn');
  // zamiana rąk z następnym
  st = base(pl, c('10', 'clubs'), { p0: [c('10', 'hearts', 'a'), c('5', 'clubs', 'mine')], p1: [c('5', 'spades', 't1'), c('6', 'spades', 't2')], p2: [c('5', 'hearts')] });
  r = E.applyMakaoPlay(pl, st, H, 'p0', ['a']);
  assert.deepStrictEqual(r.state.hands.p0.map(x => x.id), ['t1', 't2']); assert.deepStrictEqual(r.state.hands.p1.map(x => x.id), ['mine']);
  // wszyscy biorą po 1
  st = base(pl, c('6', 'clubs'), { p0: [c('6', 'hearts', 'a'), c('5', 'clubs')], p1: [c('5', 'spades')], p2: [c('5', 'hearts')] });
  r = E.applyMakaoPlay(pl, st, H, 'p0', ['a']); assert.strictEqual(r.state.hands.p1.length, 2); assert.strictEqual(r.state.hands.p2.length, 2); assert.strictEqual(r.state.hands.p0.length, 1);
  // własny postój na ósemce: blokuje i broni się tylko ósemką
  st = base(pl, c('8', 'clubs'), { p0: [c('8', 'hearts', 'a'), c('5', 'clubs')], p1: [c('4', 'spades', 'f'), c('8', 'spades', 'e')], p2: [c('5', 'hearts')] });
  r = E.applyMakaoPlay(pl, st, H, 'p0', ['a']);
  assert(E.canPlayMakaoCard(c('4', 'spades', 'f'), r.state, H), 'a four still means wait, so it answers a wait from an eight');
  assert(!E.canPlayMakaoCard(c('9', 'spades'), r.state, H), 'a card without the wait effect cannot');
  assert(E.canPlayMakaoCard(c('8', 'spades', 'e'), r.state, H));
});

t('penalty sizes: small penalties (2–3) answer anything, big ones (4+) only big ones', () => {
  const H = { ...R, customEffects: { '6': 'draw4' } };
  const small = base(pl2, c('2', 'hearts'), {}, { pendingDraw: 2, attackTier: 1 });
  assert(!E.canPlayMakaoCard(c('6', 'hearts'), small, H), 'a +4 cannot answer a +2');
  const big = base(pl2, c('6', 'hearts'), {}, { pendingDraw: 4, attackTier: 2 });
  assert(E.canPlayMakaoCard(c('6', 'clubs'), big, H) && E.canPlayMakaoCard(c('3', 'clubs'), big, H), 'big penalty answered by big or small');
});

t('places mode: the game continues until one player is left', () => {
  const pl = P(3); const PR = { ...R, placesMode: true };
  let st = base(pl, c('7', 'hearts'), { p0: [c('7', 'clubs', 'a')], p1: [c('7', 'spades', 'b'), c('5', 'clubs')], p2: [c('9', 'hearts'), c('9', 'clubs')] }, { finished: [] });
  let r = E.applyMakaoPlay(pl, st, PR, 'p0', ['a']);
  assert(!r.won && r.placed === 1); assert.deepStrictEqual(r.state.finished, ['p0']); assert.strictEqual(r.state.currentTurnIdx, 1);
  st = { ...r.state, hands: { ...r.state.hands, p1: [c('7', 'diamonds', 'b2')] } };
  r = E.applyMakaoPlay(pl, st, PR, 'p1', ['b2']);
  assert(r.won); assert.deepStrictEqual(r.places, ['p0', 'p1', 'p2']);
  // finished players are skipped when turns move on
  const skip = E.advanceMakaoTurn(pl, { ...base(pl, c('7', 'hearts'), {}), finished: ['p1'], currentTurnIdx: 0 });
  assert.strictEqual(skip.currentTurnIdx, 2);
});

t('points, teams and chaos helpers', () => {
  assert.strictEqual(E.makaoHandPoints([c('2', 'hearts'), c('10', 'clubs'), c('K', 'spades'), c('A', 'hearts'), { id: 'j', rank: 'JOKER', suit: 'joker' }]), 2 + 10 + 10 + 11 + 20);
  const pl = P(4);
  assert.deepStrictEqual(pl.map(p => E.makaoTeamIndex(pl, p.id)), [0, 1, 0, 1]);
  const C = { ...R, chaos: true };
  const st = { ...E.initMakaoState(pl, C), chaosCounter: 4 };
  const total = s0 => s0.deck.length + s0.discardPile.length + Object.values(s0.hands).reduce((a2, h) => a2 + h.length, 0);
  for (let i = 0; i < 200; i++) {
    const after = E.makaoChaosTick(pl, st, C);
    assert.strictEqual(after.chaosCounter, 0, 'event fires every fifth turn');
    assert.strictEqual(total(after), total(st), 'chaos never creates or loses cards');
    assert(/Chaos/.test(after.lastEvent));
  }
  assert.strictEqual(E.makaoChaosTick(pl, { ...st, chaosCounter: 1 }, C).chaosCounter, 2);
});

t('simulation: 1500 games with random house rules, places mode and chaos stay consistent', () => {
  let stalls = 0; let maxSteps = 0;
  for (let g = 0; g < 1500; g++) {
    const np = 2 + (g % 5);
    const custom = {};
    ['5', '6', '7', '8', '9', '10'].forEach(rank => { if (Math.random() < 0.35) custom[rank] = E.MAKAO_EFFECT_CHOICES[Math.floor(Math.random() * E.MAKAO_EFFECT_CHOICES.length)]; });
    const rules = { ...R, customEffects: custom, placesMode: g % 3 === 0, chaos: g % 2 === 0, useJokers: g % 4 !== 0 };
    const pl = P(np);
    let st = E.initMakaoState(pl, rules);
    const expected = E.makaoDeckCount(rules, np) * (rules.useJokers ? 54 : 52);
    let steps = 0; let won = false;
    while (!won) {
      if (++steps > 6000) { stalls++; break; }
      const cur = pl[st.currentTurnIdx];
      assert(!(st.finished || []).includes(cur.id), 'a finished player got a turn');
      const mv = E.chooseMakaoBotMove(pl, st, rules, cur.id);
      if (mv.type === 'play') {
        const r = E.applyMakaoPlay(pl, st, rules, cur.id, mv.items, mv.demand);
        assert(r, `illegal bot move with house rules ${JSON.stringify(custom)}`);
        st = r.state; won = r.won || Boolean(r.state.deadlock);
      } else {
        st = E.applyMakaoDraw(pl, st, rules, cur.id);
        if (st.deadlock) won = true;
      }
      const ids = [...st.deck, ...st.discardPile, ...Object.values(st.hands).flat()].map(x => x.id);
      assert.strictEqual(new Set(ids).size, ids.length, 'duplicate card');
      assert.strictEqual(ids.length, expected, 'card count changed');
    }
    maxSteps = Math.max(maxSteps, steps);
  }
  console.log(`     stalls ${stalls}/1500, longest ${maxSteps} moves`);
  assert.strictEqual(stalls, 0, 'every round must end (limit of moves)');
});

t('illegal moves are refused', () => {
  const st = base(pl2, c('7', 'hearts'), { p0: [c('9', 'hearts', 'a')], p1: [c('5', 'clubs', 'z')] });
  assert.strictEqual(E.applyMakaoPlay(pl2, st, R, 'p1', ['z']), null, 'not your turn');
  assert.strictEqual(E.applyMakaoPlay(pl2, st, R, 'p0', ['a', 'a']), null, 'same card twice');
  assert.strictEqual(E.applyMakaoPlay(pl2, st, R, 'p0', ['nope']), null);
  assert.strictEqual(E.applyMakaoPlay(pl2, st, R, 'p0', ['a', 'z']), null, 'not in hand');
});

// ---------- symulacja pełnych partii: zawsze się kończą, karty się nie gubią, boty grają legalnie ----------
t('simulation: 3000 full games for 2–10 players never stall, lose or duplicate cards', () => {
  let maxSteps = 0; let total = 0; let multi = 0; let jokerPlays = 0; let catches = 0; const wins = {};
  for (let g = 0; g < 3000; g++) {
    const np = 2 + (g % 9);
    const rules = { ...R, useJokers: g % 4 !== 0, initialHandSize: g % 5 === 0 ? 7 : 5 };
    const pl = P(np).map((p, i) => ({ ...p, isBot: i !== 0 || g % 2 === 0 }));
    let st = E.initMakaoState(pl, rules);
    const decks = E.makaoDeckCount(rules, np);
    const perDeck = rules.useJokers ? 54 : 52;
    const expected = decks * perDeck;
    let steps = 0; let won = false;
    while (!won) {
      assert(++steps < 6000, `game stalled (${np} players)`);
      const cur = pl[st.currentTurnIdx];
      const tg = E.makaoCatchTargets(pl, st, rules, cur.id)[0];
      if (tg && Math.random() < 0.6) { st = E.applyMakaoCatch(pl, st, rules, tg.id, cur.name); catches++; }
      if (!cur.isBot && st.hands[cur.id].length === 2 && Math.random() < 0.5) st = E.applyMakaoSayMakao(pl, st, cur.id);
      const mv = E.chooseMakaoBotMove(pl, st, rules, cur.id);
      if (mv.type === 'play') {
        const r = E.applyMakaoPlay(pl, st, rules, cur.id, mv.items, mv.demand);
        assert(r, `bot made an illegal move ${JSON.stringify(mv.items)}`);
        if (mv.items.length > 1) multi++;
        if (mv.items.some(x => typeof x === 'object')) jokerPlays++;
        st = r.state; won = r.won || Boolean(r.state.deadlock);
        if (r.won) wins[cur.id] = (wins[cur.id] || 0) + 1;
      } else {
        const nx = E.applyMakaoDraw(pl, st, rules, cur.id);
        assert(nx, 'draw must be legal');
        st = nx;
        if (st.deadlock) won = true;
      }
      const ids = [...st.deck, ...st.discardPile, ...Object.values(st.hands).flat()].map(x => x.id);
      assert.strictEqual(new Set(ids).size, ids.length, 'duplicate card id');
      assert.strictEqual(ids.length, expected, `card count changed: ${ids.length} vs ${expected}`);
    }
    maxSteps = Math.max(maxSteps, steps); total += steps;
  }
  console.log(`     avg moves/game ${(total / 3000).toFixed(0)}, longest ${maxSteps}, multi-card moves ${multi}, joker moves ${jokerPlays}, STOP MAKAO ${catches}, wins by seat ${JSON.stringify(wins)}`);
});

t('every variant + random house rules: hint (best-move chooser) is always legal; singles never chains', () => {
  const effects = E.MAKAO_EFFECT_CHOICES.map(x => (typeof x === 'string' ? x : x.id));
  let hints = 0, chains = 0;
  for (const v of E.MAKAO_VARIANTS) {
    for (let g = 0; g < 40; g++) {
      const rules = { ...R, ...v.patch, useJokers: v.patch.useJokers ?? true, customEffects: { ...(v.patch.customEffects || {}) } };
      if (g % 2) for (const rank of E.RANKS) if (Math.random() < 0.3) rules.customEffects[rank] = effects[Math.floor(Math.random() * effects.length)];
      const np = rules.teams ? 4 : 2 + Math.floor(Math.random() * 3);
      const pl = P(np);
      let st = E.initMakaoState(pl, rules);
      for (let step = 0; step < 400 && !st.deadlock; step++) {
        const cur = pl[st.currentTurnIdx];
        const mv = E.chooseMakaoBotMove(pl, st, rules, cur.id);
        if (mv.type === 'play') {
          hints++;
          if (rules.multiPlay === false) assert.strictEqual(mv.items.length, 1, `${v.id}: singles variant must play one card`);
          if (mv.items.length > 1) chains++;
          const r = E.applyMakaoPlay(pl, st, rules, cur.id, mv.items, mv.demand);
          assert(r, `${v.id}: hint suggested an illegal move ${JSON.stringify(mv.items)} with ${JSON.stringify(rules.customEffects)}`);
          if (r.won) break;
          st = r.state;
        } else {
          const nx = E.applyMakaoDraw(pl, st, rules, cur.id);
          assert(nx, 'draw must be legal');
          st = nx;
        }
      }
    }
  }
  // Silnik też odrzuca dwie karty naraz w wariancie bez ciągów.
  const singles = { ...R, multiPlay: false };
  const h = [c('7', 'hearts', 'a7'), c('7', 'spades', 'b7'), c('5', 'clubs')];
  const st = base(pl2, c('7', 'clubs'), { p0: h, p1: [c('4', 'hearts'), c('6', 'clubs')] });
  assert.strictEqual(E.applyMakaoPlay(pl2, st, singles, 'p0', ['a7', 'b7'], null), null, 'two sevens must be rejected without chains');
  assert(E.applyMakaoPlay(pl2, st, R, 'p0', ['a7', 'b7'], null), 'two sevens are fine with chains');
  console.log(`     ${hints} hinted moves checked, ${chains} of them multi-card`);
});

t('world variants: Mau-Mau jack is wild and names a suit, Switch black/red jacks, Prší ace stops', () => {
  const V = id => ({ ...R, ...E.MAKAO_VARIANTS.find(v => v.id === id).patch });
  const mm = V('maumau');
  const st = base(pl2, c('5', 'hearts'), { p0: [c('J', 'spades', 'js'), c('9', 'clubs')], p1: [c('4', 'clubs'), c('6', 'clubs')] });
  assert(E.canPlayMakaoCard(c('J', 'spades'), st, mm), 'Mau-Mau jack goes on anything');
  assert(!E.canPlayMakaoCard(c('Q', 'spades'), st, mm), 'Mau-Mau queen is a plain card');
  const r = E.applyMakaoPlay(pl2, st, mm, 'p0', ['js'], 'clubs');
  assert(r && r.state.demandedSuit === 'clubs', 'jack names the suit');
  const seven = base(pl2, c('7', 'hearts'), {}, { pendingDraw: 2 });
  assert(E.canPlayMakaoCard(c('7', 'clubs'), seven, mm), 'sevens stack in Mau-Mau');
  assert(!E.canPlayMakaoCard(c('2', 'hearts'), seven, mm), 'a 2 is plain in Mau-Mau');
  const sw = V('switch');
  const t1 = E.makaoTableFor(sw);
  assert.strictEqual(t1['J-spades'], 'draw5'); assert.strictEqual(t1['J-hearts'], 'shield'); assert.strictEqual(t1.A, 'wildSuit');
  const pen = base(pl2, c('J', 'clubs'), {}, { pendingDraw: 5, attackTier: 5 });
  assert(E.canPlayMakaoCard(c('J', 'hearts'), pen, sw), 'red jack cancels a black jack');
  const pr = V('prsi');
  assert.strictEqual(E.makaoTableFor(pr).A, 'skip'); assert.strictEqual(E.makaoTableFor(pr).Q, 'wildSuit');
  assert.strictEqual(pr.initialHandSize, 4);
  assert(E.MAKAO_VARIANTS.filter(v => v.world).every(v => !v.patch.useJokers), 'world variants play without jokers');
});

console.log(`\n${groups} test groups passed`);
