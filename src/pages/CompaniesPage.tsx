import { useEffect, useMemo, useState, type ReactNode } from "react"
import { ExternalLink, Lock, TrendingUp } from "lucide-react"
import { useStore } from "@/data/store"
import type { RivalSheet } from "@/data/types"
import { METRIC_LABEL, boolOf, changes, companiesOf, display, numOf, ordinal, rankBy, sheetNotes, signedNum, spread, type Company, type Metric } from "@/data/companies"
import { formatDate, formatNumber } from "@/lib/format"
import { reducedMotion } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { Gate } from "@/components/Gate"
import { DataTable, type Column } from "@/components/DataTable"
import { Banner, ChipGroup, PageHeader, Panel, PanelHeader } from "@/components/common"

const NA = "غير متوفر"
const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span dir="ltr" className={cn("num inline-block", className)}>{children}</span>
)

/**
 * «الشركات المنافسة»: Al-Andalus among the education companies, from the companies file (one sheet per month, read only).
 * For the platform owner only: the database refuses the collection to everyone else (owner_collection).
 * Growth comes first (طلب مدير المنصة: «أهم شي عندنا النمو»).
 */
export function CompaniesPage() {
  const { data, vault } = useStore()
  const list = useMemo(() => [...data.rivalCompanies].sort((a, b) => b.month.localeCompare(a.month)), [data.rivalCompanies])
  const [pick, setPick] = useState<string | null>(null)
  const i = Math.max(0, list.findIndex((s) => s.id === pick))
  const now = list[i] ?? null
  const before = list[i + 1] ?? null

  if (!vault.isOwner)
    return (
      <Panel className="mx-auto mt-8 max-w-lg p-8 text-center">
        <Lock className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-3 text-[22px] font-bold">الشركات المنافسة لمدير المنصة فقط</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">هذه الصفحة متاحة لحسابات مدير المنصة وحدها.</p>
      </Panel>
    )
  return (
    <>
      <PageHeader
        eyebrow={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-primary px-2.5 py-0.5 text-[12px] font-bold text-primary-foreground">
              <Lock className="h-3 w-3" aria-hidden="true" />
              مدير المنصة فقط
            </span>
            الأداء والتطوير
          </span>
        }
        title="الشركات المنافسة"
        description={now ? <>أين تقف الأندلس بين {now.rows.length} شركات تعليمية. من ورقة «{now.sheet}» كما كُتبت، وتُقرأ أسبوعيًا.</> : "أين تقف الأندلس بين الشركات التعليمية."}
        actions={
          <>
            {list.length > 1 && now && (
              <>
                <label htmlFor="co-sheet" className="sr-only">ورقة المقارنة</label>
                <select id="co-sheet" value={now.id} onChange={(e) => setPick(e.target.value)} className="h-11 rounded-full border border-input bg-card px-3 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30">
                  {list.map((s) => (
                    <option key={s.id} value={s.id}>{s.sheet}</option>
                  ))}
                </select>
              </>
            )}
            {now?.sourceUrl && (
              <a href={now.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full border bg-card px-4 text-[15px] font-bold hover:bg-accent">
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                فتح الملف
              </a>
            )}
          </>
        }
      />
      <Gate needs={["rivalCompanies"]} emptyWhen={!now} emptyTitle="لم يُقرأ ملف الشركات بعد" emptyBody="تظهر المقارنة هنا بعد أول قراءة للملف.">
        {now && <Board key={now.id} now={now} before={before} />}
      </Gate>
    </>
  )
}

function Board({ now, before }: { now: RivalSheet; before: RivalSheet | null }) {
  const cos = useMemo(() => companiesOf(now), [now])
  const prev = useMemo(() => (before ? companiesOf(before) : []), [before])
  const notes = useMemo(() => sheetNotes(now, before), [now, before])
  return (
    <div className="space-y-5">
      <GrowthHero cos={cos} prev={prev} before={before} />
      {before && <Added cos={cos} prev={prev} now={now} before={before} />}
      <Ranks cos={cos} />
      <Track cos={cos} />
      <Founded cos={cos} />
      <FaceToFace cos={cos} cols={now.cols} />
      <Department cos={cos} />
      {notes.length > 0 && (
        <Banner tone="warn" title="ملاحظات على الملف">
          <p>تُعرض كما هي ولا تُصحَّح هنا.</p>
          <ul className="mt-1 list-disc space-y-0.5 ps-5">
            {notes.map((n, k) => (
              <li key={k}><b>{n.company}:</b> {n.text}</li>
            ))}
          </ul>
        </Banner>
      )}
      <p className="text-[13px] text-muted-foreground">آخر تغيير في هذه الورقة قُرئ {formatDate(now.readAt)}. الترتيب من الأعلى قيمة، والشركة التي لا قيمة لها في الملف لا تدخل ترتيبه.</p>
    </div>
  )
}

/* ------------------------------------------------------------ growth: every company leaves the same point */
function GrowthHero({ cos, prev, before }: { cos: Company[]; prev: Company[]; before: RivalSheet | null }) {
  const rows = rankBy(cos, "growth")
  const us = rows.find((r) => r.us)
  const missing = cos.filter((c) => !rows.some((r) => r.name === c.name))
  const was = display(prev.find((c) => c.us)?.cells.growth)
  const next = us?.rank === 1 ? rows.find((r) => !r.us) : rows[0]
  return (
    <section className="pattern-stars rise overflow-hidden rounded-2xl bg-band text-band-foreground" aria-label="نمو الشركات">
      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-10">
        <div className="flex flex-col justify-center">
          <h2 className="flex items-center gap-2 text-[18px] font-bold text-band-soft">
            <TrendingUp className="h-5 w-5" aria-hidden="true" />
            نمو الأندلس
          </h2>
          {us ? (
            <>
              <p className="mt-2 text-[76px] font-extrabold leading-none text-[#e3bf5f] sm:text-[92px]"><Ltr>{display(us.cells.growth)}</Ltr></p>
              <p className="mt-4 text-[21px] font-bold leading-snug">
                {us.rank === 1 ? `الأعلى بين ${rows.length} شركات سُجّل نموها` : `المركز ${ordinal(us.rank)} بين ${rows.length} شركات سُجّل نموها`}
              </p>
              <p className="mt-2 text-[15px] leading-relaxed text-band-soft">
                {next && <>{us.rank === 1 ? "تليها" : "الأعلى"} {next.short} بنمو <Ltr>{display(next.cells.growth)}</Ltr>.</>}
                {was && before && <> في ورقة {before.sheet} كان نمو الأندلس المكتوب <Ltr>{was}</Ltr>.</>}
              </p>
            </>
          ) : (
            <p className="mt-3 text-[18px]">نمو الأندلس غير مكتوب في هذه الورقة.</p>
          )}
        </div>
        <Fan rows={rows} />
      </div>
      {missing.length > 0 && <p className="border-t border-white/10 px-5 py-3 text-[14px] text-band-soft sm:px-7">لم يُسجَّل نمو: {missing.map((c) => c.short).join("، ")}.</p>}
    </section>
  )
}

function Fan({ rows }: { rows: ReturnType<typeof rankBy> }) {
  const [drawn, setDrawn] = useState(reducedMotion)
  useEffect(() => {
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setDrawn(true)))
    return () => cancelAnimationFrame(t)
  }, [])
  const hi = Math.max(0, ...rows.map((r) => r.value)), lo = Math.min(0, ...rows.map((r) => r.value))
  const y = (v: number) => 6 + ((hi - v) / (hi - lo || 1)) * 88
  const at = spread(rows.map((r) => y(r.value)), 11)
  // right to left: the shared start is on the right, the names stand where each line ends
  return (
    <div className="relative h-[300px] sm:h-[340px]" role="img" aria-label={rows.map((r) => `${r.short} ${display(r.cells.growth)}`).join("، ")}>
      <div className="absolute inset-y-0 end-[150px] start-0 sm:end-[210px]" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible">
          <line x1="0" x2="100" y1={y(0)} y2={y(0)} stroke="#fff" strokeOpacity="0.28" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
          {[...rows].reverse().map((r) => (
            <path
              key={r.name}
              d={`M100 ${y(0)} C 62 ${y(0)}, 40 ${y(r.value)}, 0 ${at[rows.indexOf(r)]}`}
              pathLength={1}
              fill="none"
              stroke={r.us ? "#e3bf5f" : r.value < 0 ? "#f08a7e" : "#fff"}
              strokeOpacity={r.us ? 1 : r.value < 0 ? 0.9 : 0.42}
              strokeWidth={r.us ? 6 : 2.5}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              style={{ clipPath: drawn ? "inset(-20% -5% -20% -5%)" : "inset(-20% -5% -20% 100%)", transition: `clip-path ${r.us ? 1.3 : 0.9}s cubic-bezier(.2,.7,.2,1) ${r.us ? 0.35 : 0}s` }}
            />
          ))}
        </svg>
        <span className="absolute start-0 h-3.5 w-3.5 -translate-y-1/2 translate-x-1/2 rounded-full bg-white" style={{ top: `${y(0)}%` }} />
      </div>
      <ul className="absolute inset-y-0 end-0 w-[142px] sm:w-[200px]" aria-hidden="true">
        {rows.map((r, k) => (
          <li key={r.name} className={cn("absolute inset-x-0 flex -translate-y-1/2 items-baseline justify-between gap-2 whitespace-nowrap leading-tight", r.us ? "font-extrabold text-[#e3bf5f]" : "text-white/85")} style={{ top: `${at[k]}%` }}>
            <span className={cn("min-w-0 truncate", r.us ? "text-[18px] sm:text-[22px]" : "text-[14px] sm:text-[16px]")}>{r.short}</span>
            <Ltr className={cn("shrink-0", r.us ? "text-[21px] sm:text-[28px]" : "text-[16px] font-bold sm:text-[19px]", r.value < 0 && "text-[#f5a399]")}>{display(r.cells.growth)}</Ltr>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------ growth in students between two sheets */
function Added({ cos, prev, now, before }: { cos: Company[]; prev: Company[]; now: RivalSheet; before: RivalSheet }) {
  const rows = changes(cos, prev, "students")
  if (!rows.length) return null
  const lo = Math.min(0, ...rows.map((r) => r.diff)), hi = Math.max(0, ...rows.map((r) => r.diff)), span = hi - lo || 1
  const zero = (-lo / span) * 100
  const top = rows[0]
  return (
    <Panel>
      <PanelHeader
        title={top.us && top.diff > (rows[1]?.diff ?? 0) ? "الأندلس أضافت أكبر عدد من الطلاب" : "كم طالبًا أضافت كل شركة؟"}
        hint={`الفرق في عدد الطلاب بين ورقتي ${before.sheet} و${now.sheet}، والأعداد كما كُتبت فيهما.`}
      />
      <ul className="space-y-1 p-4 sm:p-5">
        {rows.map((r) => (
          <li key={r.name} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 rounded-xl px-3 py-2 sm:grid-cols-[140px_minmax(0,1fr)_78px_150px]", r.us && "bg-gold-soft")}>
            <span className={cn("truncate text-[16px]", r.us ? "font-extrabold" : "font-medium")}>{r.short}</span>
            <span className="relative order-last col-span-2 h-3 rounded-full bg-muted sm:order-none sm:col-span-1" aria-hidden="true">
              <span
                className={cn("absolute inset-y-0 rounded-full", r.us ? "bg-gold" : r.diff < 0 ? "bg-bad" : "bg-primary/45")}
                style={{ insetInlineStart: `${r.diff < 0 ? zero - (-r.diff / span) * 100 : zero}%`, width: `${(Math.abs(r.diff) / span) * 100}%` }}
              />
              {lo < 0 && <span className="absolute -inset-y-1 w-0.5 bg-foreground/40" style={{ insetInlineStart: `${zero}%` }} />}
            </span>
            <Ltr className={cn("text-end text-[18px] font-extrabold", r.diff < 0 && "text-bad", r.diff === 0 && "text-muted-foreground")}>{r.diff === 0 ? "0" : signedNum(r.diff)}</Ltr>
            <span className="num hidden text-end text-[14px] text-muted-foreground sm:block">{formatNumber(r.from)} ← {formatNumber(r.to)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/* ------------------------------------------------------------ where Al-Andalus stands in each measure */
function Ranks({ cos }: { cos: Company[] }) {
  const cards = (["students", "perBranch", "branches", "cities", "budget"] as Metric[]).flatMap((m) => {
    const rows = rankBy(cos, m)
    const us = rows.find((r) => r.us)
    return us ? [{ m, us, rows }] : []
  })
  if (!cards.length) return null
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="ترتيب الأندلس">
      {cards.map(({ m, us, rows }) => (
        <li key={m} className="min-w-0 rounded-2xl border bg-card px-4 py-4">
          <p className="text-[14px] leading-snug text-muted-foreground">{METRIC_LABEL[m]}</p>
          <p className="num mt-1 text-[24px] font-extrabold leading-tight">{display(us.cells[m])}</p>
          <div className="mt-3 flex gap-1" aria-hidden="true">
            {rows.map((r) => (
              <span key={r.name} className={cn("h-2 flex-1 rounded-full", r.us ? "bg-gold" : "bg-muted")} />
            ))}
          </div>
          <p className="mt-2 text-[14px]"><b>{ordinal(us.rank)}</b> <span className="text-muted-foreground">من {rows.length}</span></p>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------ the track: companies change places with the measure */
const TRACK: Metric[] = ["students", "growth", "branches", "perBranch", "cities", "budget", "newBranches", "staff"]
const ROW = 46

function Track({ cos }: { cos: Company[] }) {
  const options = TRACK.filter((m) => rankBy(cos, m).length > 1)
  const [metric, setMetric] = useState<Metric>("students")
  const m = options.includes(metric) ? metric : options[0]
  const rows = m ? rankBy(cos, m) : []
  const out = cos.filter((c) => !rows.some((r) => r.name === c.name))
  if (!m) return null
  const lo = Math.min(0, ...rows.map((r) => r.value)), span = Math.max(0, ...rows.map((r) => r.value)) - lo || 1
  const zero = (-lo / span) * 100
  const all = [...rows.map((r) => ({ c: r as Company, value: r.value as number | null, rank: r.rank as number | null })), ...out.map((c) => ({ c, value: null, rank: null }))]
  return (
    <Panel>
      <PanelHeader title="مضمار الشركات" hint="اختر المقياس، وتنتقل كل شركة إلى ترتيبها فيه." />
      <div className="px-5 pt-4">
        <ChipGroup label="المقياس" value={m} options={options.map((o) => ({ value: o, label: METRIC_LABEL[o] }))} onChange={setMetric} />
      </div>
      {/* the DOM keeps the file's order so each row slides instead of being rebuilt */}
      <ul className="relative mx-4 my-4 sm:mx-5" style={{ height: all.length * ROW }}>
        {cos.map((co) => {
          const at = all.findIndex((x) => x.c.name === co.name)
          const { value, rank } = all[at]
          return (
            <li
              key={co.name}
              className={cn("absolute inset-x-0 top-0 grid grid-cols-[22px_104px_minmax(0,1fr)_84px] items-center gap-2 rounded-xl px-2 transition-transform duration-700 ease-[cubic-bezier(.2,.7,.2,1)] sm:grid-cols-[26px_140px_minmax(0,1fr)_110px] sm:gap-3", co.us && "bg-gold-soft")}
              style={{ height: ROW - 6, transform: `translateY(${at * ROW}px)` }}
            >
              <span className="num text-[15px] text-muted-foreground">{rank ?? "–"}</span>
              <span className={cn("truncate text-[15px] sm:text-[16px]", co.us ? "font-extrabold" : "font-medium")}>{co.short}</span>
              <span className="relative h-3.5 rounded-full bg-muted" aria-hidden="true">
                {value !== null && (
                  <span
                    className={cn("absolute inset-y-0 rounded-full transition-all duration-700 ease-[cubic-bezier(.2,.7,.2,1)]", co.us ? "bg-gold" : value < 0 ? "bg-bad" : "bg-primary/45")}
                    style={{ insetInlineStart: `${value < 0 ? zero - (-value / span) * 100 : zero}%`, width: `${(Math.abs(value) / span) * 100}%` }}
                  />
                )}
              </span>
              <span className={cn("text-end text-[15px] sm:text-[17px]", value === null ? "text-[13px] text-muted-foreground sm:text-[14px]" : "font-bold")}>
                {value === null ? NA : <Ltr>{display(co.cells[m])}</Ltr>}
              </span>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

/* ------------------------------------------------------------ founded: years only */
function Founded({ cos }: { cos: Company[] }) {
  const rows = cos.flatMap((c) => (numOf(c.cells.founded) ? [{ c, y: numOf(c.cells.founded)! }] : [])).sort((a, b) => a.y - b.y)
  if (rows.length < 2) return null
  const lo = rows[0].y, hi = rows[rows.length - 1].y
  return (
    <Panel>
      <PanelHeader title="سنة التأسيس" hint={`من ${rows[0].c.short} (${lo}) إلى ${rows[rows.length - 1].c.short} (${hi}).`} />
      {/* wide: one line of time with names above and below in turn; phones: the same line, upright */}
      <div className="hidden px-[90px] py-6 md:block">
        <ol className="relative h-[150px]">
          <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-border" aria-hidden="true" />
          {rows.map(({ c, y }, k) => (
            <li key={c.name} className="absolute inset-y-0 w-0" style={{ insetInlineStart: `${((y - lo) / (hi - lo || 1)) * 100}%` }}>
              <span className={cn("absolute start-0 top-1/2 h-4 w-4 -translate-y-1/2 translate-x-1/2 rounded-full border-[3px] border-card", c.us ? "h-6 w-6 bg-gold" : "bg-primary/60")} aria-hidden="true" />
              <span className={cn("absolute start-0 flex translate-x-1/2 flex-col items-center whitespace-nowrap text-center leading-tight", k % 2 ? "top-[calc(50%+20px)]" : "bottom-[calc(50%+20px)]")}>
                <b className={cn("num text-[21px] font-extrabold", c.us && "text-gold-ink")}>{y}</b>
                <span className={cn("mt-0.5 text-[14px]", c.us ? "font-bold" : "text-muted-foreground")}>{c.short}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <ol className="space-y-3 px-5 py-5 md:hidden">
        {rows.map(({ c, y }) => (
          <li key={c.name} className="flex items-center gap-3">
            <span className={cn("h-3.5 w-3.5 shrink-0 rounded-full", c.us ? "bg-gold" : "bg-primary/45")} aria-hidden="true" />
            <b className={cn("num w-14 text-[19px] font-extrabold leading-none", c.us && "text-gold-ink")}>{y}</b>
            <span className={cn("text-[16px]", c.us && "font-bold")}>{c.short}</span>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

/* ------------------------------------------------------------ Al-Andalus against one company, line by line */
function FaceToFace({ cos, cols }: { cos: Company[]; cols: RivalSheet["cols"] }) {
  const us = cos.find((c) => c.us)
  const rivals = cos.filter((c) => !c.us)
  const byGrowth = rankBy(rivals, "growth")[0]
  const [pick, setPick] = useState(byGrowth?.name ?? rivals[0]?.name ?? "")
  const other = rivals.find((c) => c.name === pick) ?? rivals[0]
  if (!us || !other) return null
  // growth first, then the file's own order
  const lines = [...cols].sort((a, b) => Number(b[0] === "growth") - Number(a[0] === "growth")).filter(([k]) => us.cells[k] || other.cells[k])
  return (
    <Panel>
      <PanelHeader title="الأندلس وجهًا لوجه" hint="كل ما في الملف عن الشركتين، بندًا بندًا." />
      <div className="px-5 pt-4">
        <ChipGroup label="مع" value={other.name} options={rivals.map((r) => ({ value: r.name, label: r.short }))} onChange={setPick} />
      </div>
      <div className="p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-3 pb-2 text-[17px] font-extrabold sm:grid-cols-[minmax(0,1fr)_190px_minmax(0,1fr)]">
          <span className="text-gold-ink sm:text-end">{us.short}</span>
          <span className="hidden sm:block" />
          <span className="text-end sm:text-start">{other.short}</span>
        </div>
        <dl>
          {lines.map(([key, label]) => {
            const a = us.cells[key], b = other.cells[key]
            const na = key === "founded" || key === "years" ? null : numOf(a), nb = key === "founded" || key === "years" ? null : numOf(b)
            const max = Math.max(Math.abs(na ?? 0), Math.abs(nb ?? 0)) || 1
            const bars = na !== null || nb !== null
            return (
              <div key={key} className="grid grid-cols-2 items-center gap-x-3 gap-y-1 border-t py-2.5 sm:grid-cols-[minmax(0,1fr)_190px_minmax(0,1fr)]">
                <dt className="col-span-2 text-center text-[13.5px] text-muted-foreground sm:order-2 sm:col-span-1">{label}</dt>
                <Side raw={a} n={na} max={max} bars={bars} us />
                <Side raw={b} n={nb} max={max} bars={bars} />
              </div>
            )
          })}
        </dl>
      </div>
    </Panel>
  )
}

function Side({ raw, n, max, bars, us }: { raw?: string; n: number | null; max: number; bars: boolean; us?: boolean }) {
  const text = display(raw)
  return (
    <dd className={cn("min-w-0", us ? "sm:order-1 sm:text-end" : "text-end sm:order-3 sm:text-start")}>
      <span className={cn("text-[16px]", !text ? "text-[14px] text-muted-foreground" : bars ? "text-[18px] font-extrabold" : boolOf(raw) === null ? "font-medium" : "font-bold", boolOf(raw) === true && "text-ok")}>
        {text ? bars ? <Ltr>{text}</Ltr> : text : NA}
      </span>
      {/* the two bars grow away from the middle */}
      {bars && (
        <span className={cn("mt-1 flex h-2 overflow-hidden rounded-full bg-muted", us ? "sm:justify-end" : "justify-end sm:justify-start")} aria-hidden="true">
          <span className={cn("rounded-full transition-all duration-500", us ? "bg-gold" : n !== null && n < 0 ? "bg-bad" : "bg-primary/45")} style={{ width: `${(Math.abs(n ?? 0) / max) * 100}%` }} />
        </span>
      )}
    </dd>
  )
}

/* ------------------------------------------------------------ the communication department in each company */
function Department({ cos }: { cos: Company[] }) {
  const cell = (key: string) => (c: Company) => {
    const text = display(c.cells[key])
    if (!text) return <span className="whitespace-nowrap text-[14px] text-muted-foreground">{NA}</span>
    const b = boolOf(c.cells[key])
    return <span className={cn(b === true && "font-bold text-ok")}>{text}</span>
  }
  const col = (key: string, header: string, className?: string): Column<Company> => ({ key, header, render: cell(key), className })
  const columns: Column<Company>[] = [
    { key: "n", header: "الشركة", render: (c) => <span className={cn("whitespace-nowrap", c.us ? "font-extrabold text-gold-ink" : "font-medium")}>{c.short}</span> },
    col("reportsTo", "تتبع", "whitespace-nowrap"),
    { ...col("staff", "الموظفون"), sort: (c) => numOf(c.cells.staff) },
    col("secretary", "سكرتير للمدير"),
    col("commsFree", "تفرغ مسؤولي التواصل"),
    col("regFree", "تفرغ مسؤولي التسجيل"),
    col("agencies", "شركات تسويق"),
    col("complaints", "برنامج شكاوى"),
    col("withdrawal", "الانسحاب", "whitespace-nowrap"),
    col("kpis", "المؤشرات", "min-w-[240px] text-[15px] leading-relaxed"),
  ]
  return (
    <Panel>
      <PanelHeader title="إدارة التواصل المؤسسي في كل شركة" hint={`كما كُتبت في الملف. «${NA}» تعني خانة فارغة أو «-»، لا «لا».`} />
      <DataTable rows={cos} columns={columns} rowKey={(c) => c.name} caption="إدارة التواصل المؤسسي في كل شركة" stickyFirst />
    </Panel>
  )
}
