/**
 * «خطط الفروع» as A4 pages: every branch's plan (summary, one row per branch with
 * its projects in each track, what to follow up, optional project details), or
 * one branch's plan in full. A read-only copy of each branch's sheet, so nothing
 * here is computed beyond counts; the follow-up points come from src/data/csrPlans.ts,
 * the rules the tab uses. Links (the follow-up file, the sheet) never enter the
 * file, since a PDF travels outside the platform.
 */
import type { ReactNode } from "react"
import type { Branch, CsrInitiative, CsrPlan, CsrPlanProject, CsrPlanStep } from "@/data/types"
import { CSR_YEAR, TRACKS, todayIso } from "@/data/csr"
import { PLAN_TRACK_LABEL, linkedInitiative, nextStep, planFollowUps, planKpi, projectsOf, totalBudget } from "@/data/csrPlans"
import { formatDate } from "@/lib/format"
import { StageTag } from "./csr"
import { ActionRow, Band, H, Kpi, fmt, headCls, rowCls, safeFile, usePagedPdf, type Block } from "./paged"

export type PlansReportInput =
  | { kind: "all"; plans: CsrPlan[]; branches: Branch[]; inits: CsrInitiative[]; details: boolean }
  | { kind: "one"; plan: CsrPlan; branch: string; inits: CsrInitiative[] }

const day = (d: string | null | undefined) => (d ? formatDate(d.slice(0, 10)) : "—")
/** a very long cell (one step in a sheet ran to ~2000 characters) is cut so a block still fits a page */
const clip = (s: string, n = 2400) => (s.length > n ? s.slice(0, n).trimEnd() + "…" : s)
const latest = (plans: CsrPlan[]) => plans.reduce<string | null>((m, p) => (!m || p.readAt > m ? p.readAt : m), null)

export function plansReportTitle(input: PlansReportInput) {
  const today = todayIso()
  if (input.kind === "one") {
    const p = input.plan
    return {
      eyebrow: "إدارة التواصل المؤسسي · المسؤولية المجتمعية",
      title: `خطة ${input.branch}`,
      sub: [`العام الدراسي ${CSR_YEAR}`, p.sheetTitle ? `ورقة «${p.sheetTitle}»` : null, `آخر قراءة ${day(p.readAt)}`].filter(Boolean).join(" · "),
      doc: `خطة المسؤولية المجتمعية - ${input.branch}`,
      file: `${safeFile(`خطة المسؤولية المجتمعية - ${input.branch} - ${today}`)}.pdf`,
    }
  }
  const read = latest(input.plans)
  return {
    eyebrow: "إدارة التواصل المؤسسي · المسؤولية المجتمعية",
    title: "خطط المسؤولية المجتمعية للفروع",
    sub: [`العام الدراسي ${CSR_YEAR}`, "جميع الفروع", read ? `آخر قراءة ${day(read)}` : null].filter(Boolean).join(" · "),
    doc: `خطط المسؤولية المجتمعية للفروع ${CSR_YEAR}`,
    file: `${safeFile(`خطط المسؤولية المجتمعية للفروع - ${today}`)}.pdf`,
  }
}

