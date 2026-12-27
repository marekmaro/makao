// Makao na telefonie 360×698 w ciasnych chwilach: przycisk MAKAO!, STOP MAKAO (także dwa naraz), żądany kolor, postój, pasek wariantów.
// Karty są podstawione, więc wynik nie zależy od rozdania. Ręka i przyciski muszą być widoczne bez przewijania.
const { serve, setup, chromium, S, APP } = require('./harness');
(async () => {
  const srv = await serve(APP, 8341); const b = await chromium.launch(); let ok = true; const KEY = 'paw_deck_active_session_v1';
  const one = async (players, st) => {
    const ctx = await b.newContext({ viewport: { width: 360, height: 698 }, serviceWorkers: 'block' }); await setup(ctx, APP + '/index.html');
    const page = await ctx.newPage(); page.on('pageerror', e => { ok = false; console.log('PAGEERROR', e.message); });
    await page.goto('http://localhost:8341/'); await page.waitForSelector('#root header', { timeout: 60000 });
    await page.getByRole('button', { name: 'Makao', exact: true }).click(); await page.waitForTimeout(150); await page.getByText(/^Graj z bot/).click(); await page.waitForTimeout(1500);
    await page.evaluate(([k, n, st]) => { const s = JSON.parse(localStorage.getItem(k)), r = s.room, m = r.makao; const me = r.players[0].id; let i = 0; const c = (rank, suit) => ({ id: 'q' + i++, rank, suit });
      while (r.players.length < n) { const id = 'bx' + r.players.length; r.players.push({ ...r.players[1], id, name: 'Bot Nazwany ' + r.players.length }); }
      r.players.forEach((p, j) => { if (j) m.hands[p.id] = st.sleep >= j ? [c('5', 'hearts')] : [c('5', 'hearts'), c('6', 'hearts'), c('K', 'clubs')]; });
      m.hands[me] = [c('9', 'spades'), c('9', 'clubs'), c('9', 'hearts'), c('9', 'diamonds'), c('K', 'diamonds')].slice(st.declare ? 0 : 3); if (!st.declare) m.hands[me].push(c('5', 'clubs'), c('6', 'clubs'));
      m.discardPile = [c('10', 'spades')]; m.currentTurnIdx = 0; m.demandedSuit = st.suit ? 'spades' : null; m.saidMakao = {}; m.pendingDraw = 0; m.pendingSkip = st.skip ? 2 : 0; if (st.skip) m.discardPile = [c('4', 'spades')]; if (st.skip) m.hands[me] = [c('4', 'hearts'), c('9', 'clubs')];
      if (st.rules) r.makaoRules = { ...r.makaoRules, ...st.rules };
      if (st.penalty) r.players.forEach(p => { p.penalty = 88; });
      s.savedAt = Date.now(); localStorage.setItem(k, JSON.stringify(s)); location.reload(); }, [KEY, players, st]);
    await page.locator('.hand-fit').waitFor({ timeout: 60000 }); await page.waitForTimeout(450);
    const m = await page.evaluate(() => {
      const box = e => e.getBoundingClientRect(), all = q => [...document.querySelectorAll(q)], t = box(document.querySelector('.emerald-table'));
      const clash = all('.seat').filter(x => { const c = x.querySelector('.seat-count'), w = x.querySelector('.seat-status'); return c && w && w.innerText.trim() && box(c).right > box(w).left + 2; }).length;
      const btns = all('.makao-actions .tactile-btn, .stop-row .tactile-btn');
      return { bottom: Math.round(Math.max(...all('.hand-fit .playing-card').map(e => box(e).bottom))), inside: btns.every(e => box(e).left >= t.left - 1 && box(e).right <= t.right + 1), clash, btns: btns.map(e => e.innerText.replace(/\s+/g, ' ').trim()).join(' | ') };
    });
    await page.screenshot({ path: `${S}/mk-${players}-${st.n}.png` });
const good = m.bottom <= 698 && m.inside && m.clash === 0; if (!good) ok = false;
    console.log(`  ${good ? '✓' : '✗'} ${players} os., ${st.n}: ręka do ${m.bottom}/698${m.inside ? '' : ', przyciski poza stołem'}${m.clash ? ', napis na liczbie kart' : ''} — ${m.btns}`); await ctx.close();
  };
  const ST = [{ n: 'makao', declare: 1 }, { n: 'stop', sleep: 1 }, { n: 'stop+makao+kolor', sleep: 1, declare: 1, suit: 1 }, { n: 'stop2', sleep: 2, declare: 1, suit: 1 }, { n: 'stop+zasady', sleep: 1, declare: 1, suit: 1, rules: { chaos: true, blitz: true, pointsMode: true } }, { n: 'postoj', skip: 1 }, { n: 'zasady', declare: 1, rules: { chaos: true, blitz: true, pointsMode: true }, penalty: 1 }];
  const list = [2, 4, 6, 8, 10].flatMap(n => ST.filter(s => !(n === 2 && s.sleep === 2)).map(s => [n, s]));
  await Promise.all([0, 1, 2].map(async w => { for (let i = w; i < list.length; i += 3) await one(...list[i]).catch(e => { ok = false; console.log('  ✗', list[i][0], list[i][1].n, e.message.slice(0, 160)); }); }));
  console.log(ok ? 'ALL OK' : 'PROBLEMS FOUND'); await b.close(); srv.close(); process.exit(ok ? 0 : 1);
})();
