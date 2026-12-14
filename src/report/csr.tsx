/**
 * «المسؤولية المجتمعية» initiatives as A4 pages: the list as filtered on the
 * initiatives tab (summary, branch status, one row per initiative, what needs
 * the management team, optional detail cards), or one initiative alone.
 * Every number and stage comes from src/data/csr.ts, the rules the page uses.
 * The evidence-folder link never enters the file (a PDF travels outside the platform).
 *
 * Pages are not cut at fixed row counts: every block is rendered once in a
 * measuring page and packed by its real height, so a taller line box (Tajawal on
 * Windows) moves a row to the next page instead of running into the footer.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Check, Minus, X } from "lucide-react"
import { toast } from "sonner"
import { LOGO_NAVY } from "@/assets/logo"
import type { Branch, CsrInitiative } from "@/data/types"
import { CONDITIONS, CSR_YEAR, STAGES, TRACKS, blockers, branchScore, canCount, charityConflict, conditions, evCount, evidenceItems, hasPartner, isCounted, lateness, scoreOne, stageOf, todayIso, trackLead } from "@/data/csr"
import { SAVE_ERROR, useDownloads } from "@/lib/downloads"
import { formatDate, formatNumber } from "@/lib/format"
import { exportPdf } from "./pdf"
import { PAGE_H, PAGE_W } from "./ReportPages"

export type CsrReportInput =
  | {
      kind: "list"
      /** the initiatives in the report, filtered and ordered as on the tab */
      inits: CsrInitiative[]
      /** every initiative of the year: branch scores and the charity rule look at all of them */
      all: CsrInitiative[]
      /** branches in the branch-status table */
      branches: Branch[]
      allBranches: Branch[]
      /** the filter as words, e.g. ["أندلس الزهراء", "المسار التعليمي"] */
      filters: string[]
      /** a track, stage or search filter is on, so the list is narrower than the branch status */
      narrowed: boolean
      details: boolean
    }
  | { kind: "one"; init: CsrInitiative; all: CsrInitiative[]; allBranches: Branch[] }