/* ------------------------------------------------------------ small parts */
function Approval({ v }: { v: string | null }) {
  const cls = v === "معتمد" ? "bg-ok-soft text-ok" : v ? "bg-bad-soft text-bad" : "bg-muted text-muted-foreground"
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 text-[10px] font-bold leading-[17px] ${cls}`}>{v ?? "الاعتماد لم يُحدَّد"}</span>
}

/** the initiative registered for this project, with its stage; nothing when there is none */
function Linked({ i }: { i: CsrInitiative | null }) {
  if (!i) return null
  return (
    <span className="inline-flex items-center gap-1 text-[10px] leading-[17px] text-muted-foreground">
      مسجّلة <StageTag i={i} />
    </span>
  )
}

function ProjectLine({ plan, x, inits }: { plan: CsrPlan; x: CsrPlanProject; inits: CsrInitiative[] }) {
  return (
    <div className="pb-1 last:pb-0">
      <div className="text-[11.5px] font-bold leading-[18px]">{x.name || "بلا اسم"}</div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Approval v={x.approval} />
        <Linked i={linkedInitiative(plan, x, inits)} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ all branches */
const COLS_PL = "108px minmax(0,1fr) minmax(0,1fr) 46px 132px"

function Kpis({ rows }: { rows: { b: Branch; p: CsrPlan | null }[] }) {
  const filled = rows.filter((r) => projectsOf(r.p).length > 0).length
  const projects = rows.flatMap((r) => projectsOf(r.p))
  const approved = projects.filter((x) => x.approval === "معتمد").length
  const budget = rows.reduce((a, r) => a + (r.p ? totalBudget(r.p) : 0), 0)
  const by = (t: CsrPlanProject["track"]) => projects.filter((x) => x.track === t).length
  const other = by("other")
  return (
    <div className="grid grid-cols-4 gap-2 pb-1">
      <Kpi label="فروع عبّأت خطتها" value={fmt(filled)} sub={`عدد الفروع ${fmt(rows.length)}`} />
      <Kpi label="مشاريع في الخطط" value={fmt(projects.length)} sub={`تعليمي ${fmt(by("edu"))} · تربوي قيمي ${fmt(by("val"))}${other ? ` · إضافي ${fmt(other)}` : ""}`} />
      <Kpi label="مشاريع معتمدة" value={fmt(approved)} sub={`عدد المشاريع ${fmt(projects.length)}`} />
      <Kpi label="الميزانية المخططة" value={fmt(budget)} sub="ريال، المكتوب بالأرقام في الخطوات" />
    </div>
  )
}

function PlanHead() {
  return (
    <div className={headCls} style={{ gridTemplateColumns: COLS_PL }}>
      <span>الفرع</span>
      <span>{TRACKS.edu.label}</span>
      <span>{TRACKS.val.label}</span>
      <span>الخطوات</span>
      <span>الخطوة القادمة</span>
    </div>
  )
}

function PlanRow({ b, p, inits, today }: { b: Branch; p: CsrPlan | null; inits: CsrInitiative[]; today: string }) {
  const name = <span className="min-w-0 text-[12px] font-bold leading-[18px]">{b.name}</span>
  if (!p || p.status === "no-link")
    return (
      <div className={rowCls} style={{ gridTemplateColumns: COLS_PL }}>
        {name}
        <span className="text-[11.5px] leading-[18px] text-muted-foreground" style={{ gridColumn: "2 / -1" }}>
          لم يُضف رابط الخطة بعد
        </span>
      </div>
    )
  const projects = projectsOf(p)
  const cell = (t: "edu" | "val") => {
    const list = projects.filter((x) => x.track === t)
    return (
      <div className="min-w-0">
        {list.length ? list.map((x) => <ProjectLine key={x.row} plan={p} x={x} inits={inits} />) : <span className="text-[11.5px] leading-[18px] text-muted-foreground">لم يُعبّأ</span>}
      </div>
    )
  }
  const other = projects.filter((x) => x.track === "other")
  const steps = projects.reduce((a, x) => a + x.steps.length, 0)
  const nx = nextStep(p, today)
  return (
    <div className={rowCls} style={{ gridTemplateColumns: COLS_PL }}>
      {name}
      {cell("edu")}
      {cell("val")}
      <span className="num text-[12px] leading-[18px]">{projects.length ? fmt(steps) : "—"}</span>
      <div className="min-w-0">
        {nx ? (
          <>
            <div className="num text-[11px] font-bold leading-[17px]">{day(nx.dateIso)}</div>
            <div className="line-clamp-2 text-[10.5px] leading-[16px] text-muted-foreground">{nx.action}</div>
          </>
        ) : (
          <span className="text-[10.5px] leading-[16px] text-muted-foreground">{projects.length ? "لا خطوة قادمة بتاريخ" : "—"}</span>
        )}
      </div>
      {other.length > 0 && (
        <div className="mt-1 flex flex-wrap items-start gap-x-2 border-t border-dashed pt-1" style={{ gridColumn: "2 / 4" }}>
          <span className="text-[10.5px] leading-[18px] text-muted-foreground">{PLAN_TRACK_LABEL.other}:</span>
          {other.map((x) => (
            <ProjectLine key={x.row} plan={p} x={x} inits={inits} />
          ))}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------ project details */
const COLS_ST = "minmax(0,1fr) 116px 68px 108px 108px"
/** a step this long reads as a paragraph: it takes the row's full width, its details go under it */
const LONG_STEP = 320

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : undefined}>
      <div className="text-[10.5px] leading-[16px] text-muted-foreground">{label}</div>
      <div className="whitespace-pre-line text-[11.5px] leading-[18px]">{children}</div>
    </div>
  )
}

function ProjectCard({ plan, x, inits }: { plan: CsrPlan; x: CsrPlanProject; inits: CsrInitiative[] }) {
  const dash = <span className="text-muted-foreground">—</span>
  return (
    <div className="pt-3">
      <div className="rounded-t-lg border border-b-0 bg-muted/40 px-3 py-2">
        <div className="text-[10.5px] leading-[16px] text-muted-foreground">
          {PLAN_TRACK_LABEL[x.track]}
          {x.trackNote ? ` · ${x.trackNote}` : ""}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="text-[14.5px] font-extrabold leading-[22px]">{x.name || "بلا اسم"}</h3>
          <Approval v={x.approval} />
          <Linked i={linkedInitiative(plan, x, inits)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-5 gap-y-2 border border-t-0 px-3 py-2.5">
        <Field label="هدف المشروع" wide>{x.goal ? clip(x.goal) : dash}</Field>
        <Field label="وصف مختصر" wide>{x.description ? clip(x.description) : dash}</Field>
        <Field label="الفئة المستهدفة">{x.audience || dash}</Field>
        <Field label="العدد المستهدف">{x.target || dash}</Field>
        <Field label="المؤشرات التي يخدمها">{x.indicators.length ? x.indicators.join("، ") : dash}</Field>
        <Field label="ملف المتابعة والتفاصيل">{x.follow?.url || x.follow?.text ? "أُضيف في الورقة" : dash}</Field>
        {x.approvalNote && <Field label="ملاحظات الاعتماد" wide>{clip(x.approvalNote)}</Field>}
      </div>
    </div>
  )
}

function StepsHead({ x }: { x: CsrPlanProject }) {
  return (
    <div>
      <div className="flex items-baseline justify-between px-1 pb-1 pt-2.5">
        <span className="text-[12px] font-bold leading-[18px]">خطة العمل · {x.name || "بلا اسم"}</span>
        <span className="num text-[10.5px] leading-[16px] text-muted-foreground">
          الخطوات: {fmt(x.steps.length)}
          {x.budget ? ` · الميزانية ${fmt(x.budget)} ريال` : ""}
        </span>
      </div>
      <div className={headCls} style={{ gridTemplateColumns: COLS_ST }}>
        <span>الإجراء</span>
        <span>المكلف بالعمل</span>
        <span>التاريخ</span>
        <span>الميزانية والبند</span>
        <span>الجهة الفنية ورد المرحلة</span>
      </div>
    </div>
  )
}

function StepRow({ s }: { s: CsrPlanStep }) {
  const long = s.action.length > LONG_STEP
  const small = "text-[11px] leading-[17px]"
  return (
    <div className={rowCls} style={{ gridTemplateColumns: COLS_ST }}>
      <div className="min-w-0 whitespace-pre-line text-[11.5px] leading-[18px]" style={long ? { gridColumn: "1 / -1", paddingBottom: 4 } : undefined}>
        {s.action ? clip(s.action) : "—"}
      </div>
      {long && <span />}
      <div className={`min-w-0 ${small}`}>{s.owner || "—"}</div>
      <div className="min-w-0">
        <div className={`num whitespace-nowrap ${small}`}>{s.dateIso ? day(s.dateIso) : s.date || "—"}</div>
        {s.dateFlag && <div className="text-[9.5px] font-bold leading-[15px] text-warn">قبل بداية العام</div>}
      </div>
      <div className="min-w-0">
        <div className={small}>{s.budget || "—"}</div>
        {s.item && <div className="text-[10px] leading-[15px] text-muted-foreground">{s.item}</div>}
      </div>
      <div className="min-w-0">
        {s.tech && <div className={small}>الجهة الفنية: {clip(s.tech, 600)}</div>}
        {s.reply && <div className={small}>رد المرحلة: {clip(s.reply, 600)}</div>}
        {!s.tech && !s.reply && <div className={`${small} text-muted-foreground`}>—</div>}
      </div>
    </div>
  )
}

/** a project's card and its steps; a project with no steps says so */
function projectBlocks(plan: CsrPlan, x: CsrPlanProject, inits: CsrInitiative[]): Block[] {
  const k = `${plan.branch}-${x.row}`
  // the card may end a page: its steps follow under a header that names the project, so a
  // long first step (one runs to ~2000 characters) does not push the card on and leave a blank page
  const out: Block[] = [{ key: `pj-${k}`, node: <ProjectCard plan={plan} x={x} inits={inits} />, keepNext: !x.steps.length }]
  if (!x.steps.length) {
    out.push({ key: `st0-${k}`, node: <p className="px-1 pt-2 text-[11.5px] leading-[18px] text-muted-foreground">لم تُكتب خطوات العمل بعد.</p> })
    return out
  }
  out.push({ key: `th-${k}`, node: <StepsHead x={x} />, keepNext: true })
  for (const s of x.steps) out.push({ key: `st-${k}-${s.row}`, node: <StepRow s={s} />, head: `th-${k}` })
  return out
}

function PlanKpis({ p }: { p: CsrPlan }) {
  const s = p.summary
  return (
    <div className="grid grid-cols-4 gap-2 pb-1">
      <Kpi label="مستهدف العام" value={planKpi(p, "S")} sub={`نتيجة العام السابق ${planKpi(p, "R")}`} />
      <Kpi label="الفصل الأول" value={planKpi(p, "U")} sub={`من مستهدف ${planKpi(p, "T")}`} />
      <Kpi label="الفصل الثاني" value={planKpi(p, "X")} sub={`من مستهدف ${planKpi(p, "W")}`} />
      <Kpi label="تحقق مستهدف العام" value={planKpi(p, "AC")} sub={s ? `${fmt(s.approved ?? 0)} معتمد من ${fmt(s.projects ?? 0)} حسب عدّاد الورقة` : "كما في الورقة"} />
    </div>
  )
}

const kpiLine = (p: CsrPlan) =>
  `مستهدف العام ${planKpi(p, "S")} · الفصل الأول ${planKpi(p, "U")} من ${planKpi(p, "T")} · الفصل الثاني ${planKpi(p, "X")} من ${planKpi(p, "W")} · تحقق مستهدف العام ${planKpi(p, "AC")}`

function Note() {
  return (
    <p className="pt-4 text-[10px] leading-[16px] text-muted-foreground">
      نسخة للاطلاع من ورقة المشاريع في ملف «المنصة الشاملة» لكل فرع كما قُرئت، والفرع يعدّل خطته في ملفه. «مسجّلة» تعني أن للمشروع مبادرة في تبويب «المبادرات» بمرحلتها الحالية. الميزانية مجموع ما كُتب بالأرقام في خطوات العمل. الروابط (ملف المتابعة والورقة) لا تدخل التقرير.
    </p>
  )
}

/* ------------------------------------------------------------ blocks */
export function plansReportBlocks(input: PlansReportInput): Block[] {
  const t = plansReportTitle(input)
  const today = todayIso()
  const out: Block[] = [{ key: "band", node: <Band eyebrow={t.eyebrow} title={t.title} sub={t.sub} />, keepNext: true }]

  if (input.kind === "one") {
    const p = input.plan
    const projects = projectsOf(p)
    const follow = planFollowUps(p, today)
    if (p.status !== "no-link") out.push({ key: "kpis", node: <PlanKpis p={p} /> })
    if (follow.length) {
      out.push({ key: "h-f", node: <H sub="من الخطة نفسها: ما لم يُعبّأ، والاعتماد، والتواريخ، وملاحظات الورقة.">تحتاج متابعة</H>, keepNext: true })
      out.push({ key: "f", node: <ActionRow title={input.branch} items={follow} /> })
    }
    if (projects.length) {
      out.push({ key: "h-p", node: <H sub={`عدد المشاريع: ${fmt(projects.length)}، بترتيبها في الورقة.`}>مشاريع الخطة</H>, keepNext: true })
      for (const x of projects) out.push(...projectBlocks(p, x, input.inits))
    }
    out[out.length - 1].keepNext = true
    out.push({ key: "note", node: <Note /> })
    return out
  }

  const plans = new Map(input.plans.map((p) => [p.branch, p]))
  const rows = input.branches.map((b) => ({ b, p: plans.get(b.slug) ?? null }))
  out.push({ key: "kpis", node: <Kpis rows={rows} /> })
  out.push({
    key: "h-pl",
    node: <H sub="مشاريع كل فرع في المسارين واعتمادها كما في ورقته، و«مسجّلة» إن كان للمشروع مبادرة في تبويب «المبادرات».">خطة كل فرع</H>,
    keepNext: true,
  })
  out.push({ key: "th-pl", node: <PlanHead />, keepNext: true })
  for (const r of rows) out.push({ key: `pl-${r.b.slug}`, node: <PlanRow b={r.b} p={r.p} inits={input.inits} today={today} />, head: "th-pl" })

  const follow = rows.map((r) => ({ b: r.b, items: planFollowUps(r.p, today) })).filter((f) => f.items.length)
  out.push({ key: "h-f", node: <H sub="من الخطط نفسها: ما لم يُعبّأ، والاعتماد، والتواريخ، وملاحظات الورقة.">تحتاج متابعة</H>, keepNext: true })
  if (!follow.length) out.push({ key: "f-none", node: <p className="text-[12px] leading-[19px] text-muted-foreground">لا شيء يحتاج متابعة في الخطط.</p> })
  for (const f of follow) out.push({ key: `f-${f.b.slug}`, node: <ActionRow title={f.b.name} items={f.items} /> })

  if (input.details) {
    const filled = rows.filter((r) => r.p && projectsOf(r.p).length)
    if (filled.length) out.push({ key: "h-d", node: <H sub="لكل مشروع: الهدف والوصف والفئة والمؤشرات والاعتماد، ثم خطة العمل كما في الورقة.">تفاصيل الخطط</H>, keepNext: true })
    for (const { b, p } of filled) {
      out.push({
        key: `hb-${b.slug}`,
        node: (
          <div className="pt-4">
            <div className="text-[15px] font-extrabold leading-[22px] text-primary">{b.name}</div>
            <div className="text-[10.5px] leading-[16px] text-muted-foreground">{kpiLine(p!)}</div>
          </div>
        ),
        keepNext: true,
      })
      for (const x of projectsOf(p)) out.push(...projectBlocks(p!, x, input.inits))
    }
  }
  out[out.length - 1].keepNext = true
  out.push({ key: "note", node: <Note /> })
  return out
}

/* ------------------------------------------------------------ export */
/** `layer` must be rendered by the caller; it holds the off-screen pages while a PDF is being made */
export function usePlansPdf() {
  const pdf = usePagedPdf()
  const run = (input: PlansReportInput) =>
    pdf.run(() => {
      const t = plansReportTitle(input)
      return { blocks: plansReportBlocks(input), doc: t.doc, file: t.file }
    })
  return { ...pdf, run }
}
