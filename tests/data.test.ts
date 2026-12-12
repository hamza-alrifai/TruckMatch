import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as XLSX from 'xlsx'
import {
  detect,
  refreshUnits,
  analyze,
  registerTitle,
  breakdown,
  plateKey,
  quantity,
  type Session,
  type Source,
  summarize,
  reconcile,
  trips,
} from '../src/data'
import { grade, combineMix, totalMix, share } from '../src/mix'
import { samples } from '../src/sample'
import { exportBook, readBook } from '../src/excel'

function source(rows: string[][], name = '') {
  const sheets = [{ name: 'Loads', rows: rows.map((cells, i) => ({ cells, n: i + 1 })) }]
  return {
    id: crypto.randomUUID(),
    sheets,
    columns: detect(sheets),
    name: 'trucks.xlsx',
    customer: name,
    fingerprint: 'test',
  } as Source
}
test('normalizes number formats and preserves letters', () => {
  for (const value of ['Qatar 00-12345', ' 12 345 ', 'truck no. 12345', '12345.0', '12,345'])
    assert.equal(plateKey(value), '12345')
  for (const value of ['', 'N/A', '0', 'unassigned', '123/456']) assert.equal(plateKey(value), '')
  assert.notEqual(plateKey('X 135'), plateKey('135'))
})
test('reads units and numbers, rejects malformed quantities', () => {
  for (const [raw, n] of [
    ['26.55 MT', 26.55],
    ['32,000 kg', 32000],
    ['31.25 ton', 31.25],
    ['1.025,30', 1025.3],
    ['N/A', null],
    ['', null],
    ['3,5', 3.5],
  ] as const)
    assert.equal(quantity(raw), n)
})
test('covers common truck headings, titles, notes and totals', () => {
  for (const title of [
    'Vehicle Number',
    'Truck No.',
    'Vehicle Reg No',
    'Lorry No',
    'Plate #',
    'TRUCK_NO',
    'Tipper No',
    'Veh. No.',
    'Truck Plate Number',
  ]) {
    const s = source([
      ['Big title'],
      ['Note', 'Heading'],
      ['ID', title, 'Gross Weight', 'Net Wt. KG'],
      ['1', '00123', '5670', '3250'],
      ['', title],
      ['Grand Total', '', '', '3250'],
    ])
    assert.equal(s.columns.header, 3, title)
    assert.equal(s.columns.truck, 1, title)
    assert.equal(s.columns.amount, 3)
    assert.equal(trips(s).length, 1)
    assert.equal(trips(s)[0].amount, 3.25)
  }
})
test('dates, units and identical truck numbers across companies', () => {
  const a = source([
    ['Plate', 'Date', 'Net Wt. (kg)'],
    ['110', '2026-09-01', '31000'],
    ['110', '2026-09-02', '31000'],
    ['112', '2026-09-03', '32500'],
  ])
  const b = source(
    [
      ['TRUCK #', 'Delivery Date', 'QTY (MT)'],
      ['110', '2/9/26', '31'],
      ['112', '03-Sep-2026', '32.5'],
    ],
    'B',
  )
  const c = source(
    [
      ['Vehicle', 'Date', 'Net weight (t)'],
      ['110', '1/9/2026', '31'],
    ],
    'C',
  )
  const matched = reconcile(trips(a), [...trips(b), ...trips(c)])
  assert.deepEqual(
    matched.map((m) => m.receipt?.customer),
    ['C', 'B', 'B'],
  )
})
test('conflicts stay visible and blank plates do not match', () => {
  const header = ['Truck', 'Ticket No', 'Qty (MT)', 'Date']
  const a = source([
    header,
    ['10', 'T1', '44'],
    ['11', '', '23'],
    ['12', '', '', '2/8/2026'],
    ['', 'T3', '27'],
  ])
  const b = source([
    header,
    ['10', 'T2', '44'],
    ['11', '', '22'],
    ['12', '', '', '3/8/2026'],
    ['', 'T3', '27'],
  ])
  const lines = reconcile(trips(a), trips(b))
  assert.equal(lines.length, 8)
  assert.equal(lines.filter((l) => l.reason === 'conflict').length, 6)
  assert.equal(lines.filter((l) => l.reason === 'invalid').length, 2)
})
test('same plate twice cannot be used twice, even with manual decisions', () => {
  const [a, b] = [source([['Truck No'], ['3232'], ['3232']]), source([['Plate'], ['3232']], 'A')].map(trips)
  assert.equal(reconcile(a, b).length, 3)
  const lines = reconcile(a, b, { [a[0].id]: b[0].id, [a[1].id]: b[0].id })
  assert.equal(lines.length, 2)
  assert.equal(lines.filter((p) => p.master && p.receipt).length, 1)
  assert.equal(reconcile([a[1]], b, { [a[1].id]: null }).length, 2)
})
test('repeated tickets shared by customers are not guessed', () => {
  const m = source([
    ['Truck', 'Ticket'],
    ['2233', 'T02'],
  ])
  const r = source(
    [
      ['Vehicle', 'Ticket'],
      ['2233', 'T02'],
    ],
    'X',
  )
  const t = source(
    [
      ['Vehicle', 'Ticket'],
      ['2233', 'T02'],
    ],
    'Y',
  )
  assert.equal(reconcile(trips(m), [...trips(r), ...trips(t)]).length, 3)
})
test('real XLSX / XLS imports retain sheet, line, date and zero padding', () => {
  for (const ext of ['xlsx', 'xls'] as const) {
    const b = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(b, XLSX.utils.aoa_to_sheet([['Totals', '21']]), 'Front page')
    const s = XLSX.utils.aoa_to_sheet([
      ['Company'],
      [],
      ['Truck #', 'Out Date', 'Net (kg)'],
      [254, 46023, 32850],
    ])
    s.A4.z = '00000'
    s.B4.z = 'dd/mm/yyyy'
    XLSX.utils.book_append_sheet(b, s, 'Trips')
    const sheets = readBook(XLSX.write(b, { bookType: ext, type: 'array' }), 'data.' + ext)
    const columns = detect(sheets)
    assert.equal(columns.sheet, 1)
    assert.equal(columns.header, 3)
    assert.equal(sheets[1].rows[2].cells[0], '00254')
    assert.equal(sheets[1].rows[2].cells[1], '2026-01-01')
  }
})
test('UTF-8 CSV with semicolons, no BOM', () => {
  const text = 'Trk no;Date;Qty\r\n00987;02/03/2026;28.5\r\n'
  const sheets = readBook(new TextEncoder().encode(text).buffer, 'loads.csv')
  assert.equal(detect(sheets).truck, 0)
  assert.deepEqual(sheets[0].rows[1].cells, ['00987', '02/03/2026', '28.5'])
})
test('sample report reconciles and all exported sheets reopen', () => {
  const [master, ...customers] = samples()
  customers[0].sheets[0].rows[1].cells.push('=2+2')
  const session: Session = { id: '1', name: 'example', created: 0, master, customers, decisions: {} }
  const lines = reconcile(trips(master), customers.flatMap(trips))
  const summary = summarize(session, lines)
  assert.equal(summary.matched, 11)
  assert.equal(summary.review, 2)
  assert.equal(+summary.total.toFixed(3), 324.18)
  {
    const b = XLSX.read(exportBook(session, summary, lines), { type: 'array' })
    assert.equal(b.SheetNames.length, 6)
    const tabs = b.SheetNames.map((n: string) => b.Sheets[n])
    assert.equal(tabs[0].B4.v, 11)
    assert.equal(tabs[0].B6.v, 324.18)
    assert.equal(XLSX.utils.sheet_to_json(tabs[2]).length, 2)
    const text = Object.values(tabs[4]).find((c) => c.v === '=2+2')
    assert.equal(text.t, 's')
    assert.equal(text.f, undefined)
  }
})

