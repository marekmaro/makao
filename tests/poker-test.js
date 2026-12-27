// Testy Pokera (Texas Hold'em): ocena układów, pule boczne, licytacja, szanse i pełne symulacje turniejów.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = html.indexOf("    const SUITS = ['hearts'");
const b = html.indexOf('    // --- KOCIA EKIPA VS PSY (SABOTEUR) LOGIC');
const names = ['SUITS', 'RANKS', 'pokerEval', 'pokerHandName', 'pokerBestFive', 'pokerPots', 'pokerShowdown', 'initPokerState', 'applyPokerAction',
  'pokerLegal', 'pokerNextHand', 'pokerSimulate', 'pokerOuts', 'pokerChen', 'pokerAdvice', 'pokerAnalysis', 'choosePokerBotAction', 'pokerPotTotal',
  'POKER_BLIND_LEVELS', 'pokerStartHand', 'pokerAdvance', 'pokerFastScore', 'pokerCardInt', 'pokerOpenOdds', 'pokerReads', 'pokerDecide', 'POKER_ADVICE_STYLE', 'POKER_BOT_STYLE',
  'pokerHandRecord', 'pokerReplay', 'pokerGrade'];
const E = new Function('localStorage', html.slice(a, b) + `\nreturn { ${names.join(', ')} };`)({ getItem: () => null, setItem() {} });
let groups = 0;
const t = (name, fn) => { fn(); groups++; console.log('ok  ' + name); };
const C = s => s.split(' ').map((x, i) => {
  const suit = { h: 'hearts', d: 'diamonds', s: 'spades', c: 'clubs' }[x.slice(-1)];
  return { id: `${x}_${i}`, rank: x.slice(0, -1), suit };
});
const ev = s => E.pokerEval(C(s));
const P = (n, bots = true) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, isBot: bots ? i !== 0 : false }));

t('evaluator: every category is recognised', () => {
  const cases = [
    ['Ah Kh Qh Jh 10h 2c 3d', 8], ['9s 8s 7s 6s 5s Ac Ad', 8], ['Qc Qd Qh Qs 2c 3d 4h', 7], ['Kc Kd Kh 2s 2c 9d 8h', 6],
    ['2h 7h 9h Jh Kh Ac Ad', 5], ['5c 6d 7h 8s 9c Kd Kh', 4], ['Ac 2d 3h 4s 5c Kd Qh', 4], ['7c 7d 7h As Kc 2d 3h', 3],
    ['Jc Jd 4h 4s Ac 2d 3h', 2], ['10c 10d 4h 6s Ac 2d 8h', 1], ['Ac Jd 4h 6s 9c 2d 8h', 0]
  ];
  cases.forEach(([h, cat]) => assert.strictEqual(ev(h).cat, cat, `${h} should be category ${cat}, got ${ev(h).cat}`));
});

t('evaluator: kickers, wheel and tie-breaks', () => {
  assert(ev('Ac Ad Kh 7s 4c 2d 9h').score > ev('Ac Ad Qh 7s 4c 2d 9h').score, 'pair of aces: king kicker beats queen');
  assert(ev('6c 2d 3h 4s 5c Kd Qh').score > ev('Ac 2d 3h 4s 5c Kd 9h').score, '6-high straight beats the wheel');
  assert(ev('2h 7h 9h Jh Kh').score > ev('10c Jd Qh Ks Ac').score, 'flush beats straight');
  assert(ev('Ac Ad Ah 2s 2c').score > ev('Kc Kd Kh As Ac').score, 'full house: higher trips win');
  assert(ev('Kc Kd Kh 7s 7c 7d 2h').ranks[1] === 7, 'two trips make a full house with the lower trips as the pair');
  assert(ev('Jc Jd 4h 4s Ac').score > ev('Jc Jd 4h 4s Kc').score, 'two pair kicker');
  assert.strictEqual(ev('2c 3d Ah Ks Qc Jd 10h').score, ev('4c 5d Ah Ks Qc Jd 10h').score, 'board plays: same straight = tie');
  assert(ev('Ac Kd Qh Js 9c 8d 2h').score > ev('Ac Kd Qh Js 8c 7d 2h').score, 'high card fifth kicker');
});

