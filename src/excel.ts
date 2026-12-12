import { DEFAULT_TARGET, share, totalMix, type Mix } from './mix'
import * as XLSX from 'xlsx'
import {
  type Session,
  type Summary,
  type Reason,
  type Line,
  type Sheet,
  type Source,
  type Trip,
  columnName,
  breakdown,
  trips,
} from './data'
export function readBook(bytes: ArrayBuffer, name: string): Sheet[] {
  const csv = /\.csv$/i.test(name)
  let input: ArrayBuffer | string = bytes
  if (csv) {
    const lead = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 2))
    try {
      input = new TextDecoder(lead[0] === 255 ? 'utf-16le' : lead[0] === 254 ? 'utf-16be' : 'utf-8', {
        fatal: true,
      }).decode(bytes)
    } catch {
      input = new TextDecoder('windows-1252').decode(bytes)
    }
  }
  const book = XLSX.read(input, {
    type: csv ? 'string' : 'array',
    cellNF: true,
    cellText: false,
    raw: true,
    cellHTML: false,
  })
  const sheets: Sheet[] = []
  for (const title of book.SheetNames) {
    const tab = book.Sheets[title]
    if (!tab) continue
    const rows = new Map<number, string[]>()
    for (const address in tab) {
      if (address.startsWith('!')) continue
      const cell = tab[address] as XLSX.CellObject
      if (cell.v == null) continue
      let value = String(cell.v).trim()
      if (!value) continue
      if (cell.t === 'n' && typeof cell.z === 'string') {
        if (XLSX.SSF.is_date(cell.z)) {
          const d = XLSX.SSF.parse_date_code(Number(cell.v) + (book.Workbook?.WBProps?.date1904 ? 1462 : 0))
          if (d) value = [d.y, String(d.m).padStart(2, '0'), String(d.d).padStart(2, '0')].join('-')
        } else if (/^0{2,}$/.test(cell.z)) value = value.padStart(cell.z.length, '0')
      }
      if (cell.t === 'e') value = '#ERROR'
      const { r, c } = XLSX.utils.decode_cell(address)
      if (!rows.has(r)) rows.set(r, [])
      rows.get(r)![c] = value
    }
    if (rows.size)
      sheets.push({
        name: title,
        rows: Array.from(rows, ([n, cells]) => ({ n: n + 1, cells })).sort((a, b) => a.n - b.n),
      })
  }
  if (!sheets.length) throw Error('empty')
  return sheets
}
export const reasons: Record<Reason, string> = {
  carrier: 'Truck + transporter',
  duplicate: 'Repeated ticket',
  ambiguous: 'Multiple registrations',
  noCustomer: 'Missing customer',
  plate: 'Truck number',
  detail: 'Trip details',
  manual: 'Confirmed by you',
  conflict: 'Details differ',
  repeat: 'Repeated truck',
  masterOnly: 'No customer row',
  customerOnly: 'No master row',
  invalid: 'Check truck number',
  separated: 'Match removed',
}
export function exportBook(session: Session, summary: Summary, lines: Line[], target = DEFAULT_TARGET) {
  const book = XLSX.utils.book_new()
  type Cell = string | number | null | undefined
  function add(name: string, rows: Cell[][], filter = true) {
    const sheet = XLSX.utils.aoa_to_sheet(
      rows.map((row) => row.map((c) => (typeof c === 'number' ? Number(c.toFixed(6)) : c))),
    )
    sheet['!cols'] = rows[0].map((_, i) => ({
      wch: Math.max(15, Math.min(46, ...rows.slice(0, 150).map((r) => String(r[i] ?? '').length + 5))),
    }))
    if (filter && rows.length > 1) sheet['!autofilter'] = { ref: sheet['!ref']! }
    XLSX.utils.book_append_sheet(book, sheet, name)
    return sheet
  }
  function format(sheet: XLSX.WorkSheet, cols: string[], from: number, to: number, pattern = '#,##0.00##') {
    for (let i = from; i <= to; i++)
      for (const col of cols) {
        const cell = sheet[col + i]
        if (cell?.t === 'n') cell.z = pattern
      }
  }
  const mixFields = (row?: Mix) => {
    const ratio = row ? share(row) : null
    return [row?.twenty, row?.ten, ratio, ratio === null ? null : 1 - ratio]
  }
  const note = summary.assumedTonnes
    ? [[], ['Weight unit', 'Tonnes assumed for unlabeled aggregate quantities.']]
    : []
  const mixByName = new Map(summary.mix.map((g) => [g.name.toLowerCase(), g]))
  // Original quantities are additive only if their units agree.
  const units = new Set(
    lines.filter((l) => l.master && l.receipt?.amount != null).map((l) => l.receipt!.unit),
  )
  function asListed(raw?: number | null, t?: number | null) {
    if (t == null || units.size !== 1) return raw
    return units.has('kg') ? t * 1000 : t
  }
  const customer = 'Customer',
    master = 'Master',
    truck = 'Truck number',
    date = 'Date',
    ticket = 'Ticket'
  const review = 'Rows to review',
    matched = 'Matched deliveries'
  const amount = summary.unit === 't' ? 'Master tonnes' : 'Master quantity (as listed)'
  const missing = 'Missing quantities'
  const lookup = new Map([session.master, ...session.customers].map((s) => [s.id, s]))
  const total = (n: number, bad: number, q: number) => (n > bad ? Number(q.toFixed(6)) : null)
  const source = (s: Source) => s.name + ' / ' + s.sheets[s.columns.sheet].name
  const register = summary.register
  if (register) {
    const overall = breakdown(lines, () => 'Total')[0]
    const overview = add(
      'Summary',
      [
        ['Report', session.name],
        ['Truck register', source(session.master)],
        ['Delivery rows', lines.length],
        [matched, summary.matched],
        [review, summary.review],
        ['Quantity (as listed)', asListed(overall?.raw, overall?.tonnes)],
        ['Tonnes', overall?.tonnes],
        ['Missing quantities', summary.missing],
        ['Registered trucks', register.total],
        ['Active trucks', register.active],
        ['Repeated registrations', register.repeated],
        ['Matched by transporter', register.byCarrier],
        [],
        [
          'Customer / transporter',
          'Matched trips',
          'Quantity (as listed)',
          'Tonnes',
          'Missing quantities',
          'Rows to review',
          '20 mm (t)',
          '10 mm (t)',
          '20 mm %',
          '10 mm %',
        ],
        ...summary.accounts.map((a) => [
          a.name,
          a.count,
          asListed(a.receiptUnits, a.receiptTonnes),
          a.receiptTonnes,
          a.receiptMissing,
          a.review,
          ...mixFields(mixByName.get(a.name.toLowerCase())),
        ]),
        ...note,
      ].map((row) => Array.from({ length: 10 }, (_, i) => row[i])),
      false,
    )
    format(overview, ['B'], 6, 7)
    format(overview, ['C', 'D', 'G', 'H'], 15, 14 + summary.accounts.length)
    format(overview, ['I', 'J'], 15, 14 + summary.accounts.length, '0.00%')
    for (const [label, fn] of [
      ['By transporter', (m: Trip) => m.carrier],
      ['By material', (_: Trip, r: Trip) => r.material],
      ['By truck', (m: Trip) => m.key],
    ] as const) {
      add(label, [
        [label.slice(3), 'Trips', 'Distinct trucks', 'Quantity (as listed)', 'Tonnes', 'Missing quantities'],
        ...breakdown(lines, fn).map((g) => [
          g.name,
          g.count,
          g.trucks,
          asListed(g.raw, g.tonnes),
          g.tonnes,
          g.missing,
        ]),
      ])
    }
    const mix = breakdown(lines, (_, r) => JSON.stringify([r.customer, r.material]))
    add('Customer by material', [
      ['Customer', 'Material', 'Trips', 'Trucks', 'Quantity (as listed)', 'Tonnes', 'Missing quantities'],
      ...mix.map((g) => [
        ...JSON.parse(g.name),
        g.count,
        g.trucks,
        asListed(g.raw, g.tonnes),
        g.tonnes,
        g.missing,
      ]),
    ])
  } else
    add(
      'Summary',
      [
        ['Report', session.name],
        [master, source(session.master)],
        ['Master rows', summary.masterRows],
        [matched, summary.matched],
        [review, summary.review],
        [amount, total(summary.matched, summary.missing, summary.total)],
        [missing, summary.missing],
        [],
        [
          customer,
          matched,
          amount,
          missing,
          'Unmatched customer rows',
          'Customer tonnes',
          'Customer quantity (as listed)',
          'Missing customer quantities',
        ],
        ...summary.accounts.map((a) => [
          a.name,
          a.count,
          total(a.count, a.missing, a.total),
          a.missing,
          a.review,
          a.receiptTonnes,
          a.receiptUnits,
          a.receiptMissing,
        ]),
        ...note,
      ].map((row) => Array.from({ length: 8 }, (_, i) => row[i])),
      false,
    )
  const rowNo = 'Row',
    file = 'File and sheet'
  const headings = register
    ? [
        'Status',
        'Reason',
        customer,
        truck,
        'Registered transporter',
        'Material',
        'Delivery date',
        'Ticket',
        'Quantity',
        'Unit',
        'Register row',
        'Customer row',
        file,
      ]
    : [
        'Status',
        'Reason',
        customer,
        truck,
        master + ' ' + rowNo,
        date,
        ticket,
        amount,
        customer + ' ' + truck,
        customer + ' ' + date,
        customer + ' ' + ticket,
        'Customer quantity',
        'Unit',
        customer + ' ' + file,
        customer + ' ' + rowNo,
      ]
  const fields = ({ master: m, receipt: r, reason }: Line) =>
    register
      ? [
          m ? 'Matched' : 'Review',
          reasons[reason],
          r?.customer,
          r?.plate,
          m?.carrier,
          r?.material,
          r?.date,
          r?.ticket,
          r?.amount,
          r?.unit === 'raw' ? 'As listed' : 't',
          m?.row,
          r?.row,
          r ? source(lookup.get(r.file)!) : '',
        ]
      : [
          m && r ? 'Matched' : 'Review',
          reasons[reason],
          r?.customer,
          m?.plate,
          m?.row,
          m?.date,
          m?.ticket,
          m?.amount,
          r?.plate,
          r?.date,
          r?.ticket,
          r?.amount,
          r ? (r.unit === 'raw' ? 'As listed' : 't') : '',
          r ? source(lookup.get(r.file)!) : '',
          r?.row,
        ]
  add('All deliveries', [headings, ...lines.map(fields)])
  add('Review', [headings, ...lines.filter((l) => !l.master || !l.receipt).map(fields)])
  // Keep original fields as text, including values that start with Excel formula characters.
  function original(s: Source) {
    const tab = s.sheets[s.columns.sheet]
    return {
      headers: tab.rows.find((r) => r.n === s.columns.header)?.cells || [],
      data: new Map(tab.rows.map((r) => [r.n, r.cells])),
    }
  }
  const all = new Map(Array.from(lookup, ([id, s]) => [id, original(s)]))
  function originals(masterSide: boolean) {
    const items = lines.filter((l) => (masterSide ? l.master : l.receipt))
    const labels = new Map<string, number>()
    const rows = items.map((l) => {
      const trip = (masterSide ? l.master : l.receipt) as Trip
      const sheet = all.get(trip.file)!
      const row: Cell[] = [
        source(lookup.get(trip.file)!),
        trip.row,
        l.receipt?.customer,
        l.master?.row,
        reasons[l.reason],
      ]
      sheet.data.get(trip.row)?.forEach((v, i) => {
        const label = columnName(i) + ' · ' + (sheet.headers[i] || '')
        if (!labels.has(label)) labels.set(label, labels.size)
        row[5 + labels.get(label)!] = v
      })
      return row
    })
    return [[file, rowNo, customer, master + ' ' + rowNo, 'Reason', ...labels.keys()], ...rows]
  }
  if (register) {
    const registry = original(session.master)
    const usage = new Map<string, number>()
    for (const { master: m } of lines) if (m) usage.set(m.id, (usage.get(m.id) || 0) + 1)
    const entries = trips(session.master)
    const keys = new Set(entries.map((m) => m.key))
    const repeats = new Set<string>()
    for (const m of entries) if (!keys.delete(m.key)) repeats.add(m.key)
    const width = Math.max(
      registry.headers.length,
      ...entries.slice(0, 100).map((m) => registry.data.get(m.row)?.length ?? 0),
    )
    add('Truck register', [
      [
        'Master row',
        'Matched trips',
        'Registration',
        ...Array.from({ length: width }, (_, i) => registry.headers[i] || columnName(i)),
      ],
      ...entries.map((m) => [
        m.row,
        usage.get(m.id) ?? 0,
        !m.key ? 'Check plate' : repeats.has(m.key) ? 'Repeated plate' : 'Unique plate',
        ...(registry.data.get(m.row) || []),
      ]),
    ])
  } else add('Master data', originals(true))
  add('Customer data', originals(false))
  const groups = [...summary.mix, totalMix(summary.mix)]
  const mixSheet = add(
    'Customer mix',
    [
      [
        'Customer',
        '20 mm (t)',
        '10 mm (t)',
        '20 mm %',
        '10 mm %',
        'Target 20 mm',
        'Target 10 mm',
        'Other sizes (t)',
        'Trips without weight or unit',
      ],
      ...groups.map((g) => [g.name, ...mixFields(g), target / 100, 1 - target / 100, g.other, g.excluded]),
    ],
    false,
  )
  format(mixSheet, ['B', 'C', 'H'], 2, groups.length + 1)
  format(mixSheet, ['D', 'E', 'F', 'G'], 2, groups.length + 1, '0.00%')
  return XLSX.write(book, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer
}
