import type { RivalSheet } from "./types"
import { formatNumber } from "@/lib/format"

/**
 * «الشركات المنافسة»: the rules of the page. Values are shown as the file states them; the only things worked out here
 * are ranks (highest first, equal values share a rank) and the difference between two sheets of the file.
 * public/screen/screen.js (view 10) repeats these rules in old JavaScript: change both together.
 */
export type Metric = "growth" | "students" | "branches" | "perBranch" | "cities" | "budget" | "newBranches" | "staff"
export const METRIC_LABEL: Record<Metric, string> = {
  growth: "النمو",
  students: "الطلاب",
  branches: "الفروع",
  perBranch: "متوسط الطلاب في الفرع",
  cities: "المدن",
  budget: "ميزانية التسويق",
  newBranches: "فروع جديدة",
  staff: "موظفو إدارة التواصل",
}

export type Company = { name: string; short: string; us: boolean; cells: Record<string, string> }

export const shortCompany = (n: string) => n.replace(/^شركة\s+/, "").replace(/^مدارس\s+/, "").replace(/\s+التعليمية$/, "").trim() || n
export const companiesOf = (s: RivalSheet): Company[] => s.rows.map((r) => ({ name: r.n, short: shortCompany(r.n), us: r.n.includes("الأندلس"), cells: r.c }))

/** A plain number («31٬800», «-2%»). Anything with words («12% تقريبا») is text, not a number. */
export function numOf(raw: string | undefined): number | null {
  if (!raw) return null
  const s = raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/٫/g, ".").replace(/[٬,\s]/g, "").replace(/−/g, "-")
  const m = /^(-?\d+(?:\.\d+)?)%?$/.exec(s)
  return m ? Number(m[1]) : null
}

export const boolOf = (raw: string | undefined): boolean | null => (raw === "TRUE" ? true : raw === "FALSE" ? false : null)

/** A cell for reading: yes/no for checkboxes, latin digits with commas, null when the file has none. */
export function display(raw: string | undefined): string | null {
  if (!raw) return null
  const b = boolOf(raw)
  if (b !== null) return b ? "نعم" : "لا"
  return raw.replace(/٬/g, ",")
}

export const signedNum = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatNumber(Math.abs(n))}`

export type Ranked = Company & { value: number; rank: number }
/** Companies with a value for the metric, highest first. */
export function rankBy(list: Company[], key: string): Ranked[] {
  const rows = list.flatMap((c) => {
    const value = numOf(c.cells[key])
    return value === null ? [] : [{ ...c, value }]
  })
  return rows.map((r) => ({ ...r, rank: rows.filter((o) => o.value > r.value).length + 1 })).sort((a, b) => b.value - a.value || Number(b.us) - Number(a.us) || a.short.localeCompare(b.short, "ar"))
}

const ORD = ["", "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"]
export const ordinal = (n: number) => ORD[n] ?? `رقم ${n}`

export type Change = Company & { from: number; to: number; diff: number }
/** The same company in the sheet before, for one metric: biggest increase first. */
export function changes(now: Company[], before: Company[], key: string): Change[] {
  return now
    .flatMap((c) => {
      const from = numOf(before.find((b) => b.name === c.name)?.cells[key])
      const to = numOf(c.cells[key])
      return from === null || to === null ? [] : [{ ...c, from, to, diff: to - from }]
    })
    .sort((a, b) => b.diff - a.diff || Number(b.us) - Number(a.us))
}

/** What the two sheets say that does not fit together. Facts only: the file is never corrected here. */
export function sheetNotes(now: RivalSheet, before: RivalSheet | null): { company: string; text: string }[] {
  if (!before) return []
  const prev = companiesOf(before)
  const out: { company: string; text: string }[] = []
  for (const c of companiesOf(now)) {
    const p = prev.find((x) => x.name === c.name)
    if (!p) continue
    const a = numOf(p.cells.branches), b = numOf(c.cells.branches), n = numOf(c.cells.newBranches)
    if (a !== null && b !== null && n !== null && b - a !== n) out.push({ company: c.short, text: `عدد الفروع ${a} في ${before.sheet} و${b} في ${now.sheet}، والفروع الجديدة المكتوبة ${n}.` })
    for (const [key, label] of now.cols) if (p.cells[key] && !c.cells[key]) out.push({ company: c.short, text: `«${label}» كانت ${display(p.cells[key])} في ${before.sheet}، وهي غير مكتوبة في ${now.sheet}.` })
  }
  return out
}

/** Label positions (0–100 from the top) that keep the order of the values and at least `gap` between neighbours. */
export function spread(tops: number[], gap: number): number[] {
  const out = [...tops]
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gap)
  if (out.length && out[out.length - 1] > 100) {
    out[out.length - 1] = 100
    for (let i = out.length - 2; i >= 0; i--) out[i] = Math.min(out[i], out[i + 1] - gap)
  }
  return out
}
