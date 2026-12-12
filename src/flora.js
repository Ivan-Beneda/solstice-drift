import * as THREE from 'three';
import { Batch } from './scenery.js';
const tau = Math.PI * 2;
const { sin, cos } = Math;
const coral = ['#230d2a', '#681439', '#ca184e', '#ff4e6a', '#ff965c', '#ffdf87'];
const iris = ['#231331', '#421d5b', '#961e8b', '#e242ad', '#ff7a66', '#ffcd88'];
const amber = ['#31203c', '#8f2032', '#f06415', '#ffb021', '#ffeb54', '#ffffbe'];
const jade = ['#113044', '#135256', '#1ca28d', '#34f0af', '#84ffc0', '#e4ffe5'];

function geometry(kind) {
  const b = new Batch();
  const colors =
    kind === 'husk' || kind === 'petal' ? iris : kind === 'sun' ? amber : kind === 'leaf' ? jade : coral;
  const [ink, shade, base, glow, lip, hot] = colors;
  const v = (a, r, z) => [cos(a) * r, sin(a) * r, z];
  const wheel = (sides, r, R, z, metal, phase = 0, gap = 0) => {
    for (let i = 0; i < sides; i++) {
      const a = (i * tau) / sides + phase,
        q = ((i + 1) * tau) / sides + phase - gap;
      const paint = metal[i % metal.length];
      b.quad(v(a, r, z), v(q, r, z), v(q, R, z), v(a, R, z), paint);
    }
  };
  const petal = (t, r0, r1, delta, z, tip = 0.12) => {
    const a = v(t, r0, z + 0.085),
      h = v(t, 0.53 * r1, z + 0.2);
    const l = v(t + delta, r1 * 0.65, z - 0.032),
      r = v(t - delta, r1 * 0.65, z - 0.032);
    const n = v(t, r1, z + tip),
      m = v(t, r1 * 0.94, z + tip + 0.04),
      tail = v(t, r1 * 0.5, z - 0.27);
    b.tri(a, l, h, shade);
    b.tri(a, r, h, base);
    b.tri(l, m, h, base);
    b.tri(r, m, h, glow);
    b.tri(n, m, l, glow);
    b.tri(n, m, r, lip);
    b.tri(l, tail, a, ink);
    b.tri(r, tail, a, shade);
    b.tri(l, n, tail, ink);
    b.tri(r, n, tail, shade);
    b.tri(v(t - 0.115, r1 * 0.53, z + 0.17), v(t + 0.115, r1 * 0.53, z + 0.17), m, lip, hot, lip);
  };
  const lens = (size, z) => {
    wheel(12, 0, size, z, [ink]);
    wheel(12, size * 0.858, size * 1.04, z + 0.013, [base, glow, lip]);
    wheel(10, 0, size * 0.64, z + 0.048, [glow]);
    wheel(10, 0, size * 0.51, z + 0.065, [hot]);
    wheel(8, 0, size * 0.3, z + 0.075, ['#fffcf4']);
  };
  if (kind === 'bud') {
    for (let i = 0; i < 4; i++) petal((i * tau) / 4 + 0.785, 0.15, i % 2 ? 1.13 : 1, 0.46, 0, 0.03);
    wheel(8, 0.32, 0.54, 0.07, [shade, glow]);
    lens(0.43, 0.285);
  } else if (kind === 'flare' || kind === 'husk' || kind === 'petal') {
    const n = kind === 'flare' ? 5 : kind === 'petal' ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const t = (i * tau) / n + Math.PI * 0.5;
      petal(t, 0.165, 1.08, 1.8 / n, 0, kind === 'flare' ? 0.25 : -0.165);
      if (kind !== 'flare') petal(t + Math.PI / n, 0.15, 0.74, 1.64 / n, -0.099, 0.14);
    }
    if (kind !== 'flare') wheel(18, 0.66, 0.72, 0.084, [lip, hot], 0, 0.041);
    wheel(12, 0.315, 0.452, 0.19, [glow, base]);
    lens(0.376, 0.26);
  } else if (kind === 'crown') {
    for (let i = 0; i < 14; i++) {
      petal((i * tau) / 14, 0.13, i % 2 ? 1 : 1.26, 0.15, -0.18, 0.13);
      petal(((i + 0.5) * tau) / 14, 0.255, 0.85, 0.155, 0.02, 0.22);
    }
    wheel(28, 0.32, 0.6, 0.24, [shade, base, ink]);
    wheel(40, 0.542, 0.645, 0.306, [lip, hot], 0, 0.036);
    wheel(32, 0.644, 0.698, 0.29, [ink, shade]);
    lens(0.49, 0.345);
  } else if (kind === 'ember') {
    for (let i = 0; i < 4; i++) petal((i * tau) / 4, 0.22, 1, 0.55, 0, 0.09);
    lens(0.64, 0.21);
  } else if (kind === 'sun' || kind === 'leaf') {
    wheel(16, 0, 0.65, 0.16, [ink]);
    wheel(16, 0.62, 0.795, 0.195, [glow, lip]);
    wheel(16, 0.79, 0.875, 0.194, [hot]);
    wheel(12, 0.93, 1.01, 0.185, [glow, lip], 0, 0.12);
    if (kind === 'sun') {
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8;
        b.tri(v(a - 0.25, 0.25, 0.23), v(a, 0.555, 0.24), v(a + 0.25, 0.25, 0.23), hot);
      }
      wheel(16, 0, 0.303, 0.25, [hot]);
    } else {
      for (let i = 0; i < 4; i++) {
        const a = (i * tau) / 4;
        b.quad(
          v(a - 0.28, 0.51, 0.23),
          v(a + 0.28, 0.51, 0.23),
          v(a + 0.81, 0.2, 0.23),
          v(a - 0.81, 0.2, 0.23),
          hot
        );
      }
      wheel(8, 0, 0.195, 0.23, [hot]);
    }
  }
  return b.seal();
}

