/**
 * Shared frame for the A4 reports that flow (the CSR initiatives and the branch
 * plans): page, title band, headings, KPI cards, and the measure-then-pack paging.
 *
 * Pages are not cut at fixed row counts: every block is rendered once in a
 * measuring page and packed by its real height, so a taller line box (Tajawal on
 * Windows) moves a row to the next page instead of running into the footer.
 * Anything that changes size after load (an image) needs an explicit size, or
 * the measured height differs from the drawn one.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { LOGO_NAVY } from "@/assets/logo"
import { SAVE_ERROR, useDownloads } from "@/lib/downloads"
import { formatDate, formatNumber } from "@/lib/format"
import { exportPdf } from "./pdf"
import { PAGE_H, PAGE_W } from "./ReportPages"

export const fmt = (n: number) => formatNumber(n)
export const safeFile = (s: string) => s.replace(/[\\/:*?"<>|«»\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 110)

/* ------------------------------------------------------------ the page frame */
const BODY_PAD = "px-12 pb-4 pt-10"

export function Page({ n, total, measure, children }: { n: number; total: number; measure?: boolean; children: ReactNode }) {
  const generatedAt = useMemo(() => new Date().toISOString(), [])
  return (
    <div
      className="report-page relative flex flex-col overflow-hidden bg-white font-sans text-foreground"
      style={{ width: PAGE_W, height: PAGE_H }}
      dir="rtl"
      {...(measure ? { "data-measure": "" } : { "data-report-page": "" })}
    >
      <div className={`flex min-h-0 flex-1 flex-col ${BODY_PAD} [&>*]:shrink-0`} data-body>
        {children}
      </div>
      <div className="flex items-center justify-between border-t px-12 py-3 text-[11px] text-muted-foreground">
        <span>
          <b className="text-foreground">شركة الأندلس التعليمية</b> · إدارة التواصل المؤسسي · للاستخدام الداخلي
        </span>
        <span className="num">صدر في {formatDate(generatedAt)}</span>
        <span className="num font-bold text-primary">
          صفحة {fmt(n)} من {fmt(total)}
        </span>
      </div>
    </div>
  )
}

export function Band({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <div className="pb-5">
      <div className="overflow-hidden rounded-xl">
        <div className="flex items-center justify-between gap-6 bg-band px-7 py-5 text-band-foreground">
          <div className="min-w-0">
            <div className="text-[13px] leading-[20px] text-band-soft">{eyebrow}</div>
            <h1 className="mt-1 text-[22px] font-extrabold leading-[32px]">{title}</h1>
            <div className="mt-1 text-[13px] font-bold leading-[20px] text-gold">{sub}</div>
          </div>
          <span className="shrink-0 rounded-lg bg-white px-3 py-2">
            <img src={LOGO_NAVY} alt="شركة الأندلس التعليمية" width={80} height={46} style={{ height: 46, width: 80 }} />
          </span>
        </div>
        <div className="flex h-1">
          <span className="flex-1" style={{ background: "#c4c4cc" }} />
          <span className="flex-1" style={{ background: "#b8962e" }} />
          <span className="flex-1" style={{ background: "#2a9fd6" }} />
        </div>
      </div>
    </div>
  )
}

export function H({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="pb-2.5 pt-4">
      <h2 className="border-s-4 border-sky ps-2.5 text-[17px] font-extrabold leading-[26px]">{children}</h2>
      {sub && <p className="mt-0.5 text-[11.5px] leading-[18px] text-muted-foreground">{sub}</p>}
    </div>
  )
}

export function Kpi({ label, value, sub, warn }: { label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <div className="rounded-lg border border-t-4 border-t-primary px-3 py-2">
      <div className="text-[11.5px] leading-[18px] text-muted-foreground">{label}</div>
      <div className={`num mt-0.5 text-[24px] font-extrabold leading-[32px] ${warn ? "text-warn" : "text-primary"}`}>{value}</div>
      <div className="text-[10.5px] leading-[16px] text-muted-foreground">{sub}</div>
    </div>
  )
}

export const headCls = "grid items-end gap-x-2 rounded-t-md border-b-2 border-primary/30 bg-secondary px-2 py-1.5 text-[10.5px] font-bold leading-[15px] text-secondary-foreground"
export const rowCls = "grid items-start gap-x-2 border-b px-2 py-[7px]"

