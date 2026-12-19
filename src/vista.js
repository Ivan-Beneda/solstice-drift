import * as THREE from 'three';
import { paint, worlds, horizon, random } from './horizon.js';
import { Landscape, rgb } from './scenery.js';
import { makeLark, makeDial, makeEcho } from './glider.js';
import { Garden } from './flora.js';
import { LightShow } from './lights.js';
import { ROLL, SECTORS } from './flight.ts';

const { min, max, PI, cos, sin } = Math;
const fov = 56;
const tan = Math.tan((fov * PI) / 360);
const pitch = -Math.atan((1 - 2 * horizon) * tan);
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const floret = {
  bud: 0.84,
  flare: 1,
  husk: 1.04,
  petal: 1.05,
  crown: 1.74,
  ember: 0.435,
  leaf: 0.72,
  sun: 0.72,
};

// MSAA is particularly expensive in CPU-backed WebGL. Use this optional,
// local capability check only to choose the initial rendering budget. Nothing
// about the device goes into storage, recorded inputs or verification requests.
function needsLightRenderer() {
  const c = document.createElement('canvas');
  c.width = c.height = 2;
  const gl = c.getContext('webgl2');
  if (!gl) return false;
  const api = gl.getExtension('WEBGL_debug_renderer_info');
  const software =
    !!api &&
    /swiftshader|llvmpipe|softpipe|software|basic render driver/i.test(
      gl.getParameter(api.UNMASKED_RENDERER_WEBGL)
    );
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return software;
}

