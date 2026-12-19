import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { handle } from '../src/api.ts';

const remote = process.env.QA_BASE?.replace(/\/$/, '');
let browser, server, base;
before(async () => {
  if (remote) base = remote + '/play/solstice-drift/';
  else {
    server = await (await import('../scripts/serve.mjs')).listen();
    base = 'http://127.0.0.1:' + server.address().port + '/';
  }
  browser = await chromium.launch({
    channel: process.env.CHANNEL || undefined,
    args: [
      '--enable-unsafe-swiftshader',
      ...(process.env.SOFTWARE ? ['--use-angle=swiftshader'] : []),
    ],
    timeout: 90000,
  });
});
after(async () => {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
});

async function withPage(run, { width = 1100, height = 760, touch = false, virtual = false } = {}) {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: 'reduce',
    hasTouch: touch,
    isMobile: touch,
    acceptDownloads: true,
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (/^https?:$/.test(url.protocol) && url.origin !== new URL(base).origin)
      errors.push('Off-site request ' + url.origin);
  });
  const el = (sel) => page.locator(sel);
  const state = () => el('#app').getAttribute('data-state');
  const action = (id) => el('[data-act="' + id + '"]:visible').first();
  const click = (id) =>
    virtual ? action(id).evaluate((node) => node.click()) : action(id).click();
  const text = (sel) => el(sel).innerText();
  const go = async (lang = 'en') => {
    await page.goto(base + '?lang=' + lang, { waitUntil: 'domcontentloaded' });
    await el('body[data-ready=true]').waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  const file = async (id) => {
    const [download] = await Promise.all([page.waitForEvent('download'), click(id)]);
    const buffer = await readFile(await download.path());
    return { name: download.suggestedFilename(), buffer, mimeType: 'application/json' };
  };
  if (virtual)
    await page.addInitScript(() => {
      // Virtual 200 ms frames are confined to the browser harness. Physics still
      // consumes each tick. Keep every 12th GPU draw for the long replay tests.
      const queue = [];
      let clock = 1000,
        frame = 0;
      window.requestAnimationFrame = (callback) => queue.push(callback);
      window.testFrames = (n) => {
        for (let i = 0; i < n; i++) {
          clock += 200;
          frame++;
          const callbacks = queue.splice(0);
          callbacks.forEach((callback) => callback(clock));
        }
      };
      for (const key of [
        'drawArrays',
        'drawElements',
        'drawArraysInstanced',
        'drawElementsInstanced',
      ]) {
        const method = WebGL2RenderingContext.prototype[key];
        WebGL2RenderingContext.prototype[key] = function (...args) {
          if (frame < 4 || frame % 12 === 0) return method.apply(this, args);
        };
      }
    });
  const frames = (n) => page.evaluate((n) => window.testFrames(n), n);
  try {
    await run({ page, el, text, click, state, go, file, frames });
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

test('A complete keyboard run, four gates, local best, score verification, export and playback', () =>
  withPage(
    async ({ page, el, text, click, state, go, file, frames }) => {
      await go();
      await click('sound');
      await click('start');
      assert.equal(await state(), 'ready');
      await page.keyboard.down('Space');
      await frames(1);
      let at = 0;
      // Six short steering corrections, on real keydown and keyup events.
      for (const [tick, key] of [
        [1044, 'd'],
        [1176, 'a'],
        [1884, 'a'],
        [2004, 'd'],
        [2448, 'd'],
        [2568, 'a'],
      ]) {
        await frames((tick - at) / 12);
        await page.keyboard.down(key);
        await frames(2);
        await page.keyboard.up(key);
        at = tick + 24;
      }
      await frames((3480 - at) / 12);
      await page.keyboard.up('Space');
      assert.equal(await state(), 'result');
      assert.equal(await text('#panelTitle'), 'Sector cleared');
      assert.equal(await text('#score'), '10740');
      const capture = await file('save');
      const data = JSON.parse(capture.buffer);
      assert.deepEqual(handle(data), {
        sector: 0,
        tick: 3480,
        result: 'cleared',
        score: 10740,
        rank: 1,
        clears: 27,
        passes: 4,
        shield: 3,
        record: 13,
      });
      const check = page.waitForResponse((r) =>
        r.url().endsWith(remote ? '/api/solstice' : '/api/lab')
      );
      await click('verify');
      assert.equal((await check).status(), 200);
      await page.waitForFunction(
        () => document.querySelector('#checked').textContent.includes('matched'),
        null,
        { polling: 100 }
      );
      await click('next');
      assert.equal(await el('#app').getAttribute('data-sector'), '1');
      assert.equal(await state(), 'ready');
      await page.keyboard.press('p');
      await click('menu');
      await go();
      assert.match(await text('#medals0'), /10\s?740/);
      await click('log');
      await el('#import').setInputFiles({
        name: 'invalid.json',
        mimeType: 'application/json',
        buffer: Buffer.from('{"v":1,"sector":0,"inputs":"??"}'),
      });
      await page.waitForFunction(
        () => document.getElementById('importNote').textContent.includes('invalid'),
        null,
        { polling: 100 }
      );
      await el('#import').setInputFiles(capture);
      await page.waitForFunction(
        () => document.getElementById('app').dataset.mode === 'replay',
        null,
        {
          polling: 100,
        }
      );
      await frames(291);
      assert.equal(await state(), 'result');
      assert.equal(await text('#score'), '10740');
      assert.equal(await text('#panelTitle'), 'Sector cleared');
      await click('menu');
      await click('log');
      const personal = await file('save0');
      assert.deepEqual(JSON.parse(personal.buffer), data);
    },
    { virtual: true, width: 680, height: 400 }
  ));

test('Exhibition clears each sector and the eclipse without claiming a personal best', () =>
  withPage(
    async ({ page, el, go, click, state, text, file, frames }) => {
      await go('sk');
      await click('sound');
      for (let i = 0; i < 3; i++) {
        await el('[data-index="' + i + '"]').evaluate((e) => e.click());
        await click('demo');
        await frames(1);
        if (i === 2) {
          await frames(155);
          assert.equal(await el('#duty').textContent(), 'Lupene');
          await frames(60);
        } else await frames(342);
        assert.equal(await state(), 'result');
        const data = JSON.parse((await file('save')).buffer);
        const result = handle(data);
        assert.equal(result.sector, i);
        assert.equal(result.rank, 3);
        assert.equal(result.result, 'cleared');
        await click('menu');
        assert.equal(await text('#medals' + i), '');
      }
      assert.equal(await page.evaluate(() => localStorage.getItem('solstice-drift.best2')), null);
    },
    { width: 600, height: 400, virtual: true }
  ));

test('Slovak layouts, settings, help, actual rendered flight, pause and automatic pause', () =>
  withPage(async ({ page, el, go, click, state, text }) => {
    await go('sk');
    assert.equal(await el('html').getAttribute('lang'), 'sk');
    assert.match(await text('#start'), /Začať let/i);
    assert.equal(await el('#sound').getAttribute('aria-pressed'), 'true');
    await click('sound');
    await click('settings');
    await el('#auto').check();
    await el('#quality').selectOption('eco');
    await click('close');
    await go('sk');
    assert.equal(await el('#sound').getAttribute('aria-pressed'), 'false');
    await click('settings');
    assert.equal(await el('#auto').isChecked(), true);
    assert.equal(await el('#quality').inputValue(), 'eco');
    await click('close');
    await click('help');
    await el('[data-device=touch]').click();
    assert.match(await text('#deviceText'), /prstom/);
    await page.keyboard.press('Escape');
    for (const [width, height] of [
      [1400, 800],
      [1040, 720],
      [760, 590],
      [730, 740],
      [680, 430],
      [568, 320],
      [540, 780],
      [425, 760],
      [390, 800],
      [360, 640],
      [320, 560],
      [320, 480],
      [320, 438],
    ]) {
      await page.setViewportSize({ width, height });
      const result = await page.evaluate(() => {
        const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        const bounds = box('#app'),
          start = box('#start'),
          demo = box('#demo'),
          route = box('#route');
        const cropped = [
          ...document.querySelectorAll('#landing button,#landing a,#wordmark,#mission'),
        ].some((e) => {
          const r = e.getBoundingClientRect();
          return (
            r.width &&
            (r.x < -0.5 ||
              r.y < -0.5 ||
              r.right > bounds.right + 0.5 ||
              r.bottom > bounds.bottom + 0.5)
          );
        });
        return [
          document.documentElement.scrollWidth <= innerWidth + 1,
          ids.length === new Set(ids).size,
          !cropped && bounds.bottom <= innerHeight + 1,
          start.bottom <= route.top,
          start.bottom < demo.top || start.right <= demo.left,
        ];
      });
      assert.deepEqual(result, [true, true, true, true, true], width + 'x' + height);
    }
    await page.setViewportSize({ width: 980, height: 600 });
    await click('start');
    assert.equal(await state(), 'ready');
    assert.equal(await text('#time'), '0:58');
    await page.keyboard.down('d');
    await page.waitForFunction(() => document.getElementById('app').dataset.state === 'run');
    await page.keyboard.up('d');
    await page.waitForFunction(() => Number(document.getElementById('score').textContent) > 0);
    await page.keyboard.press('Shift');
    await el('#roll.charging').waitFor();
    await page.keyboard.press('p');
    assert.equal(await state(), 'pause');
    const paused = await text('#time');
    await page.waitForTimeout(360);
    assert.equal(await text('#time'), paused);
    await click('settings');
    await click('close');
    await click('resume');
    assert.equal(await state(), 'run');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.equal(await state(), 'pause');
    await click('restart');
    assert.equal(await state(), 'ready');
    await page.keyboard.press('Escape');
    await click('menu');
    assert.equal(await state(), 'menu');
  }));

test('Two simultaneous touches steer, pulse and roll, cancellation clears the active touch', () =>
  withPage(
    async ({ page, el, go, state, text }) => {
      await go('sk');
      await el('#start').tap();
      assert.match(await text('#tip'), /prstom/);
      const session = await page.context().newCDPSession(page);
      const send = (type, touchPoints) =>
        session.send('Input.dispatchTouchEvent', { type, touchPoints });
      const a = { x: 169, y: 394, id: 1 };
      const roll = await el('#roll').boundingBox();
      const b = {
        x: Math.round(roll.x + roll.width / 2),
        y: Math.round(roll.y + roll.height / 2),
        id: 2,
      };
      await send('touchStart', [a]);
      await page.waitForFunction(() => Number(document.getElementById('score').textContent) > 0);
      await send('touchMove', [{ ...a, x: 197, y: 347 }]);
      await send('touchStart', [{ ...a, x: 197, y: 347 }, b]);
      await el('#roll.charging').waitFor();
      assert.equal(await state(), 'run');
      assert.match(await text('#rollClock'), /^\d,\d$/);
      await send('touchEnd', []);
      await el('#pause').tap();
      assert.equal(await state(), 'pause');
      await el('.primary[data-act=resume]').tap();
      assert.equal(await state(), 'run');
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      assert.equal(await state(), 'pause');
    },
    { width: 365, height: 744, touch: true }
  ));

test('Mouse and standard gamepad start flights and a disconnect pauses the clock', () =>
  withPage(async ({ page, go, click, state, el }) => {
    await page.addInitScript(() => {
      window.mockController = null;
      Object.defineProperty(navigator, 'getGamepads', { value: () => [window.mockController] });
    });
    await go();
    await click('start');
    await page.mouse.move(550, 426);
    await page.mouse.down();
    await page.waitForFunction(() => Number(document.getElementById('score').textContent) > 0);
    await page.mouse.down({ button: 'right' });
    await el('#roll.charging').waitFor();
    await page.mouse.up({ button: 'right' });
    await page.mouse.up();
    await click('pause');
    await click('restart');
    assert.equal(await state(), 'ready');
    await page.evaluate(() => {
      window.mockController = {
        mapping: 'standard',
        connected: true,
        axes: [0, 0],
        buttons: Array.from({ length: 16 }, (_, i) => ({
          pressed: i === 0,
          value: i === 0 ? 1 : 0,
        })),
      };
    });
    await page.waitForFunction(() => Number(document.getElementById('score').textContent) > 0);
    await page.evaluate(() => {
      window.mockController = null;
    });
    await el('#app[data-state=pause]').waitFor();
  }));

if (!remote)
  test('Local host serves flat game files on both paths and refuses malformed submissions', async () => {
    for (const prefix of ['', 'play/solstice-drift/']) {
      assert.equal((await fetch(base + prefix)).status, 200);
      const model = await fetch(base + prefix + 'lark.glb');
      assert.equal(model.headers.get('content-type'), 'model/gltf-binary');
      assert.equal(
        (await model.arrayBuffer()).byteLength,
        (await readFile('art/lark.glb')).byteLength
      );
    }
    const submit = (body, type = 'application/json') =>
      fetch(base + 'api/lab', {
        method: 'POST',
        headers: { 'Content-Type': type },
        body,
      });
    assert.equal((await submit('x', 'text/plain')).status, 415);
    assert.equal((await submit('{')).status, 400);
    assert.equal((await submit('{"sector":0,"inputs":"aa","v":1}')).status, 400);
    assert.equal((await submit(' '.repeat(32769))).status, 413);
  });

if (!remote)
  test('Same-origin frame reports its height and serves the portfolio verification path', () =>
    withPage(
      async ({ page }) => {
        const host = base + 'frame-test';
        await page.route(host, (r) =>
          r.fulfill({
            contentType: 'text/html;charset=utf-8',
            body: `<!doctype html><meta name="viewport" content="width=device-width">
        <style>*{margin:0;border:0}iframe{display:block;width:100%;height:220px}</style>
        <script>
          window.heights=[];
          addEventListener('message',e=>{
            if(e.origin!==location.origin||e.data?.kind!=='lab-height')return;
            heights.push(e.data.value);
            document.querySelector('iframe').style.height=e.data.value+'px';
          });
        </script>
        <iframe src="/play/solstice-drift/?lang=sk" title="Solstice Drift"></iframe>`,
          })
        );
        await page.goto(host);
        const child = page.frameLocator('iframe');
        await child.locator('body[data-ready=true]').waitFor();
        for (const width of [1220, 860, 690, 390, 320]) {
          await page.setViewportSize({ width, height: 900 });
          await page.waitForFunction(() => {
            const f = document.querySelector('iframe');
            const app = f.contentDocument.getElementById('app');
            return (
              app.clientWidth === innerWidth &&
              window.heights.at(-1) === Math.ceil(app.getBoundingClientRect().height) &&
              f.clientHeight === window.heights.at(-1)
            );
          });
          const height = await page.evaluate(() => window.heights.at(-1));
          assert.ok(height >= 480 && height <= 840);
        }
        await child.locator('#language').click();
        await child.locator('html[lang=en] body[data-ready=true]').waitFor();
        await child.locator('#demo').click();
        await child.locator('#app[data-state=run]').waitFor();
        await page
          .locator('iframe')
          .evaluate((f) => f.contentWindow.dispatchEvent(new Event('blur')));
        await child.locator('#app[data-state=pause]').waitFor();
        const response = await page.request.post(base + 'api/solstice', {
          data: { v: 1, sector: 0, inputs: '??' },
        });
        assert.equal(response.status(), 400);
      },
      { width: 1280, height: 900 }
    ));

test('A 320 px English touch screen supports every sector, settings, help and recovery after cancellation', () =>
  withPage(
    async ({ page, el, go, state, text }) => {
      await go();
      for (const height of [560, 480, 438])
        for (let i = 0; i < 3; i++) {
          await page.setViewportSize({ width: 320, height });
          await el('[data-index="' + i + '"]').tap();
          assert.equal(await el('#app').getAttribute('data-sector'), String(i));
          const overlap = await page.evaluate(() => {
            const b = (id) => document.getElementById(id).getBoundingClientRect();
            return (
              b('mission').bottom > b('start').top ||
              b('start').bottom > b('demo').top ||
              b('demo').bottom > b('route').top
            );
          });
          assert.equal(overlap, false);
        }
      await page.setViewportSize({ width: 320, height: 480 });
      await el('[data-act=help]').tap();
      assert.match(await text('#deviceText'), /Drag/);
      await el('#close').tap();
      await el('#settings').tap();
      await el('#steady').uncheck();
      await el('#close').tap();
      await el('#start').tap();
      const session = await page.context().newCDPSession(page);
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: 160, y: 317, id: 1 }],
      });
      assert.equal(await state(), 'run');
      await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await el('#app[data-state=pause]').waitFor();
      await el('.primary[data-act=resume]').tap();
      assert.equal(await state(), 'run');
      await el('#pause').tap();
      await el('[data-act=menu]').tap();
      assert.equal(await state(), 'menu');
    },
    { width: 320, height: 560, touch: true }
  ));