/** a list of what needs following up: the subject on the right, the points beside it */
export function ActionRow({ title, sub, items }: { title: string; sub?: string; items: string[] }) {
  return (
    <div className="grid items-start gap-x-3 border-b py-[7px]" style={{ gridTemplateColumns: "230px minmax(0,1fr)" }}>
      <div className="min-w-0">
        <div className="text-[12px] font-bold leading-[18px]">{title}</div>
        {sub && <div className="text-[10.5px] leading-[16px] text-muted-foreground">{sub}</div>}
      </div>
      <ul className="space-y-0.5">
        {items.map((t) => (
          <li key={t} className="flex gap-2 text-[11.5px] leading-[18px]">
            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-warn" />
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------ blocks and paging */
/** keepNext: never ends a page (a heading, a table header); head: the table header this row repeats on a new page */
export type Block = { key: string; node: ReactNode; keepNext?: boolean; head?: string }
type Placed = { key: string; block: Block }

/** packs blocks into pages by measured height; a table row that opens a page brings its header with it */
export function paginate(blocks: Block[], h: Record<string, number>, budget: number): Placed[][] {
  const byKey = new Map(blocks.map((b) => [b.key, b]))
  const pages: Placed[][] = []
  let cur: Placed[] = []
  let used = 0
  for (let k = 0; k < blocks.length; k++) {
    const b = blocks[k]
    let need = h[b.key] ?? 0
    // a heading or table header never ends a page: it moves with what follows it
    for (let j = k; blocks[j].keepNext && j + 1 < blocks.length; j++) need += h[blocks[j + 1].key] ?? 0
    if (cur.length && used + need > budget) {
      pages.push(cur)
      cur = []
      used = 0
      if (b.head && byKey.has(b.head)) {
        cur.push({ key: `${b.head}~${pages.length}`, block: byKey.get(b.head)! })
        used += h[b.head] ?? 0
      }
    }
    cur.push({ key: b.key, block: b })
    used += h[b.key] ?? 0
  }
  if (cur.length) pages.push(cur)
  return pages
}

/** a 4px margin keeps rounding from touching the footer */
const SAFETY = 4

export function PagedReport({ blocks, onReady }: { blocks: Block[]; onReady: () => void }) {
  const measureRef = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<Placed[][] | null>(null)

  useLayoutEffect(() => {
    if (pages || !measureRef.current) return
    const body = measureRef.current.querySelector<HTMLElement>("[data-body]")!
    const cs = getComputedStyle(body)
    const budget = body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - SAFETY
    const h: Record<string, number> = {}
    body.querySelectorAll<HTMLElement>(":scope > [data-k]").forEach((el) => (h[el.dataset.k!] = el.getBoundingClientRect().height))
    setPages(paginate(blocks, h, budget))
  }, [pages, blocks])

  useEffect(() => {
    if (pages) onReady()
  }, [pages, onReady])

  if (!pages)
    return (
      <div ref={measureRef}>
        <Page n={0} total={0} measure>
          {blocks.map((b) => (
            <div key={b.key} data-k={b.key}>
              {b.node}
            </div>
          ))}
        </Page>
      </div>
    )
  return (
    <>
      {pages.map((items, p) => (
        <Page key={p} n={p + 1} total={pages.length}>
          {items.map((it) => (
            <div key={it.key}>{it.block.node}</div>
          ))}
        </Page>
      ))}
    </>
  )
}

/* ------------------------------------------------------------ export */
export type PdfJob = { blocks: Block[]; doc: string; file: string }

/** `layer` must be rendered by the caller; it holds the off-screen pages while a PDF is being made */
export function usePagedPdf() {
  const downloads = useDownloads()
  const [job, setJob] = useState<{ blocks: Block[]; ready: () => void } | null>(null)
  const pagesRef = useRef<HTMLDivElement>(null)

  const run = async (make: () => PdfJob) => {
    if (!downloads || job) return
    try {
      const { blocks, doc, file } = make()
      // every weight the pages use must be loaded before they are measured
      await Promise.all(["400", "500", "700", "800"].map((w) => document.fonts?.load(`${w} 16px Tajawal`, "عربي 0123").catch(() => [])))
      await document.fonts?.ready
      await new Promise<void>((ready) => setJob({ blocks, ready }))
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const blob = await exportPdf(pagesRef.current!, doc)
      await downloads.save({ filename: file, data: blob })
      toast.success("حُفظ ملف PDF", { description: file })
    } catch (e) {
      const err = e as { code?: string; message?: string }
      if (err?.code === "declined") toast.message(SAVE_ERROR.declined)
      else toast.error("لم يُحفظ الملف", { description: (err?.code && SAVE_ERROR[err.code]) || err?.message || "حدث خطأ أثناء إنشاء الملف." })
    } finally {
      setJob(null)
    }
  }

  const layer = job ? (
    <div aria-hidden="true" style={{ position: "fixed", top: 0, left: -20000, pointerEvents: "none" }}>
      <div ref={pagesRef}>
        <PagedReport blocks={job.blocks} onReady={job.ready} />
      </div>
    </div>
  ) : null

  /** `available` false: saving files is not possible in this view, so the button is hidden */
  return { available: downloads !== null, ready: !!downloads, busy: !!job, run, layer }
}
