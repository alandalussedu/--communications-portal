/**
 * ما تعرضه صفحة «رضا العملاء وجودة التواصل» لمعامل واحد في فترة واحدة:
 * صف لكل فرع، وأعداد البطاقات، وما يحتاج متابعة. كله عدّ لما في الملفات.
 */
import type { Branch, CellValue, IndicatorDetailDoc, IndicatorKey, IndicatorSummary, PlanCount, StageSummary } from "./types"
import { periodCells, type BranchRow, type PeriodKey, type TargetStatus } from "./insights"
import { fileNotes, hasResult, planTotals } from "./indicators"

export type HomeRow = {
  b: Branch
  s?: IndicatorSummary
  detail?: IndicatorDetailDoc
  target: CellValue
  result: CellValue
  status: TargetStatus
  stages: StageSummary[]
  stagesWithResult: number
  noOwner: number
  noPrograms: number
  plans: PlanCount
  notes: string[]
}

export type FollowGroup = { key: string; title: string; hint: string; tone: "bad" | "warn" | "neutral"; items: { slug: string; name: string; text: string }[] }

export function homeView(rows: BranchRow[], details: IndicatorDetailDoc[], ind: IndicatorKey, period: PeriodKey) {
  const list: HomeRow[] = rows.map((r) => {
    const c = r.ind[ind]
    const stages = r.stages.filter((s) => s.indicator === ind)
    const detail = details.find((x) => x.branch === r.b.slug && x.indicator === ind)
    return {
      b: r.b,
      s: c.s,
      detail,
      target: c.target,
      result: c.result,
      status: c.status,
      stages,
      stagesWithResult: stages.filter((s) => hasResult(periodCells(s, period).result)).length,
      noOwner: stages.filter((s) => !s.owner).length,
      noPrograms: stages.filter((s) => planTotals([s])[0] === 0).length,
      plans: planTotals(stages),
      notes: fileNotes(c.s, detail, stages),
    }
  })

  const read = list.filter((x) => x.s)
  const withResult = read.filter((x) => hasResult(x.result))
  const met = list.filter((x) => x.status === "met")
  const unmet = list.filter((x) => x.status === "unmet")
  const plans = list.reduce<PlanCount>((a, x) => [a[0] + x.plans[0], a[1] + x.plans[1], a[2] + x.plans[2]], [0, 0, 0])
  const cards = {
    branches: list.length,
    read: read.length,
    withResult: withResult.length,
    met: met.length,
    comparable: met.length + unmet.length,
    stages: list.reduce((a, x) => a + x.stages.length, 0),
    stagesWithResult: list.reduce((a, x) => a + x.stagesWithResult, 0),
    plans,
  }

  const item = (x: HomeRow, text: string) => ({ slug: x.b.slug, name: x.b.name, text })
  const groups: FollowGroup[] = []
  if (unmet.length)
    groups.push({
      key: "unmet",
      title: "دون المستهدف",
      hint: "النتيجة والمستهدف كما في ملف الفرع.",
      tone: "bad",
      items: unmet.map((x) => item(x, `${x.result!.raw} من ${x.target!.raw}`)),
    })
  const unread = list.filter((x) => !x.s)
  if (unread.length) groups.push({ key: "unread", title: "لم يُقرأ ملفها", hint: "لا صف لهذا المعامل من ملف الفرع.", tone: "bad", items: unread.map((x) => item(x, "")) })
  const noResult = read.filter((x) => !hasResult(x.result))
  if (noResult.length && noResult.length < read.length)
    groups.push({ key: "no-result", title: "بلا نتيجة للفترة", hint: "الخلية فارغة في الصف الرئيسي للمعامل.", tone: "warn", items: noResult.map((x) => item(x, "")) })
  const owners = list.filter((x) => x.noOwner)
  if (owners.length)
    groups.push({ key: "owner", title: "مراحل بلا مسؤول مؤشر", hint: "عدد المراحل المسمّاة التي خانة مسؤولها فارغة.", tone: "warn", items: owners.map((x) => item(x, `${x.noOwner} من ${x.stages.length}`)) })
  const unapproved = list.filter((x) => x.plans[0] > x.plans[1])
  if (unapproved.length)
    groups.push({
      key: "unapproved",
      title: "برامج لم يُعتمد تخطيطها",
      hint: "صفوف في خطة العمل خانة «إعتماد التخطيط وفق المحددات» فيها غير مؤشَّرة.",
      tone: "warn",
      items: unapproved.map((x) => item(x, `${x.plans[0] - x.plans[1]} من ${x.plans[0]}`)),
    })
  const empty = list.filter((x) => x.noPrograms)
  if (empty.length)
    groups.push({ key: "empty", title: "مراحل بلا برامج في خطة العمل", hint: "مراحل مسمّاة لم يُكتب لها أي برنامج.", tone: "neutral", items: empty.map((x) => item(x, `${x.noPrograms} من ${x.stages.length}`)) })

  return { list, cards, groups, allWithoutResult: read.length > 0 && noResult.length === read.length }
}
