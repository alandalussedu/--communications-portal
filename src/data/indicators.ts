/**
 * «رضا العملاء وجودة التواصل»: ما تعرضه الصفحة من قراءة ملف كل فرع.
 *
 * كل قيمة هنا نص خلية كما كُتب في ملف «المنصة الشاملة»، والأرقام الوحيدة التي
 * تُحسب هي العدّ: عدد المراحل، وعدد صفوف خطة العمل المخططة والمعتمدة والمؤشَّر
 * عليها «تم التنفيذ». لا متوسط للشركة، ولا نتيجة تُشتق من غيرها.
 *
 * الشكل المحفوظ تكتبه `tools/indicators.py` (المجموعة `indicatorDetails`).
 */
import type { CellValue, IndicatorDetailDoc, IndicatorKey, IndicatorSummary, PlanCount, StageSummary, SubIndicator } from "./types"

/** القاعدة نفسها في الأداة: الرقم يُملأ فقط حين يكون النص رقمًا صريحًا. */
export function cellValue(raw: string | null | undefined): CellValue {
  if (raw === null || raw === undefined) return null
  const s = String(raw).trim()
  if (!s) return null
  const pct = /^(-?\d+(?:\.\d+)?)\s*%$/.exec(s)
  if (pct) return { raw: s, num: Number(pct[1]), unit: "%" }
  const plain = s.replace(/,/g, "")
  if (/^-?\d+(?:\.\d+)?$/.test(plain)) return { raw: s, num: Number(plain), unit: "" }
  return { raw: s, num: null, unit: "" }
}

const LEVELS = ["رياض الأطفال", "رياض أطفال", "ابتدائي", "متوسط", "ثانوي"]
const GENDERS = ["بنين", "بنات"]

/** «ابتدائي بنين أهلي» ← المرحلة «ابتدائي بنين» والمسار «أهلي». الاسم كاملًا = المرحلة + المسار. */
export function splitStage(name: string): { stage: string; track: string | null; level: string | null } {
  const level = LEVELS.find((l) => name === l || name.startsWith(l + " "))
  if (!level) return { stage: name, track: null, level: null }
  let rest = name.slice(level.length).trim()
  const g = GENDERS.find((x) => rest === x || rest.startsWith(x + " "))
  if (g) rest = rest.slice(g.length).trim()
  return { stage: g ? `${level} ${g}` : level, track: rest || null, level }
}

export const stageName = (s: Pick<StageSummary, "stage" | "track">) => [s.stage, s.track].filter(Boolean).join(" ")

/** المراحل المسمّاة في كل مستند، بترتيبها في الملف. */
export function expandDetails(docs: IndicatorDetailDoc[]): StageSummary[] {
  const out: StageSummary[] = []
  for (const d of docs) {
    if (!d || !Array.isArray(d.stages)) continue
    d.stages.forEach((r, i) => {
      if (!r || typeof r.n !== "string") return
      const v = r.v ?? []
      const names = r.cn ?? d.cn ?? []
      const sp = splitStage(r.n)
      const subs: SubIndicator[] = (r.c ?? [])
        .map((c, j) => ({
          name: names[j] ?? "",
          perStudent: cellValue(c[0]),
          annualTarget: cellValue(c[1]),
          s1Target: cellValue(c[2]),
          s1Result: cellValue(c[3]),
          s2Target: cellValue(c[4]),
          s2Result: cellValue(c[5]),
          yearEnd: cellValue(c[6]),
        }))
        .filter((x) => x.name)
      out.push({
        id: `${d.id}__${i + 1}`,
        branch: d.branch,
        indicator: d.indicator,
        stage: sp.stage,
        track: sp.track,
        level: sp.level,
        owner: r.o?.trim() || null,
        prior: cellValue(v[0]),
        annualTarget: cellValue(v[1]),
        s1Target: cellValue(v[2]),
        s1Result: cellValue(v[3]),
        s2Target: cellValue(v[4]),
        s2Result: cellValue(v[5]),
        yearEnd: cellValue(v[6]),
        ...(names.length ? { components: names } : {}),
        ...(r.sc !== undefined ? { studentCount: cellValue(r.sc) } : {}),
        ...(subs.length ? { subIndicators: subs } : {}),
        ...(r.p ? { participation: { target: cellValue(r.p[0]), planned: cellValue(r.p[1]), executed: cellValue(r.p[2]) } } : {}),
        ...(r.w ? { plans: r.w } : {}),
        ...(r.nb ? { noBox: r.nb } : {}),
        ...(r.x ? { odd: r.x } : {}),
        source: d.source,
        capturedAt: d.capturedAt,
      })
    })
  }
  return out
}

/* ------------------------------------------------------------ work plans */
export type PlanKind = "part" | "prog"