t('hand names and best five cards', () => {
  assert.strictEqual(E.pokerHandName(ev('Ah Kh Qh Jh 10h 2c 3d')), 'Poker królewski');
  assert.strictEqual(E.pokerHandName(ev('Qc Qd 4h 6s Ac 2d 8h')), 'Para: damy');
  assert.strictEqual(E.pokerHandName(ev('Kc Kd Kh 2s 2c 9d 8h')), 'Full: króle i dwójki');
  assert.strictEqual(E.pokerHandName(ev('5c 6d 7h 8s 9c Kd Kh')), 'Strit do dziewiątki');
  const best = E.pokerBestFive(C('2h 7h 9h Jh Kh Ac Ad'));
  assert.strictEqual(best.length, 5);
  assert(best.every(c => c.suit === 'hearts'), 'flush cards chosen');
  assert.strictEqual(E.pokerBestFive(C('Ac Kd Qh Js 10c 2d')).length, 5, 'six cards → five');
});

t('side pots: short all-in, two all-ins and an uncalled excess', () => {
  const pl = P(3, false);
  const st = { total: { p0: 100, p1: 300, p2: 500 }, folded: {}, out: {} };
  const pots = E.pokerPots(pl, st);
  assert.deepStrictEqual(pots.map(x => x.amount), [300, 400, 200]);
  assert.deepStrictEqual(pots.map(x => x.eligible.length), [3, 2, 1]);
  const folded = E.pokerPots(pl, { total: { p0: 50, p1: 200, p2: 200 }, folded: { p0: true }, out: {} });
  assert.deepStrictEqual(folded.map(x => x.amount), [450], 'folded chips stay in the main pot');
});

t('showdown pays main and side pots to the right players, splits ties with the odd chip', () => {
  const pl = P(3, false);
  const base = {
    dealerIdx: 0, chips: { p0: 0, p1: 0, p2: 200 }, total: { p0: 100, p1: 300, p2: 300 }, folded: {}, out: {}, allIn: { p0: true, p1: true },
    board: C('2c 7d 9h Js 3s'), hands: { p0: C('Ac Ad'), p1: C('Kc Kd'), p2: C('Qc Qd') }, bets: {}, handsWon: {}, mode: 'cash', street: 'river'
  };
  const r = E.pokerShowdown(pl, base);
  assert.strictEqual(r.chips.p0, 300, 'aces win the main pot (3 × 100)');
  assert.strictEqual(r.chips.p1, 400, 'kings win the side pot (2 × 200)');
  assert.strictEqual(r.chips.p2, 200, 'queens win nothing');
  const tie = E.pokerShowdown(P(3, false), {
    ...base, chips: { p0: 0, p1: 0, p2: 0 }, total: { p0: 101, p1: 101, p2: 101 }, allIn: {},
    board: C('Ac Kd Qh Js 10s'), hands: { p0: C('2c 3d'), p1: C('4c 5d'), p2: C('6c 7d') }
  });
  assert.strictEqual(tie.chips.p0 + tie.chips.p1 + tie.chips.p2, 303);
  assert.deepStrictEqual([tie.chips.p0, tie.chips.p1, tie.chips.p2].sort(), [101, 101, 101], 'board straight: everyone gets back 101');
});

t('betting: heads-up blinds, SB first preflop, BB first after the flop, BB option, fold ends the hand', () => {
  const pl = P(2, false);
  let st = E.initPokerState(pl, { mode: 'cash', startChips: 1000 });
  assert.strictEqual(st.dealerIdx, 0);
  assert.strictEqual(st.bets.p0, 10, 'dealer posts the small blind heads-up');
  assert.strictEqual(st.bets.p1, 20);
  assert.strictEqual(st.currentTurnIdx, 0, 'small blind acts first preflop');
  st = E.applyPokerAction(pl, st, 'p0', { type: 'call' });
  assert.strictEqual(st.street, 'preflop', 'big blind still has the option');
  assert.strictEqual(st.currentTurnIdx, 1);
  assert.strictEqual(E.applyPokerAction(pl, st, 'p0', { type: 'check' }), null, 'out of turn is rejected');
  st = E.applyPokerAction(pl, st, 'p1', { type: 'check' });
  assert.strictEqual(st.street, 'flop');
  assert.strictEqual(st.board.length, 3);
  assert.strictEqual(st.currentTurnIdx, 1, 'big blind acts first after the flop');
  st = E.applyPokerAction(pl, st, 'p1', { type: 'raise', to: 60 });
  assert.strictEqual(st.currentBet, 60);
  assert.strictEqual(E.pokerLegal(pl, st, 'p0').minTo, 120, 'min re-raise = last raise size');
  st = E.applyPokerAction(pl, st, 'p0', { type: 'fold' });
  assert.strictEqual(st.street, 'handEnd');
  assert.strictEqual(st.result.pots[0].amount, 40, 'the uncalled 60 is returned, not shown as won');
  assert.strictEqual(st.chips.p1, 1020, 'winner collects the pot (20 + 20 + own 60 back) → +20 net');
  assert.strictEqual(st.chips.p0, 980);
  const nx = E.pokerNextHand(pl, st);
  assert.strictEqual(nx.dealerIdx, 1, 'dealer button moves');
});

