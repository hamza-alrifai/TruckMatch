import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CircleHelp,
  FilePlus2,
  FolderClosed,
  HardDrive,
  LayoutDashboard,
  LoaderCircle,
  Plus,
  Trash2,
  UsersRound,
} from 'lucide-react'
import { type Session, type Summary, type Source, analyze, fileLabel, registerTitle } from './data'
import { type Draft, UploadPage, runWorker } from './upload'
import { samples } from './sample'
import { Dashboard, Reports, Customers } from './home'
import { DEFAULT_TARGET } from './mix'
import { Results } from './report'
import { Modal, date } from './ui'
import { listReports, getReport, storeReport } from './storage'
import './style.css'
declare global {
  interface Window {
    desktop: { mac: boolean; save: (bytes: Uint8Array, name: string) => Promise<boolean> }
  }
}
type Page = 'home' | 'new' | 'reports' | 'customers' | 'result' | 'customer'
function Help({ close }: { close: () => void }) {
  const steps = [
    [
      'Start a new match',
      'Add the truck register or clearing company’s delivery list, then select one or more customer files. If a workbook has an All sheet, use it once. Invoice tabs may repeat the same trips.',
    ],
    [
      'Check names and columns',
      'Check the master type and the selected sheet. Use Check columns to choose a truck number, ticket, quantity, unit or customer column. For a single customer, you can enter the name instead. Dates use day/month/year when ambiguous.',
    ],
    [
      'Match deliveries',
      'A truck register can match many deliveries per truck. A delivery list pairs one row per trip. Choose Review and open a row to see the original entries and resolve differences.',
    ],
    [
      'Check the material mix',
      'On Dashboard, compare each customer’s 20 mm and 10 mm tonnes. Choose Edit target to change the split for all customers. Use Edit files in a report to check an assumed weight unit.',
    ],
    [
      'Keep your report',
      'Reports and selected sheet data are saved on this computer. Delete them in Saved reports. Use Save Excel report to make a separate copy. Your original files are never changed.',
    ],
  ]
  return (
    <Modal title={'How to use TruckMatch'} close={close}>
      {steps.map(([heading, body], i) => (
        <div className="helpStep" key={i}>
          <span className="step">{i + 1}</span>
          <div>
            <h3>{heading}</h3>
            <p>{body}</p>
          </div>
        </div>
      ))}
      <div className="modalActions">
        <button className="primary" onClick={close}>
          {'Got it'}
        </button>
      </div>
    </Modal>
  )
}
function selectedOnly(src: Source): Source {
  return { ...src, sheets: [src.sheets[src.columns.sheet]], columns: { ...src.columns, sheet: 0 } }
}
function App() {
  const [page, setPage] = useState<Page>('home')
  const [items, history] = useState<Summary[]>([]),
    [draft, files] = useState<Draft>({ customers: [] })
  const [result, show] = useState<ReturnType<typeof analyze>>(),
    [editing, edit] = useState<Session>()
  const [prev, backTo] = useState<Page>('home'),
    [filter, find] = useState<string>(),
    [onlyReview, initialTab] = useState(false)
  const [help, helpOpen] = useState(false),
    [busy, wait] = useState(''),
    [message, alert] = useState(''),
    [toast, say] = useState('')
  const [ask, confirm] = useState<{
    title: string
    text: string
    ok: string
    go: () => void
    danger?: boolean
  }>()
  const [storageError, failed] = useState(false)
  const [target, setTarget] = useState(() => {
    try {
      const t = Number(localStorage.getItem('mixTarget') ?? DEFAULT_TARGET)
      if (Number.isFinite(t) && t >= 0 && t <= 100) return t
    } catch {}
    return DEFAULT_TARGET
  })
  function onTarget(t: number) {
    try {
      localStorage.setItem('mixTarget', String(t))
      setTarget(t)
      say('Material target saved')
    } catch {
      alert('The target could not be saved on this computer.')
    }
  }
  const main = useRef<HTMLElement>(null)
  const nav = [
    { id: 'home', title: 'Dashboard', icon: LayoutDashboard },
    { id: 'new', title: 'New match', icon: FilePlus2 },
    { id: 'reports', title: 'Saved reports', icon: FolderClosed },
    { id: 'customers', title: 'Customers', icon: UsersRound },
  ] as const
  const active = page === 'customer' ? 'customers' : page === 'result' ? 'reports' : page
  const title =
    page === 'result'
      ? 'Match report'
      : page === 'customer'
        ? items.flatMap((s) => s.accounts).find((a) => a.name.toLowerCase() === filter)?.name || 'Customer'
        : page === 'new' && editing
          ? 'Edit files'
          : nav.find((n) => n.id === page)?.title
  function go(p: Page) {
    setPage(p)
    main.current?.scrollTo(0, 0)
  }
  function reports(review = false) {
    find(review ? '#review' : undefined)
    go('reports')
  }
  function start(sample = false) {
    if (sample) {
      const [master, ...customers] = samples()
      files({ master, customers, sample: true })
    } else files({ customers: [] })
    edit(undefined)
    go('new')
  }
  function navigate(p: (typeof nav)[number]['id']) {
    function proceed() {
      if (p === 'new') start()
      else if (p === 'reports') reports()
      else go(p)
    }
    if (page === 'new' && p === 'new' && !draft.sample) return
    if (page === 'new' && !draft.sample && (draft.master || draft.customers.length)) {
      confirm({
        title: 'Leave this match?',
        text: 'Unsaved file selections will be cleared. Your original files and saved reports are safe.',
        ok: 'Leave',
        go: proceed,
      })
    } else proceed()
  }
  useEffect(() => {
    listReports()
      .then(history)
      .catch(() => failed(true))
  }, [])
  useEffect(() => {
    if (toast) {
      const h = setTimeout(() => say(''), 3500)
      return () => clearTimeout(h)
    }
  }, [toast])
  async function open(s: Summary, review = false) {
    try {
      wait('Opening report…')
      show(analyze(await getReport(s.id)))
      backTo(page)
      initialTab(review)
      go('result')
    } catch {
      alert('This report could not be opened.')
    } finally {
      wait('')
    }
  }
  async function persist(s: Session, first = false) {
    const res = analyze(s)
    show(res)
    if (first) {
      initialTab(false)
      if (!editing) backTo('home')
      go('result')
      files({ customers: [] })
      edit(undefined)
    }
    if (s.sample) return
    wait('Saving report…')
    try {
      await storeReport(
        s.id,
        { ...s, master: selectedOnly(s.master), customers: s.customers.map(selectedOnly) },
        res.summary,
      )
      history(await listReports())
      failed(false)
    } catch {
      failed(true)
      alert('This report could not be saved locally. Save an Excel copy before leaving.')
    } finally {
      wait('')
    }
  }
  function submit(d: Draft) {
    if (!d.master) return
    const master = d.master
    const reportName = master.columns.register ? registerTitle(d.customers) : fileLabel(master.name)
    // Register matches use plate, ticket and carrier. Changing only weight units keeps manual links valid.
    const matchingColumns = (f: Source) => {
      const { unit, unitBasis, ...cols } = f.columns
      return JSON.stringify(master.columns.register ? cols : { ...cols, unit })
    }
    const unchanged =
      editing &&
      [editing.master, ...editing.customers].every((old) =>
        [master, ...d.customers].some((f) => old.id === f.id && matchingColumns(old) === matchingColumns(f)),
      ) &&
      d.customers.length === editing.customers.length
    const run = () =>
      persist(
        {
          master,
          customers: d.customers,
          sample: d.sample,
          id: editing?.id || crypto.randomUUID(),
          created: editing?.created || Date.now(),
          name: editing?.name || reportName,
          decisions: unchanged ? editing.decisions : {},
        },
        true,
      )
    if (editing && !unchanged && !d.sample)
      confirm({
        title: 'Update this report?',
        text: 'Matching will run again with the new files or columns. Previous manual decisions in this report will be cleared.',
        ok: 'Update report',
        go: run,
      })
    else if (
      !editing &&
      items.some(
        (i) =>
          i.name === reportName ||
          (!master.columns.register &&
            i.fingerprint === master.fingerprint &&
            i.sheet === master.sheets[master.columns.sheet].name),
      ) &&
      !d.sample
    )
      confirm({
        title: 'Save another report?',
        text: 'This master sheet or report name has already been used. Both reports will count toward dashboard totals. To update the existing report, open it and choose Edit files.',
        ok: 'Save another',
        go: run,
      })
    else run()
  }
  async function exportFile() {
    if (!result) return
    wait('Preparing Excel report…')
    try {
      const bytes = await runWorker({ action: 'export', ...result, target })
      if (await window.desktop.save(new Uint8Array(bytes), result.session.name)) say('Excel report saved')
    } catch {
      alert('Could not save the report. Try a new file name ending in .xlsx and a writable folder.')
    } finally {
      wait('')
    }
  }
  function remove(s: Summary) {
    confirm({
      title: 'Delete report?',
      text:
        s.name +
        '\n' +
        'This removes the saved report and its rows from TruckMatch. Your Excel files are unchanged.',
      ok: 'Delete report',
      danger: true,
      go: async () => {
        try {
          await storeReport(s.id)
          history(await listReports())
          if (page === 'customer') go('customers')
          if (result?.session.id === s.id) show(undefined)
        } catch {
          alert('The report could not be deleted.')
        }
      },
    })
  }
  function editFiles() {
    const s = result!.session
    edit(s)
    files({ master: s.master, customers: s.customers, sample: s.sample })
    go('new')
  }
  return (
    <div className={'app ' + (window.desktop.mac ? 'mac' : '')}>
      <aside>
        <div className="brand" dir="ltr">
          <img src="logo.svg" alt="" />
          TruckMatch
        </div>
        <nav>
          {nav.map(({ id, title, icon: Icon }) => (
            <button key={id} aria-current={active === id ? 'page' : undefined} onClick={() => navigate(id)}>
              <Icon />
              {title}
            </button>
          ))}
        </nav>
        <div className="sideBottom">
          <button onClick={() => helpOpen(true)}>
            <CircleHelp />
            {'How to use'}
          </button>
          <div className="local">
            <HardDrive />
            <span>
              {'Stored locally'}
              <small>{'On this computer'}</small>
            </span>
          </div>
        </div>
      </aside>
      <main ref={main}>
        <div className="wrap">
          <header>
            {(page === 'result' || page === 'customer') && (
              <button
                className="icon"
                onClick={() => go(page === 'result' ? prev : 'customers')}
                aria-label={'Back'}
              >
                <ArrowLeft className="flip" />
              </button>
            )}
            <h1>{title}</h1>
            {page === 'home' && (
              <div className="date">
                <CalendarDays />
                {date(Date.now(), true)}
              </div>
            )}
            {(page === 'reports' || page === 'customers' || (page === 'home' && items.length > 0)) && (
              <button className="primary" onClick={() => start()}>
                <Plus />
                {'New match'}
              </button>
            )}
            {page === 'new' && editing && (
              <button
                className="link"
                onClick={() => {
                  go('result')
                  files({ customers: [] })
                  edit(undefined)
                }}
              >
                {'Cancel editing'}
              </button>
            )}
          </header>
          {storageError && (
            <div className="notice">
              {'Local storage unavailable. Save your work as Excel before closing.'}
            </div>
          )}
          {page === 'home' && (
            <Dashboard
              target={target}
              onTarget={onTarget}
              items={items}
              open={open}
              remove={remove}
              start={start}
              reports={reports}
            />
          )}
          {page === 'new' && (
            <UploadPage draft={draft} set={files} submit={submit} busy={wait} alert={alert} />
          )}
          {(page === 'reports' || page === 'customer') && (
            <Reports key={page + filter} items={items} open={open} remove={remove} filter={filter} />
          )}
          {page === 'customers' && (
            <Customers
              items={items}
              choose={(key) => {
                find(key)
                go('customer')
              }}
            />
          )}
          {page === 'result' && result && (
            <Results
              target={target}
              onTarget={onTarget}
              {...result}
              review={onlyReview}
              edit={editFiles}
              save={persist}
              exportFile={exportFile}
            />
          )}
        </div>
      </main>
      {help && <Help close={() => helpOpen(false)} />}
      {message && (
        <Modal title={'Something went wrong'} close={() => alert('')}>
          <p className="lines">{message}</p>
          <div className="modalActions">
            <button className="primary" onClick={() => alert('')}>
              {'Close'}
            </button>
          </div>
        </Modal>
      )}
      {ask && (
        <Modal title={ask.title} close={() => confirm(undefined)}>
          <p className="lines">{ask.text}</p>
          <div className="modalActions">
            <button className="outline" onClick={() => confirm(undefined)}>
              {'Cancel'}
            </button>
            <button
              className={'primary ' + (ask.danger ? 'red' : '')}
              onClick={() => {
                confirm(undefined)
                ask.go()
              }}
            >
              {ask.danger && <Trash2 />}
              {ask.ok}
            </button>
          </div>
        </Modal>
      )}
      {busy && (
        <div className="busy" role="alert">
          <div className="panel">
            <LoaderCircle />
            {busy}
          </div>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check />
          {toast}
        </div>
      )}
    </div>
  )
}
window.addEventListener('dragover', (e) => e.preventDefault())
window.addEventListener('drop', (e) => e.preventDefault())
createRoot(document.getElementById('root')!).render(<App />)
