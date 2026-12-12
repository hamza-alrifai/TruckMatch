import { _electron as electron } from 'playwright'
import { mkdtemp, rm, readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import * as XLSX from 'xlsx'
const dir = await mkdtemp(join(tmpdir(), 'truckmatch-test-'))
await mkdir('tests/output', { recursive: true })
let app, page
const errors = []
const run = async () => {
  app = await electron.launch({
    ...(process.env.TRUCKMATCH_BINARY
      ? { executablePath: process.env.TRUCKMATCH_BINARY, args: ['--user-data-dir=' + dir] }
      : { args: ['.'] }),
    env: { ...process.env, TRUCKMATCH_TEST_DIR: dir },
  })
  page = await app.firstWindow()
  page.setDefaultTimeout(5500)
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (v) => {
    if (v.type() === 'error') errors.push(v.text())
  })
}
function workbook(name, rows, front = false) {
  const book = XLSX.utils.book_new()
  if (front) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Summary'], ['All', '5']]), 'Cover')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Data')
  return {
    name,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(
      XLSX.write(book, { type: 'array', bookType: name.endsWith('.xls') ? 'xls' : 'xlsx' }),
    ),
  }
}
const click = async (name) =>
  page
    .getByRole('button', { name, exact: typeof name === 'string' })
    .first()
    .click()
const see = async (t) => page.getByText(t, { exact: true }).first().waitFor({ state: 'visible' })
const shot = async (name) => page.screenshot({ path: 'tests/output/' + name + '.png', scale: 'css' })
const selectFiles = async (i, files) => page.locator('input[type=file]').nth(i).setInputFiles(files)
try {
  await run()
  await see('No reports yet')
  await click('How to use')
  await click('Got it')
  await click('New match')
  const master = workbook(
    'Port deliveries.xlsx',
    [
      ['Port - dispatch'],
      [],
      ['Truck no.', 'Net weight (kg)', 'Cargo'],
      ['00199', 32000, 'Gabbro 20 mm'],
      ['123-45', 23000, 'Gabbro 10 mm'],
      ['777', 22000, 'Sand'],
      ['00777', 21000, 'Sand'],
      ['Total', 98000],
    ],
    true,
  )
  await selectFiles(0, master)
  await see('Use these columns')
  await shot('mapping')
  await click('Use these columns')
  const a = workbook('North.xls', [
    ['Vehicle No', 'Qty MT', 'Customer'],
    ['199', 32, 'Trading Co'],
    ['777', null, 'Trading Co'],
  ])
  const b = {
    name: 'South.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Other,Odd column,Qty (t)\n1,12345,23\n2,777,22\n'),
  }
  await selectFiles(0, [a, b])
  await see('South.csv')
  await page.getByRole('button', { name: 'Check columns' }).last().click()
  await page.getByLabel('Truck number *').selectOption('1')
  await click('Use these columns')
  await click('Match deliveries')
  await see('3 matched out of 4 master rows')
  await see('Trading Co')
  await click(/Review 2/)
  await page.locator('.tripRow:not(.labels)').first().click()
  await see('Confirm match')
  await shot('review')
  await click('Confirm match')
  await see('4 matched out of 4 master rows')
  await see('No rows left to review')
  await click('Rename report')
  await page.getByLabel('Report name').fill('Port test')
  await click('Save')
  await see('Port test')
  const exportPath = join(dir, 'out.xlsx')
  await app.evaluate(({ dialog }, out) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: out })
  }, exportPath)
  await click('Save Excel report')
  await see('Excel report saved')
  const exportFile = XLSX.read(await readFile(exportPath), { type: 'buffer' })
  assert.equal(exportFile.Sheets.Summary.B6.v, 98)
  assert.equal(exportFile.Sheets.Summary.B5.v, 0)
  await click('Dashboard')
  await see('Port test')
  await see('20 mm · 60%')
  await see('10 mm · 40%')
  await see('58.18%')
  await see('41.82%')
  await shot('saved')
  await click('Edit target')
  await page.getByLabel('10 mm (%)').fill('52')
  assert.equal(await page.getByLabel('20 mm (%)').inputValue(), '48')
  await click('Reset to 60 / 40')
  assert.equal(await page.getByLabel('10 mm (%)').inputValue(), '40')
  await page.getByLabel('20 mm (%)').fill('65.5')
  assert.equal(await page.getByLabel('10 mm (%)').inputValue(), '34.5')
  await click('Save target')
  await see('20 mm · 65.5%')
  await click('Customers')
  await see('Trading Co')
  await click(/Trading Co/)
  await click(/Port test/)
  await see('4 matched out of 4 master rows')
  await app.close()
  await run()
  await see('Dashboard')
  await see('20 mm · 65.5%')
  await see('10 mm · 34.5%')
  await click(/Port test/)
  await click('Material mix by customer')
  await see('20 mm · 65.5%')
  await click('Close')
  await app.evaluate(({ dialog }, out) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: out })
  }, exportPath)
  await click('Save Excel report')
  await see('Excel report saved')
  const revised = XLSX.read(await readFile(exportPath), { type: 'buffer' })
  assert.equal(revised.Sheets['Customer mix'].F2.v, 0.655)
  assert.equal(revised.Sheets['Customer mix'].G2.v, 0.345)
  await see('4 matched out of 4 master rows')
  await page.locator('.tripRow:not(.labels)').first().click()
  await click('Remove match')
  await see('3 matched out of 4 master rows')
  await click('Edit files')
  await click('Match deliveries')
  await see('3 matched out of 4 master rows')
  await click('Saved reports')
  await click('Delete report Port test')
  await click('Delete report')
  await see('No reports yet')
  await click('Dashboard')
  await click('Try a sample')
  await click('Match deliveries')
  await see('11 matched out of 12 master rows')
  await click('Dashboard')
  await see('No reports yet')
  assert.deepEqual(errors, [])
  console.log(
    'PASS: desktop import, manual column choice, matching, review, editing, native export, history after restart, deletion, sample isolation.',
  )
} catch (e) {
  console.error(errors)
  if (page && !page.isClosed()) {
    console.error(await page.locator('body').innerText())
    await shot('error')
  }
  throw e
} finally {
  if (app) await app.close()
  await rm(dir, { recursive: true, force: true })
}