const fmt = (n: number) => formatNumber(n)
const day = (d: string | null | undefined) => (d ? formatDate(d.slice(0, 10)) : "—")
const nameIn = (branches: Branch[], slug: string) => branches.find((b) => b.slug === slug)?.name ?? slug
const sum = (list: CsrInitiative[], f: (i: CsrInitiative) => number | null) => list.reduce((a, i) => a + (f(i) ?? 0), 0)
const safeFile = (s: string) => s.replace(/[\\/:*?"<>|«»\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 110)

export function csrReportTitle(input: CsrReportInput) {
  if (input.kind === "one") {
    const i = input.init
    const name = i.name || "بلا اسم"
    const branch = nameIn(input.allBranches, i.branch)
    return {
      eyebrow: "تقرير مبادرة · المسؤولية المجتمعية",
      title: name,
      sub: `${branch} · ${TRACKS[i.track].label} · العام الدراسي ${i.year}`,
      doc: `مبادرة ${name} - ${branch}`,
      file: `${safeFile(`مبادرة - ${branch} - ${name}`)}.pdf`,
    }
  }
  const scope = input.filters.length ? input.filters : ["جميع الفروع"]
  return {
    eyebrow: "إدارة التواصل المؤسسي · المسؤولية المجتمعية",
    title: "تقرير مبادرات المسؤولية المجتمعية",
    sub: [`العام الدراسي ${CSR_YEAR}`, ...scope].join(" · "),
    doc: `مبادرات المسؤولية المجتمعية ${CSR_YEAR} - ${scope.join(" - ")}`,
    file: `${safeFile(`مبادرات المسؤولية المجتمعية - ${scope.join(" - ")} - ${todayIso()}`)}.pdf`,
  }
}

/** what still waits for the management team; nothing once the counting decision is taken */
export function pendingActions(i: CsrInitiative, all: CsrInitiative[]): string[] {
  if (i.decision !== null) return []
  if (!i.planApproved) return ["الخطة لم تُعتمد من إدارة التواصل المؤسسي."]
  if (i.status !== "done") return []
  const out = canCount(i) ? ["منفذة وجاهزة لقرار الاحتساب."] : blockers(i)
  if (evCount(i) < 5) out.push(`الشواهد المكتملة ${fmt(evCount(i))} من 5.`)
  if (lateness(i).late) out.push("الشواهد تجاوزت أسبوعين من التنفيذ: تنبيه، والقرار للإدارة.")
  if (charityConflict(i, all)) out.push("احتُسب عمل خيري مدمج لهذا الفرع من قبل هذا العام، والمسموح مرة واحدة.")
  return out
}

/* ------------------------------------------------------------ the page frame */
const BODY_PAD = "px-12 pb-4 pt-10"

function Page({ n, total, measure, children }: { n: number; total: number; measure?: boolean; children: ReactNode }) {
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

function Band({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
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

function H({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="pb-2.5 pt-4">
      <h2 className="border-s-4 border-sky ps-2.5 text-[17px] font-extrabold leading-[26px]">{children}</h2>
      {sub && <p className="mt-0.5 text-[11.5px] leading-[18px] text-muted-foreground">{sub}</p>}
    </div>
  )
}

function Kpi({ label, value, sub, warn }: { label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <div className="rounded-lg border border-t-4 border-t-primary px-3 py-2">
      <div className="text-[11.5px] leading-[18px] text-muted-foreground">{label}</div>
      <div className={`num mt-0.5 text-[24px] font-extrabold leading-[32px] ${warn ? "text-warn" : "text-primary"}`}>{value}</div>
      <div className="text-[10.5px] leading-[16px] text-muted-foreground">{sub}</div>
    </div>
  )
}

const STAGE_CLS = ["bg-muted text-muted-foreground", "bg-sky-soft text-sky-ink", "bg-secondary text-secondary-foreground", "bg-gold-soft text-gold-ink", "bg-ok-soft text-ok"]
function StageTag({ i }: { i: CsrInitiative | null }) {
  const base = "inline-block whitespace-nowrap rounded-full px-2 text-[10.5px] font-bold leading-[18px]"
  if (!i) return <span className={`${base} border border-dashed font-medium text-muted-foreground`}>لم تُسجّل</span>
  if (i.decision === "rejected") return <span className={`${base} bg-bad-soft text-bad`}>غير محتسبة</span>
  const s = stageOf(i)
  return <span className={`${base} ${STAGE_CLS[s]}`}>{STAGES[s]}</span>
}

function Tag({ tone, children }: { tone: "bad" | "warn" | "gold" | "muted"; children: ReactNode }) {
  const cls = { bad: "bg-bad-soft text-bad", warn: "bg-warn-soft text-warn", gold: "bg-gold-soft text-gold-ink", muted: "bg-muted text-muted-foreground" }[tone]
  return <span className={`inline-block rounded-full px-1.5 text-[9.5px] font-bold leading-[16px] ${cls}`}>{children}</span>
}

function Tick({ ok, children, sub }: { ok: boolean | null; children: ReactNode; sub?: ReactNode }) {
  const cls = ok === null ? "bg-muted text-muted-foreground" : ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"
  return (
    <li className="flex items-start gap-2 py-[3px]">
      <span className={`mt-[2px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${cls}`}>
        {ok === null ? <Minus className="h-2.5 w-2.5" /> : ok ? <Check className="h-2.5 w-2.5" /> : <X className="h-2.5 w-2.5" />}
      </span>
      <span className="min-w-0 text-[11.5px] leading-[18px]">
        {children}
        {sub && <span className="block text-[10px] leading-[15px] text-muted-foreground">{sub}</span>}
      </span>
    </li>
  )
}

/* ------------------------------------------------------------ list blocks */
const COLS_BR = "minmax(0,1fr) 92px 92px 46px 46px 52px 52px 52px 58px"
const COLS_IN = "minmax(0,1fr) 78px 84px 58px 46px 50px 104px"
const headCls = "grid items-end gap-x-2 rounded-t-md border-b-2 border-primary/30 bg-secondary px-2 py-1.5 text-[10.5px] font-bold leading-[15px] text-secondary-foreground"
const rowCls = "grid items-start gap-x-2 border-b px-2 py-[7px]"

function Kpis({ inits }: { inits: CsrInitiative[] }) {
  const done = inits.filter((i) => i.status === "done")
  const pending = done.filter((i) => i.decision === null).length
  const rejected = inits.filter((i) => i.decision === "rejected").length
  const stu = sum(done, (i) => i.students), staff = sum(done, (i) => i.staff)
  return (
    <div className="grid grid-cols-4 gap-2 pb-1">
      <Kpi label="المبادرات" value={fmt(inits.length)} sub={`تعليمي ${fmt(inits.filter((i) => i.track === "edu").length)} · تربوي قيمي ${fmt(inits.filter((i) => i.track === "val").length)}`} />
      <Kpi label="المنفذة" value={fmt(done.length)} sub={`من ${fmt(inits.length)} مسجّلة`} />
      <Kpi label="المحتسبة" value={fmt(inits.filter(isCounted).length)} sub={rejected ? `وغير المحتسبة ${fmt(rejected)}` : "بقرار فريق الإدارة"} />
      <Kpi label="تنتظر قرار الإدارة" value={fmt(pending)} sub="منفذة بلا قرار احتساب" warn={pending > 0} />
      <Kpi label="المستفيدون" value={fmt(sum(done, (i) => i.beneficiaries))} sub="من خارج المدارس، في المنفذة" />
      <Kpi label="المتطوعون" value={fmt(stu + staff)} sub={`طلاب ${fmt(stu)} · منسوبون ${fmt(staff)}`} />
      <Kpi label="الساعات التطوعية" value={fmt(sum(done, (i) => i.hours))} sub="في المبادرات المنفذة" />
      <Kpi label="التكلفة" value={fmt(sum(done, (i) => i.cost))} sub="ريال، في المبادرات المنفذة" />
    </div>
  )
}

function BranchHead() {
  return (
    <div className={headCls} style={{ gridTemplateColumns: COLS_BR }}>
      <span>الفرع</span>
      <span>المسار التعليمي</span>
      <span>المسار التربوي القيمي</span>
      <span>مسجّلة</span>
      <span>محتسبة</span>
      <span>الالتزام /40</span>
      <span>التوثيق /35</span>
      <span>الوصول /25</span>
      <span>الدرجة /100</span>
    </div>
  )
}

function BranchRow({ b, all }: { b: Branch; all: CsrInitiative[] }) {
  const mine = all.filter((i) => i.branch === b.slug)
  const sc = branchScore(b.slug, all)
  const num = "num text-[12px] leading-[18px]"
  return (
    <div className={`${rowCls} items-center`} style={{ gridTemplateColumns: COLS_BR }}>
      <span className="min-w-0 text-[12px] font-bold leading-[18px]">{b.name}</span>
      <div className="flex"><StageTag i={trackLead(b.slug, "edu", all)} /></div>
      <div className="flex"><StageTag i={trackLead(b.slug, "val", all)} /></div>
      <span className={num}>{fmt(mine.length)}</span>
      <span className={num}>{fmt(mine.filter(isCounted).length)}</span>
      <span className={num}>{fmt(sc.compliance)}</span>
      <span className={num}>{fmt(sc.docs)}</span>
      <span className={num}>{fmt(sc.access)}</span>
      <span className="num text-[13px] font-extrabold leading-[18px] text-primary">{fmt(sc.total)}</span>
    </div>
  )
}

function InitHead() {
  return (
    <div className={headCls} style={{ gridTemplateColumns: COLS_IN }}>
      <span>المبادرة</span>
      <span>المرحلة</span>
      <span>التاريخ</span>
      <span>المستفيدون</span>
      <span>الشواهد</span>
      <span>الدرجة /50</span>
      <span>قرار الإدارة</span>
    </div>
  )
}

function InitRow({ i, branch }: { i: CsrInitiative; branch: string }) {
  const s = scoreOne(i), lt = lateness(i), done = i.status === "done"
  const tags: ReactNode[] = []
  if (lt.late && i.decision === null) tags.push(<Tag key="late" tone="bad">تجاوزت أسبوعين</Tag>)
  if (i.decidedLate && i.decision !== null) tags.push(<Tag key="dlate" tone="warn">قُرّرت والشواهد متأخرة</Tag>)
  if (i.charity) tags.push(<Tag key="ch" tone="gold">عمل خيري مدمج</Tag>)
  if (hasPartner(i)) tags.push(<Tag key="p" tone="muted">شراكة: {i.partnerName}</Tag>)
  return (
    <div className={rowCls} style={{ gridTemplateColumns: COLS_IN }}>
      <div className="min-w-0">
        <div className="text-[12.5px] font-bold leading-[19px]">{i.name || "بلا اسم"}</div>
        <div className="text-[10.5px] leading-[16px] text-muted-foreground">
          {branch} · {TRACKS[i.track].label}
        </div>
        {tags.length > 0 && <div className="mt-0.5 flex flex-wrap gap-1">{tags}</div>}
      </div>
      <div className="flex"><StageTag i={i} /></div>
      <div className="min-w-0">
        <div className="text-[10px] leading-[15px] text-muted-foreground">{done ? "نُفذت" : "مخطط"}</div>
        <div className="num text-[11px] leading-[17px]">{day(done ? i.executedDate : i.plannedDate)}</div>
      </div>
      <div className="num text-[12px] leading-[19px]">{done && i.beneficiaries !== null ? fmt(i.beneficiaries) : "—"}</div>
      <div className="num text-[12px] leading-[19px]">{done ? `${fmt(evCount(i))} من 5` : "—"}</div>
      <div className={`num text-[13px] leading-[19px] ${s.counted ? "font-extrabold text-primary" : "text-muted-foreground"}`}>{s.counted ? fmt(s.total) : "—"}</div>
      <div className="min-w-0">
        {i.decidedBy ? (
          <>
            <div className="text-[11px] leading-[17px]">{i.decidedBy}</div>
            {i.decidedAt && <div className="num text-[10px] leading-[15px] text-muted-foreground">{day(i.decidedAt)}</div>}
          </>
        ) : (
          <div className="text-[11px] leading-[17px] text-muted-foreground">{done ? "لم يُتخذ" : "—"}</div>
        )}
      </div>
    </div>
  )
}

function ActionRow({ i, branch, items }: { i: CsrInitiative; branch: string; items: string[] }) {
  return (
    <div className="grid items-start gap-x-3 border-b py-[7px]" style={{ gridTemplateColumns: "230px minmax(0,1fr)" }}>
      <div className="min-w-0">
        <div className="text-[12px] font-bold leading-[18px]">{i.name || "بلا اسم"}</div>
        <div className="text-[10.5px] leading-[16px] text-muted-foreground">
          {branch} · {TRACKS[i.track].short}
        </div>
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

/* ------------------------------------------------------------ one initiative */
function Facts({ i }: { i: CsrInitiative }) {
  const done = i.status === "done"
  const n = (v: number | null, unit = "") => (v === null ? "—" : `${fmt(v)}${unit}`)
  const facts: [string, string][] = done
    ? [
        ["التاريخ المخطط", day(i.plannedDate)],
        ["تاريخ التنفيذ", day(i.executedDate)],
        ["تاريخ رفع الشواهد", day(i.evidenceDate)],
        ["المستفيدون", n(i.beneficiaries)],
        ["طريقة الحصر", i.countMethod || "—"],
        ["الطلاب المتطوعون", n(i.students)],
        ["المنسوبون المتطوعون", n(i.staff)],
        ["الساعات التطوعية", n(i.hours)],
        ["التكلفة", n(i.cost, " ريال")],
        ["الجهة الشريكة", i.partnerName || "لا توجد"],
      ]
    : [
        ["التاريخ المخطط", day(i.plannedDate)],
        ["التنفيذ", "لم تُنفّذ بعد"],
        ["الجهة الشريكة", i.partnerName || "لا توجد"],
      ]
  const cell = (k: string, v: string) => (
    <div key={k} className="min-w-0">
      <dt className="text-[10px] leading-[15px] text-muted-foreground">{k}</dt>
      <dd className="num break-words text-[11.5px] font-medium leading-[18px]">{v}</dd>
    </div>
  )
  return (
    <dl className="grid grid-cols-5 gap-x-4 gap-y-2">
      {i.audience && <div className="col-span-5">{cell("الفئة المستهدفة", i.audience)}</div>}
      {facts.map(([k, v]) => cell(k, v))}
      {i.charity && <div className="col-span-5">{cell("العمل الخيري", `مدمج مع مكوّن ${TRACKS[i.track].label}`)}</div>}
    </dl>
  )
}

function Checks({ i, compact }: { i: CsrInitiative; compact?: boolean }) {
  const c = conditions(i), lt = lateness(i), done = i.status === "done"
  return (
    <div className="grid grid-cols-2 gap-5">
      <div>
        <div className="mb-1 text-[12px] font-extrabold leading-[18px]">الشروط الخمسة</div>
        <ul>
          {CONDITIONS.map((k) => (
            <Tick key={k.key} ok={c[k.key]} sub={k.key === "documented" && lt.late ? "تجاوزت أسبوعين، والقرار للإدارة" : k.key === "planned" && i.inPlan && !i.planApproved ? "بانتظار اعتماد الإدارة" : compact ? undefined : k.detail}>
              {k.label}
            </Tick>
          ))}
        </ul>
      </div>
      <div>
        <div className="mb-1 text-[12px] font-extrabold leading-[18px]">
          الشواهد الخمسة {done ? <span className="num text-[10.5px] font-medium text-muted-foreground">({fmt(evCount(i))} من 5 مكتملة)</span> : !compact && <span className="text-[10.5px] font-medium text-muted-foreground">(تُستكمل بعد التنفيذ)</span>}
        </div>
        {!done && compact ? (
          <p className="text-[11px] leading-[17px] text-muted-foreground">تُستكمل بعد التنفيذ.</p>
        ) : (
        <ul>
          {evidenceItems(i).map((e) => {
            const noPartner = e.key === "partner" && !hasPartner(i)
            return (
              <Tick key={e.key} ok={!done ? false : noPartner ? null : e.done} sub={noPartner ? "لا توجد شراكة، فيُعدّ مكتملًا" : compact ? undefined : e.detail}>
                {e.label}
              </Tick>
            )
          })}
        </ul>
        )}
      </div>
    </div>
  )
}

function ScoreParts({ i }: { i: CsrInitiative }) {
  const s = scoreOne(i)
  if (!s.counted)
    return (
      <p className="text-[11px] leading-[17px] text-muted-foreground">
        {i.decision === "rejected" ? "قررت الإدارة عدم احتسابها، فلا درجة لها." : i.status === "done" ? "تُحسب الدرجة من 50 عندما تحتسبها الإدارة." : "تُحسب الدرجة من 50 بعد التنفيذ والاحتساب."}
      </p>
    )
  return (
    <div className="grid grid-cols-4 gap-2 text-center">
      {(
        [
          ["الالتزام", s.compliance, 20],
          ["التوثيق", s.docs, 17.5],
          ["الوصول", s.access, 12.5],
          ["درجة المبادرة", s.total, 50],
        ] as const
      ).map(([l, v, of], k) => (
        <div key={l} className={`rounded-lg py-1.5 ${k === 3 ? "bg-secondary" : "bg-muted/60"}`}>
          <div className={`num text-[16px] font-extrabold leading-[24px] ${k === 3 ? "text-primary" : ""}`}>
            {fmt(v)}
            <span className="text-[10.5px] font-medium text-muted-foreground"> / {fmt(of)}</span>
          </div>
          <div className="text-[10.5px] leading-[16px] text-muted-foreground">{l}</div>
        </div>
      ))}
    </div>
  )
}

function Record({ i }: { i: CsrInitiative }) {
  const lines: string[] = []
  const when = (d: string | null | undefined) => (d ? ` · ${day(d)}` : "")
  if (i.planApprovedBy) lines.push(`اعتمد الخطة: ${i.planApprovedBy}${when(i.planApprovedAt)}`)
  if (i.decidedBy) lines.push(`${i.decision === "counted" ? "احتسبها" : "قرر عدم احتسابها"}: ${i.decidedBy}${when(i.decidedAt)}${i.decidedLate ? " · والشواهد متأخرة عن أسبوعين" : ""}`)
  if (!lines.length) return null
  return (
    <div className="space-y-0.5">
      {lines.map((t) => (
        <p key={t} className="num text-[11px] leading-[17px] text-muted-foreground">{t}</p>
      ))}
    </div>
  )
}

const clip = (s: string, n = 700) => (s.length > n ? s.slice(0, n).trimEnd() + "…" : s)

function DetailCard({ i, branch }: { i: CsrInitiative; branch: string }) {
  const s = scoreOne(i)
  return (
    <div className="pb-3">
      <div className="rounded-xl border px-4 py-3">
        <div className="mb-2.5 flex items-start justify-between gap-3 border-b pb-2">
          <div className="min-w-0">
            <div className="text-[13.5px] font-extrabold leading-[21px]">{i.name || "بلا اسم"}</div>
            <div className="text-[10.5px] leading-[16px] text-muted-foreground">
              {branch} · {TRACKS[i.track].label}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <StageTag i={i} />
            <span className={`num text-[15px] font-extrabold leading-[22px] ${s.counted ? "text-primary" : "text-muted-foreground"}`}>
              {s.counted ? fmt(s.total) : "—"}
              <span className="text-[10px] font-medium text-muted-foreground"> / 50</span>
            </span>
          </div>
        </div>
        <Facts i={i} />
        <div className="mt-2.5">
          <Checks i={i} compact />
        </div>
        <div className="mt-2">
          <ScoreParts i={i} />
        </div>
        <div className="mt-2">
          <Record i={i} />
        </div>
        {i.notes && <p className="mt-2 whitespace-pre-line border-t pt-2 text-[11px] leading-[17px]">ملاحظات: {clip(i.notes, 400)}</p>}
      </div>
    </div>
  )
}

function Stepper({ i }: { i: CsrInitiative }) {
  const s = stageOf(i), rejected = i.decision === "rejected"
  return (
    <ol className="grid grid-cols-5 gap-1">
      {STAGES.map((label, k) => {
        const failed = k === 4 && rejected
        const cls = failed ? "border-bad bg-bad-soft text-bad" : k <= s ? "border-primary bg-primary text-primary-foreground" : "border-border bg-white text-muted-foreground"
        return (
          <li key={label} className="flex flex-col items-center gap-1 text-center">
            <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-bold ${cls}`}>
              {failed ? <X className="h-3.5 w-3.5" /> : k <= s ? <Check className="h-3.5 w-3.5" /> : <span className="num">{k + 1}</span>}
            </span>
            <span className={`text-[11px] leading-[16px] ${k === s ? "font-bold" : "text-muted-foreground"}`}>{failed ? "غير محتسبة" : label}</span>
          </li>
        )
      })}
    </ol>
  )
}

function Note() {
  return (
    <p className="pt-4 text-[10px] leading-[16px] text-muted-foreground">
      الأرقام من بيانات بوابة التواصل المؤسسي وقت الإصدار، والدرجات بقواعد «دليل المسؤولية المجتمعية للفروع»: الالتزام 20 عند الاحتساب، والتوثيق 17.5 × (الشواهد المكتملة ÷ 5)، والوصول 12.5 × (المستفيدون ÷ 200) بحد أقصى 12.5، ودرجة الفرع من 100 مجموع أفضل مبادرة محتسبة في كل مسار. الاحتساب قرار فريق الإدارة. رابط مجلد الشواهد لا يدخل التقرير.
    </p>
  )
}

/* ------------------------------------------------------------ blocks and paging */
type Block = { key: string; node: ReactNode; keepNext?: boolean; head?: string }

function buildBlocks(input: CsrReportInput): Block[] {
  const t = csrReportTitle(input)
  const out: Block[] = [{ key: "band", node: <Band eyebrow={t.eyebrow} title={t.title} sub={t.sub} />, keepNext: true }]
  const branchOf = (slug: string) => nameIn(input.allBranches, slug)

  if (input.kind === "one") {
    const i = input.init
    const acts = pendingActions(i, input.all)
    out.push({ key: "stages", node: <div className="pb-4"><Stepper i={i} /></div> })
    out.push({ key: "h-data", node: <H>البيانات</H>, keepNext: true })
    out.push({ key: "facts", node: <Facts i={i} /> })
    out.push({ key: "h-checks", node: <H>الشروط والشواهد</H>, keepNext: true })
    out.push({ key: "checks", node: <Checks i={i} /> })
    out.push({ key: "h-score", node: <H>الدرجة من 50</H>, keepNext: true })
    out.push({ key: "score", node: <div className="space-y-2"><ScoreParts i={i} /><Record i={i} /></div> })
    if (acts.length) {
      out.push({ key: "h-act", node: <H sub="ما ينتظر فريق الإدارة في هذه المبادرة.">تحتاج إجراء</H>, keepNext: true })
      out.push({ key: "acts", node: <ActionRow i={i} branch={branchOf(i.branch)} items={acts} /> })
    }
    if (i.notes) {
      out.push({ key: "h-notes", node: <H>ملاحظات</H>, keepNext: true })
      out.push({ key: "notes", node: <p className="whitespace-pre-line text-[12px] leading-[19px]">{clip(i.notes, 2000)}</p> })
    }
    out[out.length - 1].keepNext = true
    out.push({ key: "note", node: <Note /> })
    return out
  }

  const { inits, all, branches } = input
  out.push({ key: "kpis", node: <Kpis inits={inits} /> })
  if (branches.length) {
    out.push({
      key: "h-br",
      node: <H sub={`${input.narrowed ? "من كل مبادرات الفرع هذا العام، لا من تصفية التقرير. " : ""}الدرجة من 100: أفضل مبادرة محتسبة في كل مسار، والمسار يظهر بمرحلة مبادرته الأكثر تقدمًا.`}>حالة الفروع</H>,
      keepNext: true,
    })
    out.push({ key: "th-br", node: <BranchHead />, keepNext: true })
    for (const b of branches) out.push({ key: `br-${b.slug}`, node: <BranchRow b={b} all={all} />, head: "th-br" })
  }
  out.push({ key: "h-in", node: <H sub={`${fmt(inits.length)} مبادرة، مرتبة بالفرع ثم المسار. الدرجة من 50 تُحسب بعد احتساب الإدارة.`}>المبادرات</H>, keepNext: true })
  out.push({ key: "th-in", node: <InitHead />, keepNext: true })
  for (const i of inits) out.push({ key: `in-${i.id}`, node: <InitRow i={i} branch={branchOf(i.branch)} />, head: "th-in" })

  const acts = inits.map((i) => ({ i, items: pendingActions(i, all) })).filter((a) => a.items.length)
  out.push({ key: "h-act", node: <H sub="ما ينتظر فريق الإدارة في مبادرات هذا التقرير: اعتماد الخطة، أو قرار الاحتساب بعد التنفيذ.">تحتاج إجراء</H>, keepNext: true })
  if (!acts.length) out.push({ key: "act-none", node: <p className="text-[12px] leading-[19px] text-muted-foreground">لا توجد مبادرات تنتظر إجراء.</p> })
  for (const a of acts) out.push({ key: `act-${a.i.id}`, node: <ActionRow i={a.i} branch={branchOf(a.i.branch)} items={a.items} /> })

  if (input.details && inits.length) {
    out.push({ key: "h-det", node: <H sub="الشروط الخمسة والشواهد الخمسة ودرجة كل مبادرة.">تفاصيل المبادرات</H>, keepNext: true })
    for (const i of inits) out.push({ key: `d-${i.id}`, node: <DetailCard i={i} branch={branchOf(i.branch)} /> })
  }
  out[out.length - 1].keepNext = true
  out.push({ key: "note", node: <Note /> })
  return out
}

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

export function CsrReportPages({ input, onReady }: { input: CsrReportInput; onReady: () => void }) {
  const blocks = useMemo(() => buildBlocks(input), [input])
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
/** `layer` must be rendered by the caller; it holds the off-screen pages while a PDF is being made */
export function useCsrPdf() {
  const downloads = useDownloads()
  const [job, setJob] = useState<{ input: CsrReportInput; ready: () => void } | null>(null)
  const pagesRef = useRef<HTMLDivElement>(null)

  const run = async (input: CsrReportInput) => {
    if (!downloads || job) return
    const t = csrReportTitle(input)
    try {
      // every weight the pages use must be loaded before they are measured
      await Promise.all(["400", "500", "700", "800"].map((w) => document.fonts?.load(`${w} 16px Tajawal`, "عربي 0123").catch(() => [])))
      await document.fonts?.ready
      await new Promise<void>((ready) => setJob({ input, ready }))
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const blob = await exportPdf(pagesRef.current!, t.doc)
      await downloads.save({ filename: t.file, data: blob })
      toast.success("حُفظ ملف PDF", { description: t.file })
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
        <CsrReportPages input={job.input} onReady={job.ready} />
      </div>
    </div>
  ) : null

  /** `available` false: saving files is not possible in this view, so the button is hidden */
  return { available: downloads !== null, ready: !!downloads, busy: !!job, run, layer }
}
