import { _electron as electron } from 'playwright'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
const dir = await mkdtemp(path.join(os.tmpdir(), 'truck-test-'))
const app = await electron.launch({ args: ['.'], env: { ...process.env, TRUCKMATCH_TEST_DIR: dir } })
try {
  const page = await app.firstWindow()
  page.on('pageerror', console.error)
  page.on('console', (v) => console.log(v.text().slice(0, 300)))
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click({ timeout: 5000 })
  const shot = async (name, w = 1270, h = 850) => {
    await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setSize(w, h), [w, h])
    await page.waitForTimeout(300)
    await page.screenshot({ scale: 'css', path: 'tests/output/' + name + '.png' })
  }
  await shot('dashboard')
  await shot('narrow', 920, 670)
  await click('Try a sample')
  await shot('sample')
  await click('Match deliveries')
  await shot('result')
  await click('New match')
  await shot('upload')
} finally {
  await app.close()
  await rm(dir, { recursive: true, force: true })
}
