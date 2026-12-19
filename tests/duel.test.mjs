import { Soundscape } from '../src/audio.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlight, step, report, pack, encode, ROLL } from '../src/flight.ts';
import { exhibition } from '../src/pilot.js';
import { FlightTrace, exposure, prepareRival } from '../src/duel.js';
import { handle } from '../src/api.ts';

for (const sector of [0, 1, 2])
  test(
    'Independent pace flight and chart match every replay frame in sector ' + (sector + 1),
    () => {
      const rival = prepareRival(sector);
      const own = createFlight(sector);
      const track = new FlightTrace(rival);
      let inputs = '';
      while (own.result === 'flying') {
        const command = exhibition(own);
        inputs += encode(command);
        step(own, command);
        const previous = own.events.slice();
        track.add(own);
        const other = rival.at(own.tick);
        for (const k of Object.keys(other)) assert.equal(other[k], own[k]);
        assert.deepEqual(own.events, previous);
      }
      assert.equal(own.result, 'cleared');
      const data = { v: 1, sector, inputs };
      assert.deepEqual(handle(data), report(own));
      assert.deepEqual(rival.result, handle(data));
      assert.deepEqual(prepareRival(sector, 'file', inputs).result, rival.result);
      assert.deepEqual(prepareRival(sector, 'best', inputs).at(205), rival.at(205));
      assert.throws(() => prepareRival(sector, 'file', inputs.slice(0, -2)));
      assert.throws(() => prepareRival(sector, 'file', inputs + 'CA'));
      assert.equal(track.recovery + track.cells, own.pickups);
      assert.equal(track.damage.length, own.damage);
      const chart = track.chart();
      assert.equal(chart.player, chart.opponent);
      assert.equal(chart.delta, 0);
      assert.equal(chart.finalTick, own.tick);
      assert.equal(rival.at(999999).tick, own.tick);
    }
  );

test('A damaged or unfinished replay cannot join the duel', () => {
  for (const x of [undefined, null, 0, [], {}, '', 'ab', 'A_', 'a', '00'.repeat(5000)])
    assert.throws(() => prepareRival(0, 'file', x));
  assert.throws(() => prepareRival(0, 'unknown'));
  assert.throws(() => prepareRival(3, 'pilot'));
  const s = createFlight(0);
  const cmd = pack(0, 0, false, false);
  while (s.result === 'flying') step(s, cmd);
  assert.equal(report(s).rank, 0);
  assert.throws(() => prepareRival(0, 'best', encode(cmd).repeat(s.tick)), /Finish/);
});

function hold(kind, x, y, life = 1) {
  const s = createFlight(0);
  s.currents.push({
    kind,
    x,
    y,
    startX: x,
    startY: y,
    endX: x,
    endY: y,
    startD: 700,
    d: 700,
    life,
    age: 0,
  });
  return s;
}
test('Exposure agrees with the fixed-step simulation at one-tick strict and inclusive boundaries', () => {
  for (const kind of ['gap', 'ember', 'sun', 'leaf']) {
    for (const x of [-376, -375, -177, -176, 0, 176, 177, 375, 376])
      for (const y of [0, 240, 241]) {
        const s = hold(kind, x, y);
        const cue = exposure(s);
        step(s, pack(0, 0, false, false));
        assert.equal(!!cue, s.damage > 0);
        if (cue?.kind === 'gap') assert.equal(cue.dir, Math.sign(x));
      }
  }
});
test('Late warning accounts for held controls, invulnerability, active rolls and shield-risk priority', () => {
  const s = hold('ember', 0, 0, ROLL + 1);
  assert.equal(exposure(s).roll, false);
  s.currents[0].life = ROLL;
  assert.equal(exposure(s).roll, true);
  s.pressing = true;
  assert.equal(exposure(s).roll, false);
  s.pressing = false;
  s.cooldown = 3;
  assert.equal(exposure(s).roll, false);
  s.invincible = ROLL + 1;
  assert.equal(exposure(s), null);
  s.invincible = 0;
  s.currents.push(...hold('gap', 555, 0, 17).currents);
  assert.equal(exposure(s).time, 17);
  s.roll = 18;
  assert.equal(exposure(s).time, ROLL);
});

test('The directional pair follows both the audio and effects switches and keeps a distinct mono contour', () => {
  const sound = new Soundscape();
  sound.ctx = {};
  sound.fxVolume = 60;
  const notes = [];
  sound.note = (bus, start, end, volume, length, delay, wave, pan) => notes.push([start, pan]);
  sound.effect({ kind: 'direction', value: -1 });
  sound.effect({ kind: 'direction', value: 1 });
  assert.deepEqual(notes, [
    [880, -0.72],
    [587, -0.72],
    [587, 0.72],
    [880, 0.72],
  ]);
  sound.enabled = false;
  sound.effect({ kind: 'direction', value: 1 });
  sound.enabled = true;
  sound.fxVolume = 0;
  sound.effect({ kind: 'direction', value: 1 });
  assert.equal(notes.length, 4);
});
