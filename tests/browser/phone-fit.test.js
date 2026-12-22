// Czy na telefonie 360×698 (Android z paskami systemu) widać bez przewijania całą rękę i przyciski ruchu.
const { serve, setup, chromium, S, APP } = require('./harness');
(async () => {
  const srv = await serve(APP, 8307); const b = await chromium.launch(); let ok = true;
  const KEY = 'paw_deck_active_session_v1';
  const check = async (title, players) => {
    // Świeży kontekst na każdy stół: aplikacja celowo wznawia zapisaną partię.
    const ctx = await b.newContext({ viewport: { width: 360, height: 698 }, serviceWorkers: 'block' });
    await setup(ctx, APP + '/index.html');
    await ctx.addInitScript(n => { try { localStorage.setItem('asy_wasy_poker_v1', JSON.stringify({ bots: n - 1 })); } catch (e) {} }, players);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('http://localhost:8307/'); await page.waitForSelector('#root header', { timeout: 60000 });
    await page.getByRole('button', { name: title, exact: true }).click(); await page.waitForTimeout(150);
    const home = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.play-alt button')].map(e => e.getBoundingClientRect().bottom)));
    await page.getByText('Graj z botem').click(); await page.waitForTimeout(1500);
    const poker = /Poker/.test(title);
    if (players > 2 && !poker) {
      await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.room.status = 'lobby'; ['makao', 'saboteur', 'rummy', 'poker'].forEach(g => { s.room[g] = null; }); s.room.players = s.room.players.slice(0, 1); s.screen = 'lobby'; localStorage.setItem(k, JSON.stringify(s)); location.reload(); }, KEY);
      for (let i = 1; i < players; i++) await page.getByText('+ Dodaj Bota AI').click();
      await page.getByText('Rozpocznij grę teraz').click(); await page.waitForTimeout(800);
    }
    if (poker) for (let i = 0; i < 60 && !(await page.locator('.poker-actions').count()); i++) await page.waitForTimeout(250);
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(100);
    const m = await page.evaluate(() => {
      const r = s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect());
      const need = r('.hand-fit .playing-card, .rummy-hand .playing-card, .rummy-actions, .hand-fan > *, .poker-hole .playing-card, .poker-actions, .emerald-table .tactile-btn');
      return { bottom: Math.round(Math.max(...need.map(x => x.bottom))), hand: r('.hand-fit .playing-card, .rummy-hand .playing-card').map(x => Math.round(x.right)), wide: document.documentElement.scrollWidth, top: scrollY };
    });
    if (poker) { await page.locator('.poker-actions .btn-gold').click(); m.raise = Math.round((await page.locator('.poker-raise').boundingBox().then(x => x.y + x.height))); }
    const last = m.hand.length && m.hand.length <= 10 ? Math.max(...m.hand) : 0;
    const good = m.top === 0 && m.bottom <= 698 && (m.raise || 0) <= 698 && m.wide <= 360 && home <= 698 && last <= 356 && !errs.length;
    if (!good) ok = false;
    await page.screenshot({ path: `${S}/fit-${title.slice(0, 5)}-${players}.png` });
    console.log(`  ${good ? '✓' : '✗'} ${title}, ${players} os.: najniższy element ${m.bottom}/698${m.raise ? `, panel podbicia ${m.raise}` : ''}, menu ${Math.round(home)}${last ? `, prawy brzeg ręki ${last}/360 (${m.hand.length} kart)` : ''} ${errs.join('|')}`);
    await ctx.close();
  };
  for (const [t, ns] of [['Makao', [2, 4, 6]], ['Kocia Ekipa vs Psy', [2, 4]], ['Remik Klubowy', [2, 4]], ["Poker Texas Hold'em", [2, 4, 6]]]) for (const n of ns) await check(t, n);
  console.log(ok ? 'ALL OK' : 'PROBLEMS FOUND'); await b.close(); srv.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.error('PHONE-FIT FAILED', e.message.slice(0, 400)); process.exit(1); });
