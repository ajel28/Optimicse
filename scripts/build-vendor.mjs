/** Copy only the official SDK runtime and license; no source maps or secrets. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('..',import.meta.url));
const source=path.join(root,'node_modules/@auth0/auth0-spa-js');
const destination=path.join(root,'assets/vendor');
await mkdir(destination,{recursive:true});
const runtime=(await readFile(path.join(source,'dist/auth0-spa-js.production.esm.js'),'utf8')).replace(/^[ \t]*\/\/# sourceMappingURL=.*$/gm,'');
await writeFile(path.join(destination,'auth0-spa-js.js'),runtime);
await writeFile(path.join(destination,'auth0-LICENSE.txt'),await readFile(path.join(source,'LICENSE')));
const metadata=JSON.parse(await readFile(path.join(source,'package.json'),'utf8'));
console.log(`Bundled official Auth0 SPA SDK ${metadata.version} without source maps.`);