t('three players: raise reopens action, all-in run-out deals the whole board', () => {
  const pl = P(3, false);
  let st = E.initPokerState(pl, { mode: 'cash', startChips: 500 });
  const first = pl[st.currentTurnIdx].id;
  st = E.applyPokerAction(pl, st, first, { type: 'allin' });
  const steps = [];
  while (st.street !== 'handEnd') {
    if (st.runout) { steps.push(st.board.length); st = E.pokerAdvance(pl, st); continue; }
    st = E.applyPokerAction(pl, st, pl[st.currentTurnIdx].id, { type: 'call' });
  }
  assert.deepStrictEqual(steps, [0, 3, 4, 5], 'cards are revealed street by street');
  assert.strictEqual(st.board.length, 5, 'board is run out');
  assert.strictEqual(st.result.kind, 'showdown');
  assert.strictEqual(Object.values(st.chips).reduce((s, v) => s + v, 0), 1500, 'chips conserved');
});

t('simulation: 280 bot tournaments (2–8 players) conserve chips and always end', () => {
  let hands = 0, maxHands = 0, allins = 0;
  for (let g = 0; g < 280; g++) {
    const n = 2 + (g % 7);
    const pl = P(n, true).map(p => ({ ...p, isBot: true }));
    let st = E.initPokerState(pl, { mode: 'tournament', startChips: 300 + (g % 3) * 200, blindSpeed: ['fast', 'normal', 'slow'][g % 3] });
    const totalChips = n * st.startChips;
    let h = 0;
    for (let step = 0; step < 20000 && st.street !== 'over'; step++) {
      if (st.street === 'handEnd') {
        const sum = Object.values(st.chips).reduce((s, v) => s + v, 0);
        assert.strictEqual(sum, totalChips, `chips changed: ${sum} vs ${totalChips}`);
        assert(Object.values(st.chips).every(v => v >= 0), 'negative stack');
        h++;
        st = E.pokerNextHand(pl, st);
        continue;
      }
      if (st.runout) { st = E.pokerAdvance(pl, st); continue; }
      const id = pl[st.currentTurnIdx].id;
      const lvl = ['easy', 'normal', 'hard'][(g + step) % 3];
      const mv = Math.random() < 0.15 ? [{ type: 'fold' }, { type: 'call' }, { type: 'check' }, { type: 'allin' }, { type: 'raise', to: Math.random() * 400 }][Math.floor(Math.random() * 5)] : E.choosePokerBotAction(pl, st, id, lvl);
      let nx = E.applyPokerAction(pl, st, id, mv);
      if (!nx) nx = E.applyPokerAction(pl, st, id, { type: 'fold' });
      assert(nx, 'fold must always be legal for the player to act');
      if (mv && mv.type === 'allin') allins++;
      st = nx;
    }
    assert.strictEqual(st.street, 'over', `tournament ${g} did not finish`);
    assert(st.over, 'a winner is known');
    assert.strictEqual(st.chips[st.over], totalChips, 'the winner holds every chip');
    const places = pl.filter(p => p.id !== st.over).map(p => st.places[p.id]).sort((x, y) => x - y);
    assert.deepStrictEqual(places, Array.from({ length: n - 1 }, (_, i) => i + 2), 'everyone else gets a distinct place 2..n');
    hands += h; maxHands = Math.max(maxHands, h);
  }
  console.log(`     avg hands/tournament ${(hands / 280).toFixed(1)}, longest ${maxHands}, random all-ins ${allins}`);
});

