/**
 * An illustrated sky dome unrolled onto a distant plane. The painter runs on
 * sector changes and resizes, never in the flight loop. All colours are sRGB.
 */
export const worlds = [
  {
    sky: ['#14558a', '#329cc0', '#75d2db', '#ffdd9e', '#ffe1b3'],
    cloud: ['#fffae0', '#ffd8a9', '#eca387', '#997fa2'],
    disc: ['#fffde5', '#fff5a4', '#ffa456'],
    halo: '#ffcb82',
    ray: '#fff0bd',
    sea: ['#ffe3bd', '#69ced2', '#138bb0', '#07557e', '#103960'],
    mist: '#ffccac',
    stone: ['#323454', '#754052', '#c16350', '#f29557', '#ffd794'],
    leaf: ['#6b2642', '#b53743', '#f95336', '#ffa63b'],
    glass: '#4af3ec',
    metal: '#fab147',
    rock: '#644256',
  },
  {
    sky: ['#151543', '#234781', '#217e99', '#5fcbb2', '#ffcf98'],
    cloud: ['#dbfbcc', '#8de5cc', '#4a9fb0', '#39559a'],
    disc: ['#fffee3', '#a7fff5', '#3baccf'],
    halo: '#5dffe8',
    ray: '#bdffde',
    sea: ['#9df4eb', '#42b9c9', '#186c91', '#1c3970', '#211c48'],
    mist: '#63c8d3',
    stone: ['#202044', '#393365', '#3d5691', '#4da0ae', '#93e8d7'],
    leaf: ['#15446b', '#0e8e94', '#2ed7a2', '#bcff95'],
    glass: '#8cfedc',
    metal: '#e8b88b',
    rock: '#263864',
  },
  {
    sky: ['#241041', '#65216c', '#c34479', '#ff775c', '#ffbe71'],
    cloud: ['#ffce87', '#ff8765', '#bf4468', '#60235b'],
    disc: ['#441946', '#381635', '#a23650'],
    halo: '#ff8043',
    ray: '#ffeca5',
    sea: ['#ffcf97', '#db6587', '#74296e', '#3d1a56', '#180e35'],
    mist: '#e97281',
    stone: ['#191330', '#38143e', '#792047', '#d24741', '#ffae52'],
    leaf: ['#621141', '#a41a51', '#fd3444', '#ff9341'],
    glass: '#fcbe56',
    metal: '#f7843c',
    rock: '#491637',
  },
];
export function random(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
const tau = Math.PI * 2;
const low = (x) => Math.max(0, Math.min(1, x));
const alpha = (hex, a) =>
  hex +
  Math.round(low(a) * 255)
    .toString(16)
    .padStart(2, '0');
export const horizon = 0.41;

export function paint(canvas, sector, width, height) {
  const scale = Math.min(1.45, 2020 / width, 1340 / height);
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const c = canvas.getContext('2d', { alpha: false });
  const w = canvas.width,
    h = canvas.height;
  const line = h * horizon;
  const r = Math.min(h, w * 1.18);
  const rand = random(661 + sector * 4729);
  const p = worlds[sector];
  const sx = w * (w < h ? 0.586 : 0.568),
    sy = h * (w < h ? 0.254 : 0.184);
  const sunR = (sector === 2 ? 0.125 : 0.111) * r;
  const face = (color, points) => {
    c.fillStyle = color;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.fill();
  };
  const oval = (x, y, rx, ry, color, angle = 0) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, tau);
    c.fill();
  };
  const gradient = (from, to, colors) => {
    const g = c.createLinearGradient(0, from, 0, to);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  };
  const glow = (x, y, radius, clr, amount) => {
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    for (const t of [0, 0.16, 0.37, 0.7, 1]) g.addColorStop(t, alpha(clr, amount * (1 - t) ** 2));
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  };
  const lineArc = (x, y, rx, ry, angle, a, b, weight, color) => {
    c.lineWidth = weight;
    c.strokeStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, a, b);
    c.stroke();
  };
  c.fillStyle = gradient(0, line, p.sky);
  c.fillRect(0, 0, w, line + 1);
  // Tiny clusters and four-point stars. They disappear towards the horizon.
  for (let i = 0; i < (sector ? 620 : 165); i++) {
    const x = rand() * w,
      y = rand() * line * 0.83;
    const k = (0.4 + rand() ** 5 * 1.35) * Math.max(0.74, r / 900);
    const color = alpha('#fff8e2', (0.3 + rand() * 0.63) * (1 - y / line));
    oval(x, y, k, k, color);
    if (k > 1.17) {
      face(color, [
        [x - k * 4, y],
        [x, y - k * 0.51],
        [x + k * 4, y],
        [x, y + k * 0.51],
      ]);
      face(color, [
        [x, y - k * 5],
        [x - k * 0.55, y],
        [x, y + k * 5],
        [x + k * 0.55, y],
      ]);
    }
  }
  if (sector === 1) {
    for (let n = 0; n < 3; n++) {
      const t = n * 0.55;
      const light = n === 1 ? '#a486ff' : '#2bffb4';
      const fade = gradient(0, line * 0.85, [alpha(light, 0.06), alpha(light, 0.26), alpha(light, 0)]);
      const lower = [];
      for (let i = 0; i <= 70; i++) {
        const u = i / 70;
        lower.push([
          w * u,
          h * (0.18 + t * 0.07 + 0.07 * Math.sin(u * 6 + t) - u * 0.115 + 0.015 * Math.sin(u * 14)),
        ]);
      }
      face(fade, [[0, 0], [w, 0], ...lower.reverse()]);
      for (const [x, y] of lower) {
        face(alpha(light, rand() * 0.07), [
          [x, y],
          [x + w * 0.06, y - h * 0.25],
          [x + w * 0.085, y - h * 0.24],
        ]);
      }
    }
  }
  glow(sx, sy, r * 0.565, p.halo, sector === 0 ? 0.85 : 0.78);
  // A small satellite tracing an ellipse round the main sun.
  for (const k of [1, 1.055, 1.22]) {
    lineArc(
      sx,
      sy,
      sunR * 4.3 * k,
      sunR * 0.72 * k,
      -0.295,
      0,
      tau,
      k > 1.12 ? 0.8 : 1.55,
      alpha(p.ray, k === 1 ? 0.56 : 0.35)
    );
  }
  const moonX = sx - sunR * 2.35,
    moonY = sy - sunR * 0.92;
  glow(moonX, moonY, sunR * 0.7, p.ray, 0.32);
  oval(
    moonX,
    moonY,
    sunR * 0.244,
    sunR * 0.244,
    gradient(moonY - sunR * 0.24, moonY + sunR * 0.24, [alpha(p.ray, 0.94), alpha(p.halo, 0.18)])
  );
  lineArc(moonX, moonY, sunR * 0.244, sunR * 0.244, 0, -2.16, -0.25, 1.1, p.ray);
  const orbitRad = sunR * 1.39;
  for (const k of [1, 1.035, 1.26])
    lineArc(
      sx,
      sy,
      orbitRad * k,
      orbitRad * k,
      0,
      0,
      tau,
      0.0013 * r,
      alpha(p.ray, k === 1 ? 0.55 : 0.21)
    );
  for (let i = 0; i < 60; i++) {
    const t = (i * tau) / 60;
    const x = sx + Math.cos(t) * orbitRad,
      y = sy + Math.sin(t) * orbitRad;
    if (i % 5 === 0) oval(x, y, 1.95, 1.95, p.ray);
    else oval(x, y, 0.76, 0.76, alpha(p.ray, 0.77));
  }
  glow(sx, sy, sunR * 2.26, p.ray, 0.96);
  if (sector === 2) {
    for (let i = 0; i < 140; i++) {
      const t = rand() * tau;
      const rad = sunR * (1.015 + rand() ** 4 * 0.42);
      face(
        alpha(p.ray, 0.12),
        [-0.046, 0, 0.046].map((a, j) => [
          sx + Math.cos(t + a) * (j === 1 ? rad : sunR * 0.9),
          sy + Math.sin(t + a) * (j === 1 ? rad : sunR * 0.9),
        ])
      );
    }
    oval(sx, sy, sunR * 1.04, sunR * 1.04, '#fffada');
  }
  oval(sx, sy, sunR, sunR, gradient(sy - sunR, sy + sunR, p.disc));
  lineArc(sx, sy, sunR, sunR, 0, 0, tau, r * 0.002, '#fff4c0');
  if (sector !== 2) {
    for (let i = 0; i < 10; i++) {
      const y = (0.14 + 0.092 * i) * sunR;
      const dx = Math.sqrt(Math.max(0, sunR * sunR - y * y));
      c.fillStyle = alpha(p.halo, 0.2);
      c.fillRect(sx - dx, sy + y, dx * 2, i * 0.00125 * r);
    }
  }
  for (const k of [0.96, 1]) {
    lineArc(
      sx,
      sy,
      sunR * 4.3 * k,
      sunR * 0.72 * k,
      -0.295,
      0.045,
      3.11,
      k === 1 ? 2 : 6,
      alpha('#fff2c7', 0.56)
    );
  }
  for (let i = 0; i < 9; i++) {
    const x0 = (rand() * 2 - 1) * h;
    const dx = (rand() ** 2 * 0.09 + 0.009) * h;
    face(alpha(p.ray, 0.038), [
      [sx, sy],
      [sx + x0, line],
      [sx + x0 + dx, line],
    ]);
  }

  function cloud(cx, cy, size, soft) {
    // Layer each cloud bank as one shape so its internal ellipses do not outline.
    const lobes = [];
    for (let j = 0; j < 21; j++) {
      const z = j / 20;
      const radius = (0.027 + 0.113 * Math.sin(z * Math.PI)) * (0.68 + rand() * 0.54);
      const x = z * 2 - 1;
      const y = -0.064 * Math.sin(z * 8.15 + 1.83) - Math.sin(Math.PI * z) * 0.185;
      lobes.push([x, y + rand() * 0.085, radius * 1.25, radius]);
      lobes.push([x - 0.092, y + 0.046, radius * 0.57, radius * 0.42]);
    }
    c.save();
    c.translate(cx, cy);
    c.scale(size, size);
    c.globalAlpha = soft;
    for (const [i, dy] of [
      [0, -0.045],
      [1, -0.019],
      [2, 0.043],
      [3, 0.108],
    ]) {
      c.beginPath();
      for (const [x, y, a, b] of lobes) {
        const s = 1 - i * 0.054;
        c.moveTo(x + a * s, y + dy);
        c.ellipse(x, y + dy, a * s, b * s, 0, 0, tau);
      }
      c.lineTo(1, 0.27);
      c.lineTo(-1, 0.27);
      c.closePath();
      c.fillStyle = p.cloud[i];
      c.fill();
    }
    c.restore();
  }
  c.save();
  c.beginPath();
  c.rect(0, 0, w, line);
  c.clip();
  cloud(w * 0.392, line - r * 0.016, r * 0.36, 0.68);
  cloud(w * 0.748, line + r * 0.018, r * 0.34, 0.5);
  cloud(w * 0.968, line - r * 0.074, r * 0.55, 0.85);
  cloud(w * 0.1, line - r * 0.074, r * 0.62, 0.84);
  // Thin wind wisps and soft streaks.
  for (let i = 0; i < 88; i++) {
    const x = rand() * w,
      y = line - rand() ** 1.8 * line * 0.72;
    const a = (rand() ** 2 + 0.1) * r * 0.176,
      b = ((0.33 + rand() * 2.2) * r) / 810;
    if (Math.hypot(sx - x, sy - y) < sunR * 0.87) continue;
    face(alpha(p.cloud[0], 0.06 + rand() * 0.38), [
      [x - a, y],
      [x + a, y - b * 1.65],
      [x + a * 0.52, y],
      [x, y + b],
    ]);
  }
  for (let layer = 0; layer < 3; layer++) {
    const color = alpha(p.stone[1], 0.13 + layer * 0.075);
    const fill = gradient(line - r * 0.19, line, [color, alpha(p.rock, 0.3 + layer * 0.105)]);
    const outline = [[0, line]];
    let x = -50;
    while (x < w) {
      const v = (0.008 + rand() ** 2 * 0.065) * (1 + Math.abs(x / w - 0.58) * 1.1);
      const y = line - r * (v * (1.28 - layer * 0.32) + 0.021);
      const width = r * (0.025 + rand() * 0.055);
      outline.push(
        [x, y + r * 0.036],
        [x + width * 0.29, y],
        [x + width * 0.44, y + r * 0.003],
        [x + width * 0.51, y - r * 0.008],
        [x + width * 0.735, y - r * 0.009],
        [x + width * 0.803, y + r * 0.021]
      );
      if (rand() < 0.29)
        outline.push([x + width * 0.85, y - r * 0.036], [x + width * 0.97, y + r * 0.015]);
      x += width;
    }
    face(fill, [...outline, [x, line]]);
    c.fillStyle = gradient(line - 0.148 * r, line, [alpha(p.mist, 0), alpha(p.mist, 0.64)]);
    c.fillRect(0, line - 0.148 * r, w, 0.148 * r);
  }
  c.restore();

  glow(sx, sy, sunR * 2.35, p.ray, sector === 2 ? 0.18 : 0.32);

  // Shallow steps of colour compressed into the horizon. Sky reflection is
  // painted once and live glints over it move with the perspective camera.
  const sea = c.createLinearGradient(0, line, 0, h);
  [0, 0.05, 0.22, 0.61, 1].forEach((v, i) => sea.addColorStop(v, p.sea[i]));
  c.fillStyle = sea;
  c.fillRect(0, line, w, h - line);
  c.fillStyle = alpha(p.ray, 0.56);
  c.fillRect(0, line, w, 1.5);
  for (let i = 0; i < 1760; i++) {
    const t = rand() ** 1.65;
    const x = rand() * w,
      y = line + (h - line) * t;
    const size = r * (0.003 + 0.095 * rand() ** 1.4) * (0.12 + t);
    const b = ((0.12 + t * 1.98) * r) / 760;
    const color = rand() > 0.52 ? p.sea[0] : p.stone[0];
    face(alpha(color, 0.035 + rand() * 0.13), [
      [x - size, y],
      [x, y - b],
      [x + size * 0.45, y - b * 0.74],
      [x + size, y + b * 0.31],
      [x - size * 0.57, y + b],
    ]);
  }
  for (let i = 0; i < 402; i++) {
    const t = rand() ** 3;
    const x = sx + (rand() + rand() - 1) * r * (0.11 + t * 0.22);
    const y = line + (h - line) * t * 0.89;
    const size = r * (0.004 + rand() ** 3 * 0.068) * (0.44 + t);
    const b = ((0.25 + rand() * (1.88 * t + 0.74)) * r) / 820;
    face(alpha(p.ray, (0.2 + rand() * 0.75) * (1 - t * 0.87)), [
      [x - size, y],
      [x + size * 0.28, y - b],
      [x + size, y],
      [x - size * 0.45, y + b],
    ]);
  }
  // Faint texture unifies sky and sea, independent of display pixel ratio.
  c.globalAlpha = 0.069;
  c.fillStyle = '#fff6db';
  for (let i = 0; i < 6200; i++) c.fillRect(rand() * w, rand() * h, 1.2, 1.2);
  c.globalAlpha = 1;
}
