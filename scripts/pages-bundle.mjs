import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

// No deployment or network operation; explicit new destination only.
const assets = ['index.html', 'styles.css', 'src/app.mjs', 'src/core.mjs', 'src/github.mjs'];
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--output') throw new Error('Usage: node scripts/pages-bundle.mjs --output NEW_DIRECTORY');
const source = fileURLToPath(new URL('../', import.meta.url));
const target = resolve(args[1]);
const files = await Promise.all(assets.map(async path => [path, await readFile(resolve(source,path))]));
await mkdir(target); // refuse an existing destination; no overwrite
await mkdir(resolve(target,'src'));
for (const [path, data] of files) {
  await writeFile(resolve(target,path), data, {flag:'wx'});
  console.log(createHash('sha256').update(data).digest('hex') + '  ' + path);
}