/** عنوان كل جدول كما يسميه الملف. خطة «مشاركة أولياء الأمور» في جودة التواصل فقط. */
export function planKindLabel(kind: PlanKind, ind: IndicatorKey): string {
  if (kind === "part") return "مشاركة أولياء الأمور"
  return ind === "communication" ? "برامج بقية المكونات" : "برامج خطة العمل"
}

export const TERM_LABEL: Record<string, string> = { "1": "الفصل الأول", "2": "الفصل الثاني", "0": "بلا فصل مكتوب" }

const ZERO: PlanCount = [0, 0, 0]
const add = (a: PlanCount, b: PlanCount): PlanCount => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

/** عدّ صفوف خطة العمل في مجموعة مراحل: [مخططة، معتمدة، مؤشَّر عليها «تم التنفيذ»]. */
export function planTotals(stages: StageSummary[], kind?: PlanKind, term?: string): PlanCount {
  let t = ZERO
  for (const s of stages) {
    for (const k of ["part", "prog"] as PlanKind[]) {
      if (kind && k !== kind) continue
      const terms = s.plans?.[k]
      if (!terms) continue
      for (const key of Object.keys(terms)) {
        if (term && key !== term) continue
        t = add(t, terms[key])
      }
    }
  }
  return t
}

/** الأنواع والفصول التي فيها صف واحد على الأقل. */
export function planShape(stages: StageSummary[]): { kinds: PlanKind[]; terms: string[] } {
  const kinds = new Set<PlanKind>()
  const terms = new Set<string>()
  for (const s of stages)
    for (const k of ["part", "prog"] as PlanKind[])
      for (const key of Object.keys(s.plans?.[k] ?? {})) {
        kinds.add(k)
        terms.add(key)
      }
  const order = ["1", "2", "0"]
  return { kinds: (["part", "prog"] as PlanKind[]).filter((k) => kinds.has(k)), terms: order.filter((t) => terms.has(t)) }
}

/* ------------------------------------------------------------ branch components */
export type BranchComponent = { name: string; cells: [string, CellValue][] }
const COMP_LABELS = ["العام السابق", "مستهدف العام", "مستهدف الفصل الأول", "نتيجة الفصل الأول", "مستهدف الفصل الثاني", "نتيجة الفصل الثاني", "نهاية العام"]

/** مكونات المعامل على مستوى الفرع، ومع كل مكوّن ما كُتب له فقط. */
export function branchComponents(d: IndicatorDetailDoc | undefined, s: IndicatorSummary | undefined): BranchComponent[] {
  const rows = (d?.comp ?? [])
    .filter((row) => row[0])
    .map((row) => ({
      name: String(row[0]).trim(),
      cells: COMP_LABELS.map((l, i) => [l, cellValue(row[i + 1])] as [string, CellValue]).filter(([, v]) => v?.raw),
    }))
  // الصفوف التي تحمل قيمًا تُعرض بأسمائها؛ وإلا فالأسماء من سطر عنوان القسم
  if (rows.some((r) => r.cells.length) || !s?.components.length) return rows
  return s.components.map((name) => ({ name, cells: [] }))
}

