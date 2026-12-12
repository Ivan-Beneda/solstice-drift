import * as THREE from 'three';
import { random, worlds } from './horizon.js';

const { sin, cos, PI, floor, min, max } = Math;
const tau = PI * 2;
const colours = new Map();
export function rgb(name) {
  if (typeof name !== 'string') return name;
  if (!colours.has(name))
    colours.set(
      name,
      [1, 3, 5].map((i) => parseInt(name.slice(i, i + 2), 16) / 255)
    );
  return colours.get(name);
}
export function blend(a, b, t) {
  const x = rgb(a),
    y = rgb(b);
  return x.map((v, i) => v + (y[i] - v) * t);
}
const clamp = (t) => max(0, min(1, t));
function ramp(colors, n) {
  n = clamp(n) * (colors.length - 1);
  const a = floor(n);
  return blend(colors[a], colors[min(a + 1, colors.length - 1)], n - a);
}

/** Static unlit triangles. Lighting, ambient occlusion and material variation
 * are evaluated once, when an island is built. Only fog follows the camera. */
export class Batch {
  v = [];
  c = [];
  tri(a, b, c, shade, second = shade, third = shade) {
    this.v.push(...a, ...b, ...c);
    this.c.push(...rgb(shade), ...rgb(second), ...rgb(third));
  }
  quad(a, b, c, d, shade, upper = shade) {
    this.tri(a, b, c, shade, shade, upper);
    this.tri(c, d, a, upper, upper, shade);
  }
  seal() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.v, 3));
    geometry.setAttribute('tint', new THREE.Float32BufferAttribute(this.c, 3));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function tileWorld(number, sector) {
  const p = worlds[sector];
  const rand = random(797 + number * 1456 + sector * 3549);
  const b = new Batch();
  const rock = p.stone,
    leaf = p.leaf;
  const dark = blend(rock[0], '#131a30', 0.56);
  const lit = blend(p.metal, '#fffad3', 0.58);
  const glass = blend(p.glass, '#ffffff', 0.72);

  function post(x, y, z, levels, palette, phase = 0, sides = 6) {
    let prev;
    for (const [dy, w, dx = 0, dz = 0] of levels) {
      const row = [];
      for (let j = 0; j < sides; j++) {
        const a = (tau * j) / sides + phase;
        row.push([x + dx + cos(a) * w, y + dy, z + dz + sin(a) * w]);
      }
      if (prev) {
        for (let i = 0; i < sides; i++) {
          const a = (tau * (i + 0.5)) / sides + phase;
          const c = ramp(palette, 0.5 + cos(a + 0.55) * 0.32);
          b.quad(prev[i], prev[(i + 1) % sides], row[(i + 1) % sides], row[i], c);
        }
      }
      prev = row;
    }
    for (let i = 1; i < sides - 1; i++) b.tri(prev[0], prev[i], prev[i + 1], palette.at(-1));
  }

  function canopy(x, y, z, r, colors) {
    const top = [x + r * 0.17, y + r * 0.48, z - r * 0.13];
    const branch = [x - r * 0.08, y - r * 0.41, z];
    const row = [],
      low = [];
    const gradient = rand() * 0.12;
    const count = 7;
    for (let i = 0; i < count; i++) {
      const a = (i * tau) / count;
      const span = (rand() * 0.32 + 0.82) * r;
      row.push([x + cos(a) * span, y + r * rand() * 0.19, z + sin(a) * span * 0.81]);
      low.push([x + cos(a) * span * 0.91, y - r * (0.14 + rand() * 0.19), z + sin(a) * span * 0.78]);
    }
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const sun = cos(((i + 0.5) * tau) / count + 0.52);
      const n = gradient + sun * 0.18;
      b.tri(row[i], row[j], top, ramp(colors, 0.73 + n));
      b.tri(row[i], row[j], low[j], ramp(colors, 0.46 + n));
      b.tri(low[j], low[i], row[i], ramp(colors, 0.31 + n));
      b.tri(low[i], low[j], branch, ramp(colors, 0.07 + n));
    }
  }
  function tree(x, y, z, size, sign) {
    const h = size * (0.84 + rand() * 0.55);
    const branch = size * (0.25 + rand() * 0.44) * sign;
    const bark = [dark, rock[1], rock[2]];
    post(
      x,
      y - 0.05,
      z,
      [
        [0, size * 0.152],
        [h * 0.47, size * 0.097, -branch * 0.48],
        [h, size * 0.05, branch],
      ],
      bark,
      0.2,
      5
    );
    post(
      x - branch * 0.41,
      y + h * 0.38,
      z,
      [
        [0, size * 0.076],
        [h * 0.4, size * 0.019, -branch * 0.7],
      ],
      bark,
      0.2,
      4
    );
    canopy(x + branch, y + h, z, size * 0.88, leaf);
    canopy(x - branch * 1.1, y + h * 0.78, z + size * 0.24, size * 0.66, leaf);
    if (rand() > 0.24) canopy(x + branch * 0.26, y + h * 1.205, z - size * 0.17, size * 0.55, leaf);
  }

  // The perimeter is shared across strata. Vertical creases and cap edges line
  // up, including on the floating islands whose base tapers towards the mist.
  function island(x, top, z, r, lift, kind) {
    const side = Math.sign(x),
      baseY = lift ? top - r * 1.52 : -0.25;
    const n = r > 8 ? 11 : 8;
    const phase = rand();
    const rim = Array.from({ length: n }, (_, i) => {
      const angle = (tau * i) / n + phase;
      const radius = r * (0.835 + rand() * 0.27);
      return [cos(angle) * radius, sin(angle) * radius * (0.68 + rand() * 0.33), rand() * 0.3 - 0.15];
    });
    let row;
    const levels = [
      [0, lift ? 0.14 : 0.94],
      [0.3, 0.78],
      [0.6, 0.89],
      [0.72, 0.88],
      [0.756, 0.96],
      [0.88, 1.0],
      [0.956, 0.974],
      [1, 0.853],
    ];
    for (let l = 0; l < levels.length; l++) {
      const [fraction, extent] = levels[l];
      const y = baseY + (top - baseY) * fraction;
      const next = rim.map(([dx, dz, bend], i) => [
        x + dx * extent + r * (fraction - 1) * side * 0.16,
        y + bend * r * (1 - fraction) * 0.8 + (l > 0 && l < 6 ? 0.023 * r * sin(i * 7.2) : 0),
        z + dz * extent,
      ]);
      if (row)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const sun = cos((tau * (i + 0.5)) / n + phase + 0.62);
          const strength = 0.188 + sun * 0.236 + fraction * 0.275 + (l === 4 ? -0.16 : 0);
          const tint = strength + rand() * 0.071;
          b.tri(
            row[i],
            row[j],
            next[j],
            ramp(rock, tint - 0.051),
            ramp(rock, tint - 0.103),
            ramp(rock, tint)
          );
          b.tri(row[i], next[i], next[j], ramp(rock, tint + 0.036));
          if (l === 6 || l === 3) {
            const [a, dy, c] = next[i],
              [d, ey, f] = next[j];
            const ac = (dx, dz) => [dx + (dx - x) * 0.009, dy + 0.015 * r, dz + (dz - z) * 0.009];
            const colour = ramp(rock, strength + (l === 6 ? 0.26 : 0.03));
            b.tri(ac(a, c), ac(d, f), [d, ey - 0.021 * r, f], colour);
          }
        }
      row = next;
    }
    for (let i = 0; i < n; i++) {
      b.tri(row[i], row[(i + 1) % n], [x, top, z], ramp(rock, 0.75 + rand() * 0.19));
      if (top > 2 && rand() > 0.51) {
        const [dx, , dz] = row[i];
        canopy(
          (dx - x) * 0.97 + x,
          top + 0.033 * r,
          (dz - z) * 0.97 + z,
          (0.095 + rand() * 0.135) * r,
          rand() > 0.39 ? leaf : [rock[1], rock[2], rock[3], rock[4]]
        );
      }
    }
    if (!lift) {
      // Narrow bands of turquoise shallows interleaved with darker sea shadow.
      const ripple = (i, m) => [x + rim[i][0] * m, 0.047, z + rim[i][1] * m];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        b.quad(
          ripple(i, 0.91),
          ripple(j, 0.91),
          ripple(j, 1.235),
          ripple(i, 1.235),
          blend(p.sea[4], rock[0], 0.46),
          blend(p.sea[1], p.sea[3], 0.6)
        );
        b.tri(ripple(i, 0.982), ripple(j, 1.02), ripple(i, 1.021), p.sea[0]);
      }
    }
    if (kind === 0) return;
    if (kind === 1 || kind === 4) {
      tree(x - side * 0.24 * r, top, z - 0.06 * r, r * (0.42 + rand() * 0.4), -side);
      tree(x + side * 0.36 * r, top, z + 0.11 * r, r * 0.37, side);
    }
    if (kind === 2) {
      // Stone observatory, crowned with a brass spire and a suspended beacon.
      const wall = [rock[0], rock[1], rock[3], rock[4]];
      const gold = [rock[1], p.metal, lit];
      const tower = (x, z, t) => {
        post(
          x,
          top,
          z,
          [
            [0, t * 0.32],
            [t * 0.25, t * 0.22],
            [t * 0.84, t * 0.152],
            [t * 0.89, t * 0.18],
          ],
          wall,
          0.14,
          7
        );
        post(
          x,
          top + t * 0.88,
          z,
          [
            [0, t * 0.226],
            [0.085 * t, 0.186 * t],
          ],
          gold,
          0.14,
          7
        );
        post(
          x,
          top + t * 0.96,
          z,
          [
            [0, t * 0.146],
            [t * 0.37, 0.04 * t],
          ],
          wall,
          0.14,
          7
        );
        post(
          x,
          top + t * 1.33,
          z,
          [
            [0, t * 0.052],
            [t * 0.33, 0.018 * t],
          ],
          gold,
          0.14,
          5
        );
        post(
          x,
          top + t * 1.74,
          z,
          [
            [0, 0.003 * t],
            [t * 0.14, 0.072 * t],
            [t * 0.29, 0.003 * t],
          ],
          [p.glass, glass],
          0,
          5
        );
      };
      tower(x, z, r * 0.93);
      tower(x + side * r * 0.48, z + r * 0.18, r * 0.53);
      tree(x - side * 0.47 * r, top, z + 0.16 * r, r * 0.38, -side);
    }
    if (kind === 3 || kind === 4 || lift) {
      const fall = x - side * (lift ? 0.06 : 0.83) * r;
      const z0 = z + r * (lift ? 0.17 : 0.44);
      for (let i = 0; i < 8; i++) {
        const a = fall + side * ((i - 4) * 0.045) * r;
        const drop = lift ? top * 0.66 : top;
        const bottom = top - drop + rand() * r * (lift ? 0.24 : 0.016);
        const source = lift ? top - 0.61 * r : top - 0.018 * r;
        const rc = blend(p.glass, p.sea[2], rand() * 0.8);
        b.quad(
          [a, bottom, z0],
          [a + 0.046 * r, bottom, z0],
          [a + 0.046 * r, source, z0],
          [a, source, z0],
          lift ? p.mist : p.sea[2],
          rc
        );
        b.tri(
          [a, source, z0 + 0.087],
          [a + 0.016 * r, source, z0 + 0.087],
          [a, source - r * (0.2 + rand()), z0 + 0.087],
          glass
        );
        if (!lift) canopy(a, 0.41, z0, 0.51 + rand() * 0.54, [p.sea[2], p.sea[1], p.sea[0], glass]);
      }
    }
  }

  function gate(z, r, style) {
    const arc = (u, size, depth) => [cos(u) * size, 11 + sin(u) * size, z + depth];
    const count = 34;
    for (let i = 0; i < count; i++) {
      const a = ((i / count) * 1.3 - 0.15) * PI,
        end = a + (1.3 * PI) / count;
      if (style && ((i > 10 && i < 14) || i === 20 || i === 21)) continue;
      const low = r + 0.02,
        high = r + 2.42;
      const shade = cos(a + 0.22) * 0.13 + 0.44;
      const edge = ramp(rock, shade);
      const e = end - 0.0016;
      b.quad(
        arc(a, low, 1.12),
        arc(e, low, 1.12),
        arc(e, high, 1.12),
        arc(a, high, 1.12),
        ramp(rock, shade - 0.17),
        edge
      );
      b.quad(
        arc(a, low, -1.69),
        arc(e, low, -1.69),
        arc(e, low, 1.114),
        arc(a, low, 1.114),
        rock[0],
        dark
      );
      b.quad(
        arc(a, high, 1.11),
        arc(e, high, 1.11),
        arc(e, high, -1.69),
        arc(a, high, -1.69),
        p.metal,
        lit
      );
      b.quad(
        arc(a, low + 0.28, 1.139),
        arc(end, low + 0.28, 1.139),
        arc(end, low + 0.42, 1.139),
        arc(a, low + 0.42, 1.139),
        p.glass
      );
      if (i % 5 === 1) {
        b.quad(
          arc(a, low - 0.46, 1.18),
          arc(e, low - 0.46, 1.18),
          arc(e, high + 0.32, 1.18),
          arc(a, high + 0.32, 1.18),
          p.metal,
          lit
        );
        b.tri(
          arc(a, low - 0.48, 1.14),
          arc(e, low - 0.48, 1.14),
          arc((a + e) / 2, low - 1.81, 1.14),
          p.metal
        );
      }
    }
    for (const side of [-1, 1]) {
      const x = side * (r + 1);
      post(
        x,
        0,
        z,
        [
          [0, 6],
          [9, 4.23],
          [14, 2.32],
        ],
        [dark, rock[1], rock[3]],
        0.3,
        7
      );
      post(
        x,
        9,
        z,
        [
          [0, 4.36],
          [1.33, 4.4],
        ],
        [rock[2], p.metal, lit],
        0.3,
        7
      );
      post(
        x,
        10.26,
        z,
        [
          [0, 4.42],
          [0.46, 4.36],
        ],
        [p.glass, glass],
        0.3,
        7
      );
      canopy(x + side * 2, 11.67, z + 2, 2.67, leaf);
    }
  }

  for (const side of [-1, 1]) {
    const offset = side * (4 + rand() * 7);
    for (let i = 0; i < 3; i++) {
      const z = -18 - 37 * i + offset;
      const r = 9 + rand() * 8;
      const x = side * (19 + r + rand() * 16);
      const top = 10 + rand() ** 1.25 * 28;
      island(x, top, z, r, false, 1 + floor(rand() * 4));
      island(x + side * r * 0.73, top * 0.62, z + r * 0.76, r * 0.73, false, 0);
      island(x + side * 33, top + rand() * 30, z - 6, r * 1.46, false, 2);
      island(
        side * (14 + rand() * 9),
        0.43 + rand() * 5.13,
        z + rand() * 16,
        2 + rand() * 4,
        false,
        rand() > 0.42 ? 1 : 0
      );
    }
    if ((number + side) % 3 !== 0) {
      island(side * (28 + rand() * 18), 34 + rand() * 27, -36 - rand() * 45, 5 + rand() * 5, true, 1);
    }
  }
  if (number % 2 === 0) gate(-79, 29 + sector * 2, number >= 2);
  return b.seal();
}

