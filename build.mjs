import { build } from 'esbuild'
import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import path from 'node:path'
await mkdir('app', { recursive: true })
for (const f of [
  'desktop/main.cjs',
  'desktop/preload.cjs',
  'desktop/index.html',
  'assets/port.svg',
  'assets/logo.svg',
])
  await copyFile(f, path.join('app', path.basename(f)))
const logo = (await readFile('assets/logo.svg', 'utf8')).replace(
  '<svg ',
  '<svg x="12" y="21.5" width="76" height="57" ',
)
const icon =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 100 100"><rect x="2" y="2" width="96" height="96" rx="22" fill="#103f36"/>' +
  logo +
  '</svg>'
await sharp(Buffer.from(icon)).png().toFile('app/icon.png')
const libs = [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'xlsx',
  '@fontsource-variable/inter',
]
const notices = await Promise.all(
  libs.map(async (name) => name + '\n' + (await readFile('node_modules/' + name + '/LICENSE', 'utf8'))),
)
await writeFile('app/Notices.txt', notices.join('\n\n'))
await build({
  entryPoints: ['src/app.tsx', 'src/worker.ts'],
  outdir: 'app',
  bundle: true,
  target: 'chrome125',
  minify: true,
  loader: { '.woff2': 'file' },
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'eof',
})
