import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const folder = 'dist-crazygames';
const index = await readFile(join(folder, 'index.html'), 'utf8');
const entries = await readdir(folder, { withFileTypes: true, recursive: true });
const files = entries.filter(entry => entry.isFile());
const sizes = await Promise.all(files.map(async file => (await stat(join(file.parentPath, file.name))).size));
const total = sizes.reduce((sum, size) => sum + size, 0);
const mb = (total / 1_000_000).toFixed(2);

if (files.length > 1500 || total > 50_000_000) {
  throw new Error(`CrazyGames Basic Launch limits exceeded: ${files.length} files, ${mb} MB`);
}
if (files.some(file => file.name === 'sw.js') || /rel="manifest"/.test(index)) {
  throw new Error('The CrazyGames build includes standalone installation files.');
}
if (/(?:src|href)=["'](?:https?:|\/)/.test(index)) {
  throw new Error('The CrazyGames entry page must use local relative URLs.');
}
console.log(`CrazyGames Basic Launch: ${files.length} files, ${mb} MB uncompressed.`);
if (total > 20_000_000) console.warn('This no-SDK build exceeds the mobile homepage size target of 20 MB.');
