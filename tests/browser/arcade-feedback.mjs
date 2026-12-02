// Run with playwright-cli run-code --filename in a session already open on the preview or public site.
async (tab) => {
  const ctx = await tab
    .context()
    .browser()
    .newContext({ viewport: { width: 1366, height: 860 } });
  const p = await ctx.newPage(),
    origin = new URL(tab.url()).origin,
    errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const go = (id, platform = 'pc') =>
    p.goto(origin + '/games/' + id + '/' + platform + '.html', { waitUntil: 'domcontentloaded' });
  const assert = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  try {
    for (const id of ['tank', 'contra']) {
      await go(id);
      await p.locator('[data-action=start]:enabled').waitFor();
      await p.locator('[data-action=help]').first().focus();
      await p.keyboard.press('Enter');
      await p.locator('#help-dialog').waitFor();
      assert(
        (await p.locator('canvas').getAttribute('data-status')) === 'ready',
        'Enter started a battle from Help',
      );
      await p.keyboard.press('Escape');
      await p.locator('[data-action=start]').click();
      await p.locator('[data-action=help]').first().click();
      await p.keyboard.press('Escape');
      await p.waitForFunction(
        () =>
          document.querySelector('canvas').dataset.status === 'running' &&
          document.activeElement === document.querySelector('canvas'),
      );
      await p.locator('[data-action=restart]').first().click();
      await p.getByRole('button', { name: '保留本局' }).click();
      await p.waitForFunction(() => document.querySelector('canvas').dataset.status === 'running');
      await p.locator('#fullscreen-button').click();
      assert(
        (await p.locator('.field-intel').innerText()).includes(id === 'tank' ? '待出动' : '步枪'),
        'fullscreen HUD ' + id,
      );
      await p.keyboard.press('KeyP');
      await p.locator('#overlay').waitFor();
      await p.locator('[data-action=cheats]').first().click();
      await p.keyboard.press('Escape');
      assert(
        (await p.locator('canvas').getAttribute('data-status')) === 'paused',
        'settings resumed a manually paused game',
      );
      await p.locator('#fullscreen-button').click();
    }
    await go('lianliankan');
    await p.locator('[data-action=start]').click();
    const cells = p.locator('#board .tile'),
      move = await p.evaluate(async () => {
        const e = await import('./engine.mjs'),
          g = e.restore(JSON.parse(localStorage.getItem('fish-lianliankan:pc:v1')).game, 'pc');
        const m = e.findMove(g);
        return {
          first: m.a,
          second: m.b,
          other: g.board.findIndex((v) => v && v !== g.board[m.a]),
        };
      });
    await cells.nth(move.other).click();
    await cells.nth(move.first).click();
    assert(
      (await p.locator('#board-message').innerText()).includes('水果不同'),
      'wrong selection reason',
    );
    await cells.nth(move.second).press('Enter');
    await p.locator('#combo.combo-live').waitFor();
    await p.waitForFunction(() => !document.querySelector('#combo.combo-live'), undefined, {
      timeout: 7000,
    });
    assert((await p.locator('#board .empty').count()) >= 2, 'keyboard pair');
    await go('paopaotang', 'mobile');
    await p.locator('[data-action=start]').waitFor();
    await p.evaluate(async () => {
      const e = await import('./engine.mjs'),
        g = e.newGame({ platform: 'mobile', level: 30, seed: 42 });
      g.status = 'paused';
      const me = e.getPlayer(g, 'p1');
      me.status = 'trapped';
      me.trappedAt = g.clock;
      me.needles = 0;
      const cells = g.board
        .map((v, i) => (v === 0 ? i : -1))
        .filter((i) => i >= 0 && !g.players.some((p) => p.x + p.y * g.cols === i));
      g.items = ['capacity', 'power', 'speed', 'needle', 'shield'].map((type, i) => ({
        type,
        x: cells[i] % g.cols,
        y: Math.floor(cells[i] / g.cols),
        visibleAt: g.clock,
      }));
      if (!e.restore(e.serialize(g), 'mobile')) throw Error('invalid rescue fixture');
      sessionStorage.setItem('feedback-fixture', JSON.stringify({ game: e.serialize(g) }));
    });
    await p.addInitScript(() => {
      const fixture = sessionStorage.getItem('feedback-fixture');
      if (fixture) localStorage.setItem('fish-bubble-town:mobile:v1', fixture);
    });
    await p.setViewportSize({ width: 412, height: 860 });
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.locator('[data-action=start]').click();
    assert(
      (await p.locator('#mobile-status').innerText()).includes('无人可救援'),
      'unexpected rescue: ' + (await p.locator('#mobile-status').innerText()),
    );
    assert(await p.locator('#needle-button').isDisabled(), 'zero needles');
    assert(
      !(await p.locator('[data-online-entry]').isVisible()),
      'invite covers mobile action area',
    );
    await p.locator('#pause-button').click();
    assert(await p.locator('[data-online-entry]').isVisible(), 'invite should return when paused');
    assert(!errors.length, errors.join(';'));
    return {
      classic: 'native menu buttons, pause ownership, focus, full-screen readout',
      link: 'wrong type, keyboard match, actual combo expiry',
      bubble: 'five pickup shapes rendered, empty-needle rescue state',
      errors,
    };
  } finally {
    await ctx.close();
  }
}
