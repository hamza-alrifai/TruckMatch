import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import type { Summary } from './data'
import { combineMix, DEFAULT_TARGET, share, totalMix, type Mix } from './mix'
import { Modal, fmt, Pager } from './ui'

const other = (n: number) => +(100 - n).toFixed(2)
const tonnes = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
export type MixSettings = { target: number; onTarget: (target: number) => void }

function TargetEditor({ target, onTarget, close }: MixSettings & { close: () => void }) {
  const [values, set] = useState([String(target), String(other(target))])
  const valid = values.every((v) => v !== '' && Number.isFinite(+v) && +v >= 0 && +v <= 100)
  function update(i: number, v: string) {
    const paired = v === '' || +v < 0 || +v > 100 ? '' : String(other(+v))
    set(i === 0 ? [v, paired] : [paired, v])
  }
  return (
    <Modal title="Edit material target" close={close}>
      <p>Set the share of each size by weight. This target applies to all customers on this computer.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) {
            onTarget(+values[0])
            close()
          }
        }}
      >
        <div className="inline targetFields">
          {['20 mm', '10 mm'].map((label, i) => (
            <label key={label}>
              {label} (%)
              <input
                required
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={values[i]}
                onChange={(e) => update(i, e.target.value)}
              />
            </label>
          ))}
        </div>
        <div className="modalActions">
          <button className="link" type="button" onClick={() => update(0, String(DEFAULT_TARGET))}>
            Reset to 60 / 40
          </button>
          <span className="grow" />
          <button className="outline" type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={!valid}>
            Save target
          </button>
        </div>
      </form>
    </Modal>
  )
}

function MixRow({ row, target, extra }: { row: Mix; target: number; extra: boolean }) {
  const fraction = share(row)
  const pct = fraction === null ? null : +(fraction * 100).toFixed(2)
  return (
    <tr>
      <th scope="row">{row.name}</th>
      <td>{tonnes(row.twenty)}</td>
      <td>{tonnes(row.ten)}</td>
      {extra && <td>{tonnes(row.other)}</td>}
      <td>
        {pct === null ? (
          '—'
        ) : (
          <div className="splitBar">
            <strong>{fmt(pct)}%</strong>
            <svg
              role="img"
              aria-label={
                fmt(pct) + '% 20 mm and ' + fmt(other(pct)) + '% 10 mm. Target ' + target + '% 20 mm.'
              }
              viewBox="0 0 100 16"
              preserveAspectRatio="none"
            >
              <rect y={3} width={100} height={10} fill="#edb344" />
              <rect y={3} width={pct} height={10} fill="#0b7358" />
              <path
                d={'M' + target + ' 0v16'}
                stroke="white"
                strokeWidth="5"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={'M' + target + ' 0v16'}
                stroke="#173931"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <strong>{fmt(other(pct))}%</strong>
          </div>
        )}
      </td>
    </tr>
  )
}

export function MixPanel({
  items,
  target,
  onTarget,
  report = false,
}: MixSettings & { items: Summary[]; report?: boolean }) {
  const [selected, select] = useState('')
  const [editing, edit] = useState(false)
  const [page, go] = useState(0)
  const filtered = items.some((s) => s.id === selected) ? items.filter((s) => s.id === selected) : items
  const rows = combineMix(filtered)
  const total = totalMix(rows)
  const extra = rows.some((r) => r.other !== 0)
  const size = 10
  const offset = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1))
  return (
    <section className={report ? 'mixPanel' : 'panel mixPanel'}>
      <div className="mixHeading">
        <div>
          {!report && <h2>Material mix by customer</h2>}
          <p className="mixTarget">
            Target <b>20 mm · {target}%</b>
            <b>10 mm · {other(target)}%</b>
          </p>
        </div>
        <div className="inline">
          {!report && items.length > 1 && (
            <select
              aria-label="Reports for material mix"
              value={selected}
              onChange={(e) => {
                select(e.target.value)
                go(0)
              }}
            >
              <option value="">All saved reports</option>
              {items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <button className="outline" onClick={() => edit(true)}>
            <SlidersHorizontal />
            Edit target
          </button>
        </div>
      </div>
      {rows.length > 0 ? (
        <>
          <div className="mixScroll">
            <table className="mixTable">
              <thead>
                <tr>
                  <th scope="col">Customer</th>
                  <th scope="col">20 mm (t)</th>
                  <th scope="col">10 mm (t)</th>
                  {extra && <th scope="col">Other (t)</th>}
                  <th scope="col">
                    <div className="mixLegend">
                      <span>20 mm</span>
                      <span>10 mm</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(offset * size, offset * size + size).map((row) => (
                  <MixRow key={row.name} row={row} target={target} extra={extra} />
                ))}
              </tbody>
              <tfoot>
                <MixRow row={total} target={target} extra={extra} />
              </tfoot>
            </table>
          </div>
          <Pager count={rows.length} page={offset} setPage={go} size={size} />
          <p className="mixNote">
            Only matched 20 mm and 10 mm tonnes count toward the percentages. The line marks the target.
            {extra && ' Other includes unrecognized or conflicting sizes.'}
            {total.excluded > 0 &&
              ' Excluded ' +
                fmt(total.excluded) +
                (total.excluded === 1 ? ' delivery' : ' deliveries') +
                ' with missing weight or unknown units.'}
            {filtered.some((s) => s.assumedTonnes) &&
              ' Unlabeled aggregate quantities are treated as tonnes.'}
          </p>
        </>
      ) : (
        <p className="mixNote">
          Match deliveries with a material size and weight to see each customer’s split.
        </p>
      )}
      {editing && <TargetEditor target={target} onTarget={onTarget} close={() => edit(false)} />}
    </section>
  )
}
