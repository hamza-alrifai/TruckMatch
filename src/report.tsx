import { useState } from 'react'
import { ArrowRight, Check, ChevronRight, CircleAlert, FileDown, Pencil, Unlink2 } from 'lucide-react'
import {
  type Session,
  type Line,
  type Summary,
  type Trip,
  type Source,
  conflicts,
  plateKey,
  columnName,
  type Breakdown,
  breakdown,
  trips,
} from './data'
import { reasons } from './excel'
import { MixPanel, type MixSettings } from './MixPanel'
import { Empty, fmt, Modal, Pager, SearchBox } from './ui'

function Details({ src, trip }: { src: Source; trip: Trip }) {
  const sh = src.sheets[src.columns.sheet]
  const labels = sh.rows.find((r) => r.n === src.columns.header)?.cells || []
  const data = sh.rows.find((r) => r.n === trip.row)?.cells || []
  return (
    <div className="detail">
      <h3>{trip.customer || 'Master file'}</h3>
      <small>
        {src.name} · {sh.name} · {'Row'} {trip.row}
      </small>
      <dl>
        {data.map(
          (v, i) =>
            v && (
              <div key={i}>
                <dt>{labels[i] || columnName(i)}</dt>
                <dd dir="auto">{v}</dd>
              </div>
            ),
        )}
      </dl>
    </div>
  )
}
function Compare({
  selected,
  session,
  lines,
  save,
  close,
}: {
  selected: Line
  session: Session
  lines: Line[]
  save: (s: Session) => void
  close: () => void
}) {
  const linked = !!(selected.master && selected.receipt)
  const trip = (selected.master || selected.receipt)!
  const register = !!session.master.columns.register
  const others: Line[] =
    linked || !trip.key || selected.reason === 'noCustomer'
      ? []
      : register
        ? trips(session.master)
            .filter((m) => m.key === trip.key)
            .map((master) => ({ master, reason: 'plate' as const }))
        : lines.filter((l) =>
            selected.master
              ? !l.master && !l.receipt?.missingParty && l.receipt?.key === trip.key
              : !l.receipt && l.master?.key === trip.key,
          )
  const [choice, set] = useState(others.length === 1 ? 0 : -1)
  const m = selected.master || others[choice]?.master,
    r = selected.receipt || others[choice]?.receipt
  function confirm() {
    if (!m || !r) return
    save({
      ...session,
      decisions: { ...session.decisions, [register ? r.id : m.id]: linked ? null : register ? m.id : r.id },
    })
    close()
  }
  return (
    <Modal wide title={'Truck' + ' ' + (trip.plate || '—') + ' · ' + reasons[selected.reason]} close={close}>
      {!!others.length && (
        <p>
          {register
            ? selected.reason === 'duplicate'
              ? 'This truck and ticket already appear in the report. Confirm only if this is a separate delivery.'
              : 'Check the transporter and truck number before confirming.'
            : 'Check the source rows before confirming. Each row can be used once.'}
        </p>
      )}
      {!linked && !others.length && (
        <p>
          {selected.reason === 'noCustomer'
            ? 'This row needs a customer. Check the customer column or use one name for this file.'
            : register
              ? 'This truck number could not be found in the register. Check the source files.'
              : 'There is no free row with this truck number in the other list. Check the files or remove an existing match to change it.'}
        </p>
      )}
      {others.length > 1 && (
        <label>
          {'Which row belongs to this delivery?'}
          <select value={choice} onChange={(e) => set(+e.target.value)}>
            <option value={-1}>{'Choose a row to compare'}</option>
            {others.map((l, i) => {
              const a = (l.master || l.receipt)!
              return (
                <option key={i} value={i}>
                  {[a.carrier || a.customer || 'Master', 'Row ' + a.row, a.ticket, a.date, a.rawAmount]
                    .filter(Boolean)
                    .join(' · ')}
                </option>
              )
            })}
          </select>
        </label>
      )}
      <div className="detailGrid">
        {m && <Details trip={m} src={session.master} />}
        {r && <Details trip={r} src={session.customers.find((f) => f.id === r.file)!} />}
      </div>
      {!register && !linked && m && r && conflicts(m, r) && (
        <p className="warning">
          <CircleAlert />
          {'Some details differ. Only confirm if these are the same delivery.'}
        </p>
      )}
      <div className="modalActions">
        <button className="outline" onClick={close}>
          {'Close'}
        </button>
        {m && r && (
          <button className={linked ? 'outline danger' : 'primary'} onClick={confirm}>
            {linked ? (
              <>
                <Unlink2 />
                {'Remove match'}
              </>
            ) : (
              <>
                <Check />
                {'Confirm match'}
              </>
            )}
          </button>
        )}
      </div>
    </Modal>
  )
}
type GroupBy = 'Customer' | 'Transporter' | 'Material' | 'Truck'
const groupKeys: Record<GroupBy, (master: Trip, receipt: Trip) => string> = {
  Customer: (_, r) => r.customer,
  Transporter: (m) => m.carrier,
  Material: (_, r) => r.material,
  Truck: (m) => m.key,
}
function totals(g?: Breakdown) {
  if (!g || (g.raw === null && g.tonnes === null)) return '—'
  const values = []
  if (g.raw != null) values.push(fmt(g.raw))
  if (g.tonnes != null) values.push(fmt(g.tonnes) + ' t')
  return values.join(' / ') + (g.missing ? ' *' : '')
}
function RegisterSummary({
  summary,
  lines,
  select,
  byCarrier,
}: {
  summary: Summary
  lines: Line[]
  select: (key: GroupBy, value: string) => void
  byCarrier: () => void
}) {
  const [key, set] = useState<GroupBy>('Customer')
  const [page, go] = useState(0)
  const info = summary.register!
  const rows = breakdown(lines, groupKeys[key])
  const overall = breakdown(lines, () => 'All')[0]
  const offset = Math.min(page, Math.max(0, Math.ceil(rows.length / 8) - 1))
  return (
    <>
      <div className="summaryHeading">
        <h3>Matched deliveries</h3>
        <div className="segments" aria-label="Group deliveries by" role="group">
          {(Object.keys(groupKeys) as GroupBy[]).map((k) => (
            <button
              key={k}
              onClick={() => {
                set(k)
                go(0)
              }}
              aria-pressed={key === k}
            >
              {k}
            </button>
          ))}
        </div>
      </div>
      <section className="panel list totals">
        <div className="registryRow labels">
          <span>{key === 'Customer' ? 'Customer / transporter' : key}</span>
          <span>Trips</span>
          <span>Trucks</span>
          <span>Quantity</span>
        </div>
        {rows.slice(offset * 8, offset * 8 + 8).map((g) => (
          <button className="registryRow" key={g.name} onClick={() => select(key, g.name)}>
            <strong>{g.name}</strong>
            <b>{fmt(g.count)}</b>
            <span>{fmt(g.trucks)}</span>
            <span>{totals(g)}</span>
            <ArrowRight />
          </button>
        ))}
        <div className="registryRow total">
          <strong>Total</strong>
          <b>{fmt(summary.matched)}</b>
          <b>{fmt(info.active)}</b>
          <b>{totals(overall)}</b>
        </div>
        <Pager page={offset} size={8} count={rows.length} setPage={go} />
      </section>
      <div className="registerInfo">
        <span>
          {info.mixed
            ? 'Tonnes and quantities without units are shown separately.'
            : summary.unit === 't'
              ? 'Weights are shown in tonnes.'
              : 'Quantities are shown as listed in the delivery files.'}
          {!!summary.missing && ' * Some quantities are missing.'}
        </span>
        {!!info.byCarrier && (
          <button className="link" onClick={byCarrier}>
            View {info.byCarrier} matched by transporter <ArrowRight />
          </button>
        )}
      </div>
    </>
  )
}