/* ------------------------------------------------------------ notes on the file */
const ERR = /loading|#ref|#n\/a|#value|#div|#error|#name/i
const isErr = (v: CellValue) => !!v?.raw && ERR.test(v.raw)
const isPct = (v: CellValue) => !!v && v.unit === "%" && v.num !== null
const CELLS: [keyof Pick<IndicatorSummary, "prior" | "annualTarget" | "s1Target" | "s1Result" | "s2Target" | "s2Result" | "yearEnd">, string][] = [
  ["prior", "نتيجة العام السابق"],
  ["annualTarget", "مستهدف العام"],
  ["s1Target", "مستهدف الفصل الأول"],
  ["s1Result", "نتيجة الفصل الأول"],
  ["s2Target", "مستهدف الفصل الثاني"],
  ["s2Result", "نتيجة الفصل الثاني"],
  ["yearEnd", "أداء نهاية العام"],
]
const TARGETS = new Set(["annualTarget", "s1Target", "s2Target"])
const few = (names: string[], max = 4) => (names.length <= max ? names.join("، ") : `${names.slice(0, max).join("، ")} و${names.length - max} أخرى`)
const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`)

/** أخطاء الإدخال الظاهرة في الصف الرئيسي للمعامل. تُذكر كما هي ولا تُصحَّح. */
export function mainRowNotes(s: IndicatorSummary): string[] {
  const out: string[] = []
  for (const [k, label] of CELLS) {
    const v = s[k]
    if (!v?.raw) continue
    if (isErr(v)) out.push(`${label}: الخلية فيها «${v.raw}» بدل قيمة.`)
    else if (isPct(v) && v.num! > 100) out.push(`${label} مكتوبة ${v.raw}، وهي فوق 100%.`)
    else if (TARGETS.has(k) && isPct(v) && v.num === 0) out.push(`${label} مكتوب ${v.raw}.`)
    else if (TARGETS.has(k) && v.unit === "" && v.num !== null) out.push(`${label} مكتوب «${v.raw}» بلا علامة %.`)
  }
  if (isPct(s.annualTarget) && isPct(s.s2Target) && s.annualTarget!.num !== s.s2Target!.num)
    out.push(`مستهدف العام ${s.annualTarget!.raw} ومستهدف الفصل الثاني ${s.s2Target!.raw} مختلفان.`)
  const missing = (["annualTarget", "s1Target", "s2Target"] as const).filter((k) => !s[k]?.raw).map((k) => CELLS.find(([x]) => x === k)![1])
  if (missing.length) out.push(`غير مكتوب في الصف الرئيسي: ${missing.join("، ")}.`)
  return out
}

/** ملاحظات على ملف الفرع في معامل واحد: الصف الرئيسي ثم المراحل وخطة العمل. */
export function fileNotes(s: IndicatorSummary | undefined, d: IndicatorDetailDoc | undefined, stages: StageSummary[]): string[] {
  const out = s ? mainRowNotes(s) : []
  for (const c of branchComponents(d, s))
    for (const [label, v] of c.cells) {
      if (isErr(v)) out.push(`المكوّن «${c.name}»: ${label} فيها «${v!.raw}».`)
      else if (isPct(v) && v!.num! > 100) out.push(`المكوّن «${c.name}»: ${label} مكتوبة ${v!.raw}، وهي فوق 100%.`)
    }
  const names = (list: StageSummary[]) => few(list.map(stageName))
  const cellsOf = (x: StageSummary) => CELLS.map(([k]) => x[k])
  const subCells = (x: StageSummary) => (x.subIndicators ?? []).flatMap((c) => [c.perStudent, c.annualTarget, c.s1Target, c.s1Result, c.s2Target, c.s2Result, c.yearEnd])

  const errs = stages.filter((x) => [...cellsOf(x), x.studentCount ?? null, ...subCells(x)].some(isErr))
  if (errs.length) out.push(`${plural(errs.length, "مرحلة فيها خلية خطأ", "مراحل فيها خلايا خطأ")} (مثل ‎#REF!‎): ${names(errs)}.`)
  const over = stages.filter((x) => cellsOf(x).some((v) => isPct(v) && v!.num! > 100))
  if (over.length) out.push(`${plural(over.length, "مرحلة فيها نسبة", "مراحل فيها نسبة")} فوق 100%: ${names(over)}.`)
  const zero = stages.filter((x) => (["annualTarget", "s1Target", "s2Target"] as const).some((k) => isPct(x[k]) && x[k]!.num === 0))
  if (zero.length) out.push(`${plural(zero.length, "مرحلة مستهدفها", "مراحل مستهدفها")} مكتوب 0%: ${names(zero)}.`)
  const bareCell = (x: StageSummary) => (["annualTarget", "s1Target", "s2Target"] as const).map((k) => x[k]).find((v) => !!v && v.unit === "" && v.num !== null)
  const bare = stages.filter(bareCell)
  if (bare.length) out.push(`${plural(bare.length, "مرحلة مستهدفها", "مراحل مستهدفها")} مكتوب رقمًا بلا علامة % (مثل «${bareCell(bare[0])!.raw}»): ${names(bare)}.`)
  const noTarget = stages.filter((x) => !x.annualTarget?.raw)
  if (noTarget.length) out.push(`${plural(noTarget.length, "مرحلة", "مراحل")} بلا مستهدف للعام: ${names(noTarget)}.`)

  const noBox = stages.reduce((a, x) => a + (x.noBox ?? 0), 0)
  if (noBox) out.push(`${plural(noBox, "برنامج له اسم", "برامج لها اسم")} وبلا خانة اعتماد في خطة العمل.`)
  const odd = stages.filter((x) => x.odd)
  if (odd.length) out.push(`صفوف مكتوبة في جدول غير جدولها في خطة العمل (${odd.reduce((a, x) => a + x.odd!, 0)}، لم تُعدّ): ${names(odd)}.`)
  const [, approved, done] = planTotals(stages)
  if (done > approved) out.push(`المؤشَّر عليها «تم التنفيذ» (${done}) أكثر من المعتمدة (${approved}).`)

  for (const [title, text] of d?.highlights ?? []) if (/^\s*\d+\s*$/.test(text)) out.push(`خانة «${title}» فيها رقم فقط: ${text.trim()}.`)
  return out
}

/* ------------------------------------------------------------ follow-up */
export const hasResult = (v: CellValue) => !!v?.raw && !isErr(v)
