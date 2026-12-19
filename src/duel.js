import { createFlight, decode, HZ, report, ROLL, SECTORS, step } from './flight.ts';
import { exhibition } from './pilot.js';

// One independent flight per opponent. Keep only the pose and the score.
// No drones, damage events, pickups or controls cross into the live simulation.
function sample(s) {
  const { tick, x, y, vx, vy, roll, side, score, combo, shield } = s;
  return { tick, x, y, vx, vy, roll, side, score, combo, shield };
}

export function prepareRival(sector, source = 'pilot', inputs = null) {
  const s = createFlight(sector);
  if (!['pilot', 'best', 'file'].includes(source)) throw Error('Source');
  if (
    source !== 'pilot' &&
    (typeof inputs !== 'string' ||
      !inputs.length ||
      inputs.length % 2 ||
      inputs.length > SECTORS[sector].ticks * 2)
  )
    throw Error('Length');
  const frames = [sample(s)];
  while (s.result === 'flying') {
    if (source !== 'pilot' && s.tick * 2 >= inputs.length) throw Error('Incomplete');
    const cmd = source === 'pilot' ? exhibition(s) : decode(inputs, s.tick);
    step(s, cmd);
    frames.push(sample(s));
  }
  if (s.result !== 'cleared' || (source !== 'pilot' && s.tick * 2 !== inputs.length))
    throw Error('Finish');
  return {
    sector,
    source,
    result: report(s),
    at(tick) {
      return frames[Math.min(Math.max(0, Math.floor(tick)), frames.length - 1)];
    },
  };
}

// A warning describes exposure if the pilot stays in the current lane. It
// never steers or rolls for the player. A sidestep or an early roll clears it.
export function exposure(s) {
  let soonest = null;
  for (const c of s.currents) {
    const time = c.life - c.age;
    if (
      time < 1 ||
      time > 78 ||
      time < s.roll ||
      time < s.invincible ||
      time >= (soonest?.time ?? Infinity)
    )
      continue;
    const dx = c.endX - s.x,
      dy = c.endY - s.y;
    if (c.kind === 'gap') {
      if (Math.abs(dx) <= 375) continue;
      soonest = { kind: 'gap', time, dir: Math.sign(dx), roll: false };
    } else if (c.kind === 'ember') {
      if (Math.abs(dx) >= 177 || Math.abs(dy) >= 241) continue;
      // Give a direction away from the impact, with enough room at the edge.
      const dir = s.x > 690 ? -1 : s.x < -690 ? 1 : dx > 0 ? -1 : 1;
      soonest = { kind: 'ember', time, dir, roll: time <= ROLL && !s.cooldown && !s.pressing };
    }
  }
  return soonest;
}

export class FlightTrace {
  constructor(rival = null) {
    this.rival = rival;
    this.samples = [{ tick: 0, score: 0 }];
    this.damage = [];
    this.centered = 0;
    this.evades = 0;
    this.recovery = 0;
    this.cells = 0;
  }
  add(s) {
    if (s.tick % HZ === 0 || s.result !== 'flying')
      this.samples.push({ tick: s.tick, score: s.score });
    for (const e of s.events) {
      if (e.kind === 'damage') this.damage.push(s.tick);
      if (e.kind === 'pass' && e.value === 450) this.centered++;
      if (e.kind === 'evade') this.evades++;
      if (e.kind === 'leaf') this.recovery++;
      if (e.kind === 'sun') this.cells++;
    }
  }
  chart() {
    const a = this.samples.at(-1),
      b = this.rival?.result;
    const finalTick = Math.max(a.tick, b?.tick || 0);
    const top = Math.max(500, b?.score || 0, a.score);
    const player = this.samples;
    const rival = [];
    if (this.rival) {
      for (let t = 0; t < b.tick; t += HZ) rival.push(this.rival.at(t));
      rival.push(this.rival.at(b.tick));
    }
    const position = (tick) => Math.round((600 * tick) / Math.max(1, finalTick));
    const points = (rows) =>
      rows.map((q) => position(q.tick) + ',' + Math.round(105 - (100 * q.score) / top)).join(' ');
    return {
      player: points(player),
      opponent: points(rival),
      damage: this.damage.map(position),
      finalTick,
      delta: b ? a.score - b.score : null,
    };
  }
}
