// sw.js に保存ファイル一覧と、内容から計算した版番号を書き込む： npm run build:sw
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), walk = d => readdirSync(root + d, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? walk(`${d}/${f.name}`) : `${d}/${f.name}`));
export function build() {
  const files = ['index.html', 'manifest.webmanifest', ...['css', 'js', 'vendor', 'fonts', 'icons'].flatMap(walk)].filter(f => !f.endsWith('.txt')).sort(), sw = readFileSync(root + 'sw.js', 'utf8');
  const hash = createHash('sha256'); for (const f of files) hash.update(f).update(readFileSync(root + f));
  const body = `/* BUILD */\nconst VERSION = '${hash.digest('hex').slice(0, 10)}';\nconst FILES = ${JSON.stringify(['./', ...files], null, 2)};\n/* /BUILD */`;
  return { old: sw, next: sw.replace(/\/\* BUILD \*\/[\s\S]*?\/\* \/BUILD \*\//, body) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const b = build(); writeFileSync(root + 'sw.js', b.next); console.log(b.old === b.next ? 'sw.js は最新です' : 'sw.js を更新しました'); }
