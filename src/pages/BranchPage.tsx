import { useMemo, useState } from "react"
import { ChevronLeft, ExternalLink } from "lucide-react"
import { useRouter } from "@/lib/router"
import { useStore } from "@/data/store"
import { INDICATORS, LINK_STATE_LABEL, resolveLink } from "@/data/links"
import type { Branch, CellValue, IndicatorDetailDoc, IndicatorKey, IndicatorSummary, StageSummary, SyncEvent } from "@/data/types"
import {
  COMPLETE_LABEL,
  COMPLETE_TONE,
  FRESH_LABEL,
  FRESH_TONE,
  PERIODS,
  TARGET_LABEL,
  TARGET_TONE,
  buildRows,
  periodCells,
  periodLabel,
  sharedEvents,
  targetStatus,
  type BranchRow,
  type PeriodKey,
} from "@/data/insights"
import { TERM_LABEL, branchComponents, fileNotes, hasResult, planKindLabel, planShape, planTotals, stageName, type PlanKind } from "@/data/indicators"
import { formatDate, formatNumber, matches } from "@/lib/format"
import { usePersistent } from "@/lib/persist"
import { cn } from "@/lib/utils"
import { Gate } from "@/components/Gate"
import { DataTable, type Column } from "@/components/DataTable"
import { JourneyChart, JourneySteps, Legend, journey } from "@/components/charts"
import { Banner, ChipGroup, EmptyState, Octagram, OpenLink, Panel, PanelHeader, Pill, SearchField, Val } from "@/components/common"
import { LINK_TONE, PeriodSwitch, latestResult } from "./OverviewPage"
import { FileNotes, PlanMeter } from "./indicators/parts"

const SOURCE_NAMES: Record<string, string> = {
  "abha-snapshot": "نسخة نصية من ملف المنصة الشاملة",
  "zahra-screenshot": "لقطة شاشة من ملف المنصة الشاملة",
}
const SOURCE_LABEL = new Proxy(SOURCE_NAMES, {
  get: (t, k: string) => t[k] ?? (k.startsWith("sheet-") ? "قراءة مباشرة من ملف المنصة الشاملة" : undefined),
})
const RESULT_LABEL: Record<SyncEvent["result"], string> = { success: "نجحت", partial: "نجحت جزئيًا", failed: "فشلت" }
const RESULT_TONE = { success: "ok", partial: "sky", failed: "bad" } as const

export function BranchPage({ slug }: { slug: string }) {
  const { data } = useStore()
  const { go } = useRouter()
  const rows = useMemo(() => buildRows(data, "s1"), [data])
  const row = rows.find((r) => r.b.slug === slug)
  return (
    <>
      <nav aria-label="مسار الصفحة" className="pt-6 text-[15px] text-muted-foreground">
        <button type="button" onClick={() => go({ page: "indicators" })} className="hover:text-foreground hover:underline">
          رضا العملاء وجودة التواصل
        </button>
        <ChevronLeft className="mx-1 inline h-4 w-4" aria-hidden="true" />
        <span className="text-foreground">{row ? row.b.name : "فرع"}</span>
      </nav>
      <Gate needs={["branches", "indicators", "indicatorDetails", "syncLog", "settings", "alertState", "meta"]}>
        {!row ? (
          <Panel className="mt-6">
            <EmptyState
              title="لم نجد هذا الفرع"
              body="قد يكون الرابط قديمًا أو أن الفرع غير مسجّل في سجل الروابط."
              action={
                <button type="button" onClick={() => go({ page: "indicators" })} className="text-[16px] font-bold text-primary underline">
                  العودة إلى الفروع
                </button>
              }
            />
          </Panel>
        ) : (
          <BranchBody row={row} summaries={data.indicators.filter((i) => i.branch === slug)} />
        )}
      </Gate>
    </>
  )
}

type Tab = "satisfaction" | "communication" | "log"
const SECTIONS: [Tab, string][] = [
  ["satisfaction", "رضا العملاء"],
  ["communication", "جودة التواصل"],
  ["log", "سجل التحديثات"],
]