/** Small poppy, iris and sunflower sculptures are batched by shape. The
 * per-instance flag drives a very short ice-white response when tagged. */
export class Garden {
  constructor(scene) {
    this.kinds = {};
    this.trans = new THREE.Object3D();
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      vertexShader: `
        attribute vec3 tint;
        attribute float hit;
        varying vec3 color0;
        void main() {
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position,1.);
          color0 = mix(tint, vec3(1.,.988,.88), hit);
          gl_Position = projectionMatrix*mv;
        }`,
      fragmentShader: `varying vec3 color0;
        void main(){ gl_FragColor=vec4(color0,1.); }`,
    });
    for (const kind of ['bud', 'flare', 'husk', 'petal', 'crown', 'ember', 'sun', 'leaf']) {
      const geo = geometry(kind);
      geo.setAttribute('hit', new THREE.InstancedBufferAttribute(new Float32Array(32), 1));
      const mesh = new THREE.InstancedMesh(geo, material, 32);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.kinds[kind] = mesh;
      scene.add(mesh);
    }
  }
  reset() {
    for (const m of Object.values(this.kinds)) m.count = 0;
  }
  add(k, point, size, t, blocked) {
    const obj = this.trans;
    const id = k.id ?? 0;
    const phi = t * 0.00097 + id * 5;
    obj.position.copy(point);
    obj.scale.setScalar(size);
    obj.rotation.x = sin(phi * 1.4) * 0.21 - 0.078;
    obj.rotation.y = cos(phi * 1.9) * 0.35;
    obj.rotation.z =
      k.kind === 'bud'
        ? sin(phi * 2.7) * 0.54
        : k.kind === 'crown'
          ? t * 0.00045
          : k.kind === 'leaf' || k.kind === 'sun'
            ? sin(phi * 1.5) * 0.09
            : k.kind === 'ember'
              ? phi * 5.2
              : phi * 1.18;
    const mesh = this.kinds[k.kind];
    const index = mesh.count++;
    obj.updateMatrix();
    mesh.setMatrixAt(index, obj.matrix);
    mesh.geometry.attributes.hit.setX(index, k.flash ? k.flash * 0.122 : blocked ? 0.2 : 0);
  }
  commit() {
    for (const mesh of Object.values(this.kinds)) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.geometry.attributes.hit.needsUpdate = true;
      }
    }
  }
}