t('cash game: a busted player buys back in and the game never ends on its own', () => {
  const pl = P(2, true).map(p => ({ ...p, isBot: true }));
  let st = E.initPokerState(pl, { mode: 'cash', startChips: 100 });
  let rebuys = 0;
  for (let i = 0; i < 3000; i++) {
    if (st.street === 'handEnd') { st = E.pokerNextHand(pl, st); continue; }
    if (st.runout) { st = E.pokerAdvance(pl, st); continue; }
    const id = pl[st.currentTurnIdx].id;
    st = E.applyPokerAction(pl, st, id, { type: 'allin' }) || E.applyPokerAction(pl, st, id, { type: 'call' });
  }
  rebuys = Object.values(st.rebuys).reduce((s, v) => s + v, 0);
  assert(rebuys > 0, 'someone rebought');
  assert.notStrictEqual(st.street, 'over');
});

t('odds: equity, outs and advice are sane', () => {
  const aa = E.pokerSimulate(C('Ac Ad'), [], 1, 6000).equity;
  assert(aa > 0.81 && aa < 0.89, `AA vs one random hand ≈ 85%, got ${aa}`);
  const seven2 = E.pokerSimulate(C('7c 2d'), [], 1, 6000).equity;
  assert(seven2 > 0.30 && seven2 < 0.40, `72o ≈ 35%, got ${seven2}`);
  const multi = E.pokerSimulate(C('Ac Ad'), [], 4, 4000).equity;
  assert(multi < aa - 0.15, 'more opponents, less equity');
  const fd = E.pokerOuts(C('Ah 9h'), C('2h 7h Kc'));
  assert.strictEqual(fd.byCat[5], 9, `flush draw: 9 outs to a flush, got ${JSON.stringify(fd.byCat)}`);
  assert.strictEqual(fd.byCat[1], 6, 'plus 6 cards that pair the ace or the nine');
  assert.strictEqual(fd.count, 15);
  const pure = E.pokerOuts(C('Ah 9h'), C('2h 7h Ac'));
  assert.strictEqual(pure.byCat[5], 9);
  const oesd = E.pokerOuts(C('8c 9d'), C('10h Js 2c'));
  assert.strictEqual(oesd.byCat[4], 8, `open-ended straight draw: 8 outs to a straight, got ${JSON.stringify(oesd.byCat)}`);
  const nine = 9 / 47;
  assert(Math.abs((1 - (38 / 47) * (37 / 46)) - 0.35) < 0.01, 'rule of thumb: 9 outs ≈ 35% by the river');
  assert(nine > 0.19 && nine < 0.2);
  const sim = E.pokerSimulate(C('Ah Kh'), C('Qh Jh 2c'), 2, 2000);
  assert(Math.abs(sim.cats.reduce((s, v) => s + v, 0) - 1) < 1e-9, 'category chances add up to 100%');
  assert(E.pokerChen(C('Ac Ad')) === 20 && E.pokerChen(C('7c 2d')) <= 0, 'Chen: AA = 20, 72o ≤ 0');
  const L = o => ({ toCall: 0, callAmt: 0, canRaise: true, minTo: 40, maxTo: 900, bet: 0, stack: 900, pot: 200, winnable: 200, ...o });
  const adv = (eq, l, extra = {}) => E.pokerAdvice({ eq, L: L(l), nOpp: 1, street: 'flop', bb: 20, currentBet: l.toCall || 0, ...extra }).action;
  assert.strictEqual(adv(0.2, { toCall: 100, callAmt: 100, winnable: 200 }), 'fold', '20% against a 33% price');
  assert.strictEqual(adv(0.45, { toCall: 50, callAmt: 50, winnable: 250 }), 'call', '45% against a 17% price');
  assert.strictEqual(adv(0.85, {}), 'raise', 'a strong favourite bets');
  assert.strictEqual(adv(0.3, {}), 'check', 'free card with a weak hand');
});

