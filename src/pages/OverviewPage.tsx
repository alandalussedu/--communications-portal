import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, ExternalLink, FileText, FileType2, Folder, RefreshCcw, Search } from "lucide-react"
import { useRouter } from "@/lib/router"
import { useStore } from "@/data/store"
import { INDICATORS, type LinkState } from "@/data/links"
import type { CellValue, FileItem, IndicatorKey, IndicatorSummary } from "@/data/types"
import {
  ACADEMIC_YEAR,
  PERIODS,
  TARGET_LABEL,
  TARGET_TONE,
  buildRows,
  periodLabel,
  type BranchRow,
  type PeriodKey,
} from "@/data/insights"
import { homeView, type HomeRow } from "@/data/indicatorsView"
import { formatDate, formatNumber } from "@/lib/format"
import { FILE_KIND_LABEL, searchFiles } from "@/lib/search"
import { usePersistent } from "@/lib/persist"
import { cn } from "@/lib/utils"
import { ShareButton } from "@/components/ShareButton"
import { Gate } from "@/components/Gate"
import { Legend } from "@/components/charts"
import { DataTable, type Column } from "@/components/DataTable"
import { Banner, Dot, EmptyState, Panel, PanelHeader, Pill, Val, type Tone } from "@/components/common"
import { FileNotes, Stat } from "./indicators/parts"

export const LINK_TONE: Record<LinkState, Tone> = { direct: "ok", flagged: "warn", "file-only": "sky", missing: "neutral" }

/** Animate a number from 0 on first paint; instant when motion is reduced. */
export function useCountUp(target: number, ms = 800) {
  const [v, setV] = useState(target)
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || target === 0) {
      setV(target)
      return
    }
    let raf = 0
    const start = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms)
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    setV(0)
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

/** The most recent result entered for an indicator, and which checkpoint it is. */
export function latestResult(s: IndicatorSummary | undefined): { v: CellValue; label: string } | null {
  if (!s) return null
  const order: [CellValue, string][] = [
    [s.yearEnd, "نهاية العام"],
    [s.s2Result, "الفصل الثاني"],
    [s.s1Result, "الفصل الأول"],
    [s.prior, "العام السابق"],
  ]
  const hit = order.find(([v]) => v?.raw)
  return hit ? { v: hit[0], label: hit[1] } : null
}