test('customer quantity can stand alone and explicit kg and t stay comparable', () => {
  const master = source([['Plate #'], ['1180'], ['1181'], ['1182']])
  const receipts = source(
    [
      ['Truck No', 'Qty'],
      ['1180', '32300 kg'],
      ['1181', '34.2 t'],
      ['1182', ''],
    ],
    'Stone',
  )
  const session: Session = {
    id: '1',
    name: 'units',
    created: 0,
    master,
    customers: [receipts],
    decisions: {},
  }
  const s = summarize(session, reconcile(trips(master), trips(receipts)))
  assert.equal(s.missing, 3)
  assert.equal(s.accounts[0].receiptMissing, 1)
  assert.equal(s.accounts[0].receiptTonnes, 66.5)
})
test('large lists of repeated trucks in reverse order keep their source ticket', () => {
  const rows = Array.from({ length: 20000 }, (_, i) => [
    String(10000 + (i % 400)),
    'REF-' + i,
    String(25 + (i % 5)),
  ])
  const master = source([['Truck No.', 'Ticket No.', 'Net tonnes'], ...rows])
  const receipts = source([['Plate', 'Ticket', 'Qty (MT)'], ...rows.reverse()], 'Company')
  const result = reconcile(trips(master), trips(receipts))
  assert.equal(result.length, 20000)
  assert.ok(result.every(({ master, receipt }) => master?.ticket === receipt?.ticket))
})