const span = 116;
export class Landscape {
  constructor(scene, plate, lightweight = false) {
    this.lightweight = lightweight;
    this.scene = scene;
    this.material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        haze: { value: new THREE.Vector3() },
        plate: { value: plate },
        viewport: { value: new THREE.Vector2() },
      },
      vertexShader: `
        attribute vec3 tint;
        uniform vec3 haze;
        varying vec3 vColor;
        varying float air;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position,1.);
          float fog = smoothstep(13.,250.,-mv.z);
          float ground = (1.-smoothstep(0.,14.,position.y))*.18;
          vColor = mix(tint,haze,clamp(fog*.83+ground,0.,1.));
          air=smoothstep(${lightweight ? '104.,179.' : '129.,243.'},-mv.z);
          if(abs(position.y-.047)<.001) air=max(.76,air);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec3 vColor;
        varying float air;
        uniform sampler2D plate;
        uniform vec2 viewport;
        void main(){
          vec3 scene = vColor;
          vec2 uv=gl_FragCoord.xy/viewport;
          if(air>0.){
            vec3 sky=texture2D(plate,uv).rgb;
            sky=1.055*pow(sky,vec3(1./2.4))-.055;
            scene=mix(scene,sky,air);
          }
          vec2 ray=(uv-vec2(.568,.816))*vec2(1.37,1.);
          scene+=vec3(.11,.072,.041)*smoothstep(0.,1.,1.-length(ray)*2.65);
          gl_FragColor=vec4(scene,1.);
        }`,
    });
    this.tiles = [];
  }
  sector(n) {
    this.material.uniforms.haze.value.fromArray(rgb(worlds[n].mist));
    for (const tile of this.tiles) {
      tile.geometry.dispose();
      this.scene.remove(tile);
    }
    this.tiles = Array.from({ length: 5 }, (_, i) => {
      const tile = new THREE.Mesh(tileWorld(i, n), this.material);
      this.scene.add(tile);
      return tile;
    });
  }
  move(distance) {
    for (let i = 0; i < this.tiles.length; i++) {
      const z = distance - i * span;
      const offset =
        z - Math.floor((z - span - 27) / (span * this.tiles.length) + 1) * span * this.tiles.length;
      const tile = this.tiles[i];
      tile.position.z = offset;
      tile.visible = offset > (this.lightweight ? -179 : -243) && offset < 111;
    }
  }
}
