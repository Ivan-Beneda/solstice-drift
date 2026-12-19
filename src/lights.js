import { exposure } from './duel.js';
import { random } from './horizon.js';
const { sin, cos, min, max, PI, hypot } = Math;
const tau = 2 * PI;
const mint = '#58ffff',
  snow = '#f1ffff',
  fire = '#ff573f',
  honey = '#ffc148';
const tint = (hex, a) =>
  hex +
  Math.round(max(0, min(1, a)) * 255)
    .toString(16)
    .padStart(2, '0');
const textures = new Map();
function flare(hex) {
  if (textures.has(hex)) return textures.get(hex);
  const texture = document.createElement('canvas');
  texture.width = texture.height = 128;
  const c = texture.getContext('2d');
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of [
    [0, 1],
    [0.118, 0.74],
    [0.21, 0.4],
    [0.42, 0.18],
    [0.7, 0.061],
    [1, 0],
  ])
    g.addColorStop(t, tint(hex, a));
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  textures.set(hex, texture);
  return texture;
}
/** A single screen-space effects pass. All attachment coordinates are projected
 * from the current 3D craft, including during a complete barrel roll. */
export class LightShow {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    const rand = random(446534);
    this.dust = Array.from({ length: 76 }, () => [rand() * tau, rand(), rand()]);
    this.reset();
  }
  size(w, h, ratio) {
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.w = w;
    this.h = h;
    this.unit = min(w, h);
  }
  reset() {
    this.events = [];
  }
  effect(e, tick) {
    if (['burst', 'hit', 'damage', 'pass', 'sun', 'leaf', 'roll', 'evade'].includes(e.kind))
      this.events.push({ ...e, tick });
  }
  glow(x, y, r, color, strength = 1) {
    this.ctx.globalAlpha = max(0, min(1, strength));
    this.ctx.drawImage(flare(color), x - r, y - r, 2 * r, 2 * r);
    this.ctx.globalAlpha = 1;
  }
  line(ax, ay, bx, by, color, width = 1) {
    const c = this.ctx;
    c.lineWidth = width;
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(bx, by);
    c.stroke();
  }
  arc(x, y, r, color, width = 1, start = 0, end = tau) {
    const c = this.ctx;
    c.lineWidth = width;
    c.strokeStyle = color;
    c.beginPath();
    c.arc(x, y, r, start, end);
    c.stroke();
  }
  plume(ax, ay, bx, by, width, color, amount) {
    const c = this.ctx;
    const dx = bx - ax,
      dy = by - ay;
    const len = max(0.01, hypot(dx, dy));
    const u = (-dy / len) * width,
      v = (dx / len) * width;
    const g = c.createLinearGradient(ax, ay, bx, by);
    g.addColorStop(0, tint(color, amount));
    g.addColorStop(0.21, tint(color, amount * 0.65));
    g.addColorStop(1, tint(color, 0));
    c.beginPath();
    c.moveTo(ax - u, ay - v);
    c.lineTo(ax + u, ay + v);
    c.lineTo(bx + u * 0.36, by + v * 0.36);
    c.lineTo(bx - u * 0.36, by - v * 0.36);
    c.closePath();
    c.fillStyle = g;
    c.fill();
  }
  tail(view, s, menu, t, craftWidth, roll) {
    const c = this.ctx,
      steady = view.settings.steady;
    const color = s.surge && !menu ? honey : mint;
    const gain = 1 + (steady ? 0 : sin(t * 0.033) * 0.043) + sin(roll * PI) * 0.5;
    c.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const start = view.local(1.31 * side, 0.065, 2.45);
      const end = view.local(1.31 * side, 0.065, 3.38);
      const length = (menu ? 5.4 : 7.6) * gain;
      const ex = start.x + (end.x - start.x) * length,
        ey = start.y + (end.y - start.y) * length;
      const size = craftWidth * 0.037;
      this.plume(start.x, start.y, ex, ey, size * 1.32, color, 0.31);
      this.plume(start.x, start.y, ex, ey, size * 0.74, color, 0.62);
      this.plume(start.x, start.y, (ex + start.x) / 2, (ey + start.y) / 2, size * 0.34, snow, 0.73);
      this.glow(start.x, start.y, size * 4.25, color, 0.86 * gain);
      this.glow(start.x, start.y, size * 1.39, snow);
      this.line(
        start.x - size * 2.35,
        start.y,
        start.x + size * 2.35,
        start.y,
        tint(snow, 0.56),
        1.25
      );
      const tip = view.local(4.5 * side, 1.18, 2.012);
      const ref = view.local(4.5 * side, 1.18, 3.04);
      if (!menu || tip.x > this.w * 0.63)
        this.plume(
          tip.x,
          tip.y,
          tip.x + (ref.x - tip.x) * 12,
          tip.y + (ref.y - tip.y) * 12,
          max(1.1, size * 0.12),
          color,
          0.52
        );
      this.glow(tip.x, tip.y, size * 1.98, color, 0.93);
    }
    c.globalCompositeOperation = 'source-over';
    if (roll > 0) {
      const pos = view.local(0, 0, 0);
      for (let i = 0; i < 5; i++) {
        const a = t * 0.009 + (i * tau) / 5;
        this.arc(
          pos.x,
          pos.y,
          craftWidth * 0.6,
          tint(mint, 0.84 * sin(roll * PI)),
          2.35,
          a,
          a + 0.74
        );
      }
    }
  }
  gate(view, o) {
    const c = this.ctx;
    const k = o.d * 0.001;
    const { x, y } = view.project(o);
    const gap = this.w * 0.357 * (1 - 0.63 * k) * 0.375;
    const wave = this.h * (0.267 - 0.111 * k);
    const width = max(2, this.unit * (0.006 - 0.003 * k));
    const hot = 1 - k;
    for (const dir of [-1, 1]) {
      const inner = x + dir * gap,
        outer = dir > 0 ? this.w : 0;
      const fade = c.createLinearGradient(0, y - wave, 0, y + wave);
      fade.addColorStop(0, '#ff453d00');
      fade.addColorStop(0.28, tint('#f8365b', 0.145 + hot * 0.13));
      fade.addColorStop(0.5, tint('#ff4a24', 0.17 + hot * 0.12));
      fade.addColorStop(0.81, tint('#f8365b', 0.142 + hot * 0.13));
      fade.addColorStop(1, '#ff453d00');
      c.fillStyle = fade;
      c.fillRect(inner, y - wave, outer - inner, wave * 2);
      c.save();
      c.beginPath();
      c.rect(inner, y - wave, outer - inner, wave * 2);
      c.clip();
      const spacing = this.unit * (0.034 + 0.029 * hot);
      for (let dx = 0; dx < this.w; dx += spacing) {
        this.line(
          inner + dir * dx,
          y - wave,
          inner + dir * (dx + wave * 0.72),
          y + wave,
          tint(fire, 0.38 + hot * 0.25),
          width * 0.59
        );
      }
      for (const row of [-1, 1]) {
        const h = y + row * wave * 0.65;
        this.line(outer, h, inner, h, '#8a143e', width * 1.2);
        this.line(outer, h, inner, h, '#ff6549', width * 0.77);
        this.line(outer, h, inner, h, '#ffdab6', width * 0.19);
      }
      c.restore();
      this.line(inner, y - wave * 0.8, inner, y + wave * 0.8, '#07364d', width * 2.6);
      this.line(inner, y - wave * 0.8, inner, y + wave * 0.8, mint, width * 1.34);
      this.line(inner, y - wave * 0.8, inner, y + wave * 0.8, snow, width * 0.45);
      for (let n = 0; n < 2; n++) {
        const ix = inner + (n * 2.78 + 3.82) * dir * width;
        this.line(ix, y - width * 3, ix - dir * width * 2.2, y, snow, width * 0.85);
        this.line(ix, y + width * 3, ix - dir * width * 2.2, y, snow, width * 0.85);
      }
      for (const row of [-1, 1]) this.glow(inner, y + wave * row * 0.805, width * 7, mint, 0.8);
    }
  }
  aim(view, s, t) {
    const c = this.ctx;
    const target = s.kites.find((k) => k.id === s.locked);
    const pos = view.project(target || { x: s.x, y: s.y, d: 532 });
    const { x, y } = pos;
    const radius = target ? max(15, pos.r * 1.24) : max(12, this.unit * 0.0255);
    c.lineCap = 'round';
    const color = target ? mint : snow;
    for (let i = 0; i < 4; i++) {
      const angle = i * PI * 0.5 + PI * 0.25 + (target ? t * 0.0013 : 0);
      const seg = target ? 0.405 : 0.318;
      this.arc(x, y, radius, '#09162bc4', 4.5, angle - seg, angle + seg);
      this.arc(x, y, radius, color, 2, angle - seg, angle + seg);
    }
    if (!target) {
      this.arc(x, y, 1.81, '#14223d', 4);
      this.arc(x, y, 1.81, snow, 2.4);
    }
    for (const k of s.kites) {
      const v = view.project(k);
      if (k.kind === 'crown' && s.petals) {
        this.arc(v.x, v.y, v.r * 1.18, '#8b194e', 5);
        for (let i = 0; i < 32; i++) {
          const a = t * 0.00072 + (i * tau) / 32;
          this.arc(v.x, v.y, v.r * 1.18, '#ffe085', 3, a, a + 0.146);
        }
      } else if (k.max > 2 && k.kind !== 'crown' && k.hp < k.max) {
        const r = max(9, v.r * 1.13);
        this.arc(v.x, v.y, r, '#131026bd', 4, 3.84, 5.58);
        this.arc(v.x, v.y, r, '#ffb450', 2.4, 3.84, 3.84 + (1.74 * k.hp) / k.max);
      }
    }
    for (const o of s.currents) {
      if (o.kind === 'gap') continue;
      const pos = view.project(o);
      const x = pos.x,
        y = pos.y,
        r = pos.r;
      const tone = o.kind === 'leaf' ? '#65ffc5' : o.kind === 'sun' ? honey : fire;
      this.glow(x, y, r * 2.1, tone, 0.31);
      this.arc(x, y, r * 1.25, tint(tone, 0.92), 1.65);
      const end = view.project({ x: o.endX, y: o.endY, d: 0 });
      if (o.kind === 'ember') {
        if (o.life - o.age < 72) {
          const danger = 18 + (o.life - o.age) * 0.46;
          this.arc(end.x, end.y, danger, '#6f173abe', 4);
          this.arc(end.x, end.y, danger, '#ff8351', 2.3);
          this.arc(end.x, end.y, danger * 0.71, '#ffb068', 1);
        }
      } else {
        c.setLineDash([3.5, 7]);
        this.line(x, y, end.x, end.y, tint(tone, 0.72), 1.6);
        c.setLineDash([]);
        this.arc(end.x, end.y, max(10, this.unit * 0.026), tint(tone, 0.75), 2);
      }
    }
    c.globalCompositeOperation = 'lighter';
    for (const p of s.pulses) {
      const u = view.project(p);
      const source = view.local(p.side * 3.39, 0.31, -1.62);
      const dx = source.x - u.x,
        dy = source.y - u.y;
      const f = min(0.94, (this.unit * 0.18) / max(hypot(dx, dy), 1));
      const size = max(3.7, this.unit * 0.0082);
      const tone = s.surge ? honey : mint;
      this.plume(u.x, u.y, u.x + dx * f, u.y + dy * f, size * 1.24, tone, 0.84);
      this.plume(u.x, u.y, u.x + dx * f * 0.82, u.y + dy * f * 0.82, size * 0.54, snow, 0.96);
      this.glow(u.x, u.y, size * 5.31, tone, 0.95);
      this.glow(u.x, u.y, size * 1.41, snow, 0.93);
    }
    c.globalCompositeOperation = 'source-over';
  }
  particles(view, s) {
    const c = this.ctx;
    this.events = this.events.filter((e) => e.tick <= s.tick && s.tick - e.tick < 49);
    for (const e of this.events) {
      const { x, y, r } = view.project(e);
      const a = s.tick - e.tick,
        q = a / 49;
      if (e.kind === 'burst' || e.kind === 'hit') {
        const burst = e.kind === 'burst';
        const k = burst ? a / 37 : a / 13;
        if (k < 1) {
          const size = min(r, 70) * (burst ? 1 : 0.42);
          const f = 1 - (1 - k) ** 3;
          const dim = (1 - k) ** 2;
          c.globalCompositeOperation = 'lighter';
          this.glow(x, y, size * (1 + f * 2.6), burst ? '#ff8b38' : mint, dim);
          this.arc(x, y, (0.14 + f * 1.75) * size, tint(burst ? honey : mint, dim), 2.6);
          const n = burst ? 22 : 8;
          for (let i = 0; i < n; i++) {
            const t = i * 2.473;
            const len = (0.94 + 0.56 * sin(i * 31.22)) * size * f * 1.72;
            const dx = cos(t) * len,
              dy = sin(t) * len;
            const f0 = 0.34 + k * 0.64;
            this.line(
              x + dx * f0,
              y + dy * f0,
              x + dx,
              y + dy,
              tint(i % 3 ? honey : snow, 1 - k),
              2.6
            );
          }
          c.globalCompositeOperation = 'source-over';
        }
        if (burst) {
          c.font = '800 ' + max(13, min(25, this.unit * 0.028)) + 'px Saira, sans-serif';
          c.textAlign = 'center';
          c.lineWidth = 3.6;
          c.strokeStyle = tint('#101d37', 1 - q);
          c.fillStyle = tint('#fff9c4', 1 - q);
          c.strokeText('+' + e.value, x, y - 18 - q * 50);
          c.fillText('+' + e.value, x, y - 18 - q * 50);
        }
      } else if (e.kind === 'damage' && a < 31) {
        const ring = c.createRadialGradient(
          this.w * 0.5,
          this.h * 0.5,
          this.unit * 0.26,
          this.w * 0.5,
          this.h * 0.5,
          max(this.w, this.h) * 0.62
        );
        ring.addColorStop(0, '#ff2a3e00');
        ring.addColorStop(1, tint(fire, (1 - a / 31) * 0.72));
        c.fillStyle = ring;
        c.fillRect(0, 0, this.w, this.h);
      } else if ((e.kind === 'sun' || e.kind === 'leaf' || e.kind === 'evade') && a < 33) {
        this.arc(x, y, 14 + a * 3.4, tint(e.kind === 'sun' ? honey : mint, 1 - a / 33), 3);
      }
    }
  }

  companion(view, s, span) {
    if (!view.echo.visible) return;
    const pos = view.rival.at(s.tick);
    const target = view.rivalProjection(pos);
    const opacity = view.echo.material.uniforms.opacity.value;
    const tint = '#d7bdff';
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = opacity;
    this.glow(target.x, target.y, span * 0.3, '#9b69f8', 0.22);
    if (!view.settings.steady) {
      // Plot the preceding half-second of the other flight in the same lane.
      let prev = target;
      for (let j = 2; j <= 30 && j <= s.tick; j += 2) {
        const past = view.rival.at(s.tick - j);
        const point = view.rivalProjection(past);
        ctx.globalAlpha = opacity * 0.75 * (1 - j / 32);
        const offset = span * (0.055 + j * 0.006);
        this.line(
          prev.x,
          prev.y + offset - 0.012 * span,
          point.x,
          point.y + offset,
          tint,
          Math.max(1, span * 0.027 * (1 - j / 32))
        );
        prev = point;
      }
    }
    const w = Math.min(13, Math.max(6, span * 0.069)),
      y = target.y - Math.max(10, span * 0.13);
    const lock = view.project(s.kites.find((k) => k.id === s.locked) || { x: s.x, y: s.y, d: 532 });
    if (hypot(lock.x - target.x, lock.y - y) < Math.max(32, lock.r * 1.52)) {
      ctx.restore();
      return;
    }
    ctx.globalAlpha = opacity;
    for (const dir of [-1, 1]) {
      this.line(target.x + w * dir, y - w * 0.63, target.x, y, '#2c1742ea', 5.5);
      this.line(target.x + w * dir, y - w * 0.63, target.x, y, tint, 2.4);
    }
    ctx.restore();
  }

  threat(view, s, span) {
    const threat = exposure(s);
    if (!threat) return;
    const { x, y } = view.project({ x: s.x, y: s.y, d: 0 });
    const ctx = this.ctx;
    const extent = max(25, min(78, span * 0.326));
    const amber = threat.kind === 'gap' ? '#81fffc' : '#ffb16b';
    const ink = '#100d2ae0';
    ctx.save();
    const arc = threat.dir > 0 ? 0 : PI;
    this.arc(x, y, extent, ink, 5.5, arc - 0.74, arc + 0.74);
    const fill = (0.74 * threat.time) / 78;
    this.arc(x, y, extent, amber, 2.9, arc - fill, arc + fill);
    const dir = threat.dir,
      r = extent + 11;
    for (const sy of [-1, 1]) {
      this.line(x + dir * r, y + sy * 7, x + dir * (r + 6), y, ink, 6);
      this.line(x + dir * r, y + sy * 7, x + dir * (r + 6), y, amber, 3);
    }
    ctx.restore();
  }

  draw(view, s, menu, t, craftWidth, roll) {
    const c = this.ctx,
      w = this.w,
      h = this.h;
    c.clearRect(0, 0, w, h);
    c.lineCap = 'round';
    if (!view.settings.steady) {
      for (const [angle, distance, scale] of this.dust) {
        const v = (distance + t * (menu ? 0.000046 : 0.00057)) % 1;
        const f = 0.104 + v * v * 0.68;
        const x = cos(angle) * w * f,
          y = sin(angle) * h * f;
        const len = (menu ? 0.008 : 0.039 + roll * 0.06) * scale;
        this.line(
          w * 0.5 + x,
          h * 0.419 + y,
          w * 0.5 + x * (1 + len),
          h * 0.419 + y * (1 + len),
          tint('#ffefbb', v * (0.24 + scale * 0.67)),
          0.64 + v * 1.27
        );
      }
    }
    if (!menu) {
      for (const o of s.currents) if (o.kind === 'gap') this.gate(view, o);
      this.companion(view, s, craftWidth);
      this.aim(view, s, view.settings.steady ? 0 : t);
      this.particles(view, s);
    }
    this.tail(view, s, menu, t, craftWidth, roll);
    if (!menu && view.manual) this.threat(view, s, craftWidth);
    if (view.touch && view.finger && !menu) {
      const { x, y, dx, dy } = view.finger;
      const f = min(1, 34 / max(1, hypot(dx, dy)));
      this.arc(x, y, 38, '#08244380', 4);
      this.arc(x, y, 38, '#ccfffd8c', 1.8);
      this.line(x, y, x + dx * f, y + dy * f, '#d7fffe8c', 2.4);
      this.arc(x + dx * f, y + dy * f, 8, mint, 2.4);
    }
  }
}
