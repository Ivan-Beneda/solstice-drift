import { pack } from './flight.ts';

/**
 * Exhibition flights use the same signed inputs as a physical controller.
 * This pilot sees only the current field. Gates take priority over collecting,
 * then it drifts to a nearby kite. A threatening ember can force a roll.
 */
export function exhibition(s) {
  let mark = null;
  let rank = Infinity;
  for (const k of s.kites) {
    if (k.hp <= k.pending || (k.kind === 'crown' && (s.petals || k.age < 120))) continue;
    const cost = Math.hypot(s.x - k.x, (s.y - k.y) * 0.76) + k.d * 0.45;
    if (cost < rank) {
      mark = k;
      rank = cost;
    }
  }
  let x = mark?.x ?? 0;
  let y = mark?.y ?? 0;
  let roll = false;
  for (const c of s.currents) {
    const t = c.life - c.age;
    const dx = Math.abs(c.endX - s.x);
    const dy = Math.abs(c.endY - s.y);
    if (c.kind === 'gap') {
      if (t <= 39 + dx / 17) {
        x = c.endX;
        y *= 0.5;
      }
      if (t < 9 && dx > 440) roll = true;
    } else if (c.kind === 'ember') {
      if (t < 16 && dx < 280 && dy < 320) roll = true;
    } else if (t < 42 + Math.max(dx / 17, dy / 22)) {
      x = c.endX;
      y = c.endY;
    }
  }
  return pack((x - s.x) / 19, (y - s.y) / 25, Boolean(mark), roll);
}
