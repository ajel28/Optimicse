import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

async function walk(dir) {
  const out = [];
  for (const item of await readdir(dir, { withFileTypes:true })) {
    const path = join(dir,item.name);
    if (item.isDirectory() && !['node_modules','.git','www','private'].includes(item.name)) out.push(...await walk(path));
    else if (item.isFile() && /\.(?:m?js)$/.test(item.name)) out.push(path);
  }
  return out;
}
let failed = false;
const files = await walk('.');
for (const file of files) {
  const result = spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
  if (result.status) { failed=true; process.stderr.write(result.stderr); }
}
const entry = await readFile('index.html','utf8');
for (const match of entry.matchAll(/(?:src|href)="([^"#:]+)"/g)) {
  if (/^(https?:|data:)/.test(match[1])) continue;
  try { await readFile(match[1]); } catch { failed=true; console.error(`Missing entry asset: ${match[1]}`); }
}
if (failed) process.exitCode=1;
else console.log(`Syntax checked ${files.length} first-party JavaScript files and local entry assets.`);