test('A complete duel submits only the manual route, then a best or imported file can lead the same course', () =>
  withPage(
    async ({ page, el, go, state, text, click, file, frames }) => {
      await go('en');
      await click('sound');
      await page.keyboard.press('v');
      assert.equal(await el('[data-act=race-best]').isDisabled(), true);
      await click('race-pilot');
      assert.equal(await state(), 'ready');
      assert.equal(await el('#app').getAttribute('data-rival'), 'pilot');
      assert.equal(await el('#lead').isVisible(), true);
      await page.keyboard.down('Space');
      await frames(1);
      let frame = 0;
      const to = async (n) => {
        await frames(n - frame);
        frame = n;
      };
      await to(45);
      assert.notEqual(await text('#ahead'), '±0');
      await page.keyboard.press('p');
      await page.keyboard.up('Space');
      const lead = await text('#ahead');
      await frames(8);
      assert.equal(await text('#ahead'), lead);
      await click('resume');
      await frames(1);
      await page.keyboard.down('Space');
      for (const [tick, key] of [
        [1044, 'd'],
        [1176, 'a'],
        [1884, 'a'],
        [2004, 'd'],
        [2448, 'd'],
        [2568, 'a'],
      ]) {
        await to(tick / 12);
        await page.keyboard.down(key);
        await to(tick / 12 + 2);
        await page.keyboard.up(key);
      }
      await to(290);
      await page.keyboard.up('Space');
      assert.equal(await state(), 'result');
      assert.equal(await el('#report polyline').count(), 2);
      assert.equal(await el('#report').evaluate((x) => x.open), true);
      const own = await file('save');
      const data = JSON.parse(own.buffer);
      assert.equal(handle(data).result, 'cleared');
      assert.equal(handle(data).score, 10740);
      const incoming = page.waitForRequest((r) => r.method() === 'POST');
      const verified = page.waitForResponse((r) =>
        r.url().endsWith(remote ? '/api/solstice' : '/api/lab')
      );
      await click('verify');
      assert.deepEqual((await incoming).postDataJSON(), data);
      assert.equal((await verified).status(), 200);
      assert.deepEqual(
        await page.evaluate(() => JSON.parse(localStorage.getItem('solstice-drift.best0'))),
        data
      );
      await click('rematch');
      assert.equal(await text('#ahead'), '±0');
      await click('pause');
      await click('menu');
      await click('duel');
      await click('race-best');
      assert.equal(await el('#app').getAttribute('data-rival'), 'best');
      await click('pause');
      await click('menu');
      await click('duel');
      await el('#rivalFile').setInputFiles({
        name: 'bad.json',
        mimeType: 'application/json',
        buffer: Buffer.from('{"v":1,"sector":0,"inputs":"AA"}'),
      });
      await page.waitForFunction(
        () => document.querySelector('#rivalError').textContent.length > 0,
        undefined,
        { polling: 100 }
      );
      assert.equal(await state(), 'menu');
      await el('#rivalFile').setInputFiles(own);
      await page.waitForFunction(
        () => document.getElementById('app').dataset.rival === 'file',
        null,
        { polling: 100 }
      );
      await page.keyboard.down('Space');
      await frames(11);
      await page.keyboard.up('Space');
      assert.equal(await text('#ahead'), '±0');
      await click('pause');
      await click('menu');
      await click('start');
      assert.equal(await el('#lead').isVisible(), false);
      assert.equal(await el('#app').getAttribute('data-rival'), '');
    },
    { virtual: true, width: 890, height: 620 }
  ));

test('A narrow touch duel supports the title controls, flight, pause and restart', () =>
  withPage(
    async ({ page, el, go, state }) => {
      await go('sk');
      await el('#duel').tap();
      for (const [width, height] of [
        [320, 438],
        [390, 824],
        [825, 390],
        [320, 640],
      ]) {
        await page.setViewportSize({ width, height });
        assert.equal(
          await el('#overlay').evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
          true
        );
      }
      await el('[data-act=race-pilot]').tap();
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: 130, y: 491, id: 5 }],
      });
      await page.waitForFunction(() => document.getElementById('ahead').textContent !== '±0');
      assert.equal(await state(), 'run');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await el('#pause').tap();
      await el('[data-act=restart]').tap();
      assert.equal(await state(), 'ready');
      assert.equal(await el('#app').getAttribute('data-rival'), 'pilot');
      await cdp.detach();
    },
    { width: 320, height: 640, touch: true }
  ));