t('analysis for the player uses only their own cards', () => {
  const pl = P(3, false);
  const st = E.initPokerState(pl, { mode: 'cash', startChips: 1000 });
  const me = pl[st.currentTurnIdx].id;
  const an = E.pokerAnalysis(pl, st, me, 400);
  assert(an && an.sim.equity >= 0 && an.sim.equity <= 1);
  assert.strictEqual(an.nOpp, 2);
  assert(['fold', 'call', 'raise', 'check'].includes(an.advice.action));
  const t0 = Date.now(); E.pokerAnalysis(pl, st, me, 1500);
  console.log(`     1500-iteration analysis with 2 rivals: ${Date.now() - t0} ms`);
});

t('fast evaluator gives exactly the same score as the full one', () => {
  const deck = []; for (const s of E.SUITS) for (const r of E.RANKS) deck.push({ rank: r, suit: s });
  for (let i = 0; i < 60000; i++) {
    const seen = new Set(); while (seen.size < 5 + (i % 3)) seen.add(Math.floor(Math.random() * 52));
    const cards = [...seen].map(k => deck[k]);
    assert.strictEqual(E.pokerFastScore(cards.map(E.pokerCardInt), cards.length), E.pokerEval(cards).score, JSON.stringify(cards));
  }
});

t('short all-in does not reopen raising, but still has to be called', () => {
  const pl = P(3, false);
  let st = E.initPokerState(pl, { mode: 'cash', startChips: 1000 });
  st = { ...st, chips: { ...st.chips, p1: 45 } }; // mała ciemna ma tylko 45 + 10 w grze
  st = E.applyPokerAction(pl, st, 'p0', { type: 'raise', to: 40 });
  st = E.applyPokerAction(pl, st, 'p1', { type: 'allin' }); // 55 — podbicie tylko o 15
  assert.strictEqual(st.currentBet, 55);
  assert(E.pokerLegal(pl, st, 'p2').canRaise, 'the big blind has not acted yet, may raise');
  st = E.applyPokerAction(pl, st, 'p2', { type: 'call' });
  const L = E.pokerLegal(pl, st, 'p0');
  assert.strictEqual(L.toCall, 15);
  assert.strictEqual(L.canRaise, false, 'p0 already acted — only call or fold');
  assert.strictEqual(E.applyPokerAction(pl, st, 'p0', { type: 'raise', to: 200 }), null);
});

t('short stack: price counts only the chips that can be won', () => {
  const pl = P(3, false);
  let st = E.initPokerState(pl, { mode: 'cash', startChips: 1000 });
  st = { ...st, chips: { ...st.chips, p2: 30 } }; // duża ciemna: 20 w grze + 30
  st = E.applyPokerAction(pl, st, 'p0', { type: 'allin' });
  st = E.applyPokerAction(pl, st, 'p1', { type: 'allin' });
  const L = E.pokerLegal(pl, st, 'p2');
  assert.strictEqual(L.pot, 2020);
  assert.strictEqual(L.callAmt, 30);
  assert.strictEqual(L.winnable, 120, '50 + 50 from the rivals and my 20');
  assert.strictEqual(L.canRaise, false, 'nobody left to answer a raise');
});

t('open cards: exact chances add up to 100% and match known odds', () => {
  const pre = E.pokerOpenOdds({ a: C('Ac Ad'), b: C('Kc Kd') }, []);
  assert(pre.a > 0.79 && pre.a < 0.85, `AA vs KK ≈ 82%, got ${pre.a}`);
  const turn = E.pokerOpenOdds({ a: C('Ac Ad'), b: C('Kc Kd') }, C('2h 7s 9d Jc'));
  assert(Math.abs(turn.b - 2 / 44) < 1e-9, 'two kings left out of 44 cards');
  assert(Math.abs(turn.a + turn.b - 1) < 1e-9);
});

t('opponents who raise lower my chances, opponents who check raise them', () => {
  const hole = C('Ah 9s'), board = C('9d 5c 2h');
  const eq = post => E.pokerSimulate(hole, board, [{ pre: 0, post }], 8000).equity;
  const raised = eq(4), plain = eq(0), checked = eq(-1.1);
  assert(raised < plain - 0.08 && checked > plain + 0.02, `raise ${raised}, nothing ${plain}, check ${checked}`);
});