export function Results({
  target,
  onTarget,
  session,
  summary,
  lines,
  save,
  exportFile,
  edit,
  review,
}: {
  session: Session
  summary: Summary
  lines: Line[]
  save: (s: Session) => void
  exportFile: () => void
  edit: () => void
  review: boolean
} & MixSettings) {
  const [mix, showMix] = useState(false)
  const [tab, changeTab] = useState(review ? 'review' : 'all'),
    [q, search] = useState(''),
    [page, setPage] = useState(0),
    [chosen, choose] = useState<Line>()
  const [customerOnly, setCustomerOnly] = useState(false)
  const [group, groupBy] = useState<GroupBy | 'carrier'>('Customer')
  const info = summary.register
  function filterGroup(key: GroupBy | 'carrier', value: string) {
    search(value)
    groupBy(key)
    setCustomerOnly(true)
    setPage(0)
    changeTab('all')
    requestAnimationFrame(() => document.querySelector('.tabs')?.scrollIntoView({ block: 'center' }))
  }
  const [renaming, rename] = useState(false),
    [title, setTitle] = useState(session.name)
  const query = q.toLowerCase().trim(),
    key = plateKey(query)
  const filtered = lines.filter(({ master: m, receipt: r, reason }) =>
    customerOnly
      ? info
        ? group === 'carrier'
          ? reason === 'carrier'
          : m && r && (groupKeys[group](m, r) || 'Unspecified').toLowerCase() === query
        : r?.customer.toLowerCase() === query
      : (tab === 'all' || (tab === 'matched') === !!(m && r)) &&
        (!query ||
          (key && (m || r)!.key.includes(key)) ||
          [m?.plate, r?.plate, m?.carrier, r?.customer, r?.material, m?.ticket, r?.ticket].some((s) =>
            s?.toLowerCase().includes(query),
          )),
  )
  const chunk = 30,
    offset = Math.min(page, Math.max(0, Math.ceil(filtered.length / chunk) - 1))
  const masterLabel = summary.unit === 't' ? 'Master (t)' : 'Master qty.'
  const label = summary.unit === 't' ? 'Tonnes' : 'Quantity'
  return (
    <>
      {session.sample && (
        <div className="notice">{'Sample report · For practice only. Changes won’t be saved.'}</div>
      )}
      <div className="resultHeader">
        <div>
          <div className="inline">
            <h2 dir="auto">{session.name}</h2>
            <button
              className="icon"
              aria-label={'Rename report'}
              onClick={() => {
                setTitle(session.name)
                rename(true)
              }}
            >
              <Pencil />
            </button>
          </div>
          <p>
            {info ? (
              <>
                {fmt(summary.matched)} of {fmt(lines.length)} deliveries matched · {info.active} of{' '}
                {info.total} trucks active
              </>
            ) : (
              <>
                {fmt(summary.matched)} matched out of {fmt(summary.masterRows)} master rows
              </>
            )}
          </p>
        </div>
        <div className="inline">
          <button className="outline" onClick={edit}>
            {'Edit files'}
          </button>
          <button className="primary" onClick={exportFile}>
            <FileDown />
            {'Save Excel report'}
          </button>
        </div>
      </div>
      <div className="reportMix">
        <button className="link" onClick={() => showMix(true)}>
          Material mix by customer
        </button>
        {summary.assumedTonnes && (
          <span>Tonnes assumed for unlabeled aggregate quantities. Check the weight unit in Edit files.</span>
        )}
      </div>
      {mix && (
        <Modal title="Material mix by customer" wide close={() => showMix(false)}>
          <MixPanel report target={target} onTarget={onTarget} items={[summary]} />
        </Modal>
      )}
      {info ? (
        <RegisterSummary
          summary={summary}
          lines={lines}
          select={filterGroup}
          byCarrier={() => filterGroup('carrier', 'Truck + transporter')}
        />
      ) : (
        <>
          <section className="panel list totals">
            <div className="accountRow labels">
              <span>{'Customer'}</span>
              <span>{'Matched'}</span>
              <span>{masterLabel}</span>
              <span>{'Customer qty.'}</span>
              <span>{'Unmatched customer rows'}</span>
            </div>
            {summary.accounts.map((a) => (
              <button
                key={a.name}
                className="accountRow"
                onClick={() => {
                  search(a.name)
                  setCustomerOnly(true)
                  changeTab('all')
                  setPage(0)
                  document.querySelector('.tabs')?.scrollIntoView({ block: 'center' })
                }}
              >
                <strong dir="auto">{a.name}</strong>
                <b>{fmt(a.count)}</b>
                <span>
                  {fmt(a.count > a.missing ? a.total : null)}
                  {a.missing ? ' *' : ''}
                </span>
                <span>
                  {a.receiptTonnes != null && (
                    <>
                      {fmt(a.receiptTonnes)} {'t'}
                    </>
                  )}
                  {a.receiptUnits != null && (
                    <>
                      {a.receiptTonnes != null && <br />}
                      {fmt(a.receiptUnits)} {'as listed'}
                    </>
                  )}
                  {a.receiptMissing === a.count ? '—' : a.receiptMissing ? ' *' : ''}
                </span>
                <span>{fmt(a.review)}</span>
                <ArrowRight className="flip" />
              </button>
            ))}
            <div className="accountRow total">
              <strong>{'Matched total'}</strong>
              <b>{fmt(summary.matched)}</b>
              <b>{fmt(summary.matched > summary.missing ? summary.total : null)}</b>
            </div>
          </section>
          <div className="hint">
            {summary.unit === 't'
              ? 'Quantities cover matched rows. Kilograms are converted to tonnes.'
              : 'Master quantities are shown as listed. Totals cover matched rows.'}
            {(!!summary.missing || summary.accounts.some((a) => a.receiptMissing)) && (
              <span className="warnText"> * {'Some quantities are missing.'}</span>
            )}
          </div>
        </>
      )}
      <div className="toolbar tabs">
        <div role="group" className="segments">
          {(
            [
              ['all', 'All rows', lines.length],
              ['matched', 'Matched', summary.matched],
              ['review', 'Review', summary.review],
            ] as const
          ).map(([v, label, count]) => (
            <button
              key={v}
              aria-pressed={tab === v}
              onClick={() => {
                changeTab(v)
                setCustomerOnly(false)
                setPage(0)
                search('')
              }}
            >
              {label} <b>{fmt(count)}</b>
            </button>
          ))}
        </div>
        <SearchBox
          value={q}
          set={(v) => {
            setCustomerOnly(false)
            search(v)
            setPage(0)
          }}
          placeholder={'Truck, ticket or customer'}
        />
      </div>
      <div className="panel list">
        {!filtered.length ? (
          <Empty title={tab === 'review' && !query ? 'No rows left to review' : 'No matching rows'} />
        ) : (
          <>
            <div className="tripRow labels">
              <span>{'Truck no.'}</span>
              <span>{'Customer'}</span>
              <span>{'Date / ticket'}</span>
              <span>{label}</span>
              <span>{'Status'}</span>
            </div>
            {filtered.slice(offset * chunk, offset * chunk + chunk).map((l, i) => {
              const { master: m, receipt: r, reason } = l,
                both = m && r
              return (
                <button className="tripRow" key={i} onClick={() => choose(l)}>
                  <strong>{(m || r)!.plate || '—'}</strong>
                  <span dir="auto">
                    {r?.customer || '—'}
                    {info && <small>{m?.carrier}</small>}
                  </span>
                  <span>
                    {m?.date || r?.date || '—'}
                    <small>{m?.ticket || r?.ticket}</small>
                  </span>
                  <span>
                    {fmt(info ? r?.amount : m?.amount)}
                    {info?.mixed && r?.unit !== 'raw' ? ' t' : ''}
                    {info && <small>{r?.material}</small>}
                  </span>
                  <span className={'pill ' + (both ? 'green' : 'orange')}>
                    {both && reason !== 'manual' && reason !== 'carrier' ? 'Matched' : reasons[reason]}
                  </span>
                  <ChevronRight className="flip" />
                </button>
              )
            })}
            <Pager count={filtered.length} size={chunk} page={offset} setPage={setPage} />
          </>
        )}
      </div>
      {chosen && (
        <Compare
          session={session}
          selected={chosen}
          lines={lines}
          close={() => choose(undefined)}
          save={save}
        />
      )}
      {renaming && (
        <Modal title={'Rename report'} close={() => rename(false)}>
          <label>
            {'Report name'}
            <input autoFocus value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div className="modalActions">
            <button
              className="primary"
              disabled={!title.trim()}
              onClick={() => {
                save({ ...session, name: title.trim() })
                rename(false)
              }}
            >
              {'Save'}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
