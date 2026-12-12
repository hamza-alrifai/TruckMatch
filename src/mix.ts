import type { Line, Summary, Trip } from './data'

export const DEFAULT_TARGET = 60
export type Mix = {
  name: string
  twenty: number
  ten: number
  other: number
  excluded: number
}

export function grade(text: string): 10 | 20 | null {
  // Accept sizes in a longer description, but never classify a range or a blended grade twice.
  const s = text.normalize('NFKC').toLowerCase().trim()
  if (/\d\s*(?:mm\s*)?(?:[-–—/&+,]|to|and)\s*\d/.test(s)) return null
  if (/^(?:10|20)(?:\.0+)?$/.test(s)) return Number(s) === 10 ? 10 : 20
  const matches = [...s.matchAll(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(?:mm|millimet(?:re|er)s?)\b/g)]
  if (matches.length !== 1) return null
  const n = Number(matches[0][1])
  return n === 10 || n === 20 ? n : null
}

function blank(name: string): Mix {
  return { name, twenty: 0, ten: 0, other: 0, excluded: 0 }
}
function row(groups: Map<string, Mix>, name: string) {
  const key = name.trim().toLowerCase()
  if (!groups.has(key)) groups.set(key, blank(name))
  return groups.get(key)!
}
function measured(t: Trip) {
  return t.unit !== 'raw' && t.amount != null
}
export function customerMix(lines: Line[], register: boolean) {
  const groups = new Map<string, Mix>()
  for (const { master: m, receipt: r } of lines) {
    if (!m || !r) continue
    const g = row(groups, r.customer)
    const weight = register || !measured(m) ? r : m
    if (!measured(weight)) {
      g.excluded++
      continue
    }
    const a = grade(r.material),
      b = register ? null : grade(m.material)
    const kind = a && b && a !== b ? null : (a ?? b)
    if (kind === 20) g.twenty += weight.amount!
    else if (kind === 10) g.ten += weight.amount!
    else g.other += weight.amount!
  }
  return [...groups.values()]
}
function accumulate(g: Mix, item: Mix) {
  g.twenty += item.twenty
  g.ten += item.ten
  g.other += item.other
  g.excluded += item.excluded
  return g
}
export function combineMix(items: Summary[]) {
  const groups = new Map<string, Mix>()
  for (const s of items) for (const entry of s.mix) accumulate(row(groups, entry.name), entry)
  return [...groups.values()]
}
export function totalMix(rows: Mix[]) {
  return rows.reduce(accumulate, blank('Total'))
}
export function share(g: Mix) {
  const sum = g.twenty + g.ten
  return sum > 0 && g.twenty >= 0 && g.ten >= 0 ? g.twenty / sum : null
}
