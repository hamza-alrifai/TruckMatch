import { useState, useMemo, useRef } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  FileSpreadsheet,
  LockKeyhole,
  Plus,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  type Source,
  type Columns,
  type Sheet,
  columnName,
  detect,
  detectHeader,
  detectUnit,
  suggestCustomer,
  trips,
} from './data'
import { fmt, Modal, SheetIcon } from './ui'
export function runWorker(data: object): Promise<any> {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./worker.js')
    const fail = () => {
      worker.terminate()
      reject(new Error('Spreadsheet'))
    }
    worker.onerror = fail
    worker.onmessage = (event) => {
      worker.terminate()
      if (event.data.error) fail()
      else resolve(event.data)
    }
    worker.postMessage(data)
  })
}
type Draft = { master?: Source; customers: Source[]; sample?: boolean }
export type { Draft }
function Picker({ master, add, filled }: { master: boolean; add: (list: File[]) => void; filled: boolean }) {
  const [over, setOver] = useState(false),
    input = useRef<HTMLInputElement>(null)
  return (
    <div
      className={'drop ' + (filled ? 'another ' : '') + (over ? 'over' : '')}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        add(Array.from(e.dataTransfer.files))
      }}
    >
      <input
        ref={input}
        hidden
        type="file"
        accept=".xlsx,.xls,.xlsm,.xlsb,.csv"
        multiple={!master}
        onChange={(e) => {
          add(Array.from(e.target.files || []))
          e.target.value = ''
        }}
      />
      {filled ? (
        <button className="link" onClick={() => input.current?.click()}>
          <Plus />
          {'Add more customer files'}
        </button>
      ) : (
        <>
          <div className={'paper ' + (master ? '' : 'multiple')}>
            <FileSpreadsheet />
          </div>
          <button className="primary" onClick={() => input.current?.click()}>
            <Upload />
            {master ? 'Choose master file' : 'Choose customer files'}
          </button>
          <p>{master ? 'or drop the file here' : 'or drop files here'}</p>
        </>
      )}
    </div>
  )
}
function Mapping({
  source,
  onSave,
  close,
}: {
  source: Source
  onSave: (next: Source) => void
  close: () => void
}) {
  const [c, update] = useState(source.columns)
  const sheet = source.sheets[c.sheet],
    rows = sheet.rows
  const head = rows.find((r) => r.n === c.header)?.cells || []
  const data = rows.filter((r) => r.n > c.header)
  const cols = Math.max(head.length, ...data.slice(0, 30).map((r) => r.cells.length))
  const indices = Array.from({ length: cols }, (_, i) => i)
  const keys = (['truck', 'amount', 'date', 'ticket', 'party', 'carrier', 'material'] as const).filter(
    (k) => k !== 'party' || !!source.customer,
  )
  const chosen = keys.map((k) => c[k] ?? -1).filter((v) => v >= 0)
  const duplicate = new Set(chosen).size !== chosen.length
  const matches = useMemo(() => trips({ ...source, columns: c }), [source, c])
  const usable = matches.filter((m) => m.key)
  const titles = {
    truck: 'Truck number',
    amount: 'Net weight or quantity',
    date: 'Delivery date',
    ticket: 'Ticket or reference',
    party: 'Customer name in each row',
    carrier: 'Transporter',
    material: 'Material or size',
  }
  function select(k: (typeof keys)[number], v: number) {
    const next = { ...c, [k]: v }
    if (k === 'amount' || ((k === 'truck' || k === 'material') && c.unitBasis !== 'manual'))
      Object.assign(next, detectUnit(sheet, c.header, next.amount, next.truck, next.material))
    update(next)
  }
  function confirm() {
    const old = suggestCustomer(source.name, source.sheets, source.columns)
    const changed = source.customer && source.customer === old && source.columns.sheet !== c.sheet
    onSave({
      ...source,
      columns: c,
      customer: changed ? suggestCustomer(source.name, source.sheets, c) : source.customer,
    })
    close()
  }
  return (
    <Modal wide title={'Check columns'} close={close}>
      <p className="filename" dir="auto">
        {source.name}
      </p>
      <div className="mapping">
        <label>
          {'Sheet'}
          <select value={c.sheet} onChange={(e) => update(detect(source.sheets, +e.target.value))}>
            {source.sheets.map((s, i) => (
              <option value={i} key={i}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {'Row with column names'}
          <select value={c.header} onChange={(e) => update(detectHeader(sheet, c.sheet, +e.target.value))}>
            <option value={0}>{'No header row'}</option>
            {rows.slice(0, Math.max(200, rows.findIndex((r) => r.n === c.header) + 1)).map((r) => (
              <option key={r.n} value={r.n}>
                {r.n} · {r.cells.filter(Boolean).join(' · ').slice(0, 70)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="preview">
        <table>
          <thead>
            <tr>
              <th>#</th>
              {indices.map((i) => (
                <th key={i} className={c.truck === i ? 'highlight' : ''}>
                  {columnName(i)} · {head[i]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.slice(0, 4).map((r) => (
              <tr key={r.n}>
                <th>{r.n}</th>
                {indices.map((i) => (
                  <td key={i} className={c.truck === i ? 'highlight' : ''}>
                    {r.cells[i]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mapping">
        {keys.map((k) => (
          <label key={k}>
            {titles[k]}
            {k === 'truck' ? ' *' : ''}
            <select value={c[k] ?? -1} onChange={(e) => select(k, +e.target.value)}>
              <option value={-1}>
                {k === 'truck' ? 'Choose a column' : k === 'party' ? 'Enter one customer name' : 'Not used'}
              </option>
              {indices.map((i) => (
                <option key={i} value={i}>
                  {columnName(i)} · {head[i] || data[0]?.cells[i] || '—'}
                </option>
              ))}
            </select>
          </label>
        ))}
        {c.amount >= 0 && (
          <label>
            {'Weight unit'}
            <select
              value={c.unit}
              onChange={(e) => update({ ...c, unit: e.target.value as Columns['unit'], unitBasis: 'manual' })}
            >
              <option value="raw">{'As written (no conversion)'}</option>
              <option value="t">{'Tonnes (t / MT)'}</option>
              <option value="kg">{'Kilograms (kg)'}</option>
            </select>
          </label>
        )}
      </div>
      <div className="modalActions">
        <span className="grow">
          {duplicate
            ? 'Choose different columns.'
            : c.truck < 0
              ? 'Choose the truck number column.'
              : fmt(usable.length) + ' ' + 'rows with truck numbers'}
        </span>
        <button className="primary" disabled={duplicate || !usable.length} onClick={confirm}>
          {'Use these columns'}
        </button>
      </div>
    </Modal>
  )
}
function FileEntry({
  s,
  isMaster,
  update,
  remove,
  edit,
  duplicate,
  sample,
}: {
  s: Source
  sample?: boolean
  isMaster: boolean
  update: (s: Source) => void
  remove: () => void
  edit: () => void
  duplicate: boolean
}) {
  const c = s.columns,
    sheet = s.sheets[c.sheet]
  const ready = useMemo(() => trips(s).filter((tr) => tr.key), [s.sheets, c])
  const names = new Set(ready.map((r) => r.customer).filter(Boolean))
  const title = sheet.rows.find((r) => r.n === c.header)?.cells[c.truck] || columnName(c.truck)
  return (
    <div className="fileEntry">
      <div className="inline">
        <SheetIcon />
        <strong dir="auto">{s.name}</strong>
        {!sample && (
          <button className="icon danger" aria-label={'Remove file' + ' ' + s.name} onClick={remove}>
            <Trash2 />
          </button>
        )}
      </div>
      {isMaster && (
        <label>
          Master file type
          <select
            value={c.register ? 'register' : 'deliveries'}
            onChange={(e) => update({ ...s, columns: { ...c, register: e.target.value === 'register' } })}
          >
            <option value="register">Truck register · many trips per truck</option>
            <option value="deliveries">Delivery list · one row per trip</option>
          </select>
        </label>
      )}
      {!isMaster && (c.party ?? -1) >= 0 && (
        <p>
          <b>{names.size === 1 ? [...names][0] : names.size + ' customer names'}</b> from{' '}
          {sheet.rows.find((r) => r.n === c.header)?.cells[c.party!] || columnName(c.party!)}.{' '}
          <button className="link" onClick={() => update({ ...s, columns: { ...c, party: -1 } })}>
            Use one name instead
          </button>
        </p>
      )}
      {!isMaster && (c.party ?? -1) < 0 && (
        <label>
          {'Customer name'}
          <input
            value={s.customer}
            onChange={(e) => update({ ...s, customer: e.target.value })}
            maxLength={140}
            placeholder={'Enter a name'}
          />
        </label>
      )}
      {s.sheets.length > 1 && (
        <p className="sheetChoice">
          {'Selected sheet'} · <b>{sheet.name}</b> · 1 of {s.sheets.length} sheets used
        </p>
      )}
      {!ready.length || duplicate ? (
        <p className="warning">
          <CircleAlert />
          {duplicate
            ? 'This sheet was already added. Choose another sheet or remove this file.'
            : 'Select the column that has truck numbers.'}
        </p>
      ) : (
        <>
          <p className="fileOk">
            <CheckCircle2 />
            {fmt(ready.length)} {'rows'} · {title} ·{' '}
            {ready
              .slice(0, 2)
              .map((r) => r.plate)
              .join(', ')}
          </p>
          <small>
            {isMaster && c.register
              ? new Set(ready.map((r) => r.key)).size +
                ' distinct trucks. Quantities come from the customer files.'
              : c.amount < 0
                ? 'No quantity column selected'
                : (sheet.rows.find((r) => r.n === c.header)?.cells[c.amount] || columnName(c.amount)) +
                  ' · ' +
                  (c.unitBasis === 'assumed' ? 'tonnes assumed' : c.unit === 'raw' ? 'as written' : c.unit)}
          </small>
          {c.amount >= 0 && !(isMaster && c.register) && (
            <label>
              Weight unit
              <select
                value={c.unit}
                onChange={(e) =>
                  update({
                    ...s,
                    columns: { ...c, unit: e.target.value as Columns['unit'], unitBasis: 'manual' },
                  })
                }
              >
                <option value="t">Tonnes (t / MT)</option>
                <option value="kg">Kilograms (kg)</option>
                <option value="raw">As written (no conversion)</option>
              </select>
            </label>
          )}
        </>
      )}
      <button className="link" onClick={edit}>
        <Settings2 />
        {'Check columns'}
      </button>
    </div>
  )
}
export function UploadPage({
  draft,
  set,
  submit,
  busy,
  alert,
}: {
  draft: Draft
  set: (d: Draft) => void
  submit: (d: Draft) => void
  busy: (s: string) => void
  alert: (message: string) => void
}) {
  const { master, customers, sample } = draft
  const [editing, edit] = useState<Source>()
  const all = master ? [master, ...customers] : customers
  const repeated = (s: Source) =>
    all.some(
      (x) =>
        x.id !== s.id &&
        x.fingerprint === s.fingerprint &&
        x.sheets[x.columns.sheet].name === s.sheets[s.columns.sheet].name,
    )
  const counts = useRef(new WeakMap<Columns, boolean>())
  function usable(s: Source) {
    if (!counts.current.has(s.columns))
      counts.current.set(
        s.columns,
        trips(s).some((tr) => tr.key),
      )
    return counts.current.get(s.columns)
  }
  const valid = Boolean(
    master &&
    customers.length &&
    customers.every((s) => (s.columns.party ?? -1) >= 0 || s.customer.trim()) &&
    all.every((s) => !repeated(s) && s.columns.truck >= 0 && usable(s)),
  )
  function update(s: Source) {
    set(
      s.id === master?.id
        ? { ...draft, master: s }
        : { ...draft, customers: customers.map((x) => (x.id === s.id ? s : x)) },
    )
  }
  function remove(s: Source) {
    set(
      s.id === master?.id
        ? { ...draft, master: undefined }
        : { ...draft, customers: customers.filter((x) => x.id !== s.id) },
    )
  }
  async function load(files: File[], isMaster: boolean) {
    if (!files.length) return
    if (isMaster && files.length > 1) return alert('Choose one master file.')
    const loaded: Source[] = [],
      failed: string[] = []
    for (const file of files) {
      busy('Reading ' + file.name)
      try {
        if (!/\.(xlsx|xls|xlsb|xlsm|csv)$/i.test(file.name) || file.name.startsWith('~$'))
          throw Error('format')
        const { sheets, fingerprint }: { sheets: Sheet[]; fingerprint: string } = await runWorker({
          action: 'load',
          file,
        })
        const columns = detect(sheets)
        loaded.push({
          id: crypto.randomUUID(),
          name: file.name,
          sheets,
          columns,
          fingerprint,
          customer: isMaster ? '' : suggestCustomer(file.name, sheets, columns),
        })
      } catch {
        failed.push(file.name)
      }
    }
    busy('')
    if (loaded.length)
      set(isMaster ? { ...draft, master: loaded[0] } : { ...draft, customers: [...customers, ...loaded] })
    if (failed.length)
      alert(
        'Could not read these files. Try saving an unlocked copy as Excel (.xlsx) or CSV.' +
          '\n' +
          failed.join('\n'),
      )
    else if (
      loaded.length === 1 &&
      (loaded[0].columns.truck < 0 ||
        (loaded[0].sheets.length > 1 &&
          !/^(?:all|combined|consolidated)\b/i.test(loaded[0].sheets[loaded[0].columns.sheet].name.trim())))
    )
      edit(loaded[0])
  }
  return (
    <>
      {sample && <div className="notice">{'Practice with sample files. This report won’t be saved.'}</div>}
      <div className="fileGrid">
        {[true, false].map((m) => {
          const rows = m ? (master ? [master] : []) : customers
          return (
            <section className="panel upload" key={String(m)}>
              <h2>
                <span className="step">{m ? 1 : 2}</span>
                {m ? 'Master file' : 'Customer files'}
              </h2>
              <p>
                {m ? 'A truck register or a list of deliveries.' : 'One or more files from your customers.'}
              </p>
              {rows.map((s) => (
                <FileEntry
                  sample={sample}
                  key={s.id}
                  s={s}
                  duplicate={repeated(s)}
                  isMaster={m}
                  remove={() => remove(s)}
                  update={update}
                  edit={() => edit(s)}
                />
              ))}
              {(!m || !master) && !sample && (
                <Picker master={m} filled={!!rows.length} add={(files) => load(files, m)} />
              )}
            </section>
          )
        })}
      </div>
      <div className="runBar">
        <div className="inline">
          <LockKeyhole />
          {'Excel and CSV files stay on this computer.'}
        </div>
        <button className="primary" disabled={!valid} onClick={() => submit(draft)}>
          {'Match deliveries'}
          <ArrowRight className="flip" />
        </button>
      </div>
      {editing && <Mapping source={editing} close={() => edit(undefined)} onSave={update} />}
    </>
  )
}
