import { customerMix, type Mix } from './mix'
export type Sheet = { name: string; rows: { n: number; cells: string[] }[] }
export type Unit = 't' | 'kg' | 'raw'
export type Columns = {
  sheet: number
  header: number
  truck: number
  register?: boolean
  carrier?: number
  party?: number
  material?: number
  date: number
  ticket: number
  amount: number
  unit: Unit
  unitBasis?: 'assumed' | 'detected' | 'manual'
}
export type Source = {
  id: string
  name: string
  fingerprint: string
  sheets: Sheet[]
  columns: Columns
  customer: string
}
export type Trip = {
  id: string
  file: string
  row: number
  customer: string
  plate: string
  missingParty?: boolean
  carrier: string
  material: string
  key: string
  date: string
  day: string
  ticket: string
  ref: string
  amount: number | null
  rawAmount: string
  unit: Unit
}
export type Decision = Record<string, string | null>
export type Reason =
  | 'plate'
  | 'detail'
  | 'manual'
  | 'conflict'
  | 'repeat'
  | 'masterOnly'
  | 'customerOnly'
  | 'invalid'
  | 'separated'
  | 'duplicate'
  | 'carrier'
  | 'ambiguous'
  | 'noCustomer'
export type Line = { master?: Trip; receipt?: Trip; reason: Reason }
export type Session = {
  id: string
  name: string
  created: number
  master: Source
  customers: Source[]
  decisions: Decision
  sample?: boolean
}
export type Count = { count: number; total: number; missing: number }
export type Account = Count & {
  name: string
  review: number
  receiptTonnes: number | null
  receiptUnits: number | null
  receiptMissing: number
}
export type Summary = {
  fingerprint: string
  sheet: string
  id: string
  name: string
  created: number
  unit: 't' | 'raw'
  accounts: Account[]
  mix: Mix[]
  assumedTonnes: boolean
  matched: number
  review: number
  total: number
  register?: { total: number; active: number; repeated: number; byCarrier: number; mixed: boolean }
  masterRows: number
  missing: number
}

