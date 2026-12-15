/**
 * «خطط الفروع»: reading rules shared by the plans tab and its PDF report, so both
 * say the same thing. Everything here comes from the branch's own sheet as read;
 * nothing is estimated.
 */
import type { CsrInitiative, CsrPlan, CsrPlanProject } from "./types"
import { TRACKS } from "./csr"
import { formatNumber } from "@/lib/format"

export const PLAN_TRACK_LABEL: Record<CsrPlanProject["track"], string> = { edu: TRACKS.edu.label, val: TRACKS.val.label, other: "مشروع إضافي" }

/** the projects the branch actually wrote (the sheet always has the two empty blocks) */
export const projectsOf = (p: CsrPlan | null | undefined) => (p?.projects ?? []).filter((x) => !x.empty)

export const totalBudget = (p: CsrPlan) => (p.projects ?? []).reduce((a, x) => a + (x.budget || 0), 0)

/** the first dated step from today on, across the plan's projects */
export const nextStep = (p: CsrPlan, today: string) =>
  (p.projects ?? [])
    .flatMap((x) => x.steps.filter((s) => s.dateIso && s.dateIso >= today).map((s) => ({ ...s, project: x.name })))
    .sort((a, b) => a.dateIso!.localeCompare(b.dateIso!))[0] ?? null

/** a value from the sheet's KPI row by its column (R..AC), as written */
export const planKpi = (p: CsrPlan, col: string) => p.kpi?.find((k) => k.col === col)?.value ?? "—"

/**
 * The initiative registered for a plan project: same name first; otherwise the
 * one started from this track of the plan («إنشاء مبادرة من الخطة»), but only
 * when the track has a single project, since `fromPlan` names the track and not
 * the project (الرياض has two projects in each track).
 */
export function linkedInitiative(plan: CsrPlan, x: CsrPlanProject, inits: CsrInitiative[]): CsrInitiative | null {
  const mine = inits.filter((i) => i.branch === plan.branch)
  const name = x.name.trim()
  const byName = name ? mine.find((i) => i.name.trim() === name) : undefined
  if (byName) return byName
  const sameTrack = projectsOf(plan).filter((p) => p.track === x.track)
  if (sameTrack.length !== 1) return null
  return mine.find((i) => i.fromPlan === `${plan.branch}:${x.track}`) ?? null
}

/** what to follow up in a branch plan, from the sheet itself: missing plan or track, approval, dates, the sheet's own notes */
export function planFollowUps(plan: CsrPlan | null | undefined, today: string): string[] {
  if (!plan || plan.status === "no-link") return ["لم يُضف رابط الخطة بعد في سجل روابط المسؤولية المجتمعية."]
  const projects = projectsOf(plan)
  const out: string[] = []
  if (!projects.length) out.push("لم تُعبّأ الخطة بعد: الورقة موجودة، ولم يُكتب فيها مشروع.")
  else
    for (const t of ["edu", "val"] as const)
      if (!projects.some((p) => p.track === t)) out.push(`لا مشروع في ${TRACKS[t].label}.`)
  for (const p of projects) {
    const label = p.name ? `«${p.name}»` : `مشروع ${PLAN_TRACK_LABEL[p.track]} بلا اسم`
    if (!p.approval) out.push(`${label}: الاعتماد لم يُحدَّد.`)
    else if (p.approval !== "معتمد") out.push(`${label}: ${p.approval}.`)
    if (!p.steps.length) out.push(`${label}: لم تُكتب خطوات العمل.`)
    const flagged = p.steps.filter((s) => s.dateFlag).length
    if (flagged) out.push(`${label}: خطوات بتاريخ قبل بداية العام الدراسي: ${formatNumber(flagged)}.`)
    const undated = p.steps.filter((s) => !s.dateIso).length
    if (undated) out.push(`${label}: خطوات بلا تاريخ تنفيذ: ${formatNumber(undated)}.`)
  }
  for (const t of plan.issues ?? []) out.push(t)
  if (projects.length && !nextStep(plan, today)) out.push("لا خطوة قادمة بتاريخ في الخطة.")
  return out
}
