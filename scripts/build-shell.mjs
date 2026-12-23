/** Generate an explicit, content-versioned public static offline allowlist. */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
async function files(dir){const output=[];for(const item of await readdir(join(root,dir),{withFileTypes:true})){const path=`${dir}/${item.name}`;if(item.isDirectory())output.push(...await files(path));else if(/\.(js|css|webp|png|jpg|woff2)$/.test(item.name))output.push(`/${path}`);}return output;}
const onlineOnly=new Set(['/assets/share.jpg']); // Only link previews fetch this.
const shell=[...new Set(['/','/index.html','/styles.css','/manifest.webmanifest',...await files('css'),...await files('js'),...await files('assets')])].filter(path=>!onlineOnly.has(path)).sort();
const hash=createHash('sha256');
for(const path of shell){if(path==='/js/precache.js')continue;hash.update(path);hash.update(await readFile(join(root,path==='/'?'index.html':path.slice(1))));}
hash.update(await readFile(join(root,'sw.js')));
const version=hash.digest('hex').slice(0,16);
await writeFile(join(root,'js/precache.js'),`/* Generated public files only. Never include API or account data. */\nself.OPTIMICSE_SHELL=${JSON.stringify(shell)};\nself.OPTIMICSE_SHELL_VERSION=${JSON.stringify(version)};\n`);
console.log(`Offline allowlist contains ${shell.length} public files (${version}).`);
