/** Solstice Drift flight rules. All gameplay coordinates and timers are integers.
 * +y is up. +d is towards the horizon. One input per 1/60 s, independent of RAF.
 * This module is shared by the browser, replay viewer and stateless verifier.
 */
export const HZ = 60;
export const SECTORS = [
  { ticks: 58 * HZ, quota: 17, gold: 19000, shields: 5 },
  { ticks: 68 * HZ, quota: 24, gold: 29000, shields: 5 },
  { ticks: 79 * HZ, quota: 1, gold: 25000, shields: 5 },
] as const;
export const GLIDE = 144;
export const ROLL = 38;
export const SURGE = 258;
export const MAX_INPUTS = 2 * SECTORS[2].ticks;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export interface Point {
  x: number;
  y: number;
  d: number;
}
export type Swarm = 'bud' | 'flare' | 'husk' | 'petal' | 'crown';
type Small = Exclude<Swarm, 'petal' | 'crown'>;
export interface Kite extends Point {
  id: number;
  kind: Swarm;
  baseX: number;
  baseY: number;
  age: number;
  phase: number;
  hp: number;
  max: number;
  flash: number;
  pending: number;
}
export interface Current extends Point {
  kind: 'ember' | 'gap' | 'sun' | 'leaf';
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  startD: number;
  age: number;
  life: number;
}
export interface Pulse extends Point {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  endD: number;
  age: number;
  life: number;
  target: number;
  side: number;
}
export type Signal = Point & {
  kind:
    | 'hit'
    | 'burst'
    | 'pulse'
    | 'damage'
    | 'roll'
    | 'pass'
    | 'sun'
    | 'leaf'
    | 'miss'
    | 'crown'
    | 'open'
    | 'finish'
    | 'ember'
    | 'gap'
    | 'evade';
  value: number;
};
export type Result = 'flying' | 'shield' | 'time' | 'cleared';
export interface Flight {
  sector: number;
  tick: number;
  result: Result;
  score: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  side: number;
  roll: number;
  cooldown: number;
  invincible: number;
  pressing: boolean;
  shield: number;
  surge: number;
  tempo: number;
  fired: number;
  locked: number;
  combo: number;
  streak: number;
  record: number;
  clears: number;
  passes: number;
  pickups: number;
  damage: number;
  serial: number;
  core: Kite | null;
  petals: number;
  kites: Kite[];
  currents: Current[];
  pulses: Pulse[];
  events: Signal[];
}
export function createFlight(sector: number): Flight {
  if (!Number.isInteger(sector) || sector < 0 || sector >= SECTORS.length) throw Error('Sector');
  return {
    sector,
    tick: 0,
    result: 'flying',
    score: 0,
    shield: SECTORS[sector].shields,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    side: 1,
    roll: 0,
    cooldown: 0,
    invincible: 0,
    pressing: false,
    surge: 0,
    tempo: 0,
    fired: 0,
    locked: 0,
    combo: 0,
    streak: 0,
    record: 0,
    clears: 0,
    passes: 0,
    pickups: 0,
    damage: 0,
    serial: 0,
    core: null,
    petals: 0,
    kites: [],
    currents: [],
    pulses: [],
    events: [],
  };
}
const { abs, max, min, round, trunc } = Math;
const clamp = (n: number, bound = 1000) => max(-bound, min(bound, n));
const mix = (a: number, b: number, n: number, span: number) => a + round(((b - a) * n) / span);
// Integer parabola for each half-turn. Follows the same path on every JS engine.
function orbit(n: number) {
  const x = n % 120;
  return round((x * (120 - x) * 1000) / 3600) * (n % 240 < 120 ? 1 : -1);
}
export function pack(x: number, y: number, pulse: boolean, glide: boolean): number {
  return (
    (15 + clamp(round(x), 15)) |
    ((15 + clamp(round(y), 15)) << 5) |
    (pulse ? 1024 : 0) |
    (glide ? 2048 : 0)
  );
}
export function encode(cmd: number): string {
  return alphabet[cmd >> 6] + alphabet[cmd & 63];
}
export function decode(inputs: string, tick: number): number {
  const a = alphabet.indexOf(inputs[tick * 2]),
    b = alphabet.indexOf(inputs[tick * 2 + 1]);
  const cmd = a * 64 + b;
  if (a < 0 || b < 0 || (cmd & 31) === 31 || ((cmd >> 5) & 31) === 31) throw Error('Control');
  return cmd;
}
export function factor(s: Flight) {
  return min(5, 1 + trunc(s.combo / 4));
}
function signal(s: Flight, kind: Signal['kind'], at: Point | Flight, value = 0) {
  s.events.push({ kind, x: at.x, y: at.y, d: 'd' in at ? at.d : 0, value });
}
const vitality = { bud: 2, flare: 3, husk: 5, petal: 7, crown: 45 };
function spawn(s: Flight, kind: Swarm, x: number, y: number, phase = 0) {
  const hp = vitality[kind];
  const k = {
    id: ++s.serial,
    kind,
    baseX: x,
    baseY: y,
    x,
    y,
    d: 1000,
    age: 0,
    phase,
    hp,
    max: hp,
    flash: 0,
    pending: 0,
  };
  s.kites.push(k);
  return k;
}
function current(
  s: Flight,
  kind: Current['kind'],
  x: number,
  y: number,
  life: number,
  from: Point = { x, y, d: 1000 }
) {
  s.currents.push({
    ...{ x: from.x, y: from.y, d: from.d },
    kind,
    startX: from.x,
    startY: from.y,
    startD: from.d,
    endX: x,
    endY: y,
    age: 0,
    life,
  });
  if (kind === 'gap' || kind === 'ember') signal(s, kind, from);
}