function plain(s: string) {
  return s
    .normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '')
    .toLowerCase()
}
function compact(s: string) {
  return plain(s).replace(/[^a-z0-9]/g, '')
}
export function plateKey(input: string) {
  const s = plain(input)
    .trim()
    .replace(/^([0-9]+)\.0+$/, '$1')
    .replace(/^(?:(?:qatar|qat|truck|vehicle|plate|reg|number|no)[.\s#:–-]*)+/, '')
    .replace(/[\s-]*(qatar)$/, '')
    .replace(/[\s_–—‑\-,]/g, '')
  if (!/\d/.test(s) || /[^a-z0-9]/.test(s) || /^0+$/.test(s)) return ''
  return s.replace(/^0+(?=\d)/, '').toUpperCase()
}
export function quantity(raw: string): number | null {
  let s = plain(raw)
    .trim()
    .toLowerCase()
    .replace(/[\s]/g, '')
    .replace(/(metricton(ne)?s?|ton(ne)?s?|mts?|kgs?|t)$/, '')
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '')
  else if (/^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^[+-]?\d+,\d+$/.test(s)) s = s.replace(',', '.')
  return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s) && Number.isFinite(+s) ? +s : null
}
function dayKey(s: string) {
  const v = plain(s).trim().toLowerCase()
  const m = v.match(/^(\d{1,4})[-/. ]([a-z]+|\d\d?)[-/. ](\d{1,4})(?:\s|t|$)/)
  if (!m) return v
  let [, d, mo, y] = m
  if (d.length === 4) [y, d] = [d, y]
  if (y.length === 2) y = '20' + y
  if (/[a-z]/.test(mo))
    mo = String(1 + 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(mo.slice(0, 3)))
  if (+mo > 12 && +d <= 12) [d, mo] = [mo, d]
  return +mo > 0 && +mo <= 12 && +d > 0 && +d <= 31
    ? [y, mo.padStart(2, '0'), d.padStart(2, '0')].join('-')
    : v
}

const truckNames =
  /^(?:(?:delivery|transport|supplier|tipper|trailer|lorry|dumper|dump|tanker|weighbridge|customer|qat(ar)?)?)(?:(?:truck|truk|trk|trak|vehicle|vehichle|vechicle|vehical|vehicleno|veh|vhcl|lorry|tipper|trailer|dumper|car|tanker|tractor|equipment|fleet|bus|v|t)(?:reg(?:istration)?|plate|license|licence|registrationplate)?|plat[e]?|numberplate|reg(?:istration)?|licen[cs]eplate)(?:nos?|num(?:ber)?s?|nbr|id|n|code|regno|plate|details)?$/
function truckScore(s: string) {
  const name = compact(s)
  if (!name || name.length < 2) return 0
  if (truckNames.test(name) || /^(truck|vehicle|plate)(no|number)?(qatar|qa)$/.test(name)) return 10
  if (
    /(?:truck|vehicle|veh|plate|lorry|tipper|trk)(?:no|num|number|reg|id)/.test(name) &&
    !/driver|phone|mobile|weight|count|total|qty|type/.test(name)
  )
    return 7
  return 0
}
function unitOf(s: string): Unit {
  if (/(?:kg[s]?|kilo(?:gram)?s?)/i.test(s)) return 'kg'
  if (/\b(?:t|m\.?t\.?s?)\b|ton(?:ne)?s?|\(t\)|(?:net|qty|weight|wt)mt$/i.test(s)) return 't'
  return 'raw'
}
function weightScore(s: string) {
  const n = compact(s)
  if (/gross|tare|empty|price|unitrate|rate|totalamount|amount|limit|capacity|maximum/.test(n)) return 0
  if (/^net(?:wt|wgt|wight|weight|qty|quantity|mass|mt|kg|ton|load|t|s|$)|netweight/.test(n)) return 8
  if (
    /^(?:delivered|received|actual|delivery|load|material|total|supply)?(?:quantity|qty|qnty|quant|weight|wgt|wt|tonnage|tons?|tonnes?|mts?|kgs?)/.test(
      n,
    )
  )
    return 5
  return 0
}
const dateNames =
  /^(?:(?:delivery|weighing|ticket|trip|load|dispatch|receipt|received|trans(?:action)?|docket|doc|out|in|dn|weighbridge|entry|exit)?date(?:in|out|time)?|dated|dt)$/
const ticketNames =
  /^(?:weigh(?:bridge)?|wb|scale|delivery|weighment|weighslip)?(?:ticket|slip|docket|token|deliverynote|note|receipt|challan|dn|ref(?:erence)?|voucher|wb|weighbridge|trip)(?:nos?|numbers?|num|id|ref)?$/
export function detectHeader(sheet: Sheet, sheetNo: number, header: number): Columns {
  const labels = sheet.rows.find((r) => r.n === header)?.cells || []
  const pick = (score: (v: string) => number) => {
    let best = 0,
      col = -1
    labels.forEach((s, i) => {
      const x = score(s)
      if (x > best) {
        best = x
        col = i
      }
    })
    return col
  }
  const truck = pick(truckScore),
    amount = pick(weightScore)
  const date = pick((v) => (dateNames.test(compact(v)) ? 1 : 0))
  const ticket = pick((v) => {
    const n = compact(v)
    if (/^(?:qpmc|port|weighbridge|scale|loading|supplier)ticket(?:no|number|id)?$/.test(n)) return 4
    if (/^ticket(?:no|number|id)?$/.test(n)) return 3
    return ticketNames.test(n) ? 1 : 0
  })
  const carrier = pick((v) =>
    /^(?:transporter|haulier|haulage|carrier|trucking|fleetowner|truckowner|transport)(?:name|company|companyname)?$/.test(
      compact(v),
    )
      ? 1
      : 0,
  )
  const party = pick((v) =>
    /^(?:customertransporter|transportercustomer|customer|client|consignee|buyer|deliveredto|shipto|recipient|receiver)(?:name|company)?$/.test(
      compact(v),
    )
      ? 2
      : 0,
  )
  const material = pick((v) =>
    /^(?:material|product|aggregate|stone|grain)?(?:size|grade)(?:mm)?$/.test(compact(v))
      ? 2
      : /^(?:material|product|item|aggregate|cargo|stone|description|size|grade|granularity)(?:size|type|name|description|grade)?(?:mm)?$/.test(
            compact(v),
          )
        ? 1
        : 0,
  )
  const regFields = labels.some((v) =>
    /istimara|expirydate|axle|axel|gross(?:wt|weight)limit|registrationexpiry|truckcapacity|vehicleowner/.test(
      compact(v),
    ),
  )
  const register =
    truck >= 0 &&
    ticket < 0 &&
    amount < 0 &&
    (regFields ||
      (carrier >= 0 && date < 0) ||
      /truckregister|fleetlist|trucklist|vehicleregister/.test(compact(sheet.name)))

  const units = detectUnit(sheet, header, amount, truck, material)
  return { sheet: sheetNo, header, truck, amount, date, ticket, ...units, register, carrier, party, material }
}

export function detectUnit(
  sheet: Sheet,
  header: number,
  amount: number,
  truck: number,
  material = -1,
): Pick<Columns, 'unit' | 'unitBasis'> {
  const labels = sheet.rows.find((r) => r.n === header)?.cells || []
  const label = labels[amount] || ''
  const detected = (unit: Unit) => ({ unit, unitBasis: 'detected' as const })
  if (amount < 0) return detected('raw')
  const declared = unitOf(label)
  if (declared !== 'raw') return detected(declared)
  if (truck < 0) return detected('raw')
  const sample = sheet.rows.filter((r) => r.n > header && r.cells[amount] && plateKey(r.cells[truck] || ''))
  const found = new Set(sample.map((r) => unitOf(r.cells[amount])).filter((u) => u !== 'raw'))
  if (found.size === 1) return detected([...found][0])
  if (found.size > 1) return detected('t')
  // Unlabelled aggregate loads use tonnes by convention in these delivery reports.
  // Avoid applying this to unrelated quantities, capacities or values that could be kg.
  const plainWeight =
    /^(?:delivery|delivered|received|net|actual|load|material)?(?:qty|qnty|quantity|weight|wt|wgt|mass)$/.test(
      compact(label),
    )
  const aggregate =
    /sizemm$/.test(compact(labels[material] || '')) ||
    labels.some((v) => /^qpmcticket/.test(compact(v))) ||
    sheet.rows
      .slice(0, 20)
      .some((r) => r.n < header && r.cells.some((v) => /\b(?:gabbro|limestone|aggregates?)\b/i.test(v))) ||
    sample.some((r) => /\b(?:gabbro|limestone|aggregates?|(?:10|20)\s*mm)\b/i.test(r.cells[material] || ''))
  const weights = sample.map((r) => quantity(r.cells[amount])).filter((n): n is number => n != null)
  if (
    plainWeight &&
    aggregate &&
    !labels.some((v) => /^(?:uom|units?|unitofmeasure)$/.test(compact(v))) &&
    weights.some((n) => n > 0) &&
    weights.every((n) => Math.abs(n) <= 100)
  )
    return { unit: 't', unitBasis: 'assumed' }
  return detected('raw')
}

// Previously saved registers have the original rows but no information about unit selection.
export function refreshUnits(session: Session): Session {
  if (!session.master.columns.register) return session
  return {
    ...session,
    customers: session.customers.map((s) => {
      const c = s.columns
      if (c.unit !== 'raw' || c.unitBasis) return s
      const units = detectUnit(s.sheets[c.sheet], c.header, c.amount, c.truck, c.material)
      return units.unitBasis === 'assumed' ? { ...s, columns: { ...c, ...units } } : s
    }),
  }
}
export function detect(sheets: Sheet[], only?: number) {
  let selected = detectHeader(sheets[only ?? 0], only ?? 0, sheets[only ?? 0].rows[0]?.n || 0),
    score = -1
  sheets.forEach((s, i) => {
    if (only !== undefined && i !== only) return
    for (const r of s.rows.slice(0, 100)) {
      const c = detectHeader(s, i, r.n)
      const points =
        (c.truck >= 0 ? truckScore(r.cells[c.truck]) * 10 : 0) +
        [c.date, c.amount, c.ticket].filter((x) => x >= 0).length * 3 +
        Math.min(2, r.cells.filter(Boolean).length / 5) +
        (c.truck >= 0 && /^(all|consolidated|combined|full|overall)(?:\b|\d)/i.test(s.name.trim()) ? 6 : 0) +
        (c.truck >= 0 && s.rows.some((row) => row.n > r.n && plateKey(row.cells[c.truck] || '')) ? 4 : 0)
      if (points > score) {
        score = points
        selected = c
      }
    }
  })
  return selected
}
export function columnName(i: number): string {
  return (i >= 26 ? columnName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
}
export function fileLabel(name: string) {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .trim()
}
export function suggestCustomer(name: string, sheets: Sheet[], c: Columns) {
  const rows = sheets[c.sheet].rows
  const i = c.party ?? -1
  if (i >= 0) {
    const names = new Set(
      rows
        .filter((r) => r.n > c.header && plateKey(r.cells[c.truck] || ''))
        .map((r) => r.cells[i]?.trim())
        .filter(Boolean),
    )
    if (names.size === 1) return Array.from(names)[0]
  }
  return fileLabel(name)
}
export function trips(src: Source): Trip[] {
  const c = src.columns,
    sheet = src.sheets[c.sheet],
    out: Trip[] = []
  if (c.truck < 0) return out
  const head = sheet.rows.find((r) => r.n === c.header)?.cells || []
  let gap = 0
  for (const { n, cells } of sheet.rows) {
    if (n <= c.header) continue
    const plate = (cells[c.truck] || '').trim(),
      date = cells[c.date] || '',
      ticket = cells[c.ticket] || '',
      rawAmount = cells[c.amount] || ''
    const key = plateKey(plate)
    // A second table of invoice totals is not part of the ticket list.
    if (
      out.length &&
      cells.some((v) => /^(?:totalqty|totalquantity|totaltrips)$/.test(compact(v))) &&
      cells.some((v) => /^(?:customername|invoiceno|period|totaltrips)$/.test(compact(v))) &&
      !truckScore(plate)
    )
      break
    // Serial numbers and pre-filled supplier names often extend well beyond the last delivery.
    if (
      !plate &&
      !ticket &&
      !date &&
      (!rawAmount || cells.filter(Boolean).length === 1 || (!cells[c.party ?? -1] && gap > 0))
    ) {
      gap++
      continue
    }
    if (
      out.length &&
      !key &&
      !date &&
      !rawAmount &&
      cells.filter(Boolean).length === 1 &&
      /\s/.test(ticket) &&
      ticket.length > 24
    )
      continue
    if (
      out.length &&
      !key &&
      !/^\d{4}-\d\d-\d\d$/.test(dayKey(date)) &&
      (/^\d+\s*trips?$/i.test(ticket) || (gap >= 3 && !/\d{4,}/.test(ticket)))
    )
      continue
    gap = 0
    if (
      (plate && (plate === head[c.truck] || (!key && truckScore(plate)))) ||
      (!key &&
        cells.some((v) => /^(?:grandtotal|subtotal|total|totals|totalqty|totalweight)$/.test(compact(v))))
    )
      continue

    const explicit = unitOf(rawAmount)
    const q = quantity(rawAmount)
    const unit = c.unit !== 'raw' && explicit !== 'raw' ? explicit : c.unit
    out.push({
      id: src.id + ':' + n,
      file: src.id,
      row: n,
      customer:
        src.customer && (c.party ?? -1) >= 0
          ? (cells[c.party!] || '').trim().replace(/\s+/g, ' ')
          : src.customer.trim(),
      missingParty: (c.party ?? -1) >= 0 && !cells[c.party!]?.trim(),
      carrier: (cells[c.carrier ?? -1] || '').trim(),
      material: (cells[c.material ?? -1] || '').trim(),
      plate,
      key,
      date,
      day: dayKey(date),
      ticket,
      ref: compact(ticket),
      amount: q == null ? null : unit === 'kg' ? q / 1000 : q,
      rawAmount,
      unit,
    })
  }
  return out
}

export function conflicts(a: Trip, b: Trip) {
  return !!(
    (a.ref && b.ref && a.ref !== b.ref) ||
    (a.day && b.day && a.day !== b.day) ||
    (a.amount != null &&
      b.amount != null &&
      (a.unit === 'raw') === (b.unit === 'raw') &&
      Math.abs(a.amount - b.amount) > 0.000001)
  )
}
function groupByPlate(rows: Trip[]) {
  const groups = new Map<string, Trip[]>()
  for (const r of rows) {
    if (!r.key) continue
    const group = groups.get(r.key)
    if (group) group.push(r)
    else groups.set(r.key, [r])
  }
  return groups
}
// For repeated plates, accept only evidence that identifies one row in EACH file group.
// A row never becomes a match just because it was left over after other assignments.
function evidence(r: Trip) {
  const q = r.amount === null ? '' : (r.unit === 'raw' ? 'r' : 't') + r.amount.toFixed(6)
  const d = r.day && 'd' + r.day,
    t = r.ref && 'n' + r.ref
  return [
    t && d && q && [t, d, q].join('|'),
    t && d && [t, d].join('|'),
    t && q && [t, q].join('|'),
    d && q && [d, q].join('|'),
    t,
    d,
    q,
  ].filter(Boolean)
}
function uniqueEvidence(rows: Trip[]) {
  const seen = new Map<string, Trip | null>()
  for (const row of rows) for (const tag of evidence(row)) seen.set(tag, seen.has(tag) ? null : row)
  return seen
}
export function reconcile(masters: Trip[], receipts: Trip[], decisions: Decision = {}): Line[] {
  const mg = groupByPlate(masters),
    rg = groupByPlate(receipts),
    byId = new Map(receipts.map((r) => [r.id, r]))
  const pairs = new Map<string, Line>(),
    used = new Set<string>()
  function pair(m: Trip, r: Trip, reason: Reason) {
    pairs.set(m.id, { master: m, receipt: r, reason })
    used.add(r.id)
  }
  for (const m of masters) {
    const r = byId.get(decisions[m.id] || '')
    if (r && !r.missingParty && m.key && m.key === r.key && !used.has(r.id)) pair(m, r, 'manual')
  }
  for (const [key, ms] of mg) {
    const rs = rg.get(key)
    if (!rs) continue
    if (ms.length === 1 && rs.length === 1) {
      if (!(ms[0].id in decisions) && !rs[0].missingParty && !conflicts(ms[0], rs[0]))
        pair(ms[0], rs[0], 'plate')
      continue
    }
    const mi = uniqueEvidence(ms),
      ri = uniqueEvidence(rs)
    const candidates = new Map<Trip, Set<Trip>>(),
      reverse = new Map<Trip, Set<Trip>>()
    for (const [tag, m] of mi) {
      const r = ri.get(tag)
      if (!m || !r || r.missingParty || conflicts(m, r)) continue
      if (!candidates.has(m)) candidates.set(m, new Set())
      if (!reverse.has(r)) reverse.set(r, new Set())
      candidates.get(m)!.add(r)
      reverse.get(r)!.add(m)
    }
    for (const [m, opts] of candidates) {
      if (m.id in decisions || opts.size !== 1) continue
      const r = Array.from(opts)[0]
      if (!used.has(r.id) && reverse.get(r)?.size === 1) pair(m, r, 'detail')
    }
  }
  function reason(t: Trip, master: boolean): Reason {
    if (!t.key) return 'invalid'
    if (!master && t.missingParty) return 'noCustomer'
    if (master && decisions[t.id] === null) return 'separated'
    const m = mg.get(t.key),
      r = rg.get(t.key)
    if (!m || !r) return master ? 'masterOnly' : 'customerOnly'
    if (m.length > 1 || r.length > 1) return 'repeat'
    return decisions[m[0].id] === null ? 'separated' : 'conflict'
  }
  const lines: Line[] = masters.map((m) => pairs.get(m.id) || { master: m, reason: reason(m, true) })
  for (const r of receipts) if (!used.has(r.id)) lines.push({ receipt: r, reason: reason(r, false) })
  return lines
}
export function summarize(session: Session, lines: Line[]): Summary {
  const accounts = new Map<string, Account>()
  function account(name: string) {
    const key = name.toLowerCase()
    if (!accounts.has(key))
      accounts.set(key, {
        name,
        review: 0,
        count: 0,
        total: 0,
        missing: 0,
        receiptTonnes: null,
        receiptUnits: null,
        receiptMissing: 0,
      })
    return accounts.get(key)!
  }
  const register = session.master.columns.register
  for (const s of session.customers) if ((s.columns.party ?? -1) < 0) account(s.customer.trim())
  const summary: Summary = {
    fingerprint: session.master.fingerprint,
    sheet: session.master.sheets[session.master.columns.sheet].name,
    id: session.id,
    name: session.name,
    created: session.created,
    accounts: [],
    mix: customerMix(lines, !!register),
    assumedTonnes: [session.master, ...session.customers].some(
      (s) => s.columns.unitBasis === 'assumed' && s.columns.unit === 't',
    ),
    unit: (
      register
        ? session.customers.every((s) => s.columns.unit !== 'raw')
        : session.master.columns.unit !== 'raw'
    )
      ? 't'
      : 'raw',
    matched: 0,
    review: 0,
    total: 0,
    masterRows: 0,
    missing: 0,
  }
  for (const { master: m, receipt: r } of lines) {
    if (m && !register) summary.masterRows++
    if (m && r) {
      summary.matched++
      const a = account(r.customer)
      a.count++
      if (r.amount === null) a.receiptMissing++
      else if (r.unit === 'raw') a.receiptUnits = (a.receiptUnits ?? 0) + r.amount
      else a.receiptTonnes = (a.receiptTonnes ?? 0) + r.amount
      const value = register ? r.amount : m.amount
      if (value === null) {
        a.missing++
        summary.missing++
      } else {
        a.total += value
        summary.total += value
      }
    } else {
      summary.review++
      if (r) account(r.customer || 'Missing customer').review++
    }
  }
  if (register) {
    const master = trips(session.master)
    const plates = groupByPlate(master)
    summary.masterRows = master.length
    summary.register = {
      total: plates.size,
      active: new Set(lines.filter((l) => l.master).map((l) => l.master!.key)).size,
      repeated: [...plates.values()].filter((group) => group.length > 1).length,
      byCarrier: lines.filter((l) => l.reason === 'carrier').length,
      mixed:
        session.customers.some((s) => s.columns.unit === 'raw') &&
        session.customers.some((s) => s.columns.unit !== 'raw'),
    }
  }
  summary.accounts = Array.from(accounts.values())
  return summary
}

// A fleet register identifies trucks. A single entry can legitimately serve many different tickets.
function carrierFor(options: Trip[], r: Trip) {
  const names = [r.carrier || r.customer].filter(Boolean)
  const exact = options.filter((m) => m.carrier && names.some((name) => compact(name) === compact(m.carrier)))
  if (exact.length) return exact.length === 1 ? exact[0] : undefined
  const suffix = (name: string) => name.toUpperCase().match(/[-/–—]\s*([A-Z0-9]{2,12})\s*$/)?.[1]
  const tags = names.map(suffix).filter(Boolean)
  const hits = options.filter((m) => tags.includes(suffix(m.carrier)) && !!suffix(m.carrier))
  if (hits.length === 1) return hits[0]
}
export function matchRegister(masters: Trip[], receipts: Trip[], decisions: Decision = {}): Line[] {
  const index = groupByPlate(masters),
    seen = new Set<string>()
  return receipts.map((receipt): Line => {
    const { key, ref, id } = receipt
    if (!key) return { receipt, reason: 'invalid' }
    if (receipt.missingParty || !receipt.customer) return { receipt, reason: 'noCustomer' }
    const candidates = index.get(key)
    if (!candidates) return { receipt, reason: 'customerOnly' }
    const ticket = ref && key + '|' + ref
    const repeated = ticket && seen.has(ticket)
    if (ticket) seen.add(ticket)
    if (decisions[id] === null) return { receipt, reason: 'separated' }
    const manual = candidates.find((m) => m.id === decisions[id])
    if (manual) return { master: manual, receipt, reason: 'manual' }
    if (repeated) return { receipt, reason: 'duplicate' }
    if (candidates.length === 1) return { master: candidates[0], receipt, reason: 'plate' }
    const carrier = carrierFor(candidates, receipt)
    return carrier ? { master: carrier, receipt, reason: 'carrier' } : { receipt, reason: 'ambiguous' }
  })
}

export function analyze(session: Session) {
  const master = trips(session.master),
    receipts = session.customers.flatMap(trips)
  const match = session.master.columns.register ? matchRegister : reconcile
  const lines = match(master, receipts, session.decisions)
  return { session, lines, summary: summarize(session, lines) }
}

export type Breakdown = {
  name: string
  count: number
  trucks: number
  tonnes: number | null
  raw: number | null
  missing: number
}
export function breakdown(lines: Line[], label: (master: Trip, r: Trip) => string) {
  const groups = new Map<string, Breakdown & { keys: Set<string> }>()
  for (const { master: m, receipt: r } of lines) {
    if (!m || !r) continue
    const name = label(m, r) || 'Unspecified'
    const key = name.toUpperCase()
    if (!groups.has(key))
      groups.set(key, { name, count: 0, trucks: 0, tonnes: null, raw: null, missing: 0, keys: new Set() })
    const g = groups.get(key)!
    g.count++
    g.keys.add(m.key)
    g.trucks = g.keys.size
    if (r.amount === null) g.missing++
    else if (r.unit === 'raw') g.raw = (g.raw ?? 0) + r.amount
    else g.tonnes = (g.tonnes ?? 0) + r.amount
  }
  return [...groups.values()]
}

// Use the dates on the tickets. Report titles and worksheet names can cover a longer billing period.
export function registerTitle(sources: Source[]) {
  let first = '',
    last = ''
  for (const src of sources)
    for (const r of trips(src)) {
      if (!r.key || !/^\d{4}-\d{2}-\d{2}$/.test(r.day)) continue
      if (!first || first > r.day) first = r.day
      if (!last || last < r.day) last = r.day
    }
  const file = fileLabel(sources[0].name)
  const label = sources.length === 1 ? file.split(/\s+[-–—]\s+/)[0] : sources.length + ' files'
  if (!first) return label
  const a = new Date(first),
    b = new Date(last)
  if (!Number.isFinite(a.getTime()) || !Number.isFinite(b.getTime())) return label
  return (
    (label.length > 45 ? 'Deliveries' : label) +
    ' · ' +
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).formatRange(a, b)
  )
}
