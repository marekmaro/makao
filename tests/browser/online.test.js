// Makao online: stół, dołączenie kodem, start, ruchy obu graczy, czat i powrót po odświeżeniu.
const { serve, setup, chromium, S, APP } = require('./harness');
(async () => {
  const srv = await serve(APP, 8312);
  const b = await chromium.launch(); let ok = true;
  const check = (c, l) => { console.log(`  ${c ? '✓' : '✗'} ${l}`); if (!c) ok = false; };
  const mk = async (name) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await setup(ctx, APP + '/index.html', { fakeFb: true });
    await ctx.addInitScript(n => { try { if (!localStorage.getItem('paw_deck_name')) localStorage.setItem('paw_deck_name', n); } catch (e) {} }, name);
    const page = await ctx.newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(`${name} PAGEERROR ${e.message}`));
    await page.goto('http://localhost:8312/'); await page.waitForSelector('#root header', { timeout: 60000 });
    await page.evaluate(() => localStorage.removeItem('paw_deck_active_session_v1'));
    return page;
  };
  const A = await mk('Ola'), B = await mk('Kuba');
  await A.getByText('Ze znajomymi').click(); await A.waitForTimeout(800);
  await A.getByText('Załóż stół').click(); await A.waitForTimeout(800);
  const code = (await A.locator('.font-mono-code').filter({ hasText: /^[A-Z0-9]{4}$/ }).first().innerText()).trim();
  await B.getByText('Ze znajomymi').click(); await B.waitForTimeout(800);
  await B.getByLabel('Kod stołu').fill(code); await B.getByRole('button', { name: 'Dołącz' }).click(); await B.waitForTimeout(1500);
  check(/Kuba/.test(await A.locator('main').innerText()), 'gospodarz widzi gościa w poczekalni');
  await A.getByText('Rozpocznij grę teraz').click(); await A.waitForTimeout(2000);
  check((await B.locator('.hand-fit .playing-card').count()) >= 5, 'gość ma rozdane karty');
  let moves = 0;
  for (let i = 0; i < 40 && moves < 6; i++) {
    for (const P of [A, B]) {
      const p = P.locator('.hand-fit .playing-card.playable');
      const yourTurn = /Twój ruch|Nic nie pasuje|Obroń|bierzesz|czekasz|odpowiedzieć/.test(await P.locator('.bento-card').last().innerText().catch(() => ''));
      if (!yourTurn) continue;
      if (await p.count()) { await p.first().click({ force: true }); const go = P.getByRole('button', { name: /^Zagraj \d/ }); if (await go.count()) await go.click(); }
      else { const d = P.locator('.emerald-table .tactile-btn').first(); if (await d.isEnabled()) await d.click(); }
      await P.waitForTimeout(200);
      if (await P.getByText(/Jaki kolor|Jakiej figury/).count()) await P.locator('.sheet-panel .tactile-btn').first().click();
      moves++;
      await P.waitForTimeout(600);
    }
  }
  const evA = await A.locator('[aria-live=polite]').first().innerText(), evB = await B.locator('[aria-live=polite]').first().innerText();
  check(moves >= 4 && evA === evB, `obaj gracze grają i widzą ten sam stół (${moves} ruchów)`);
  await A.getByRole('button', { name: 'Czat' }).click(); await A.getByLabel('Treść wiadomości').fill('Cześć Kuba!'); await A.getByLabel('Treść wiadomości').press('Enter');
  await B.waitForTimeout(1500);
  await B.getByRole('button', { name: 'Czat' }).click(); await B.waitForTimeout(500);
  check((await B.getByText('Cześć Kuba!').count()) > 0, 'wiadomość z czatu dotarła do gościa');
  await B.reload(); await B.waitForTimeout(2500);
  check((await B.locator('.hand-fit .playing-card').count()) >= 1, 'gość wraca do stołu po odświeżeniu');
  const errs = [...A.errs, ...B.errs];
  console.log(errs.join('\n') || 'no errors');
  console.log(ok && !errs.length ? 'ALL OK' : 'PROBLEMS FOUND');
  await b.close(); srv.close();
})().catch(e => { console.error('ONLINE FAILED', e.message.slice(0, 500)); process.exit(1); });
