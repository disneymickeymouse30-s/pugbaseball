import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { build } from '../tools/build-sw.mjs';
test('sw.js が最新（変更後は npm run build:sw）', () => { const b = build(); assert.equal(b.old, b.next); });
test('マニフェストのアイコンが存在する', () => { const m = JSON.parse(readFileSync('manifest.webmanifest', 'utf8')); for (const i of m.icons) assert.ok(existsSync(i.src), i.src); assert.equal(m.orientation, 'any'); });

test('index.html の先読み一覧に js がすべて入っている', async () => {
  const { readFileSync, readdirSync } = await import('node:fs'), root = new URL('../', import.meta.url);
  const walk = d => readdirSync(new URL(d + '/', root), { withFileTypes: true }).flatMap(f => (f.isDirectory() ? walk(`${d}/${f.name}`) : `${d}/${f.name}`));
  const list = [...readFileSync(new URL('index.html', root), 'utf8').matchAll(/modulepreload" href="([^"]+)"/g)].map(m => m[1]);
  if (JSON.stringify(list.sort()) !== JSON.stringify([...walk('js'), 'vendor/three.min.js'].sort())) throw new Error('modulepreload の一覧が古い');
});