function seaGlints(scene) {
  const rand = random(92474);
  const position = [];
  for (let i = 0; i < 590; i++) {
    const x = (rand() - 0.5) * 122,
      y = rand() * 123,
      n = rand();
    for (let k = 0; k < 6; k++) position.push(x, y, n);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, sun: { value: new THREE.Vector3() }, shift: { value: 0 } },
    vertexShader: `
      uniform float time,shift;
      varying float strength;
      void main(){
        float z = mod(position.y+shift,123.)-128.;
        float n = position.z;
        int j = gl_VertexID%6;
        float a = j==0||j==3?-1.:(j==2||j==4?1.:0.);
        float b = j==1?-1.:(j==5?1.:0.);
        float glare = .55+.45*sin(n*123.+time*.0028);
        vec3 world = vec3(position.x+a*(1.+n*3.1),.064,z+b*(.065+.28*n));
        strength = (.045+.42*glare*glare*glare)*(1.-smoothstep(34.,128.,-z));
        gl_Position = projectionMatrix*modelViewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `uniform vec3 sun; varying float strength;
      void main(){ gl_FragColor=vec4(sun,strength); }`,
  });
  const glints = new THREE.Mesh(geo, mat);
  glints.frustumCulled = false;
  scene.add(glints);
  return mat.uniforms;
}

export class Vista {
  static async mount(canvas, fx) {
    const [lark, dial] = await Promise.all([makeLark(), makeDial()]);
    return new Vista(canvas, fx, lark, dial);
  }
  constructor(canvas, fx, lark, dial) {
    this.canvas = canvas;
    this.lightweight = needsLightRenderer();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.lightweight, alpha: false });
    this.scene = new THREE.Scene();
    this.lark = lark;
    this.dial = dial;
    this.echo = makeEcho(lark.geometry);
    this.rival = null;
    this.scene.add(lark, dial, this.echo);
    this.sky = document.createElement('canvas');
    this.skyTex = new THREE.CanvasTexture(this.sky);
    this.skyTex.colorSpace = THREE.SRGBColorSpace;
    this.skyTex.minFilter = THREE.LinearFilter;
    this.skyTex.generateMipmaps = false;
    this.scene.background = this.skyTex;
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.26, 256);
    this.shore = new Landscape(this.scene, this.skyTex, this.lightweight);
    this.glints = seaGlints(this.scene);
    this.garden = new Garden(this.scene);
    this.lights = new LightShow(fx);
    this.v = new THREE.Vector3();
    this.sector = -1;
    this.width = 0;
    this.height = 0;
    this.settings = { quality: 'auto', steady: false };
    this.cover = 1;
    this.clock = 0;
    this.travel = 0;
    this.autoScale = this.lightweight ? 0.68 : 1;
    this.timing = [];
  }
  select(n) {
    if (this.sector === n) return;
    this.sector = n;
    this.travel = 0;
    const p = worlds[n];
    const shades = this.lark.material.uniforms;
    shades.key.value.fromArray(rgb(p.ray));
    shades.sky.value.fromArray(rgb(p.sky[2]));
    this.shore.sector(n);
    this.glints.sun.value.fromArray(rgb(p.ray));
    this.repaint();
  }
  repaint() {
    if (!this.width || this.sector < 0) return;
    paint(this.sky, this.sector, this.width, this.height);
    this.skyTex.dispose();
    this.skyTex.needsUpdate = true;
  }
  size(width, height) {
    width = Math.max(1, Math.round(width));
    height = Math.max(1, Math.round(height));
    const changed = width !== this.width || height !== this.height;
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.pixelSize();
    if (changed) this.repaint();
  }
  pixelSize() {
    const { width: w, height: h } = this;
    const quality = this.settings.quality;
    const base =
      quality === 'sharp'
        ? 1.35
        : quality === 'eco'
          ? this.lightweight
            ? 0.46
            : 0.73
          : this.autoScale;
    const ratio = min(
      devicePixelRatio * base,
      base * 1.35,
      Math.sqrt(2350000 / (w * h)) * base,
      1.9
    );
    const width = Math.max(1, Math.round(w * ratio)),
      height = Math.max(1, Math.round(h * ratio));
    if (this.canvas.width !== width || this.canvas.height !== height)
      this.renderer.setSize(width, height, false);
    this.lights.size(w, h, this.lightweight ? max(0.6, ratio) : min(max(1, ratio), 1.5));
    this.shore.material.uniforms.viewport.value.set(this.canvas.width, this.canvas.height);
  }
  benchmark(ms) {
    if (this.settings.quality !== 'auto' || ms < 3 || ms > 550) return;
    this.timing.push(ms);
    if (this.timing.length < 30) return;
    const time = this.timing.sort((a, b) => a - b)[16];
    this.timing.length = 0;
    const scale = this.autoScale;
    this.autoScale =
      time > 34 ? max(0.46, scale * 0.78) : time < 17.5 ? min(1, scale + 0.065) : scale;
    if (scale !== this.autoScale) this.pixelSize();
  }
  // Coordinates use a fixed logical flight envelope on every aspect ratio.
  // Place its sections at increasing eye-space depths so the same control stream
  // is playable both on a narrow phone and a wide desktop monitor.
  project(o) {
    const k = o.d * 0.001;
    const w = this.width,
      h = this.height;
    const depth = 11 + 12 * k + 33 * k * k;
    const base = !this.touch ? 0.704 : h < 455 ? 0.6 : 0.633;
    const extent = !this.touch ? 0.166 : h < 455 ? 0.11 : 0.137;
    return {
      x: w * (0.5 + o.x * 0.000357 * (1 - 0.63 * k)),
      y: h * (base - o.y * 0.001 * extent * (1 - 0.43 * k) - (base - 0.398) * k),
      depth,
      r: min(w * 0.091, h * 0.119) * (0.95 - 0.63 * k) * (floret[o.kind] ?? 1),
    };
  }
  rivalProjection(o) {
    // Draw the other lane a short distance ahead. Preserve the exact tick
    // and recorded control positions even on identical opening lines.
    return this.project({ x: o.x, y: o.y, d: 287 });
  }
  locate(out, x, y, z) {
    const s = (2 * tan * z) / this.height;
    out.set((x - 0.5 * this.width) * s, (0.5 * this.height - y) * s, -z);
    return out.applyQuaternion(this.camera.quaternion).add(this.camera.position);
  }
  local(x, y, z) {
    this.v.set(x, y, z).applyMatrix4(this.lark.matrixWorld).project(this.camera);
    return { x: (0.5 + 0.5 * this.v.x) * this.width, y: (0.5 - 0.5 * this.v.y) * this.height };
  }
  reset() {
    this.rival = null;
    this.echo.visible = false;
    this.lights.reset();
    this.timing.length = 0;
  }
  effect(event, tick) {
    this.lights.effect(event, tick);
  }
  dialAt(s, t, menu) {
    const obj = this.dial;
    const remaining = SECTORS[s.sector].ticks - s.tick;
    const boss = s.core !== null;
    obj.visible = !menu && (boss || (s.sector !== 2 && remaining < 210 && remaining > 4));
    if (!obj.visible) return;
    const uniforms = obj.material.uniforms;
    const ready = s.clears >= SECTORS[s.sector].quota;
    const phase = this.settings.steady ? 0 : t * 0.001;
    uniforms.shore.value = boss ? 0 : 1;
    uniforms.phase.value = phase * 2;
    uniforms.blocked.value = (boss ? s.petals : !ready) ? 1 : 0;
    if (boss) {
      const o = this.project(s.core);
      const depth = o.depth + 2.35;
      this.locate(obj.position, o.x, o.y, depth);
      const radius = (o.r * depth * 2 * tan) / this.height;
      obj.scale.setScalar(radius * 1.5);
      obj.rotation.set(sin(phase * 1.18) * 0.3 - 0.079, cos(phase * 1.51) * 0.31, phase * -0.47);
      uniforms.fade.value = min(1, s.core.age / 45) * 0.94;
    } else {
      obj.position.set(this.camera.position.x * 0.48, 13.4, -remaining * 0.62);
      obj.scale.setScalar(17.6);
      obj.rotation.set(0.022, 0.035, phase * 0.258);
      uniforms.fade.value = min(1, (210 - remaining) / 58);
    }
  }
  frame(state, menu, ms) {
    const { width: w, height: h, settings, lark, camera } = this;
    if (!w || !h || this.sector < 0) return;
    const steady = settings.steady;
    const s = state;
    this.cover = steady
      ? menu
        ? 1
        : 0
      : min(1, max(0, this.cover + ((menu ? 1 : -1) * ms) / 680));
    const cover = ease(this.cover);
    const dt = menu && steady ? 0 : ms;
    this.clock += dt;
    const t = this.clock;
    const px = menu ? 0 : s.x * 0.001,
      py = menu ? 0 : s.y * 0.001;
    const roll = menu || !s.roll ? 0 : 1 - s.roll / ROLL;
    const drift = steady ? 0 : menu ? 0.08 : 1;
    const cameraKick = !menu && s.invincible > 68 && !steady ? (s.invincible - 68) / 18 : 0;
    camera.rotation.set(
      pitch + drift * sin(t * 0.0016) * 0.005,
      0,
      (s.vx || 0) * -0.002 * drift + 0.014 * cameraKick * sin(t * 0.075),
      'YXZ'
    );
    camera.position.set(
      px * 4.6 + drift * 0.36 * sin(t * 0.0017) + cameraKick * sin(t * 0.091) * 0.24,
      13 + py * 1.2 + drift * 0.27 * cos(t * 0.00134),
      0
    );
    camera.updateMatrixWorld(true);
    if (menu) this.travel = steady ? 0 : 3.3 + 3.2 * sin(t * 0.00026);
    else this.travel += dt * (0.029 + (s.roll ? 0.021 : 0)) * (steady ? 0.7 : 1);
    this.shore.move(this.travel);
    this.glints.time.value = t;
    this.glints.shift.value = this.travel;

    const { x, y, depth } = this.project({ x: s.x, y: s.y, d: 0 });
    const portrait = w < h;
    const compact = portrait && h < 536;
    const craftWidth = mix(
      min(w * (portrait ? 0.27 : 0.221), h * 0.375),
      min(w * (portrait ? 0.806 : 0.452), h * (compact ? 0.45 : portrait ? 0.503 : 0.815)),
      cover
    );
    const heroX = w * (portrait ? 0.483 : 0.674);
    const heroY = h * (compact ? 0.411 : portrait ? 0.449 : 0.535);
    const bob = steady ? 0 : sin(t * 0.00192) * min(h, w) * 0.01;
    this.locate(lark.position, mix(x, heroX, cover), mix(y, heroY, cover) + bob, depth);
    const uniform = (craftWidth * depth * 2 * tan) / (h * 9.066);
    lark.scale.setScalar(uniform);
    lark.rotation.order = 'YXZ';
    lark.rotation.set(
      mix(0.167 + s.vy * 0.005, 0.494, cover),
      mix(-s.vx * 0.008, portrait ? 0.32 : 0.383, cover),
      mix(
        -s.vx * 0.025 - (steady ? 0 : ease(roll) * s.side * 2 * PI),
        portrait ? 0.175 : 0.247,
        cover
      ) + (steady ? 0 : sin(t * 0.0012) * 0.042),
      'YXZ'
    );
    const uniforms = lark.material.uniforms;
    uniforms.surge.value = !menu && s.surge ? 1 : 0;
    uniforms.flash.value =
      !menu && s.roll ? 0.31 : !menu && s.invincible ? 0.12 + 0.11 * sin(t * 0.022) : 0;
    lark.updateMatrixWorld(true);
    this.echo.visible = false;
    if (!menu && this.rival && cover < 0.4 && s.tick > 0 && s.tick <= this.rival.result.tick) {
      const o = this.rival.at(s.tick);
      const pos = this.rivalProjection(o);
      const separation = Math.hypot(pos.x - x, pos.y - y);
      const alpha = min(0.91, separation / (craftWidth * 0.29)) * (1 - cover / 0.4);
      // Fade the projection on crossing trajectories to keep the pilot readable.
      const ghost = this.echo,
        eyeDepth = pos.depth;
      this.locate(ghost.position, pos.x, pos.y, eyeDepth);
      ghost.scale.setScalar((uniform * 0.63 * eyeDepth) / depth);
      const twist = steady || !o.roll ? 0 : ease(1 - o.roll / ROLL) * o.side * 2 * PI;
      ghost.rotation.set(0.167 + o.vy * 0.005, -o.vx * 0.008, -o.vx * 0.025 - twist, 'YXZ');
      ghost.visible = alpha > 0.08;
      ghost.material.uniforms.phase.value = steady ? 0 : s.tick / 60;
      ghost.material.uniforms.opacity.value = alpha;
    }

    this.garden.reset();
    if (!menu) {
      for (const row of [s.kites, s.currents])
        for (const o of row) {
          if (o.kind === 'gap') continue;
          const pos = this.project(o);
          const appear =
            o.kind === 'crown' || o.kind === 'petal' ? min(1, o.age / 25) : min(1, o.age / 12);
          this.garden.add(
            o,
            this.locate(this.v, pos.x, pos.y, pos.depth),
            ((pos.r * pos.depth * 2 * tan) / h) * appear,
            t,
            o.kind === 'crown' && s.petals
          );
        }
    }
    this.garden.commit();
    this.dialAt(s, t, menu);
    this.renderer.render(this.scene, camera);
    this.lights.draw(this, s, menu, t, craftWidth, roll);
  }
}