function fleetFixture() {
  const master = source([
    ['Truck registration'],
    ['Transporter Name', 'Gross Wt limit', 'Truck No.', 'Istimara expiry date'],
    ['Fleet-East', '45000', '0043', '10/10/2026'],
    ['Fleet-West', '45000', '43', '11/10/2026'],
    ['Other', '45000', '95', ''],
    ['Unused', '45000', '77', ''],
  ])
  const customer = source(
    [
      ['Invoice heading'],
      [
        'Qty',
        'Customer /Transporter',
        'Vehicle',
        'Ticket No.',
        'Ticket Date',
        'QPMC TICKET No',
        'Description',
      ],
      ['27.10', 'Quarry-East', '43', 'T1', '01/12/2026', 'P100', '10 mm'],
      ['31.15', 'Quarry-West', '0043', 'T2', '02/12/2026', 'P101', '20 mm'],
      ['32.50', 'Quarry-West', '95', 'T2', '02/12/2026', 'P102', '10 mm'],
      ['29.05', 'Yard', '95', 'T2', '04/12/2026', 'P103', '20 mm'],
      ...Array.from({ length: 10 }, () => ['', '', '', '', '', '', 'Template']),
      ['119.80'],
      ['Total qty', 'Total trips', 'Invoice no'],
      ['32', '24', '72'],
    ],
    'Client',
  )
  customer.sheets[0].name = 'All - December'
  customer.sheets.unshift({ ...customer.sheets[0], name: 'Invoice 01' })
  customer.columns = detect(customer.sheets)
  return {
    id: 'registry',
    name: 'Register test',
    created: 0,
    master,
    customers: [customer],
    decisions: {},
  } as Session
}
test('registers support many trips per truck and many parties per sheet without counting template rows or repeated tabs', () => {
  const session = fleetFixture()
  const { summary, lines } = analyze(session)
  assert.equal(session.master.columns.register, true)
  assert.equal(session.master.columns.amount, -1)
  assert.equal(session.master.columns.date, -1)
  assert.equal(session.customers[0].columns.sheet, 1)
  assert.equal(session.customers[0].columns.ticket, 5)
  assert.equal(summary.matched, 4)
  assert.equal(summary.review, 0)
  assert.equal(summary.accounts.length, 3)
  assert.equal(summary.register?.active, 2)
  assert.equal(summary.register?.total, 3)
  assert.equal(summary.register?.byCarrier, 2)
  assert.equal(summary.unit, 't')
  assert.equal(summary.assumedTonnes, true)
  assert.equal(summary.total.toFixed(2), '119.80')
  assert.deepEqual(
    lines.map((l) => l.master?.row),
    [3, 4, 5, 5],
  )
  assert.equal(breakdown(lines, (_, r) => r.material).length, 2)
  assert.match(registerTitle(session.customers), /Dec 2026/)
  const b = XLSX.read(exportBook(session, summary, lines), { type: 'array' })
  assert.equal(b.Sheets.Summary.B6.v, 119.8)
  assert.equal(b.Sheets.Summary.B7.v, 119.8)
  assert.equal(b.Sheets.Summary.D16.v, 63.65)
  assert.equal(b.Sheets.Summary.G16.v, 31.15)
  assert.equal(b.Sheets.Summary.H16.v, 32.5)
  assert.equal(b.Sheets['Customer mix'].F2.v, 0.6)
  assert.equal(b.Sheets['Customer mix'].G2.v, 0.4)
  assert.equal(XLSX.utils.sheet_to_json(b.Sheets['Truck register']).length, 4)
  assert.equal(XLSX.utils.sheet_to_json(b.Sheets['Customer by material']).length, 4)
  assert.equal(XLSX.utils.sheet_to_json(b.Sheets['All deliveries']).length, 4)
})
test('unclear transporter and duplicate tickets stay out of totals until reviewed', () => {
  const session = fleetFixture()
  const extra = source(
    [
      ['Customer', 'Ticket', 'Plate', 'Quantity'],
      ['Unknown', 'P104', '43', '29.1'],
      ['Yard', 'P103', '95', '29.05'],
      ['Yard', 'P105', '88', '31.2'],
      ['', 'P106', '95', '31.3'],
    ],
    'B',
  )
  session.customers.push(extra)
  const { lines, summary } = analyze(session)
  assert.deepEqual(
    lines.slice(-4).map((l) => l.reason),
    ['ambiguous', 'duplicate', 'customerOnly', 'noCustomer'],
  )
  assert.equal(summary.review, 4)
  assert.equal(summary.matched, 4)
  session.decisions[lines[4].receipt!.id] = lines[0].master!.id
  const confirmed = analyze(session)
  assert.equal(confirmed.summary.matched, 5)
  assert.equal(confirmed.lines[4].reason, 'manual')
  session.decisions[lines[0].receipt!.id] = null
  assert.equal(analyze(session).summary.matched, 4)
})

