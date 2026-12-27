// Powtórka rozdania w Pokerze: zapis, krok po kroku, ocena ruchów, pauza gry, wybór rozdania, układ na telefonie 360×698.
const { serve, setup, chromium, S, APP } = require('./harness');
const KEY = 'paw_deck_active_session_v1', HANDS = 'asy_wasy_hands_v1', SHOT = process.env.SHOTS || S;
(async () => {
  const srv = await serve(APP, 8361); const b = await chromium.launch(); let ok = true;
  const line = (good, t) => { if (!good) ok = false; console.log(`  ${good ? '✓' : '✗'} ${t}`); };
  const live = page => page.evaluate(k => { const r = JSON.parse(localStorage.getItem(k)).room; return { no: r.poker.handNo, street: r.poker.street, chips: r.poker.chips, ids: r.players.map(p => p.id), names: r.players.map(p => p.name.replace(/^Bot /, '')), status: r.status }; }, KEY);
  const saved = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), HANDS);
  const open = async (n, theme, cfg = {}) => {
    const ctx = await b.newContext({ viewport: { width: 360, height: 698 }, deviceScaleFactor: Number(process.env.DPR) || 1, serviceWorkers: 'block' });
    await setup(ctx, APP + '/index.html');
    await ctx.addInitScript(([t, c]) => { if (t) localStorage.setItem('paw_deck_theme', t); if (!localStorage.getItem('asy_wasy_poker_v1')) localStorage.setItem('asy_wasy_poker_v1', c); const st = window.setTimeout, si = window.setInterval; window.setTimeout = (f, d, ...a) => st(f, d >= 300 ? d / 5 : d, ...a); window.setInterval = (f, d, ...a) => si(f, d >= 300 ? d / 5 : d, ...a); }, [theme, JSON.stringify({ bots: n - 1, startChips: 2000, ...cfg })]);
    const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load|BABEL/.test(m.text())) page.errs.push(m.text().slice(0, 200)); });
    await page.goto('http://localhost:8361/'); await page.waitForSelector('#root header', { timeout: 60000 });
    await page.getByRole('button', { name: "Poker Texas Hold'em", exact: true }).click(); await page.waitForTimeout(100);
    await page.getByText(/^Graj z bot/).click(); await page.locator('.pk-table').waitFor();
    return page;
  };
  // Gra do końca rozdania; plan: co kliknąć w kolejnych ruchach (domyślnie sprawdzam / czekam).
  const playHand = async (page, plan = []) => {
    let moves = 0;
    for (let i = 0; i < 600; i++) {
      if (await page.locator('.poker-result').count()) return moves;
      if (await page.locator('.poker-actions').count()) {
        // Na cudze va banque pasujemy, żeby turniej nie skończył się w pierwszym rozdaniu.
        const want = plan[moves] || /Sprawdzam(?![\s\S]*całość)|Czekam/;
        const btn = page.locator('.poker-actions button', { hasText: want });
        await (await btn.count() ? btn.first() : page.locator('.poker-actions button').first()).click().catch(() => {});
        moves++; await page.waitForTimeout(60);
      }
      await page.waitForTimeout(50);
    }
    throw new Error('rozdanie się nie skończyło');
  };
  const fit = page => page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return { bottom: Math.round(r('.rp-ctrl').bottom), top: Math.round(r('.rp-ctrl').top), wide: document.querySelector('.rp-screen').scrollWidth, tall: document.querySelector('.rp-screen').scrollHeight, th: Math.round(r('.rp-text').height), text: document.querySelector('.rp-text').scrollWidth - document.querySelector('.rp-text').clientWidth }; });

  const main = async (n, theme) => {
    const page = await open(n, theme), tag = `${n} graczy`;
    line(!(await page.locator('.rp-open').count()), `${tag}: w pierwszym rozdaniu nie ma jeszcze powtórki`);
    const moves = await playHand(page);
    await page.waitForTimeout(150); await page.screenshot({ path: `${SHOT}/replay-${n}-stol.png` });
    await page.locator('.rp-open').click(); await page.locator('.rp-screen').waitFor();
    const st0 = await live(page), recs = await saved(page), rec = recs[recs.length - 1];
    line(rec && rec.no === st0.no && rec.acts.filter(a => a.id === rec.me).length === moves, `${tag}: zapisane rozdanie ${rec && rec.no}, moje ruchy ${moves}`);
    await page.screenshot({ path: `${SHOT}/replay-${n}-start.png` });
    // Wszystkie kroki po kolei: nic nie skacze i nic nie wychodzi poza ekran, na końcu żetony jak przy stole.
    const steps = await page.locator('.rp-strip').getAttribute('aria-valuemax').then(Number);
    let graded = 0, worst = 0, textMax = 0, tops = new Set(), bad = '';
    for (let i = 1; i <= steps; i++) {
      const m = await fit(page); worst = Math.max(worst, m.tall); textMax = Math.max(textMax, m.th); tops.add(m.top); if (m.wide > 360 || m.text > 1) bad = `krok ${i} za szeroki`;
      if (await page.locator('.rp-text > .rp-badge').count()) { graded++; await page.screenshot({ path: `${SHOT}/replay-${n}-ruch${graded}.png` }); }
      if (Number(await page.locator('.rp-strip').getAttribute('aria-valuenow')) !== i) bad = `krok ${i} nie zgadza się z osią`;
      if (i < steps) await page.getByRole('button', { name: 'Krok dalej' }).click();
    }
    await page.screenshot({ path: `${SHOT}/replay-${n}-koniec.png` });
    line(!bad && worst <= 698 && tops.size === 1, `${tag}: ${steps} kroków, najwyższy widok ${worst}/698, przyciski w ${tops.size} położeniach, opis do ${textMax}/122 ${bad}`);
    line(graded === moves, `${tag}: ocenione ruchy ${graded}/${moves}`);
    const shown = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.rp-screen .pk-seat')].map(e => [e.querySelector('.pk-plate b').innerText.replace('🤖', '').trim(), Number(e.querySelector('.pk-stack').innerText)])));
    const same = st0.ids.every((id, i) => shown[i ? st0.names[i] : 'Ty'] === st0.chips[id]);
    line(same, `${tag}: żetony na końcu powtórki takie jak przy stole${same ? '' : ` ${JSON.stringify(shown)} / ${JSON.stringify(st0)}`}`);
    // Gra czeka (bez sieci), mimo że dawno minął czas na następne rozdanie.
    await page.waitForTimeout(2500);
    line((await live(page)).no === st0.no, `${tag}: gra czeka podczas oglądania`);
    // Karty rywali, oś, klawisze, odtwarzanie.
    await page.keyboard.press('ArrowLeft'); line(Number(await page.locator('.rp-strip').getAttribute('aria-valuenow')) === steps - 1, `${tag}: strzałka cofa o krok`);
    const box = await page.locator('.rp-strip').boundingBox();
    await page.mouse.click(box.x + 4, box.y + 12); const first = await page.locator('.rp-strip').getAttribute('aria-valuenow');
    const hidden = await page.locator('.rp-screen .poker-reveal').count();
    await page.getByRole('button', { name: 'Karty rywali' }).click();
    const peek = await page.locator('.rp-screen .poker-reveal').count(); await page.waitForTimeout(400); await page.screenshot({ path: `${SHOT}/replay-${n}-karty.png` });
    line(first === '1' && hidden === 0 && peek === n - 1, `${tag}: oś wraca na start, karty rywali ${hidden} → ${peek}`);
    await page.getByRole('button', { name: 'Odtwórz' }).click();
    let done = false; for (let i = 0; i < 200 && !done; i++) { await page.waitForTimeout(100); done = await page.locator('.rp-strip').getAttribute('aria-valuenow').then(Number) === steps; }
    line(done, `${tag}: odtwarzanie dochodzi do końca`);
    await page.getByRole('button', { name: /Mój ruch/ }).click(); line(await page.locator('.rp-text > .rp-badge').count() === 1, `${tag}: skok do mojego ruchu`);
    await page.keyboard.press('Escape');
    line(!(await page.locator('.rp-screen').count()), `${tag}: Escape zamyka`);
    for (let i = 0; i < 100 && (await live(page)).no === st0.no; i++) await page.waitForTimeout(100);
    line((await live(page)).no === st0.no + 1, `${tag}: po zamknięciu rusza następne rozdanie`);
    // Druga powtórka w trakcie gry i wybór wcześniejszego rozdania; po odświeżeniu strony lista zostaje.
    await playHand(page, [/^Pas/]); await page.getByRole('button', { name: /Następne rozdanie/ }).click(); await page.waitForTimeout(150); await page.screenshot({ path: `${SHOT}/replay-${n}-wgrze.png` });
    await page.reload(); await page.locator('.pk-table').waitFor({ timeout: 60000 }); await page.locator('.rp-open').click();
    const list = await page.locator('.rp-pick option').allInnerTexts();
    await page.locator('.rp-pick select').selectOption(String(st0.no));
    line(list.length === 2 && await page.locator('.rp-title').innerText() === `Rozdanie ${st0.no}`, `${tag}: po odświeżeniu lista: ${list.join(', ')}`);
    if (page.errs.length) line(false, page.errs.join(' | '));
    await page.context().close();
  };
  // Koniec turnieju: powtórki dostępne z podsumowania, nowa gra zaczyna listę od zera.
  const finish = async () => {
    const page = await open(2, null, { startChips: 500, blindSpeed: 'fast' });
    for (let i = 0; i < 900 && !(await page.getByText('Koniec turnieju!').count()); i++) {
      const g = page.locator('.poker-actions .btn-gold');
      if (await page.locator('.poker-actions').count()) {
        if (await g.count()) { await g.click().catch(() => {}); await page.locator('.poker-preset', { hasText: 'Va banque' }).click().catch(() => {}); await page.locator('.poker-raise .btn-coral').click().catch(() => {}); }
        else await page.locator('.poker-actions button', { hasText: /Sprawdzam|Czekam/ }).first().click().catch(() => {});
      }
      const nx = page.getByRole('button', { name: /Następne rozdanie|Koniec turnieju/ }); if (await nx.count()) await nx.click().catch(() => {});
      await page.waitForTimeout(60);
    }
    const n = (await saved(page)).length;
    await page.getByRole('button', { name: /Powtórki rozdań/ }).click(); await page.locator('.rp-screen').waitFor();
    line(await page.locator('.rp-pick option').count() === n, `podsumowanie: ${n} powtórek`);
    await page.locator('.rp-strip').press('End').catch(() => {}); await page.getByRole('button', { name: 'Zamknij powtórkę' }).click();
    await page.getByRole('button', { name: /Rewanż/ }).click(); await page.locator('.poker-actions, .poker-wait').first().waitFor();
    const clean = !(await page.locator('.rp-open').count()); await playHand(page, [/^Pas/]);
    line(clean && (await saved(page)).length === 1, 'rewanż: lista powtórek zaczyna się od nowa');
    if (page.errs.length) line(false, page.errs.join(' | '));
    await page.context().close();
  };
  // Start z trzema rodzajami ocen naraz (najwięcej treści) ma tę samą wysokość co reszta kroków.
  const crowded = async () => {
    const page = await open(3); await playHand(page); await page.locator('.rp-open').click(); await page.locator('.rp-screen').waitFor();
    const m = await page.evaluate(() => { const now = document.querySelector('.rp-now'), h0 = now.offsetHeight, sum = document.querySelector('.rp-sum'); sum.innerHTML = 'Ruchy: <span class="rp-badge good">✔ 12</span><span class="rp-badge ok">≈ 3</span><span class="rp-badge bad">✖ 2</span>'; return [h0, now.offsetHeight, sum.offsetHeight]; });
    line(m[0] === m[1] && m[2] < 30, `podsumowanie ocen w jednym wierszu (${m.join('/')})`);
    await page.context().close();
  };
  await Promise.all((process.argv[2] ? [main(Number(process.argv[2]))] : [main(8), main(4, 'light'), finish().then(crowded)]).map(x => x.catch(e => line(false, e.message.slice(0, 300)))));
  console.log(ok ? 'ALL OK' : 'PROBLEMS FOUND'); await b.close(); srv.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.error('POKER-REPLAY FAILED', e.message.slice(0, 400)); process.exit(1); });
