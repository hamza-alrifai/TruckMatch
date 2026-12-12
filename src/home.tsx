import { MixPanel, type MixSettings } from './MixPanel'
import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  ChevronRight,
  CirclePlay,
  ClipboardCheck,
  Files,
  FolderOpen,
  Plus,
  TriangleAlert,
  Trash2,
  UsersRound,
} from 'lucide-react'
import { Empty, fmt, Pager, SearchBox, SheetIcon, date } from './ui'
import { type Summary } from './data'
type ListProps = {
  items: Summary[]
  open: (s: Summary, review?: boolean) => void
  remove: (s: Summary) => void
}
export function Reports({
  items,
  open,
  remove,
  filter,
  small = false,
}: { filter?: string; small?: boolean } & ListProps) {
  const [q, setQ] = useState(''),
    [review, showReview] = useState(filter === '#review'),
    [page, setPage] = useState(0)
  const query = q.trim().toLowerCase()
  const acct = (s: Summary) => s.accounts.find((a) => a.name.toLowerCase() === filter)
  const rows = items.filter(
    (s) =>
      (!filter || filter === '#review' || acct(s)) &&
      (!review || s.review) &&
      [s.name, ...s.accounts.map((a) => a.name)].some((v) => v.toLowerCase().includes(query)),
  )
  const byCustomer = filter && filter !== '#review'
  const offset = small ? 0 : Math.min(page, Math.max(0, Math.ceil(rows.length / 12) - 1))
  return (
    <>
      {!small && (
        <div className="toolbar">
          <SearchBox
            value={q}
            set={(v) => {
              setQ(v)
              setPage(0)
            }}
            placeholder={'Find a report or customer'}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={review}
              onChange={(e) => {
                showReview(e.target.checked)
                setPage(0)
              }}
            />
            {'Needs review only'}
          </label>
        </div>
      )}
      <section className="panel list">
        {!rows.length ? (
          !items.length ? (
            <div className="noReports">
              <svg width="105" height="78" viewBox="0 0 105 78" fill="none" aria-hidden="true">
                <ellipse cx="54" cy="70" rx="45" ry="4" fill="#eff2ec" />
                <path d="M15 27q0-4 5-4h21l7 6h33v38H21z" fill="#78aa96" stroke="#4b8a73" strokeWidth="2.1" />
                <path d="M37 14h35l8 9v41H37z" fill="#fff" stroke="#8cb5a4" strokeWidth="2" />
                <path
                  d="M71 14v10h9m-35 3h16m-16 7h27m-27 7h17"
                  stroke="#8cb5a4"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M22 65l5-24q1-4 5-4h55q5 0 4 5l-6 24q-1 3-5 3H25q-5 0-3-4Z"
                  fill="#c1dfd0"
                  stroke="#57927c"
                  strokeWidth="2.2"
                />
                <path
                  d="M54 50h12m-39-36L21 8m72 19 6-3M85 13l3-7"
                  stroke="#57927c"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
              <h3>{'No reports yet'}</h3>
              <p>{'Your first match will appear here automatically.'}</p>
            </div>
          ) : (
            <Empty title={'No reports found'} hint={'Try a different search or filter.'} />
          )
        ) : (
          <>
            <div className="reportRow labels">
              <span>{'Report'}</span>
              <span>{'Date'}</span>
              <span>{'Matched'}</span>
              <span>{byCustomer ? 'Quantity' : 'Status'}</span>
            </div>
            {rows.slice(offset * 12, small ? 4 : offset * 12 + 12).map((s) => {
              const a = byCustomer ? acct(s) : null
              return (
                <div className="listRow" key={s.id}>
                  <button className="reportRow" onClick={() => open(s, review)}>
                    <span className="inline">
                      <SheetIcon />
                      <strong dir="auto">{s.name}</strong>
                    </span>
                    <span>{date(s.created)}</span>
                    <b>{fmt(a ? a.count : s.matched)}</b>
                    {a ? (
                      <span>
                        {s.register?.mixed ? (
                          <>
                            {a.receiptTonnes != null && fmt(a.receiptTonnes) + ' t'}
                            {a.receiptUnits != null && <small>{fmt(a.receiptUnits)} as listed</small>}
                          </>
                        ) : (
                          <>
                            {fmt(a.count > a.missing ? a.total : null)} {s.unit === 't' ? 't' : ''}
                          </>
                        )}
                      </span>
                    ) : (
                      <span className={'pill ' + (s.review ? 'orange' : 'green')}>
                        {s.review ? (
                          fmt(s.review) + ' ' + 'to review'
                        ) : (
                          <>
                            <CheckCheck />
                            {'Complete'}
                          </>
                        )}
                      </span>
                    )}
                    <ChevronRight className="flip" />
                  </button>
                  {!small && (
                    <button
                      className="icon danger"
                      onClick={() => remove(s)}
                      aria-label={'Delete report' + ' ' + s.name}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              )
            })}
            {!small && <Pager count={rows.length} page={offset} setPage={setPage} size={12} />}
          </>
        )}
      </section>
    </>
  )
}
export function Dashboard({
  items,
  open,
  remove,
  start,
  reports,
  target,
  onTarget,
}: { start: (sample?: boolean) => void; reports: (review?: boolean) => void } & ListProps & MixSettings) {
  const stats = [
    { name: 'Saved reports', n: items.length, icon: Files, color: 'blue' },
    {
      name: 'Matched deliveries',
      n: items.reduce((n, s) => n + s.matched, 0),
      icon: ClipboardCheck,
      color: 'green',
    },
    {
      name: 'Rows to review',
      n: items.reduce((n, s) => n + s.review, 0),
      icon: TriangleAlert,
      color: 'orange',
    },
  ]
  return (
    <>
      {items.length === 0 && (
        <section className="hero">
          <img alt="" src="port.svg" />
          <div className="heroText">
            <h2>{'Match truck deliveries'}</h2>
            <p>{'Compare clearing and customer files to see who received each load and how much.'}</p>
            <div className="heroActions">
              <button className="primary" onClick={() => start()}>
                <Plus />
                {'New match'}
              </button>
              <button className="link sample" onClick={() => start(true)}>
                <CirclePlay />
                {'Try a sample'}
              </button>
            </div>
          </div>
        </section>
      )}
      <div className="stats">
        {stats.map(({ name, n, icon: I, color }, i) => (
          <button className="panel metric" key={i} onClick={() => reports(i === 2)}>
            <span className={'tile ' + color}>
              <I />
            </span>
            <span>
              <small>{name}</small>
              <strong>{fmt(n)}</strong>
            </span>
            <ArrowUpRight className="corner flip" />
          </button>
        ))}
      </div>
      <MixPanel items={items} target={target} onTarget={onTarget} />
      <div className="sectionTitle">
        <h2>{'Recent reports'}</h2>
        <button className="link" onClick={() => reports()}>
          {'View all'}
          <ArrowRight className="flip" />
        </button>
      </div>
      <Reports items={items} open={open} remove={remove} small />
      {items.length > 0 && (
        <button className="link sample demoLink" onClick={() => start(true)}>
          <CirclePlay />
          Try a sample
        </button>
      )}
    </>
  )
}
export function Customers({ items, choose }: { items: Summary[]; choose: (key: string) => void }) {
  const [q, setQ] = useState('')
  const accounts = new Map<
    string,
    {
      name: string
      last: number
      deliveries: number
      reports: number
      tonnes: number
      known: number
      raw: number | null
    }
  >()
  for (const report of items)
    for (const a of report.accounts) {
      const key = a.name.toLowerCase()
      if (!accounts.has(key))
        accounts.set(key, {
          name: a.name,
          last: report.created,
          deliveries: 0,
          reports: 0,
          tonnes: 0,
          known: 0,
          raw: null,
        })
      const row = accounts.get(key)!
      row.reports++
      row.deliveries += a.count
      if (report.register) {
        if (a.receiptUnits != null) row.raw = (row.raw ?? 0) + a.receiptUnits
        if (a.receiptTonnes != null) {
          row.tonnes += a.receiptTonnes
          row.known++
        }
      } else if (report.unit === 't') {
        row.tonnes += a.total
        row.known += a.count - a.missing
      } else if (a.count > a.missing) row.raw = (row.raw ?? 0) + a.total
    }
  const rows = [...accounts.entries()].filter(([k]) => k.includes(q.toLowerCase().trim()))
  return (
    <>
      <div className="toolbar">
        <SearchBox value={q} set={setQ} placeholder={'Find a customer'} />
      </div>
      <div className="panel list">
        {!rows.length ? (
          <>
            <div className="emptyIcon">
              <UsersRound />
            </div>
            <Empty
              title={q ? 'No customers found' : 'No customers yet'}
              hint={'Customer names come from your saved reports.'}
            />
          </>
        ) : (
          <>
            <div className="clientRow labels">
              <span>{'Customer'}</span>
              <span>{'Last report'}</span>
              <span>{'Reports'}</span>
              <span>{'Matched'}</span>
              <span>Quantity</span>
            </div>
            {rows.map(([k, a]) => (
              <button key={k} className="clientRow" onClick={() => choose(k)}>
                <strong dir="auto">{a.name}</strong>
                <span>{date(a.last)}</span>
                <span>{fmt(a.reports)}</span>
                <span>{fmt(a.deliveries)}</span>
                <span>
                  {a.known ? fmt(a.tonnes) + ' t' : a.raw == null ? '—' : ''}
                  {a.raw != null && <small>{fmt(a.raw)} as listed</small>}
                </span>
                <FolderOpen />
              </button>
            ))}
          </>
        )}
      </div>
      {rows.length > 0 && (
        <p className="hint">
          {'Totals include every saved report. Check assumed weight units in each report.'}
        </p>
      )}
    </>
  )
}
