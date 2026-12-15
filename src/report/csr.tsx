/**
 * «المسؤولية المجتمعية» initiatives as A4 pages: the list as filtered on the
 * initiatives tab (summary, branch status, one row per initiative, what needs
 * the management team, optional detail cards), or one initiative alone.
 * Every number and stage comes from src/data/csr.ts, the rules the page uses.
 * The evidence-folder link never enters the file (a PDF travels outside the platform).

 * Paging and the page frame are shared with the branch-plans report (./paged).
 */
import type { ReactNode } from "react"
import { Check, Minus, X } from "lucide-react"
import type { Branch, CsrInitiative } from "@/data/types"
import { CONDITIONS, CSR_YEAR, STAGES, TRACKS, blockers, branchScore, canCount, charityConflict, conditions, evCount, evidenceItems, hasPartner, isCounted, lateness, scoreOne, stageOf, todayIso, trackLead } from "@/data/csr"
import { formatDate } from "@/lib/format"
import { ActionRow, Band, H, Kpi, fmt, headCls, rowCls, safeFile, usePagedPdf, type Block } from "./paged"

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

const day = (d: string | null | undefined) => (d ? formatDate(d.slice(0, 10)) : "—")
const nameIn = (branches: Branch[], slug: string) => branches.find((b) => b.slug === slug)?.name ?? slug
const sum = (list: CsrInitiative[], f: (i: CsrInitiative) => number | null) => list.reduce((a, i) => a + (f(i) ?? 0), 0)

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

const STAGE_CLS = ["bg-muted text-muted-foreground", "bg-sky-soft text-sky-ink", "bg-secondary text-secondary-foreground", "bg-gold-soft text-gold-ink", "bg-ok-soft text-ok"]
export function StageTag({ i }: { i: CsrInitiative | null }) {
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

function InitActions({ i, branch, items }: { i: CsrInitiative; branch: string; items: string[] }) {
  return <ActionRow title={i.name || "بلا اسم"} sub={`${branch} · ${TRACKS[i.track].short}`} items={items} />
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

/* ------------------------------------------------------------ blocks */

export function csrReportBlocks(input: CsrReportInput): Block[] {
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
      out.push({ key: "acts", node: <InitActions i={i} branch={branchOf(i.branch)} items={acts} /> })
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
  for (const a of acts) out.push({ key: `act-${a.i.id}`, node: <InitActions i={a.i} branch={branchOf(a.i.branch)} items={a.items} /> })

  if (input.details && inits.length) {
    out.push({ key: "h-det", node: <H sub="الشروط الخمسة والشواهد الخمسة ودرجة كل مبادرة.">تفاصيل المبادرات</H>, keepNext: true })
    for (const i of inits) out.push({ key: `d-${i.id}`, node: <DetailCard i={i} branch={branchOf(i.branch)} /> })
  }
  out[out.length - 1].keepNext = true
  out.push({ key: "note", node: <Note /> })
  return out
}

/* ------------------------------------------------------------ export */
/** `layer` must be rendered by the caller; it holds the off-screen pages while a PDF is being made */
export function useCsrPdf() {
  const pdf = usePagedPdf()
  const run = (input: CsrReportInput) =>
    pdf.run(() => {
      const t = csrReportTitle(input)
      return { blocks: csrReportBlocks(input), doc: t.doc, file: t.file }
    })
  return { ...pdf, run }
}