test('material sizes accept varied descriptions and exclude blends, ranges and unrelated sizes', () => {
  for (const value of ['20', '20.0', 'Aggregate 20MM', '20 mm limestone', '20 millimeters', '20.0 mm'])
    assert.equal(grade(value), 20)
  for (const value of ['10', 'Gabbro 10 mm', '10mm', '10 millimetres']) assert.equal(grade(value), 10)
  for (const value of [
    '',
    '210 mm',
    '120mm',
    '20 mm and 10 mm',
    '10-20 mm',
    '0/10mm',
    '15 mm',
    '1.10 mm',
    '20mm + 5mm',
  ])
    assert.equal(grade(value), null)
})

test('older saved registers re-evaluate unlabelled aggregate weights while respecting manual settings', () => {
  const session = fleetFixture()
  const c = session.customers[0].columns
  c.unit = 'raw'
  delete c.unitBasis
  const before = analyze(session)
  session.decisions[before.lines[0].receipt!.id] = null
  const updated = analyze(refreshUnits(session))
  assert.equal(updated.summary.matched, 3)
  assert.equal(updated.summary.assumedTonnes, true)
  assert.equal(updated.summary.unit, 't')
  assert.equal(c.unit, 'raw')
  c.unitBasis = 'manual'
  assert.equal(analyze(refreshUnits(session)).summary.unit, 'raw')
  assert.equal(
    source(
      [
        ['Vehicle', 'Quantity'],
        ['1234', '25'],
      ],
      'Y',
    ).columns.unit,
    'raw',
  )
  assert.equal(
    source(
      [
        ['Vehicle', 'Quantity', 'Material'],
        ['1234', '25000', '20mm'],
      ],
      'Y',
    ).columns.unit,
    'raw',
  )
  assert.equal(
    source(
      [
        ['Vehicle', 'Quantity', 'Material', 'Unit'],
        ['1234', '25', '20mm', 'm3'],
      ],
      'Y',
    ).columns.unit,
    'raw',
  )
})

test('only matched 10 and 20 mm tonnage counts, including converted kilograms and per-customer totals', () => {
  const session = fleetFixture()
  session.customers = [
    source(
      [
        ['Vehicle', 'Quantity (kg)', 'Material', 'Size (mm)'],
        ['95', '10000', 'Gabbro', '10'],
        ['95', '30000', 'Gabbro', '20'],
        ['95', '5000', 'Gabbro', '0-20 mm'],
        ['95', '', 'Gabbro', '10'],
        ['555', '14000', 'Gabbro', '10'],
      ],
      'Test',
    ),
  ]
  const { summary, lines } = analyze(session)
  assert.equal(summary.matched, 4)
  assert.equal(summary.assumedTonnes, false)
  const group = summary.mix[0]
  assert.deepEqual(group, { name: 'Test', twenty: 30, ten: 10, other: 5, excluded: 1 })
  assert.equal(share(group), 0.75)
  const b = XLSX.read(exportBook(session, summary, lines, 72), { type: 'array' })
  assert.equal(b.Sheets.Summary.B6.v, 45000)
  assert.equal(b.Sheets.Summary.B7.v, 45)
  assert.equal(b.Sheets['Customer mix'].D2.w, '75.00%')
  assert.equal(b.Sheets['Customer mix'].F2.w, '72.00%')
  assert.equal(b.Sheets['Customer mix'].G2.w, '28.00%')
  const combined = combineMix([
    summary,
    { ...summary, mix: [{ ...group, name: 'test', twenty: 0, ten: 20 }] },
  ])
  assert.equal(combined.length, 1)
  assert.equal(share(totalMix(combined)), 0.5)
  assert.equal(share(totalMix([])), null)
})

test('delivery lists use known master weights once, exclude conflicting sizes and fall back to receipt weights', () => {
  const session = fleetFixture()
  session.master = source([
    ['Vehicle', 'Net kg', 'Material'],
    ['101', '12340', '20mm'],
    ['102', '10000', '10mm'],
    ['103', '', ''],
  ])
  session.customers = [
    source(
      [
        ['Vehicle', 'Qty MT', 'Material'],
        ['101', '12.34', '20 mm'],
        ['102', '10', '20 mm'],
        ['103', '11', '10 mm'],
      ],
      'A',
    ),
  ]
  const { summary } = analyze(session)
  assert.equal(summary.matched, 3)
  assert.deepEqual(summary.mix, [{ name: 'A', twenty: 12.34, ten: 11, other: 10, excluded: 0 }])
})
