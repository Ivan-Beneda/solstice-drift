import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFlight,
  encode,
  decode,
  pack,
  report,
  step,
  GLIDE,
  ROLL,
  SECTORS,
  MAX_INPUTS,
} from '../src/flight.ts';
import { exhibition } from '../src/pilot.js';
import { handle } from '../src/api.ts';

const idle = pack(0, 0, false, false);
function simulate(sector, input = exhibition) {
  const state = createFlight(sector);
  let inputs = '';
  const events = new Map();
  while (state.result === 'flying') {
    const cmd = input(state);
    step(state, cmd);
    inputs += encode(cmd);
    for (const e of state.events) events.set(e.kind, (events.get(e.kind) || 0) + 1);
    assert.ok(Math.abs(state.x) <= 1000 && Math.abs(state.y) <= 1000);
    assert.ok(state.shield >= 0 && state.shield <= SECTORS[sector].shields);
    assert.ok(state.tick <= SECTORS[sector].ticks);
  }
  return { state, data: { v: 1, sector, inputs }, events };
}
test('12-bit control encoding covers all 3,844 legal stick and button states', () => {
  const seen = new Set();
  for (let x = -15; x <= 15; x++)
    for (let y = -15; y <= 15; y++) {
      for (let i = 0; i < 4; i++) {
        const cmd = pack(x, y, i & 1, i & 2);
        const text = encode(cmd);
        assert.match(text, /^[a-zA-Z0-9_-]{2}$/);
        assert.equal(decode(text, 0), cmd);
        seen.add(text);
      }
    }
  assert.equal(seen.size, 3844);
});
test('roll has a rising edge, a shorter active window and a hard cooldown', () => {
  const s = createFlight(0);
  const hold = pack(0, 0, false, true);
  step(s, hold);
  assert.equal(s.roll, ROLL);
  for (let i = 0; i < GLIDE; i++) step(s, hold);
  assert.equal(s.roll, 0);
  assert.equal(s.cooldown, 0);
  step(s, idle);
  step(s, hold);
  assert.equal(s.cooldown, GLIDE);
});
for (const sector of [0, 1, 2])
  test('sector ' + (sector + 1) + ' can be cleared and reproduced from controls', () => {
    const { state, data, events } = simulate(sector);
    assert.equal(state.result, 'cleared');
    assert.equal(state.shield, 5);
    assert.equal(report(state).rank, 3);
    assert.ok(state.pickups > 1 && state.passes > 1);
    assert.ok(events.get('sun') > 0 && events.get('leaf') > 0);
    assert.ok(events.get('burst') >= SECTORS[sector].quota);
    assert.equal(events.get('finish'), 1);
    assert.deepEqual(handle(data), report(state));
    assert.equal(data.inputs.length, state.tick * 2);
    assert.ok(JSON.stringify(data).length < 10 * 1024);
    assert.throws(() => step(state, idle));
    if (sector === 2) {
      assert.equal(state.petals, 0);
      assert.equal(state.core.hp, 0);
      assert.equal(events.get('crown'), 1);
      assert.equal(events.get('open'), 1);
    }
  });
test('fixed score snapshots detect gameplay changes in existing replays', () => {
  const scores = [0, 1, 2].map((n) => simulate(n).state.score);
  assert.deepEqual(scores, [20600, 44940, 28958]);
});
test('an unattended craft and a stationary pulse stream both eventually fail', () => {
  for (const sector of [0, 1, 2])
    for (const cmd of [idle, pack(0, 0, true, false)]) {
      const { state, data } = simulate(sector, () => cmd);
      assert.equal(state.result, 'shield');
      assert.equal(handle(data).result, 'shield');
      assert.equal(handle(data).rank, 0);
    }
});
test('the verifier rejects extra fields, invalid sectors, illegal controls and truncated or padded runs', () => {
  const { data } = simulate(0, () => idle);
  for (const junk of [
    null,
    2,
    '',
    [],
    {},
    { ...data, score: 9 },
    { ...data, v: 2 },
    ...[false, '0', 0.1, -1, 3, Infinity, NaN].map((sector) => ({ ...data, sector })),
    ...[
      null,
      9,
      [],
      '',
      '__',
      'a',
      '%%',
      'A'.repeat(MAX_INPUTS + 2),
      data.inputs.slice(2),
      data.inputs + encode(idle),
    ].map((inputs) => ({ ...data, inputs })),
  ])
    assert.throws(() => handle(junk));
});

test('one shield segment suffices for silver and an unfinished eclipse times out', () => {
  const pulseUntil = (limit) => (state) => {
    const cmd = exhibition(state);
    return state.tick < limit ? cmd : cmd & ~1024;
  };
  const brief = simulate(0, pulseUntil(2250));
  const finished = handle(brief.data);
  assert.equal(finished.result, 'cleared');
  assert.equal(finished.shield, 1);
  assert.equal(finished.rank, 2);

  const missed = simulate(2, pulseUntil(2250));
  const late = handle(missed.data);
  assert.equal(late.result, 'time');
  assert.equal(late.tick, SECTORS[2].ticks);
  assert.equal(late.rank, 0);
  assert.equal(late.shield, 5);
  assert.equal(missed.state.petals, 0);
  assert.ok(missed.state.core.hp > 0);
});
