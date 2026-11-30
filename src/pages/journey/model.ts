/**
 * «رحلة العميل»: what the page knows beside the content (which lives in the collection «journey»):
 * the map's colours, the portal pages a point can open, and the tree built from the flat documents.
 */
import type { JourneyNode } from "@/data/types"
import type { Route } from "@/lib/router"

export type ToneKey = NonNullable<JourneyNode["tone"]>
/** fill and ink of a customer type on the map (the colours of the company's own map); lines and tints are in extra.css */
export const TONES: Record<ToneKey, { label: string; fill: string; ink: string }> = {
  violet: { label: "بنفسجي", fill: "#6f5bd6", ink: "#ffffff" },
  teal: { label: "أخضر مزرق", fill: "#12806e", ink: "#ffffff" },
  orange: { label: "برتقالي", fill: "#c2521a", ink: "#ffffff" },
  navy: { label: "كحلي", fill: "#2b4170", ink: "#ffffff" },
  gold: { label: "ذهبي", fill: "#e9c651", ink: "#3a2f05" },
}

/** pages of the portal a point can open */
export const LINKS: Record<string, { label: string; route: Route }> = {
  competitors: { label: "دراسة المنافسين", route: { page: "competitors" } },
  pbx: { label: "السنترال", route: { page: "pbx" } },
  complaints: { label: "الشكاوى", route: { page: "complaints" } },
  remedial: { label: "الخطط العلاجية", route: { page: "remedial" } },
  social: { label: "التواصل الاجتماعي", route: { page: "social" } },
  whatsapp: { label: "قنوات الواتساب", route: { page: "whatsapp" } },
  library: { label: "المكتبة", route: { page: "library" } },
  contacts: { label: "دليل الأرقام", route: { page: "contacts" } },
  calendar: { label: "تقويم التواصل", route: { page: "calendar" } },
  csr: { label: "المسؤولية المجتمعية", route: { page: "csr" } },
}

/** the centre of the map: not a document, every customer type hangs from it */
export const ROOT = "__root"
export const ROOT_TITLE = "العملاء"

export type Tree = {
  byId: Map<string, JourneyNode>
  /** children in order; null or ROOT gives the customer types */
  kids: (id: string | null) => JourneyNode[]
  /** from the customer type down to the point itself */
  path: (id: string) => JourneyNode[]
  parentOf: (id: string) => string | null
  depth: (id: string) => number
  /** own colour, else the nearest ancestor's */
  tone: (id: string) => ToneKey
  /** 1, 2, 3… among the numbered stages of its journey; null for anything else */
  step: (id: string) => number | null
  /** every point in reading order (a type, its stages, each stage's procedures…): what «التالي» walks */
  walk: string[]
}

export function buildTree(nodes: JourneyNode[]): Tree {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const groups = new Map<string | null, JourneyNode[]>()
  for (const n of nodes) {
    const k = n.parent && byId.has(n.parent) ? n.parent : null
    groups.set(k, [...(groups.get(k) ?? []), n])
  }
  for (const l of groups.values()) l.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const kids = (id: string | null) => groups.get(id === ROOT ? null : id) ?? []
  const path = (id: string) => {
    const out: JourneyNode[] = []
    for (let n = byId.get(id), guard = 0; n && guard < 40; n = n.parent ? byId.get(n.parent) : undefined, guard++) out.unshift(n)
    return out
  }
  const parentOf = (id: string) => {
    if (id === ROOT) return null
    const n = byId.get(id)
    return n ? (n.parent && byId.has(n.parent) ? n.parent : ROOT) : null
  }
  const depth = (id: string) => (id === ROOT ? -1 : path(id).length - 1)
  const tone = (id: string): ToneKey => {
    const p = path(id)
    for (let i = p.length - 1; i >= 0; i--) if (p[i].tone) return p[i].tone!
    return "navy"
  }
  const step = (id: string) => {
    const n = byId.get(id)
    if (!n || n.numbered === false || depth(id) !== 1) return null
    const sibs = kids(n.parent).filter((s) => s.numbered !== false)
    // a journey is a sequence only when it has more than one numbered stage
    return sibs.length > 1 ? sibs.findIndex((s) => s.id === id) + 1 : null
  }
  const walk: string[] = []
  const visit = (id: string | null, guard: number) => {
    for (const k of kids(id)) {
      walk.push(k.id)
      if (guard < 40) visit(k.id, guard + 1)
    }
  }
  visit(null, 0)
  return { byId, kids, path, parentOf, depth, tone, step, walk }
}

export const newId = () => "j" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