t('following the helper wins clearly more often than chance against easy bots', () => {
  const pl = P(4, true).map(p => ({ ...p, isBot: true }));
  const adv = { ...E.POKER_ADVICE_STYLE, iters: 150 }, easy = { ...E.POKER_BOT_STYLE.easy, iters: 100 };
  let wins = 0; const games = 160;
  for (let g = 0; g < games; g++) {
    let st = E.initPokerState(pl, { mode: 'tournament', startChips: 1000, blindSpeed: 'normal' });
    for (let k = 0; k < 20000 && st.street !== 'over'; k++) {
      if (st.street === 'handEnd') st = E.pokerNextHand(pl, st);
      else if (st.runout) st = E.pokerAdvance(pl, st);
      else { const id = pl[st.currentTurnIdx].id; st = E.applyPokerAction(pl, st, id, E.choosePokerBotAction(pl, st, id, id === 'p0' ? adv : easy)) || E.applyPokerAction(pl, st, id, { type: 'fold' }); }
    }
    if (st.over === 'p0') wins++;
  }
  console.log(`     helper vs 3 easy bots: ${Math.round((100 * wins) / games)}% of ${games} tournaments (chance = 25%)`);
  assert(wins / games > 0.4, `helper won only ${wins}/${games}`);
});

t('a full table of 8: blinds left of the dealer, betting goes round in seat order, quick enough for a phone', () => {
  const pl = P(8, true).map(p => ({ ...p, isBot: true }));
  let st = E.initPokerState(pl, { mode: 'tournament', startChips: 1000, blindSpeed: 'normal' });
  const d = st.dealerIdx;
  assert.strictEqual(st.bets[pl[(d + 1) % 8].id], st.sb, 'small blind sits next to the dealer');
  assert.strictEqual(st.bets[pl[(d + 2) % 8].id], st.bb, 'big blind sits next to the small blind');
  const order = [];
  const an0 = Date.now(); E.pokerAnalysis(pl, st, pl[st.currentTurnIdx].id, 2500); const anMs = Date.now() - an0;
  const b0 = Date.now();
  for (let i = 0; i < 6; i++) { const id = pl[st.currentTurnIdx].id; order.push(st.currentTurnIdx); E.choosePokerBotAction(pl, st, id, 'hard'); st = E.applyPokerAction(pl, st, id, { type: 'call' }); }
  const botMs = (Date.now() - b0) / 6;
  assert.deepStrictEqual(order, Array.from({ length: 6 }, (_, i) => (d + 3 + i) % 8), 'everyone acts once, clockwise');
  const seen = new Set(pl.flatMap(p => st.hands[p.id].map(c => c.id)));
  assert.strictEqual(seen.size, 16, 'sixteen different hole cards');
  console.log(`     8 players: helper ${anMs} ms, hard bot ${botMs.toFixed(0)} ms per move`);
  assert(anMs < 1500 && botMs < 400, 'too slow for a phone');
});

t('following the helper beats chance at a full table of 8', () => {
  const pl = P(8, true).map(p => ({ ...p, isBot: true }));
  const adv = { ...E.POKER_ADVICE_STYLE, iters: 90 }, easy = { ...E.POKER_BOT_STYLE.easy, iters: 60 };
  let top = 0; const games = 60;
  for (let g = 0; g < games; g++) {
    let st = E.initPokerState(pl, { mode: 'tournament', startChips: 1000, blindSpeed: 'normal' });
    for (let k = 0; k < 40000 && st.street !== 'over'; k++) {
      if (st.street === 'handEnd') st = E.pokerNextHand(pl, st);
      else if (st.runout) st = E.pokerAdvance(pl, st);
      else { const id = pl[st.currentTurnIdx].id; st = E.applyPokerAction(pl, st, id, E.choosePokerBotAction(pl, st, id, id === 'p0' ? adv : easy)) || E.applyPokerAction(pl, st, id, { type: 'fold' }); }
    }
    if (st.over === 'p0') top++;
  }
  console.log(`     helper vs 7 easy bots: ${Math.round((100 * top) / games)}% of ${games} tournaments (chance = 12.5%)`);
  assert(top / games > 0.2, `helper won only ${top}/${games}`);
});

