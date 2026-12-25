import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { build } from '../tools/build-sw.mjs';
test('sw.js が最新（変更後は npm run build:sw）', () => { const b = build(); assert.equal(b.old, b.next); });
test('マニフェストのアイコンが存在する', () => { const m = JSON.parse(readFileSync('manifest.webmanifest', 'utf8')); for (const i of m.icons) assert.ok(existsSync(i.src), i.src); assert.equal(m.orientation, 'landscape'); });