// Wave entries are onset in ticks, formation and centre. Spawns within a wave
// are staggered so the whole group stays readable at the vanishing point.
type Wave = [number, Small[], number, number];
const flock: Small[] = ['bud', 'bud', 'bud'];
const sun: Small[] = ['bud', 'flare', 'bud'];
const cross: Small[] = ['flare', 'husk', 'flare'];
const arch: Small[] = ['bud', 'flare', 'husk', 'flare', 'bud'];
const waves: Wave[][] = [
  [
    [6, flock, 0, 40],
    [285, flock, -375, 330],
    [517, sun, 380, -270],
    [815, sun, -130, 180],
    [1100, flock, 450, -400],
    [1350, sun, -395, -205],
    [1630, arch, 0, 255],
    [1960, sun, 350, 50],
    [2260, cross, -285, 250],
    [2540, arch, 0, -315],
    [2910, cross, 0, 40],
  ],
  [
    [4, sun, 0, -100],
    [238, cross, 370, 290],
    [460, arch, 0, -265],
    [740, sun, -350, 195],
    [990, cross, 425, -95],
    [1210, arch, 0, 180],
    [1510, cross, -300, -230],
    [1760, sun, 370, 220],
    [2020, arch, 0, -430],
    [2310, cross, -270, 350],
    [2550, cross, 310, -240],
    [2850, arch, 0, -140],
    [3180, cross, 320, 170],
    [3390, arch, 0, -40],
  ],
  [
    [3, cross, 0, 80],
    [250, arch, 0, -220],
    [550, cross, 360, 185],
    [790, cross, -350, 40],
    [1050, arch, 0, 240],
    [1320, sun, 100, -310],
  ],
];
type Pickup = [number, 'sun' | 'leaf' | 'gap', number, number];
const tides: Pickup[][] = [
  [
    [395, 'sun', -490, 300],
    [975, 'gap', 510, 0],
    [1210, 'leaf', -465, -210],
    [1490, 'sun', -310, 300],
    [1805, 'gap', -560, 0],
    [2140, 'leaf', 360, -250],
    [2370, 'gap', 480, 0],
    [2670, 'sun', 0, -340],
    [3050, 'gap', -150, 0],
  ],
  [
    [285, 'sun', 380, 195],
    [460, 'gap', -125, 0],
    [860, 'gap', -515, 0],
    [1110, 'leaf', 445, -130],
    [1285, 'gap', 550, 0],
    [1590, 'sun', -270, -120],
    [1812, 'gap', -490, 0],
    [2065, 'gap', 335, 0],
    [2220, 'leaf', -240, 310],
    [2555, 'gap', -430, 0],
    [2755, 'sun', 330, -260],
    [3105, 'gap', 515, 0],
    [3290, 'leaf', 200, 125],
    [3535, 'gap', -290, 0],
    [3770, 'gap', 250, 0],
  ],
  [
    [220, 'sun', 0, -355],
    [440, 'gap', 495, 0],
    [730, 'gap', -490, 0],
    [950, 'leaf', -400, 100],
    [1150, 'gap', 320, 0],
    [1440, 'sun', -310, -155],
    [1740, 'leaf', 0, 0],
    [2220, 'gap', 410, 0],
    [2425, 'sun', -320, 160],
    [2750, 'gap', -450, 0],
    [3000, 'leaf', 0, -265],
    [3300, 'gap', 350, 0],
    [3520, 'sun', 240, 125],
    [3800, 'gap', -455, 0],
    [4220, 'leaf', 0, 0],
  ],
];
function schedule(s: Flight) {
  for (const [t, kinds, x, y] of waves[s.sector]) {
    const dt = s.tick - t;
    if (dt < 0 || dt >= 27 * kinds.length || dt % 27) continue;
    const i = dt / 27,
      offset = [0, -1, 1, -2, 2][i];
    spawn(s, kinds[i], x + offset * 355, y + (abs(offset) % 2 ? 205 : -60), (t + i * 53) % 240);
  }
  for (const [t, kind, x, y] of tides[s.sector]) {
    if (t === s.tick) current(s, kind, x, y, kind === 'gap' ? 155 - 12 * s.sector : 205);
  }
  if (s.sector === 2 && s.tick === 1810) {
    s.core = spawn(s, 'crown', 0, 0);
    for (let i = 0; i < 4; i++) spawn(s, 'petal', 0, 0, i * 60);
    s.petals = 4;
    signal(s, 'crown', s.core);
  }
}
function harm(s: Flight, at: Point) {
  if (s.roll > 0) {
    s.score += 175;
    signal(s, 'evade', at, 175);
    return;
  }
  if (s.invincible > 0) return;
  s.shield--;
  s.damage++;
  s.invincible = 86;
  s.combo = 0;
  signal(s, 'damage', at);
}
function advanceKites(s: Flight) {
  for (const k of s.kites) {
    const a = ++k.age,
      phase = a + k.phase;
    if (k.flash) k.flash--;
    if (k.kind === 'crown') {
      k.x = round(orbit(trunc(a / 2)) * (s.petals ? 0.23 : 0.58));
      k.y = round(orbit(a + 130) * (s.petals ? 0.17 : 0.53));
      k.d = max(555, 1000 - 4 * a);
      if (a > 140 && a % (s.petals ? 185 : 103) === 0) {
        for (const n of [-430, 0, 430]) current(s, 'ember', s.x + n, s.y, 90, k);
      }
    } else if (k.kind === 'petal' && s.core) {
      const t = trunc(a / 2) + k.phase;
      k.x = s.core.x + round(orbit(t) * 0.58);
      k.y = s.core.y + round(orbit(t + 60) * 0.73);
      k.d = s.core.d - 88;
      if (a > 175 && phase % 340 === 0) current(s, 'ember', s.x, s.y, 105, k);
    } else {
      k.x = k.baseX + round(orbit(phase) * (k.kind === 'bud' ? 0.1 : 0.16));
      k.y = k.baseY + round(orbit(phase + 60) * 0.225);
      k.d = 1000 - round((a * 1000) / (405 - s.sector * 37 + (k.kind === 'husk' ? 36 : 0)));
      if ((k.kind === 'flare' && a === 150) || (k.kind === 'husk' && (a === 137 || a === 210)))
        current(s, 'ember', s.x, s.y, 108 - s.sector * 9, k);
      if (k.d <= 0) {
        if (abs(k.x - s.x) < 225 && abs(k.y - s.y) < 285) harm(s, k);
        k.hp = 0;
      }
    }
  }
}
function advanceCurrents(s: Flight) {
  for (const c of s.currents) {
    const a = ++c.age;
    c.d = mix(c.startD, 0, a, c.life);
    c.x = mix(c.startX, c.endX, a, c.life);
    c.y = mix(c.startY, c.endY, a, c.life);
    if (a !== c.life) continue;
    const dx = abs(c.x - s.x),
      dy = abs(c.y - s.y);
    if (c.kind === 'gap') {
      if (dx > 375) harm(s, c);
      else {
        const points = dx < 155 ? 450 : 200;
        s.passes++;
        s.score += points;
        signal(s, 'pass', c, points);
      }
    } else if (c.kind === 'ember') {
      if (dx < 177 && dy < 241) harm(s, c);
    } else if (dx < 307 && dy < 394) {
      if (c.kind === 'leaf') s.shield = min(SECTORS[s.sector].shields, s.shield + 1);
      else s.surge = SURGE;
      s.pickups++;
      s.score += 200;
      signal(s, c.kind, c, 200);
    } else signal(s, 'miss', c);
  }
  s.currents = s.currents.filter((c) => c.age < c.life);
}
function acquire(s: Flight): Kite | null {
  let best = null,
    rank = Infinity;
  for (const k of s.kites) {
    if (k.d > 950 || k.hp <= k.pending || (k.kind === 'crown' && (s.petals || k.age < 120))) continue;
    const r = k.kind === 'crown' ? 490 : s.surge ? 595 : 378;
    const d2 = (k.x - s.x) ** 2 + round((k.y - s.y) * 0.79) ** 2;
    const priority = d2 + k.d * 38 - (k.kind === 'petal' ? 22000 : 0);
    if (d2 < r * r && priority < rank) {
      best = k;
      rank = priority;
    }
  }
  return best;
}
function cast(s: Flight, k: Kite | null) {
  if (k) k.pending++;
  const side = ++s.fired & 1 ? 1 : -1;
  s.pulses.push({
    x: s.x,
    y: s.y,
    d: 0,
    startX: s.x + side * 111,
    startY: s.y,
    endX: k?.x ?? s.x,
    endY: k?.y ?? s.y,
    endD: k?.d ?? 1025,
    age: 0,
    life: k ? 3 + round(k.d / 75) : 18,
    target: k?.id ?? 0,
    side,
  });
  signal(s, 'pulse', s, side);
  s.tempo = s.surge ? 4 : 8;
}
function resolve(s: Flight, k: Kite) {
  k.pending--;
  k.flash = 5;
  if (--k.hp > 0) {
    signal(s, 'hit', k);
    return;
  }
  if (k.kind === 'petal' && --s.petals === 0) signal(s, 'open', k);
  s.clears++;
  s.combo++;
  s.record = max(s.record, s.combo);
  s.streak = 268;
  const points = { bud: 100, flare: 170, husk: 260, petal: 460, crown: 2800 }[k.kind] * factor(s);
  s.score += points;
  signal(s, 'burst', k, points);
}
function advancePulses(s: Flight) {
  for (const p of s.pulses) {
    const k = p.target ? s.kites.find((k) => k.id === p.target && k.hp > 0) : null;
    const n = ++p.age;
    p.x = mix(p.startX, k?.x ?? p.endX, n, p.life);
    p.y = mix(p.startY, k?.y ?? p.endY, n, p.life);
    p.d = mix(0, k?.d ?? p.endD, n, p.life);
    if (k && n === p.life) resolve(s, k);
  }
  s.pulses = s.pulses.filter((p) => p.age < p.life);
}
function pilot(s: Flight, cmd: number) {
  const x = (cmd & 31) - 15,
    y = ((cmd >> 5) & 31) - 15,
    roll = Boolean(cmd & 2048);
  if (s.cooldown) s.cooldown--;
  if (s.invincible) s.invincible--;
  if (s.surge) s.surge--;
  if (s.roll) s.roll--;
  if (s.streak && !--s.streak) s.combo = 0;
  if (s.tempo) s.tempo--;
  if (roll && !s.pressing && !s.cooldown) {
    s.side = abs(x) > 4 ? Math.sign(x) : s.x > 0 ? -1 : 1;
    s.roll = ROLL;
    s.cooldown = GLIDE;
    signal(s, 'roll', s, s.side);
  }
  s.pressing = roll;
  s.vx = round((s.vx * 4 + x * 2.4) / 6);
  s.vy = round((s.vy * 4 + y * 3.2) / 6);
  if (!x && abs(s.vx) < 2) s.vx = 0;
  if (!y && abs(s.vy) < 2) s.vy = 0;
  s.x = clamp(s.x + s.vx + s.side * max(0, s.roll - 19));
  s.y = clamp(s.y + s.vy);
}
export function step(s: Flight, cmd: number): void {
  if (s.result !== 'flying') throw Error('Completed flight');
  s.events.length = 0;
  s.tick++;
  pilot(s, cmd);
  schedule(s);
  advanceKites(s);
  advanceCurrents(s);
  advancePulses(s);
  s.kites = s.kites.filter((k) => k.hp > 0);
  const target = acquire(s);
  s.locked = target?.id ?? s.pulses.find((p) => p.target > 0)?.target ?? 0;
  if (cmd & 1024 && !s.tempo) cast(s, target);

  const course = SECTORS[s.sector];
  if (s.shield === 0) s.result = 'shield';
  else if (s.core?.hp === 0) s.result = 'cleared';
  else if (s.tick === course.ticks)
    s.result = s.sector !== 2 && s.clears >= course.quota ? 'cleared' : 'time';
  if (s.result === 'cleared') {
    s.score += s.shield * 350 + (s.core ? 3 * (course.ticks - s.tick) : 0);
    signal(s, 'finish', s);
  }
}
export function report(s: Flight) {
  const gold = SECTORS[s.sector].gold;
  const rank = s.result !== 'cleared' ? 0 : s.score >= gold ? 3 : s.score >= gold * 0.6 ? 2 : 1;
  return {
    sector: s.sector,
    tick: s.tick,
    result: s.result,
    score: s.score,
    rank,
    clears: s.clears,
    passes: s.passes,
    shield: s.shield,
    record: s.record,
  };
}
export function replay(sector: number, inputs: string) {
  const s = createFlight(sector);
  if (!inputs.length || inputs.length % 2 || inputs.length > SECTORS[sector].ticks * 2)
    throw Error('Length');
  for (let t = 0; t < inputs.length / 2; t++) step(s, decode(inputs, t));
  if (s.result === 'flying') throw Error('Incomplete');
  return report(s);
}