t('replay: every hand of 160 random tournaments and cash games is rebuilt chip for chip', () => {
  let hands = 0, steps = 0, open = 0; const graded = { good: 0, ok: 0, bad: 0 };
  for (let g = 0; g < 160; g++) {
    const n = 2 + (g % 7), pl = P(n, true).map(p => ({ ...p, isBot: true })), cash = g % 4 === 0;
    let st = E.initPokerState(pl, { mode: cash ? 'cash' : 'tournament', startChips: 200 + (g % 3) * 300, blindSpeed: 'fast' });
    for (let step = 0; step < 4000 && st.street !== 'over' && st.handNo < 26; step++) {
      if (st.street === 'handEnd') {
        // Zapis przechodzi przez JSON (localStorage) i przez Firestore: bez undefined i zagnieżdżonych tablic.
        const full = JSON.parse(JSON.stringify(E.pokerHandRecord(pl, st, 'p0', false))), online = E.pokerHandRecord(pl, st, 'p0', true);
        assert(!JSON.stringify(st.log).includes('[['), 'no nested arrays in the log');
        const fr = E.pokerReplay(full), fo = E.pokerReplay(online);
        assert(fr, `hand ${st.handNo} of game ${g} could not be replayed`);
        assert(fo && fo.length === fr.length, 'online record (hidden cards) replays the same way');
        const end = fr[fr.length - 1];
        assert.strictEqual(end.kind, 'end');
        assert.deepStrictEqual(end.st.result.winnings, st.result.winnings);
        assert.deepStrictEqual(end.st.board.map(c => c.id), st.board.map(c => c.id));
        assert.strictEqual(fr.filter(f => f.kind === 'act').length, st.log.acts.length, 'one frame per action');
        const total = f => Object.values(f.st.chips).reduce((a, v) => a + v, 0) + (f.st.street === 'handEnd' ? 0 : Object.values(f.st.total).reduce((a, v) => a + v, 0));
        fr.forEach(f => assert.strictEqual(total(f), total(fr[0]), 'chips are conserved in every frame'));
        Object.keys(online.hands).forEach(id => assert(id === 'p0' || st.result.shown[id], 'online record must not keep unseen cards'));
        fr.filter(f => f.act && f.act.id === 'p0').slice(0, 2).forEach(f => { const gr = E.pokerGrade(full.players, f, 60); assert(gr && gr.text && graded[gr.grade] != null, 'my moves are graded'); graded[gr.grade]++; });
        if (fr.some(f => f.kind === 'open')) open++;
        hands++; steps += fr.length; st = E.pokerNextHand(pl, st); continue;
      }
      if (st.runout) { st = E.pokerAdvance(pl, st); continue; }
      const id = pl[st.currentTurnIdx].id;
      const mv = Math.random() < 0.35 ? [{ type: 'fold' }, { type: 'call' }, { type: 'check' }, { type: 'allin' }, { type: 'raise', to: Math.random() * 400 }][Math.floor(Math.random() * 5)] : E.choosePokerBotAction(pl, st, id, { ...E.POKER_BOT_STYLE.easy, iters: 30 });
      st = E.applyPokerAction(pl, st, id, mv) || E.applyPokerAction(pl, st, id, { type: 'fold' });
    }
  }
  console.log(`     ${hands} hands, ${(steps / hands).toFixed(1)} steps each, ${open} with open cards; grades ${JSON.stringify(graded)}`);
  assert(hands > 800 && open > 50);
});

t('replay: a damaged or old record is refused instead of showing a wrong hand', () => {
  const pl = P(3, true);
  let st = E.initPokerState(pl, { mode: 'tournament', startChips: 1000 });
  while (st.street !== 'handEnd') st = st.runout ? E.pokerAdvance(pl, st) : E.applyPokerAction(pl, st, pl[st.currentTurnIdx].id, { type: 'call' }) || E.applyPokerAction(pl, st, pl[st.currentTurnIdx].id, { type: 'fold' });
  const rec = E.pokerHandRecord(pl, st, 'p0', false);
  assert(E.pokerReplay(rec));
  assert.strictEqual(E.pokerReplay({ ...rec, acts: rec.acts.slice(0, -1) }), null, 'missing action');
  assert.strictEqual(E.pokerReplay({ ...rec, end: { ...rec.end, p0: rec.end.p0 + 5 } }), null, 'wrong chips');
  assert.strictEqual(E.pokerHandRecord(pl, { ...st, log: undefined }, 'p0', false), null, 'hand started in an older version');
});

