import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Blender source exports the expected self-contained glider with mirrored wings', async () => {
  const data = await readFile(new URL('../art/lark.glb', import.meta.url));
  assert.equal(data.subarray(0, 4).toString(), 'glTF');
  assert.equal(data.readUInt32LE(4), 2);
  assert.equal(data.readUInt32LE(8), data.length);
  assert.ok(data.length < 1_500_000);
  const gltf = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)));
  assert.match(gltf.asset.generator, /Blender/i);
  assert.equal(gltf.buffers.length, 1);
  assert.ok(!gltf.buffers[0].uri);
  assert.equal(gltf.scenes.length, 1);
  assert.equal(gltf.meshes.length, 11);
  const finishes = gltf.materials.map((m) => m.name);
  assert.ok(finishes.includes('Tide') && finishes.includes('Glass'));
  let triangles = 0,
    span = 0;
  for (const m of gltf.meshes)
    for (const p of m.primitives) {
      const pos = gltf.accessors[p.attributes.POSITION];
      const norm = gltf.accessors[p.attributes.NORMAL];
      assert.equal(norm.count, pos.count);
      assert.ok(Math.abs(pos.min[0] + pos.max[0]) < 0.001);
      span = Math.max(span, pos.max[0] - pos.min[0]);
      triangles += gltf.accessors[p.indices].count / 3;
    }
  assert.ok(span > 9);
  assert.equal(triangles, 5552);
});

test('The brass dial is a local GLB with a luminous finish and a circular opening', async () => {
  const data = await readFile(new URL('../art/aureole.glb', import.meta.url));
  assert.equal(data.readUInt32LE(8), data.length);
  const scene = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)));
  assert.match(scene.asset.generator, /Blender/i);
  assert.equal(scene.meshes.length, 6);
  assert.ok(scene.materials.some((m) => m.name === 'Tide'));
  assert.ok(!scene.buffers[0].uri);
  const binary = 28 + data.readUInt32LE(12);
  let nearest = Infinity,
    farthest = 0;
  let count = 0;
  for (const item of scene.meshes)
    for (const p of item.primitives) {
      count += scene.accessors[p.indices].count / 3;
      const pos = scene.accessors[p.attributes.POSITION];
      const view = scene.bufferViews[pos.bufferView];
      const start = binary + (view.byteOffset || 0) + (pos.byteOffset || 0);
      for (let i = 0; i < pos.count; i++) {
        const offset = start + i * (view.byteStride || 12);
        const r = Math.hypot(data.readFloatLE(offset), data.readFloatLE(offset + 4));
        nearest = Math.min(nearest, r);
        farthest = Math.max(farthest, r);
      }
    }
  assert.equal(count, 7392);
  assert.ok(nearest > 0.75 && nearest < 0.76);
  assert.ok(farthest > 1.11 && farthest < 1.12);
});
