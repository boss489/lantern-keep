// Run after Vite so public files, hashed chunks and the final HTML all participate.
import { createHash } from 'node:crypto'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { initWasm, Resvg } from '@resvg/resvg-wasm'

await initWasm(await readFile(new URL(import.meta.resolve('@resvg/resvg-wasm/index_bg.wasm'))))
const logo = await readFile('lantern.svg', 'utf8')
for (const size of [180, 192, 512, 'maskable']) {
  const padded = logo.replace('0 0 48 48', size === 'maskable' ? '-10 -10 68 68' : '-4 -4 56 56')
  const svg = new Resvg(padded, {
    background: '#0c192c', fitTo: { mode: 'width', value: Number(size) || 512 },
  })
  await writeFile('dist/lantern-' + size + '.png', svg.render().asPng())
}

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const hashes = {}
for (const entry of await readdir('dist', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || entry.name === 'sw.js') continue
  const path = entry.parentPath + '/' + entry.name
  hashes[path.slice('dist/'.length)] = sha(await readFile(path))
}
const files = JSON.stringify(hashes, Object.keys(hashes).sort(), 2)
const worker = await readFile('scripts/worker.js', 'utf8')
const version = sha(files + worker)
await writeFile('dist/sw.js', 'const version = "' + version + '"\nconst hashes = ' + files + '\n' + worker)
console.log('Offline', version, Object.keys(hashes).length, 'files')
