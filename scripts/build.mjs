import { build } from 'esbuild';
import { mkdir, readFile, copyFile, readdir, stat } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
const built = await build({
  entryPoints: ['src/app.js'],
  outfile: 'dist/app.js',
  bundle: true,
  format: 'esm',
  target: ['es2022'],
  minify: true,
  legalComments: 'inline',
  loader: { '.woff2': 'file' },
  assetNames: '[name]',
  metafile: true,
});
const files = [
  ['index.html', 'index.html'],
  ['art/lark.glb', 'lark.glb'],
  ['art/aureole.glb', 'aureole.glb'],
  ['node_modules/three/LICENSE', 'three-license.txt'],
  ['node_modules/@fontsource-variable/saira/LICENSE', 'saira-ofl.txt'],
];
for (const [source, dest] of files) {
  await copyFile(source, 'dist/' + dest);
  if (!(await readFile(source)).equals(await readFile('dist/' + dest))) throw Error(dest);
}
const expected = new Set([
  ...Object.keys(built.metafile.outputs).map((s) => s.split('/').pop()),
  ...files.map((f) => f[1]),
]);
for (const f of await readdir('dist')) {
  const meta = await stat('dist/' + f);
  if (!expected.has(f) || !meta.isFile() || !meta.size || meta.size > 3_000_000)
    throw Error('Check distribution file ' + f);
  console.log(f, meta.size);
}
