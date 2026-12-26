// Setzt die Versionsnummer an allen drei Stellen: node version.mjs 1.7
import { readFile, writeFile } from 'node:fs/promises';
const neu = process.argv[2];
if (!/^\d+\.\d+(\.\d+)?$/.test(neu || '')) throw Error('Aufruf: node version.mjs 1.7');
for (const [datei, muster, ersatz] of [
  ['js/daten.js', /const VERSION = '[^']*'/, `const VERSION = '${neu}'`],
  ['sw.js', /const VERSION = '[^']*'/, `const VERSION = '${neu}'`],
  ['version.json', /"version": "[^"]*"/, `"version": "${neu}"`],
]) {
  const alt = await readFile(datei, 'utf8');
  if (!muster.test(alt)) throw Error('Versionsnummer fehlt in ' + datei);
  await writeFile(datei, alt.replace(muster, ersatz));
}
console.log('Version ' + neu);