function BranchBody({ row, summaries }: { row: BranchRow; summaries: IndicatorSummary[] }) {
  const { b, sync, fresh, complete, stages } = row
  const { data } = useStore()
  const [saved, setTab] = usePersistent<Tab>("branch-tab", "satisfaction")
  // a tab saved before «الخطط» and «المراحل» were folded into each indicator falls back to the first one
  const tab: Tab = SECTIONS.some(([k]) => k === saved) ? saved : "satisfaction"

  return (
    <>
      <section className="pattern-stars rise relative mt-4 overflow-hidden rounded-3xl bg-band px-6 py-7 text-band-foreground sm:px-9">
        <Octagram className="pointer-events-none absolute -end-12 -top-14 h-56 w-56 text-gold/25" strokeWidth={1} />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <p className="text-[15px] text-band-soft">{b.fileTitle ?? "المنصة الشاملة 2026/2027"}</p>
            <h1 className="mt-1 text-[34px] font-extrabold leading-tight sm:text-[42px]">أندلس {b.name}</h1>
            <div className="mt-3 flex flex-wrap gap-2">
              <Pill tone={FRESH_TONE[fresh]}>{FRESH_LABEL[fresh]}</Pill>
              <Pill tone={COMPLETE_TONE[complete]}>{COMPLETE_LABEL[complete]}</Pill>
              {INDICATORS.map((it) => {
                const st = resolveLink(b, it.key).state
                return (
                  <Pill key={it.key} tone={LINK_TONE[st]}>
                    {it.short}: {LINK_STATE_LABEL[st]}
                  </Pill>
                )
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            {INDICATORS.map((it) => {
              const last = latestResult(summaries.find((x) => x.indicator === it.key))
              return (
                <div key={it.key} className="min-w-[150px] rounded-2xl bg-white/[0.08] px-4 py-3 ring-1 ring-white/15">
                  <div className="text-[14px] text-white/70">{it.short}</div>
                  <div className="num text-[26px] font-extrabold" dir="ltr">{last?.v?.raw ?? "—"}</div>
                  <div className="text-[13px] text-white/65">{last ? `آخر نتيجة: ${last.label}` : "لا نتائج مستلمة"}</div>
                </div>
              )
            })}
          </div>
        </div>
        <dl className="relative mt-6 grid grid-cols-1 gap-3 border-t border-white/15 pt-5 text-[15px] sm:grid-cols-3">
          <div>
            <dt className="text-white/65">آخر مزامنة ناجحة</dt>
            <dd className="num mt-0.5 font-bold">{sync.lastSuccess ? formatDate(sync.lastSuccess.succeededAt) : "لم تُقرأ بيانات الفرع بعد"}</dd>
          </div>
          <div>
            <dt className="text-white/65">آخر محاولة تحديث</dt>
            <dd className="num mt-0.5 font-bold">
              {sync.lastAttempt ? `${formatDate(sync.lastAttempt.attemptedAt)} · ${RESULT_LABEL[sync.lastAttempt.result]}` : "لا محاولات مسجلة"}
            </dd>
          </div>
          <div>
            <dt className="text-white/65">طريقة القراءة</dt>
            <dd className="mt-0.5 font-bold">{sync.lastSuccess?.method ?? "بانتظار الربط"}</dd>
          </div>
        </dl>
        <div className="relative mt-5 flex flex-wrap gap-2">
          {b.fileUrl ? (
            <a href={b.fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[16px] font-bold text-[hsl(240_57%_30%)] hover:bg-white/90">
              فتح ملف المنصة الشاملة
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          ) : (
            <span className="inline-flex h-11 items-center rounded-full border border-dashed border-white/40 px-5 text-[15px] text-white/75">رابط ملف الفرع غير متاح بعد</span>
          )}
          {INDICATORS.map((it) => {
            const l = resolveLink(b, it.key)
            return l.url && (l.state === "direct" || l.state === "flagged") ? (
              <a key={it.key} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-white/10 px-4 text-[15px] ring-1 ring-white/25 hover:bg-white/15">
                {it.short}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null
          })}
        </div>
      </section>

      {sync.failing && (
        <div className="mt-5">
          <Banner tone="bad" title="فشل آخر تحديث لبيانات هذا الفرع">
            {sync.lastAttempt?.message ?? "تعذّرت قراءة ملف الفرع."}{" "}
            {sync.lastSuccess ? `القيم المعروضة من قراءة ${formatDate(sync.lastSuccess.succeededAt)} وليست محدّثة.` : "لا توجد قيم سابقة."}
          </Banner>
        </div>
      )}

      <div
        role="tablist"
        aria-label="أقسام ملف الفرع"
        className="sticky top-[env(safe-area-inset-top,0px)] z-20 -mx-4 mt-5 flex gap-1 overflow-x-auto border-b bg-background/95 px-4 backdrop-blur [scrollbar-width:none] md:top-[calc(env(safe-area-inset-top,0px)+56px)]"
      >
        {SECTIONS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls="branch-panel"
            onClick={() => setTab(id)}
            className={cn(
              "relative inline-flex h-12 shrink-0 items-center gap-1.5 px-3.5 text-[15px] transition-colors",
              tab === id ? "font-bold text-primary" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
            {tab === id && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-primary" aria-hidden="true" />}
          </button>
        ))}
      </div>

      <div id="branch-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {(tab === "satisfaction" || tab === "communication") && (
          <IndicatorSection
            key={tab}
            b={b}
            ind={tab}
            s={summaries.find((x) => x.indicator === tab)}
            stages={stages.filter((x) => x.indicator === tab)}
            detail={data.indicatorDetails.find((x) => x.branch === b.slug && x.indicator === tab)}
          />
        )}

        {tab === "log" && <SyncLog b={b} />}
      </div>
    </>
  )
}

/* ------------------------------------------------------------ indicator section */
function IndicatorSection({ b, ind, s, stages, detail }: { b: Branch; ind: IndicatorKey; s?: IndicatorSummary; stages: StageSummary[]; detail?: IndicatorDetailDoc }) {
  const def = INDICATORS.find((x) => x.key === ind)!
  const comps = useMemo(() => branchComponents(detail, s), [detail, s])
  const notes = useMemo(() => fileNotes(s, detail, stages), [s, detail, stages])
  const stageComps = useMemo(() => Array.from(new Set(stages.flatMap((x) => (x.subIndicators ?? []).map((c) => c.name.trim())))), [stages])
  return (
    <section id={`sec-${ind}`} className="mt-6" aria-labelledby={`title-${ind}`}>
      <div>
        <p className="text-[14px] font-bold text-sky-ink"><span className="num" dir="ltr">{s?.code ?? def.code}</span></p>
        <h2 id={`title-${ind}`} className="text-[24px] font-bold">{def.title}</h2>
        <p className="text-[16px] text-muted-foreground">المعامل ومراحله وخطة عمله كما وردت في ملف الفرع.</p>
      </div>

      <div className="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel className="rise">
          <PanelHeader title="المعامل خلال العام" actions={<Legend items={[{ label: "المستهدف", className: "border-gold", dashed: true }, { label: "النتيجة", className: "bg-primary" }]} />} />
          <div className="space-y-4 px-5 py-5">
            <JourneyChart s={s} height={260} />
            {s && <JourneySteps s={s} />}
            {s && journey(s).skipped.length > 0 && (
              <p className="text-[14px] text-muted-foreground">
                قيم ليست نسبة مئوية فلا تظهر في الرسم: <span className="num" dir="ltr">{journey(s).skipped.join(" · ")}</span>
              </p>
            )}
          </div>
        </Panel>
        <IndicatorFacts b={b} ind={ind} s={s} />
      </div>

      <Panel className="mt-5">
        <PanelHeader title="حالة تحقيق المستهدف" hint="مقارنة مباشرة بين نتيجة كل فترة ومستهدفها، فقط عندما يكونان نسبتين مئويتين في الملف." />
        <ul className="grid grid-cols-1 divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:divide-x-reverse">
          {PERIODS.map((p) => {
            const { target, result } = periodCells(s, p.key)
            const st = targetStatus(result, target, !!s)
            return (
              <li key={p.key} className="px-5 py-4">
                <div className="text-[15px] font-medium text-muted-foreground">{p.label}</div>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-3 text-[15px]">
                  <span>
                    النتيجة <Val v={result} className="text-[17px] font-bold text-primary" />
                  </span>
                  <span>
                    المستهدف <Val v={target} empty="غير مكتوب" className="text-[17px] font-bold text-gold-ink" />
                  </span>
                </div>
                <Pill tone={TARGET_TONE[st]} className="mt-2">{TARGET_LABEL[st]}</Pill>
              </li>
            )
          })}
        </ul>
      </Panel>

      <Panel className="mt-5">
        <PanelHeader title="مكونات المعامل" hint="بأسمائها في ملف الفرع. القيمة تظهر حيث كُتبت فقط." />
        {comps.length === 0 ? (
          <EmptyState compact title="لم تُقرأ مكونات المعامل" body="تظهر بعد قراءة ملف الفرع." />
        ) : !comps.some((c) => c.cells.length) ? (
          <div className="px-5 py-4">
            <ul className="flex flex-wrap gap-1.5">
              {comps.map((c) => (
                <li key={c.name} className="rounded-full bg-secondary px-3 py-1 text-[15px] font-medium text-secondary-foreground">{c.name}</li>
              ))}
            </ul>
            <p className="mt-2.5 text-[14px] text-muted-foreground">
              {stageComps.length ? "الملف يكتب قيم المكونات في كل مرحلة، لا على مستوى الفرع. انظر «قيم المكونات في المراحل» أدناه." : "الملف لا يكتب قيمًا للمكونات على مستوى الفرع."}
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {comps.map((c) => (
              <li key={c.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-5 py-3">
                <span className="text-[16px] font-bold">{c.name}</span>
                {c.cells.length ? (
                  <span className="flex flex-wrap gap-1.5">
                    {c.cells.map(([label, v]) => (
                      <span key={label} className="rounded-md bg-muted px-2 py-0.5 text-[14px] text-muted-foreground">
                        {label} <span className="num font-bold text-foreground" dir="ltr">{v!.raw}</span>
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="text-[14px] text-muted-foreground">{stageComps.length ? "قيمه مكتوبة في المراحل" : "بلا قيمة على مستوى الفرع"}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {stages.length === 0 ? (
        <Panel className="mt-5">
          <EmptyState compact title="لم تُقرأ مراحل هذا المعامل" body="تظهر المراحل وخطة العمل بعد قراءة قسم المعامل من ملف الفرع." />
        </Panel>
      ) : (
        <>
          <StageTable ind={ind} stages={stages} unnamed={detail?.unnamed ?? 0} />
          {stageComps.length > 0 && <ComponentStages stages={stages} names={stageComps} />}
          <PlanSection ind={ind} stages={stages} />
        </>
      )}

      {detail && detail.highlights.length > 0 && (
        <Panel className="mt-5">
          <PanelHeader title="أبرز الملاحظات" hint="بعناوينها ونصها كما كتبها الفرع في ملفه." />
          <ul className="grid grid-cols-1 divide-y md:grid-cols-2 md:divide-x md:divide-y-0 md:divide-x-reverse">
            {detail.highlights.map(([title, text]) => (
              <li key={title} className="min-w-0 px-5 py-4">
                <h3 className="text-[16px] font-bold">{title}</h3>
                {text.trim() ? (
                  <p className="mt-1.5 whitespace-pre-line break-words text-[15px] leading-relaxed">{text}</p>
                ) : (
                  <p className="mt-1.5 text-[15px] text-muted-foreground">لم يُكتب شيء في هذه الخانة.</p>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <FileNotes single groups={[{ key: ind, name: b.name, notes }]} />
    </section>
  )
}

/* ------------------------------------------------------------ stages of one indicator */
function Cell({ v, kind }: { v: CellValue | undefined; kind: "target" | "result" }) {
  if (!v?.raw) return <span className="text-[14px] text-muted-foreground">{kind === "result" ? "لم تُدخل" : "—"}</span>
  return (
    <span className={cn("num inline-flex rounded-md px-2 py-0.5 text-[15px] font-bold", kind === "result" ? "bg-secondary text-primary" : "bg-gold-soft text-gold-ink")} dir="ltr">
      {v.raw}
    </span>
  )
}

function StageTable({ ind, stages, unnamed }: { ind: IndicatorKey; stages: StageSummary[]; unnamed: number }) {
  const [period, setPeriod] = usePersistent<PeriodKey>("cc-period", "s1")
  const [track, setTrack] = useState("all")
  const [q, setQ] = useState("")
  const tracks = useMemo(() => Array.from(new Set(stages.map((s) => s.track).filter(Boolean))) as string[], [stages])
  const visible = stages.filter((s) => (track === "all" || s.track === track) && matches(q, stageName(s), s.owner))
  const pShort = PERIODS.find((p) => p.key === period)!.short
  const withResult = stages.filter((s) => hasResult(periodCells(s, period).result)).length
  const withOwner = stages.filter((s) => s.owner).length

  const columns: Column<StageSummary>[] = [
    { key: "stage", header: "المرحلة", sort: (s) => stageName(s), render: (s) => <span className="whitespace-nowrap text-[16px] font-bold">{stageName(s)}</span> },
    {
      key: "owner",
      header: "مسؤول المؤشر",
      sort: (s) => s.owner,
      render: (s) => (s.owner ? <span className="whitespace-nowrap">{s.owner}</span> : <Pill tone="warn">بلا مسؤول</Pill>),
    },
    ...(ind === "communication"
      ? ([{ key: "students", header: "عدد الطلاب", sort: (s) => s.studentCount?.num ?? null, render: (s) => <Val v={s.studentCount ?? null} empty="—" /> }] as Column<StageSummary>[])
      : []),
    { key: "annual", header: "مستهدف العام", sort: (s) => s.annualTarget?.num ?? null, render: (s) => <Cell v={s.annualTarget} kind="target" /> },
    ...(period === "year"
      ? []
      : ([{ key: "pt", header: `مستهدف ${pShort}`, sort: (s) => periodCells(s, period).target?.num ?? null, render: (s) => <Cell v={periodCells(s, period).target} kind="target" /> }] as Column<StageSummary>[])),
    { key: "pr", header: period === "year" ? "أداء نهاية العام" : `نتيجة ${pShort}`, sort: (s) => periodCells(s, period).result?.num ?? null, render: (s) => <Cell v={periodCells(s, period).result} kind="result" /> },
    {
      key: "st",
      header: "الحالة",
      render: (s) => {
        const { target, result } = periodCells(s, period)
        const st = targetStatus(result, target)
        return <Pill tone={TARGET_TONE[st]}>{TARGET_LABEL[st]}</Pill>
      },
    },
    {
      key: "plans",
      header: "برامج منفّذة",
      sort: (s) => planTotals([s])[2],
      render: (s) => {
        const [planned, , done] = planTotals([s])
        return planned ? (
          <span className="num whitespace-nowrap">
            <span className="font-bold">{formatNumber(done)}</span> <span className="text-muted-foreground">من {formatNumber(planned)}</span>
          </span>
        ) : (
          <span className="text-[14px] text-muted-foreground">لا برامج</span>
        )
      },
    },
  ]

  return (
    <Panel className="mt-5">
      <PanelHeader
        title="المراحل"
        hint={
          <>
            <span className="num">{formatNumber(stages.length)}</span> مرحلة مسمّاة في الملف، لـ<span className="num">{formatNumber(withOwner)}</span> منها مسؤول، وأُدخلت نتيجة {periodLabel(period)} في{" "}
            <span className="num">{formatNumber(withResult)}</span>.
          </>
        }
        actions={<PeriodSwitch value={period} onChange={setPeriod} compact />}
      />
      {(tracks.length > 1 || stages.length > 8) && (
        <div className="flex flex-col gap-3 border-b px-5 py-3 md:flex-row md:items-center md:justify-between">
          {tracks.length > 1 ? (
            <ChipGroup
              label="المسار"
              value={track}
              onChange={setTrack}
              options={[{ value: "all", label: "الكل", count: stages.length }, ...tracks.map((t) => ({ value: t, label: t, count: stages.filter((s) => s.track === t).length }))]}
            />
          ) : (
            <span />
          )}
          {stages.length > 8 && <SearchField id={`stage-search-${ind}`} value={q} onChange={setQ} placeholder="ابحث بالمرحلة أو المسؤول" className="md:w-64" />}
        </div>
      )}
      <DataTable
        caption="مراحل الفرع وقيم المعامل لكل مرحلة"
        rows={visible}
        columns={columns}
        rowKey={(s) => s.id}
        stickyFirst
        empty={<EmptyState compact title="لا مراحل تطابق الاختيار" body="غيّر المسار أو كلمة البحث." />}
      />
      <p className="border-t px-5 py-3 text-[14px] text-muted-foreground">
        الذهبي للمستهدف والأزرق للنتيجة، كما في الملف.
        {unnamed > 0 && <> في الملف <span className="num">{formatNumber(unnamed)}</span> {unnamed === 1 ? "قالب مرحلة" : "قوالب مراحل"} بلا اسم، وهي غير مستخدمة فلا تظهر.</>}
      </p>
    </Panel>
  )
}

function ComponentStages({ stages, names }: { stages: StageSummary[]; names: string[] }) {
  const [name, setName] = useState(names[0] ?? "")
  const rows = stages.map((st) => ({ st, sub: st.subIndicators?.find((x) => x.name.trim() === name.trim()) }))
  const columns: Column<(typeof rows)[number]>[] = [
    { key: "stage", header: "المرحلة", sort: (r) => stageName(r.st), render: (r) => <span className="whitespace-nowrap font-bold">{stageName(r.st)}</span> },
    { key: "per", header: "المستهدف / الطالب", render: (r) => <Val v={r.sub?.perStudent ?? null} empty="—" /> },
    { key: "annual", header: "مستهدف العام", sort: (r) => r.sub?.annualTarget?.num ?? null, render: (r) => <Val v={r.sub?.annualTarget ?? null} empty="—" /> },
    { key: "s1", header: "نتيجة ف1", sort: (r) => r.sub?.s1Result?.num ?? null, render: (r) => <Val v={r.sub?.s1Result ?? null} empty="—" /> },
    { key: "s2", header: "نتيجة ف2", sort: (r) => r.sub?.s2Result?.num ?? null, render: (r) => <Val v={r.sub?.s2Result ?? null} empty="—" /> },
    { key: "ye", header: "نهاية العام", sort: (r) => r.sub?.yearEnd?.num ?? null, render: (r) => <Val v={r.sub?.yearEnd ?? null} empty="—" /> },
  ]
  return (
    <Panel className="mt-5">
      <PanelHeader title="قيم المكونات في المراحل" hint="اختر مكوّنًا لعرض قيمه في كل مرحلة كما وردت في الملف." />
      <div className="border-b px-5 py-3">
        <ChipGroup label="المكوّن" value={name} onChange={setName} options={names.map((n) => ({ value: n, label: n }))} />
      </div>
      <DataTable caption={`قيم ${name} في مراحل الفرع`} rows={rows} columns={columns} rowKey={(r) => r.st.id} stickyFirst />
    </Panel>
  )
}

/* ------------------------------------------------------------ work plan */
function Triple({ c }: { c: [number, number, number] | undefined }) {
  if (!c || !c[0]) return <span className="text-[14px] text-muted-foreground">—</span>
  return (
    <span className="num whitespace-nowrap" aria-label={`مخططة ${c[0]}، معتمدة ${c[1]}، منفّذة ${c[2]}`}>
      <span className="font-bold">{formatNumber(c[0])}</span>
      <span className="mx-1 text-muted-foreground">·</span>
      <span className="text-sky-ink">{formatNumber(c[1])}</span>
      <span className="mx-1 text-muted-foreground">·</span>
      <span className="font-bold text-primary">{formatNumber(c[2])}</span>
    </span>
  )
}

function PlanSection({ ind, stages }: { ind: IndicatorKey; stages: StageSummary[] }) {
  const shape = useMemo(() => planShape(stages), [stages])
  const [picked, setKind] = useState<PlanKind>("part")
  const kind: PlanKind = shape.kinds.includes(picked) ? picked : (shape.kinds[0] ?? "prog")
  if (!shape.kinds.length)
    return (
      <Panel className="mt-5">
        <PanelHeader title="تنفيذ خطة العمل" />
        <EmptyState compact title="لا برامج مكتوبة في خطة العمل" body="لم يُكتب اسم أي برنامج في جداول خطة العمل لمراحل هذا المعامل." />
      </Panel>
    )
  const terms = shape.terms.filter((t) => stages.some((s) => s.plans?.[kind]?.[t]))
  const withPart = kind === "part" && stages.some((s) => s.participation)
  const columns: Column<StageSummary>[] = [
    { key: "stage", header: "المرحلة", sort: (s) => stageName(s), render: (s) => <span className="whitespace-nowrap font-bold">{stageName(s)}</span> },
    ...terms.map(
      (t): Column<StageSummary> => ({
        key: `t${t}`,
        header: `${TERM_LABEL[t]}: مخططة · معتمدة · منفّذة`,
        sort: (s) => s.plans?.[kind]?.[t]?.[0] ?? 0,
        render: (s) => <Triple c={s.plans?.[kind]?.[t]} />,
      }),
    ),
    ...(withPart
      ? ([
          { key: "pt", header: "مشاركات مستهدفة", sort: (s) => s.participation?.target?.num ?? null, render: (s) => <Val v={s.participation?.target} empty="—" /> },
          { key: "pp", header: "مخطط لها", sort: (s) => s.participation?.planned?.num ?? null, render: (s) => <Val v={s.participation?.planned} empty="—" /> },
          { key: "pe", header: "منفذة", sort: (s) => s.participation?.executed?.num ?? null, render: (s) => <Val v={s.participation?.executed} empty="—" /> },
        ] as Column<StageSummary>[])
      : []),
  ]
  return (
    <Panel className="mt-5">
      <PanelHeader title="تنفيذ خطة العمل" hint="عدّ صفوف خطة العمل في مراحل الفرع: المخططة، والمعتمد تخطيطها، والمؤشَّر عليها «تم التنفيذ»." />
      <div className={cn("grid grid-cols-1 divide-y", shape.kinds.length > 1 && "lg:grid-cols-2 lg:divide-x lg:divide-y-0 lg:divide-x-reverse")}>
        {shape.kinds.map((k) => {
          const kTerms = shape.terms.filter((t) => stages.some((s) => s.plans?.[k]?.[t]))
          return (
            <div key={k} className="min-w-0 px-5 py-4">
              <h3 className="text-[17px] font-bold">{planKindLabel(k, ind)}</h3>
              <div className={cn("mt-3 grid grid-cols-1 gap-x-6 gap-y-4", kTerms.length > 1 && "sm:grid-cols-2")}>
                {kTerms.map((t) => (
                  <div key={t} className="min-w-0">
                    <p className="mb-1 text-[14px] font-medium text-muted-foreground">{TERM_LABEL[t]}</p>
                    <PlanMeter c={planTotals(stages, k, t)} />
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-y px-5 py-3">
        <p className="text-[15px] font-bold">حسب المرحلة</p>
        {shape.kinds.length > 1 && <ChipGroup label="الجدول" value={kind} onChange={setKind} options={shape.kinds.map((k) => ({ value: k, label: planKindLabel(k, ind) }))} />}
      </div>
      <DataTable caption={`${planKindLabel(kind, ind)} حسب المرحلة`} rows={stages} columns={columns} rowKey={(s) => s.id} stickyFirst />
      {withPart && <p className="border-t px-5 py-3 text-[14px] text-muted-foreground">أعداد المشاركات (المستهدفة، المخطط لها، المنفذة) كما كُتبت في خانات كل مرحلة.</p>}
    </Panel>
  )
}

function IndicatorFacts({ b, ind, s }: { b: Branch; ind: IndicatorKey; s?: IndicatorSummary }) {
  const def = INDICATORS.find((x) => x.key === ind)!
  const link = resolveLink(b, ind)
  return (
    <Panel className="rise flex flex-col">
      <div className="border-b px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="num rounded-md bg-secondary px-2 py-0.5 text-[14px] font-bold text-secondary-foreground" dir="ltr">{s?.code ?? def.code}</span>
          {s?.status ? <Pill tone="ok">{s.status}</Pill> : <Pill>لم تصل القيم</Pill>}
        </div>
        <h3 className="mt-2 text-[22px] font-bold">{def.title}</h3>
        <p className="mt-1 text-[16px] text-muted-foreground">
          مسؤول المؤشر: <span className="font-medium text-foreground">{s?.owner ?? "غير مسجّل"}</span>
        </p>
      </div>
      <div className="space-y-3 px-5 py-4">
        {link.state === "flagged" && <Banner tone="warn" title="الرابط يحتاج مراجعة">{link.note}</Banner>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Pill tone={LINK_TONE[link.state]}>{LINK_STATE_LABEL[link.state]}</Pill>
          <OpenLink href={link.url} variant="solid">
            {link.state === "file-only" ? "فتح ملف الفرع" : link.url ? "فتح المعامل في Google Sheets" : "لا يوجد رابط"}
          </OpenLink>
        </div>
        {link.state !== "direct" && link.state !== "flagged" && link.note && <p className="text-[14px] text-muted-foreground">{link.note}</p>}
        {b.links[ind]?.registerNote && (
          <p className="rounded-lg bg-muted/70 px-3 py-2 text-[14px] text-muted-foreground">
            {b.links[ind]!.registerNote}{" "}
            {b.links[ind]!.registerUrl && (
              <a href={b.links[ind]!.registerUrl!} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">
                رابط السجل
              </a>
            )}
          </p>
        )}
        {s?.note && <p className="text-[14px] text-muted-foreground">{s.note}</p>}
        {s && (
          <p className="text-[14px] text-muted-foreground">
            المصدر: {SOURCE_LABEL[s.source] ?? s.source}
            {s.sourceRow ? ` · الصف ${s.sourceRow}` : ""} · {formatDate(s.capturedAt)}
          </p>
        )}
      </div>
    </Panel>
  )
}

/* ------------------------------------------------------------ sync log */
function SyncLog({ b }: { b: Branch }) {
  const { data } = useStore()
  const sourceUrl = (id: string) => data.meta?.sources.find((s) => s.id === id)?.url ?? null
  const sourceTitle = (id: string) => data.meta?.sources.find((s) => s.id === id)?.title ?? id
  const own = data.syncLog.filter((e) => e.branch === b.slug)
  const shared = sharedEvents(data.syncLog)
  const rows = [...own, ...shared]
  // Group by source so attempt and success times sit side by side.
  const bySource = Array.from(new Set(rows.map((e) => e.source))).map((src) => {
    const evs = rows.filter((e) => e.source === src).sort((x, y) => y.attemptedAt.localeCompare(x.attemptedAt))
    const ok = evs.filter((e) => e.succeededAt).sort((x, y) => y.succeededAt!.localeCompare(x.succeededAt!))[0]
    return { src, last: evs[0], ok, scope: evs[0].branch ? "بيانات الفرع" : "سجل مشترك لكل الفروع" }
  })
  const columns: Column<(typeof bySource)[number]>[] = [
    {
      key: "src",
      header: "المصدر",
      render: (r) => (
        <div className="min-w-[200px]">
          <div className="font-bold">{sourceTitle(r.src)}</div>
          <div className="text-[14px] text-muted-foreground">{r.scope} · {r.last.method}</div>
        </div>
      ),
    },
    { key: "attempt", header: "آخر محاولة مزامنة", sort: (r) => r.last.attemptedAt, render: (r) => <span className="num whitespace-nowrap">{formatDate(r.last.attemptedAt)}</span> },
    {
      key: "ok",
      header: "آخر مزامنة ناجحة",
      sort: (r) => r.ok?.succeededAt ?? null,
      render: (r) => (r.ok ? <span className="num whitespace-nowrap">{formatDate(r.ok.succeededAt)}</span> : <span className="text-muted-foreground">لا يوجد</span>),
    },
    { key: "res", header: "النتيجة", render: (r) => <Pill tone={RESULT_TONE[r.last.result]}>{RESULT_LABEL[r.last.result]}</Pill> },
    { key: "msg", header: "رسالة", render: (r) => <span className="text-[14px] text-muted-foreground">{r.last.message ?? "—"}</span> },
    { key: "url", header: "الرابط", render: (r) => <OpenLink href={r.last.url ?? sourceUrl(r.src)} size="sm">فتح</OpenLink> },
  ]
  return (
    <section id="sec-log" className="mt-6" aria-labelledby="log-title">
      <h2 id="log-title" className="text-[24px] font-bold">سجل آخر التحديثات</h2>
      <p className="text-[16px] text-muted-foreground">آخر محاولة قراءة لكل مصدر، وآخر قراءة نجحت منه. الفرق بينهما يبيّن إن كانت القيم المعروضة أقدم من آخر محاولة.</p>
      <Panel className="mt-4">
        {bySource.length ? (
          <DataTable caption="سجل مزامنة مصادر الفرع" rows={bySource} columns={columns} rowKey={(r) => r.src} />
        ) : (
          <EmptyState compact title="لا قراءات مسجلة" body="يظهر هنا كل تحديث لبيانات الفرع بعد ربط ملفه." />
        )}
        {own.length === 0 && bySource.length > 0 && (
          <p className="border-t px-5 py-3 text-[14px] text-muted-foreground">
            لم تُقرأ بيانات هذا الفرع من ملفه بعد. المعروض أعلاه سجلات مشتركة لكل الفروع فقط.
          </p>
        )}
      </Panel>
    </section>
  )
}
