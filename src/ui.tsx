import React, { useRef, useEffect } from 'react'
import { X, FileSpreadsheet, Search, ChevronLeft, ChevronRight } from 'lucide-react'
export const date = (v: number, weekday = false) =>
  new Date(v).toLocaleDateString('en-GB', {
    weekday: weekday ? 'long' : undefined,
    month: weekday ? 'long' : 'short',
    day: 'numeric',
    year: 'numeric',
  })

export function fmt(n?: number | null) {
  return n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 6 })
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: React.ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="modalTitle">
        <h2>{title}</h2>
        <button className="icon" aria-label={'Close'} onClick={close}>
          <X />
        </button>
      </div>
      <div className="modalBody">{children}</div>
    </dialog>
  )
}
export function SearchBox({
  value,
  set,
  placeholder,
}: {
  value: string
  set: (value: string) => void
  placeholder: string
}) {
  return (
    <label className="search">
      <Search />
      <input
        type="search"
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  )
}
export function Pager({
  page,
  setPage,
  count,
  size,
}: {
  page: number
  setPage: (page: number) => void
  count: number
  size: number
}) {
  return count <= size ? null : (
    <div className="pager">
      <button className="icon" aria-label={'Previous'} disabled={!page} onClick={() => setPage(page - 1)}>
        <ChevronLeft className="flip" />
      </button>
      <span dir="ltr">
        {page * size + 1}–{Math.min(count, (page + 1) * size)} / {fmt(count)}
      </span>
      <button
        className="icon"
        aria-label={'Next'}
        disabled={size * (page + 1) >= count}
        onClick={() => setPage(page + 1)}
      >
        <ChevronRight className="flip" />
      </button>
    </div>
  )
}
export function SheetIcon() {
  return (
    <span className="tile green">
      <FileSpreadsheet />
    </span>
  )
}
export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
    </div>
  )
}