export function IndicatorSwitch({ value, onChange }: { value: IndicatorKey; onChange: (k: IndicatorKey) => void }) {
  return (
    <div className="inline-flex rounded-full border bg-card p-1" role="tablist" aria-label="المعامل">
      {INDICATORS.map((i) => (
        <button
          key={i.key}
          type="button"
          role="tab"
          aria-selected={value === i.key}
          onClick={() => onChange(i.key)}
          className={cn(
            "h-10 rounded-full px-4 text-[15px] transition-colors",
            value === i.key ? "bg-primary font-bold text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {i.short}
        </button>
      ))}
    </div>
  )
}

export function PeriodSwitch({ value, onChange, onBand = false, compact = false }: { value: PeriodKey; onChange: (p: PeriodKey) => void; onBand?: boolean; compact?: boolean }) {
  return (
    <div className={cn("inline-flex rounded-full p-1", onBand ? "bg-white/10 ring-1 ring-white/20" : "border bg-card")} role="tablist" aria-label="الفترة">
      {PERIODS.map((p) => (
        <button
          key={p.key}
          type="button"
          role="tab"
          aria-selected={value === p.key}
          onClick={() => onChange(p.key)}
          className={cn(
            "h-10 whitespace-nowrap rounded-full transition-colors",
            compact ? "px-3 text-[14px]" : "px-3 text-[14px] sm:px-4 sm:text-[15px]",
            value === p.key
              ? onBand
                ? "bg-white font-bold text-[hsl(240_57%_30%)]"
                : "bg-primary font-bold text-primary-foreground"
              : onBand
                ? "text-white/80 hover:text-white"
                : "text-muted-foreground hover:text-foreground",
          )}
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}

/* A branch "met" its targets when every comparable indicator met its own target. */
export function branchOutcome(r: BranchRow): "met" | "unmet" | "unknown" {
  const st = INDICATORS.map((i) => r.ind[i.key].status)
  if (st.includes("unmet")) return "unmet"
  if (st.includes("met")) return "met"
  return "unknown"
}

/** Opens the library with a query (and no leftover filters that could hide the results). */
export function openLibrary(go: ReturnType<typeof useRouter>["go"], q: string, group = "all", section?: string) {
  try {
    const set = (k: string, v: unknown) => sessionStorage.setItem(`hub:${k}`, JSON.stringify(v))
    set("lib-q", q)
    set("lib-group", group)
    set("lib-kind", "all")
    set("lib-status", "all")
    set("lib-owner", "all")
    set("lib-date", "all")
    set("lib-sort", "relevance")
  } catch {
    /* storage blocked: the library opens with its defaults */
  }
  go({ page: "library", section })
}

/** فتح صفحة الفرع على تبويب المعامل المختار. */
function openBranch(go: ReturnType<typeof useRouter>["go"], slug: string, ind: IndicatorKey) {
  try {
    sessionStorage.setItem("hub:branch-tab", JSON.stringify(ind))
  } catch {
    /* storage blocked: the branch opens on its first tab */
  }
  go({ page: "branch", slug })
}

type ChartRow = { id: string; label: string; value: number | null; valueRaw: string | null; target: number | null; targetRaw: string | null; onClick: () => void }
const pctOf = (v: CellValue) => (v && v.unit === "%" && v.num !== null ? v.num : null)

/** «رضا العملاء وجودة التواصل»: أهم ما في ملف كل فرع عن المعامل المختار. */
export function IndicatorsHomePage() {
  const { data, connection, refresh } = useStore()
  const { go } = useRouter()
  const [period, setPeriod] = usePersistent<PeriodKey>("cc-period", "s1")
  const [ind, setInd] = usePersistent<IndicatorKey>("cc-ind", "satisfaction")
  const rows = useMemo(() => buildRows(data, period), [data, period])
  const view = useMemo(() => homeView(rows, data.indicatorDetails, ind, period), [rows, data.indicatorDetails, ind, period])
  const def = INDICATORS.find((i) => i.key === ind)!
  const pShort = PERIODS.find((p) => p.key === period)!.short
  const { cards, list, groups } = view
  const captured = list.map((x) => x.detail?.capturedAt ?? x.s?.capturedAt ?? "").sort().pop() || null

  // الرسم: نتيجة الفترة إن أُدخلت في فرع واحد على الأقل، وإلا نتيجة العام السابق مقابل مستهدف هذا العام.
  const mode: "result" | "prior" | "none" = list.some((x) => pctOf(x.result) !== null) ? "result" : list.some((x) => pctOf(x.s?.prior ?? null) !== null) ? "prior" : "none"
  const chart: ChartRow[] = list.map((x) => {
    const v = mode === "result" ? x.result : (x.s?.prior ?? null)
    const t = mode === "result" ? x.target : (x.s?.annualTarget ?? null)
    return { id: x.b.slug, label: x.b.name, value: pctOf(v), valueRaw: pctOf(v) !== null ? v!.raw : null, target: pctOf(t), targetRaw: t?.raw ?? null, onClick: () => openBranch(go, x.b.slug, ind) }
  })
  const notPct = mode === "prior" ? list.filter((x) => x.s?.prior?.raw && pctOf(x.s.prior) === null) : list.filter((x) => x.result?.raw && pctOf(x.result) === null)

  const columns: Column<HomeRow>[] = [
    { key: "branch", header: "الفرع", sort: (r) => r.b.order, render: (r) => <span className="whitespace-nowrap text-[16px] font-bold">{r.b.name}</span> },
    { key: "prior", header: "العام السابق", sort: (r) => r.s?.prior?.num ?? null, render: (r) => <Val v={r.s?.prior} empty="—" /> },
    { key: "annual", header: "مستهدف العام", sort: (r) => r.s?.annualTarget?.num ?? null, render: (r) => <Val v={r.s?.annualTarget} empty="—" className="text-gold-ink" /> },
    ...(period === "year" ? [] : ([{ key: "target", header: `مستهدف ${pShort}`, sort: (r) => r.target?.num ?? null, render: (r) => <Val v={r.target} empty="—" className="text-gold-ink" /> }] as Column<HomeRow>[])),
    { key: "result", header: period === "year" ? "أداء نهاية العام" : `نتيجة ${pShort}`, sort: (r) => r.result?.num ?? null, render: (r) => <Val v={r.result} className="font-bold text-primary" /> },
    { key: "status", header: "الحالة", render: (r) => <Pill tone={TARGET_TONE[r.status]}>{TARGET_LABEL[r.status]}</Pill> },
    {
      key: "stages",
      header: "مراحل بنتيجة",
      sort: (r) => r.stagesWithResult,
      render: (r) =>
        r.stages.length ? (
          <span className="num whitespace-nowrap">
            <span className="font-bold">{formatNumber(r.stagesWithResult)}</span> <span className="text-muted-foreground">من {formatNumber(r.stages.length)}</span>
          </span>
        ) : (
          <span className="text-[14px] text-muted-foreground">لم تُقرأ</span>
        ),
    },
    {
      key: "plans",
      header: "برامج منفّذة",
      sort: (r) => r.plans[2],
      render: (r) =>
        r.plans[0] ? (
          <span className="num whitespace-nowrap">
            <span className="font-bold">{formatNumber(r.plans[2])}</span> <span className="text-muted-foreground">من {formatNumber(r.plans[0])}</span>
          </span>
        ) : (
          <span className="text-[14px] text-muted-foreground">—</span>
        ),
    },
  ]

  return (
    <Gate needs={["branches", "indicators", "meta", "indicatorDetails", "syncLog", "settings"]} emptyWhen={data.branches.length === 0}>
      <div className="flex flex-wrap items-end justify-between gap-3 pb-5 pt-6">
        <div className="min-w-0">
          <p className="eyebrow">العام الدراسي <span className="num">{ACADEMIC_YEAR}</span></p>
          <h1 className="text-[28px] font-extrabold leading-tight sm:text-[32px]">رضا العملاء وجودة التواصل</h1>
          <p className="mt-1 text-[15px] text-muted-foreground">
            من ملف «المنصة الشاملة» لكل فرع كما كُتب فيه{captured ? <>، آخر قراءة <span className="num">{formatDate(captured)}</span></> : null}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <IndicatorSwitch value={ind} onChange={setInd} />
          <PeriodSwitch value={period} onChange={setPeriod} />
        </div>
      </div>

      {connection.kind === "error" && (
        <div className="mb-5">
          <Banner
            tone="bad"
            title="انقطعت المزامنة"
            action={
              <button type="button" onClick={refresh} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-card px-3 text-[15px] text-foreground">
                <RefreshCcw className="h-4 w-4" />
                تحديث
              </button>
            }
          >
            المعروض آخر ما وصل قبل الانقطاع.
          </Banner>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`فروع أُدخلت نتيجة ${periodLabel(period)}`} value={cards.withResult} of={cards.read} sub={cards.read < cards.branches ? `${formatNumber(cards.branches - cards.read)} لم يُقرأ ملفها` : "في الصف الرئيسي للمعامل"} accent />
        <Stat label="فروع حققت المستهدف" value={cards.met} of={cards.comparable || undefined} sub={cards.comparable ? "ممن نتيجته ومستهدفه نسبتان في الملف" : "لا نتيجة تُقارن بمستهدفها بعد"} />
        <Stat label="مراحل أُدخلت نتيجتها" value={cards.stagesWithResult} of={cards.stages} sub="من المراحل المسمّاة في ملفات الفروع" />
        <Stat label="برامج مؤشَّر عليها «تم التنفيذ»" value={cards.plans[2]} of={cards.plans[0]} sub={<>المعتمد تخطيطها <span className="num">{formatNumber(cards.plans[1])}</span></>} />
      </ul>

      {mode !== "none" && (
        <Panel className="rise mt-5">
          <PanelHeader
            title={mode === "result" ? `${def.short}: النتيجة مقابل المستهدف` : `${def.short}: نتيجة العام السابق ومستهدف هذا العام`}
            hint={mode === "result" ? periodLabel(period) : `لم تُدخل نتيجة ${periodLabel(period)} في أي فرع بعد، فيُعرض ما في الملفات الآن.`}
          />
          <div className="px-5 pb-5 pt-4">
            <div className="mb-3">
              <Legend items={[{ label: mode === "result" ? "النتيجة" : "نتيجة العام السابق", className: mode === "result" ? "bg-primary" : "bg-sky" }, { label: mode === "result" ? "المستهدف" : "مستهدف العام", className: "bg-gold" }]} />
            </div>
            <BranchChart rows={chart} barClass={mode === "result" ? "bg-primary" : "bg-sky"} valueLabel={mode === "result" ? "النتيجة" : "نتيجة العام السابق"} />
            {notPct.length > 0 && (
              <p className="mt-3 text-[14px] text-muted-foreground">
                {mode === "prior" ? "نتيجة العام السابق" : "النتيجة"} في {formatNumber(notPct.length)} {notPct.length === 1 ? "فرع" : "فروع"} ليست نسبة مئوية في الملف (مثل{" "}
                <span className="num" dir="ltr">{(mode === "prior" ? notPct[0].s!.prior! : notPct[0].result!).raw}</span>)، فلا تُرسم ولا تُقارن بالمستهدف.
              </p>
            )}
          </div>
        </Panel>
      )}

      <Panel className="rise mt-5 overflow-hidden">
        <PanelHeader title="الفروع" hint={`${def.title} في كل فرع. اضغط الفرع لفتح مراحله وخطة عمله.`} />
        <DataTable
          caption={`${def.title} في كل فرع`}
          rows={list}
          columns={columns}
          rowKey={(r) => r.b.slug}
          onRowClick={(r) => openBranch(go, r.b.slug, ind)}
          rowLabel={(r) => `فتح فرع ${r.b.name}`}
          stickyFirst
        />
      </Panel>

      <Panel className="mt-5">
        <PanelHeader title="تحتاج متابعة" hint="عدّ لما في الملفات، وكل فرع يفتح صفحته." />
        {view.allWithoutResult && (
          <p className="border-b px-5 py-3 text-[15px] text-muted-foreground">
            لم تُدخل نتيجة {periodLabel(period)} في الصف الرئيسي لأي فرع بعد.
          </p>
        )}
        {groups.length === 0 ? (
          !view.allWithoutResult && <EmptyState compact title="لا شيء يحتاج متابعة" body="كل فرع له نتيجة ومسؤول لكل مرحلة وبرامج معتمدة." />
        ) : (
          <ul className="divide-y">
            {groups.map((g) => (
              <li key={g.key} className="px-5 py-4">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <h3 className="flex items-center gap-2 text-[17px] font-bold">
                    <Dot tone={g.tone} />
                    {g.title}
                    <span className="num text-[14px] font-medium text-muted-foreground">{formatNumber(g.items.length)} {g.items.length === 1 ? "فرع" : "فروع"}</span>
                  </h3>
                  <p className="text-[14px] text-muted-foreground">{g.hint}</p>
                </div>
                <ul className="mt-2.5 flex flex-wrap gap-1.5">
                  {g.items.map((it) => (
                    <li key={it.slug}>
                      <button type="button" onClick={() => openBranch(go, it.slug, ind)} className="inline-flex min-h-9 items-center gap-2 rounded-full border bg-card px-3 py-1 text-[15px] hover:bg-accent">
                        {it.name}
                        {it.text && <span className="num text-[14px] font-bold text-muted-foreground" dir="rtl">{it.text}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <FileNotes groups={list.map((x) => ({ key: x.b.slug, name: x.b.name, notes: x.notes, onOpen: () => openBranch(go, x.b.slug, ind) }))} />
    </Gate>
  )
}

/** Horizontal bars, one row per branch: a bar for the value, gold tick for the target. Percentages only. */
function BranchChart({ rows, barClass, valueLabel }: { rows: ChartRow[]; barClass: string; valueLabel: string }) {
  return (
    <div>
      <div className="mb-1 grid grid-cols-[7.75rem_minmax(0,1fr)_3.75rem] gap-3 text-[12px] text-muted-foreground sm:grid-cols-[9rem_minmax(0,1fr)_5.5rem]" aria-hidden="true">
        <span />
        <span className="flex justify-between">
          <span className="num">0%</span>
          <span className="num">50%</span>
          <span className="num">100%</span>
        </span>
        <span />
      </div>
      <ul className="space-y-1">
        {rows.map((r, i) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={r.onClick}
              className="grid w-full grid-cols-[7.75rem_minmax(0,1fr)_3.75rem] items-center gap-3 rounded-md px-1 py-1 text-start hover:bg-accent/60 sm:grid-cols-[9rem_minmax(0,1fr)_5.5rem]"
              aria-label={`${r.label}: ${valueLabel} ${r.valueRaw ?? "غير متاحة"}، المستهدف ${r.targetRaw ?? "غير مكتوب"}`}
            >
              <span className="truncate text-[15px] font-medium">{r.label}</span>
              <span className="relative h-3 rounded-full bg-muted">
                <span className="pointer-events-none absolute inset-y-0 start-1/2 w-px bg-border" aria-hidden="true" />
                {r.value !== null && (
                  <span className={cn("grow-x absolute inset-y-0 start-0 rounded-full", barClass)} style={{ width: `${Math.max(0, Math.min(100, r.value))}%`, animationDelay: `${i * 40}ms` }} />
                )}
                {r.target !== null && (
                  <span className="absolute -top-1 bottom-[-4px] w-[3px] rounded-full bg-gold" style={{ insetInlineStart: `calc(${Math.max(0, Math.min(100, r.target))}% - 1.5px)` }} aria-hidden="true" />
                )}
              </span>
              <span className="num text-end text-[14px]" dir="ltr">
                {r.valueRaw ? (
                  <span className="font-bold text-primary">{r.valueRaw}</span>
                ) : r.targetRaw ? (
                  <span className="text-gold-ink">{r.targetRaw}</span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function QuickSearch() {
  const { data } = useStore()
  const { go } = useRouter()
  const [q, setQ] = useState("")
  const synonyms = data.settings?.synonyms ?? []
  // Drafts and archived copies stay out of quick results, as in the library's default view.
  const files = useMemo(() => data.files.filter((f) => f.status !== "مسودة" && f.status !== "مؤرشف"), [data.files])
  const hits = useMemo(() => (q.trim() ? searchFiles(files, q, synonyms) : []), [files, q, synonyms])
  const groups = useMemo(() => {
    const m = new Map<string, number>()
    files.forEach((f) => m.set(f.group, (m.get(f.group) ?? 0) + 1))
    return [...m.entries()]
  }, [files])
  return (
    <Panel className="rise flex flex-col">
      <PanelHeader title="بحث سريع في الملفات" hint={`${formatNumber(data.files.length)} عنصرًا في مكتبة الملفات`} />
      <form
        className="px-5 pt-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (q.trim()) openLibrary(go, q.trim())
        }}
      >
        <label htmlFor="quick-file-search" className="sr-only">ابحث في الملفات</label>
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            id="quick-file-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ابحث باسم الملف أو التصنيف، مثل: هوية"
            className="h-11 w-full rounded-lg border border-input bg-card pe-3 ps-9 text-[16px] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
          />
        </div>
      </form>
      <div className="flex-1 px-5 pb-4 pt-3">
        {!q.trim() ? (
          <>
            <p className="mb-2 text-[14px] text-muted-foreground">أو تصفّح حسب التصنيف</p>
            <ul className="flex flex-wrap gap-1.5">
              {groups.map(([g, n]) => (
                <li key={g}>
                  <button type="button" onClick={() => openLibrary(go, "", g)} className="inline-flex h-8 items-center gap-1.5 rounded-full border bg-card px-3 text-[14px] hover:bg-accent">
                    {g}
                    <span className="num text-[13px] text-muted-foreground">{n}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : hits.length === 0 ? (
          <p className="rounded-lg bg-muted/70 px-4 py-3 text-[15px] text-muted-foreground">لا نتائج لـ«{q}». جرّب كلمة أخرى أو افتح المكتبة.</p>
        ) : (
          <ul className="-mx-2 divide-y">
            {hits.slice(0, 6).map(({ f }) => (
              <FileRow key={f.id} f={f} />
            ))}
          </ul>
        )}
      </div>
      <div className="border-t px-5 py-3">
        <button type="button" onClick={() => openLibrary(go, q.trim())} className="inline-flex items-center gap-1.5 text-[15px] font-bold text-primary hover:underline">
          {q.trim() ? `كل النتائج في المكتبة (${formatNumber(hits.length)})` : "فتح مكتبة الملفات"}
          <ArrowLeft className="h-4 w-4" />
        </button>
      </div>
    </Panel>
  )
}

export function FileRow({ f }: { f: FileItem }) {
  const Icon = f.kind === "folder" ? Folder : f.kind === "file" ? FileText : FileType2
  const inner = (
    <>
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", !f.url ? "bg-muted text-muted-foreground" : f.kind === "folder" ? "bg-gold-soft text-gold-ink" : "bg-sky-soft text-sky-ink")}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{f.title}</span>
        <span className="block truncate text-[13px] text-muted-foreground">
          {FILE_KIND_LABEL[f.kind]} · {f.group}
        </span>
      </span>
      {f.url ? <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : <Pill tone="warn">بانتظار الرابط</Pill>}
    </>
  )
  return (
    <li>
      {f.url ? (
        <span className="flex items-center gap-1">
          <a href={f.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent/60">
            {inner}
          </a>
          <ShareButton title={f.title} url={f.url} className="h-9 w-9 shrink-0 justify-center px-0 [&>span]:sr-only" />
        </span>
      ) : (
        <div className="flex items-center gap-3 px-2 py-2">{inner}</div>
      )}
    </li>
  )
}