t('replay: grading judges the decision, not the result', () => {
  const pl = P(2, false), base = { ...E.initPokerState(pl, { mode: 'cash', startChips: 1000 }), street: 'river', bets: { p1: 100 }, total: { p0: 100, p1: 200 }, chips: { p0: 900, p1: 800 }, currentBet: 100, minRaise: 100, acted: { p1: true }, aggr: {}, currentTurnIdx: 0, board: C('Ah Kd 7c 5s 2d') };
  const grade = (hole, act, over = {}) => E.pokerGrade(pl, { before: { ...base, hands: { p0: C(hole), p1: C('Qs Js') }, ...over }, act: { id: 'p0', ...act } }).grade;
  assert.strictEqual(grade('As Ac', { type: 'fold', to: 0 }), 'bad', 'folding three aces');
  assert.strictEqual(grade('3h 4c', { type: 'fold', to: 0 }, { board: C('Ah Kd 9c 9s Qd') }), 'good', 'folding nothing');
  assert.strictEqual(grade('3h 4c', { type: 'call', to: 400 }, { board: C('Ah Kd 9c 9s Qd'), bets: { p1: 400 }, total: { p0: 100, p1: 500 }, chips: { p0: 900, p1: 500 }, currentBet: 400 }), 'bad', 'calling a big bet with nothing');
  assert.strictEqual(grade('As Ac', { type: 'raise', to: 300 }), 'good', 'raising the best hand');
  const free = { bets: {}, total: { p0: 100, p1: 100 }, currentBet: 0, chips: { p0: 900, p1: 900 } };
  assert.strictEqual(grade('3h 4c', { type: 'fold', to: 0 }, { ...free, board: C('Ah Kd 9c 9s Qd') }), 'bad', 'folding when checking is free');
  assert.strictEqual(grade('3h 4c', { type: 'check', to: 0 }, { ...free, board: C('Ah Kd 9c 9s Qd') }), 'good', 'checking with nothing');
  assert.strictEqual(grade('3h 4c', { type: 'raise', to: 900 }, { ...free, board: C('Ah Kd 9c 9s Qd') }), 'bad', 'shoving with nothing');
});

t('replay: following the helper is graded as good, easy bots make visibly more mistakes than hard ones', () => {
  const pl = P(4, true).map(p => ({ ...p, isBot: true }));
  const run = (who, games) => {
    const c = { good: 0, ok: 0, bad: 0 };
    for (let g = 0; g < games; g++) {
      let st = E.initPokerState(pl, { mode: 'tournament', startChips: 1000, blindSpeed: 'normal' });
      for (let k = 0; k < 4000 && st.street !== 'over' && st.handNo < 25; k++) {
        if (st.street === 'handEnd') { E.pokerReplay(E.pokerHandRecord(pl, st, 'p0', false)).filter(f => f.act && f.act.id === 'p0').forEach(f => { c[E.pokerGrade(pl, f, 2500).grade]++; }); st = E.pokerNextHand(pl, st); continue; }
        if (st.runout) { st = E.pokerAdvance(pl, st); continue; }
        const id = pl[st.currentTurnIdx].id; let mv;
        if (id === 'p0' && who === 'helper') { const a = E.pokerAnalysis(pl, st, id, 2500).advice; mv = a.allin ? { type: 'allin' } : { type: a.action, to: a.to }; }
        else mv = E.choosePokerBotAction(pl, st, id, id === 'p0' ? who : 'normal');
        st = E.applyPokerAction(pl, st, id, mv) || E.applyPokerAction(pl, st, id, { type: 'fold' });
      }
    }
    const n = c.good + c.ok + c.bad; return { good: c.good / n, bad: c.bad / n, n };
  };
  const h = run('helper', 30), hard = run('hard', 30), easy = run('easy', 40);
  console.log(`     good moves: helper ${(h.good * 100).toFixed(1)}%, hard ${(hard.good * 100).toFixed(0)}%, easy ${(easy.good * 100).toFixed(0)}%; mistakes: ${(h.bad * 100).toFixed(1)}% / ${(hard.bad * 100).toFixed(1)}% / ${(easy.bad * 100).toFixed(1)}%`);
  assert(h.good > 0.985 && h.bad < 0.005, 'the replay must not criticise its own advice');
  assert(easy.bad > hard.bad * 2, 'grades should tell weak play from strong play');
});

console.log(`\n${groups} test groups passed`);
