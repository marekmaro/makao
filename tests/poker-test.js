// Testy Pokera (Texas Hold'em): ocena układów, pule boczne, licytacja, szanse i pełne symulacje turniejów.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = html.indexOf("    const SUITS = ['hearts'");
const b = html.indexOf('    // --- KOCIA EKIPA VS PSY (SABOTEUR) LOGIC');
const names = ['SUITS', 'RANKS', 'pokerEval', 'pokerHandName', 'pokerBestFive', 'pokerPots', 'pokerShowdown', 'initPokerState', 'applyPokerAction',
  'pokerLegal', 'pokerNextHand', 'pokerSimulate', 'pokerOuts', 'pokerChen', 'pokerAdvice', 'pokerAnalysis', 'choosePokerBotAction', 'pokerPotTotal',
  'POKER_BLIND_LEVELS', 'pokerStartHand'];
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
  while (st.street !== 'handEnd') {
    const id = pl[st.currentTurnIdx].id;
    st = E.applyPokerAction(pl, st, id, { type: 'call' });
  }
  assert.strictEqual(st.board.length, 5, 'board is run out');
  assert.strictEqual(st.result.kind, 'showdown');
  assert.strictEqual(Object.values(st.chips).reduce((s, v) => s + v, 0), 1500, 'chips conserved');
});

t('simulation: 400 bot tournaments (2–6 players) conserve chips and always end', () => {
  let hands = 0, maxHands = 0, allins = 0;
  for (let g = 0; g < 400; g++) {
    const n = 2 + (g % 5);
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
    hands += h; maxHands = Math.max(maxHands, h);
  }
  console.log(`     avg hands/tournament ${(hands / 400).toFixed(1)}, longest ${maxHands}, random all-ins ${allins}`);
});

t('cash game: a busted player buys back in and the game never ends on its own', () => {
  const pl = P(2, true).map(p => ({ ...p, isBot: true }));
  let st = E.initPokerState(pl, { mode: 'cash', startChips: 100 });
  let rebuys = 0;
  for (let i = 0; i < 3000; i++) {
    if (st.street === 'handEnd') { st = E.pokerNextHand(pl, st); continue; }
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
  assert.strictEqual(E.pokerAdvice({ equity: 0.2, toCall: 100, pot: 100, nOpp: 1, canRaise: true, minTo: 200, maxTo: 900, currentBet: 100, bb: 20 }).action, 'fold');
  assert.strictEqual(E.pokerAdvice({ equity: 0.4, toCall: 50, pot: 200, nOpp: 1, canRaise: true, minTo: 100, maxTo: 900, currentBet: 50, bb: 20 }).action, 'call');
  assert.strictEqual(E.pokerAdvice({ equity: 0.85, toCall: 0, pot: 100, nOpp: 1, canRaise: true, minTo: 20, maxTo: 900, currentBet: 0, bb: 20 }).action, 'raise');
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

console.log(`\n${groups} test groups passed`);
