/**
 * The mind map's geometry, as pure functions: how big each point is (its text measured and wrapped by the caller's
 * measurer) and where it sits. A horizontal tree on two sides of the centre: every parent is centred on the block
 * of its open children, children line up on the edge nearest their parent, and nothing overlaps.
 */
import type { JourneyNode } from "@/data/types"
import { ROOT, type Tree } from "./model"

export type Measure = (text: string, font: string) => number
/** text styles by depth: 0 a customer type, 1 a stage, 2 and deeper a procedure */
export const STYLE = [
  { font: "800 18px Tajawal, sans-serif", size: 18, weight: 800, lh: 26, padX: 22, padY: 13, maxText: 200, minW: 136 },
  { font: "700 15.5px Tajawal, sans-serif", size: 15.5, weight: 700, lh: 22, padX: 14, padY: 10, maxText: 186, minW: 0 },
  { font: "500 14.5px Tajawal, sans-serif", size: 14.5, weight: 500, lh: 21, padX: 13, padY: 8, maxText: 214, minW: 0 },
] as const
export const BRANCH_FONT = "700 14.5px Tajawal, sans-serif"
export const CHIP_FONT = "700 12px Tajawal, sans-serif"
export const CHIP_H = 20
export const NUM_W = 34 // the stage number and its gap
export const ROOT_SIZE = 118
const HGAP = [84, 66, 60] // from a parent's outer edge to its children, by the children's depth
const VGAP = [34, 14, 10] // between siblings, by their depth

export type Size = { w: number; h: number; lines: string[]; chips: { kind: "standard" | "owner" | "link"; text: string }[] }
export type Box = { id: string; x: number; y: number; w: number; h: number; depth: number; side: -1 | 1; parent: string | null; kids: number; open: boolean }
export type Layout = { boxes: Map<string, Box>; order: string[]; bbox: { x0: number; y0: number; x1: number; y1: number } }

export function wrap(text: string, font: string, maxW: number, measure: Measure): string[] {
  // a bracketed phrase, «(Student Experience)», stays whole: split across lines its brackets end up on the wrong sides
  const words = text.trim().match(/\([^()]*\)|\S+/g) ?? []
  const lines: string[] = []
  let cur = ""
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w
    if (!cur || measure(t, font) <= maxW) cur = t
    else {
      lines.push(cur)
      cur = w
    }
  }
  if (cur) lines.push(cur)
  return lines
}

/** the size of a point from its text, its depth, whether it carries a stage number, and its chips */
export function sizeOf(n: JourneyNode, depth: number, numbered: boolean, hasKids: boolean, linkLabel: string | null, measure: Measure): Size {
  const st = STYLE[Math.min(depth, 2)]
  // a procedure that branches is drawn bold (extra.css): measured as it is drawn
  const font = depth >= 2 && hasKids ? BRANCH_FONT : st.font
  const lines = wrap(n.title, font, st.maxText, measure)
  const chips: Size["chips"] = []
  if (n.standard) chips.push({ kind: "standard", text: n.standard })
  if (n.owner) chips.push({ kind: "owner", text: n.owner })
  if (linkLabel) chips.push({ kind: "link", text: linkLabel })
  const textW = Math.max(...lines.map((l) => measure(l, font)))
  // chips sit on one line under the title: icon 13 + gap 4 + text, 10 between chips, never wider than the title may be
  const chipsW = chips.length ? Math.min(st.maxText, chips.reduce((a, c) => a + 17 + measure(c.text, CHIP_FONT), 0) + 10 * (chips.length - 1)) : 0
  const inner = Math.max(textW, chipsW)
  const w = Math.max(st.minW, Math.ceil(inner) + st.padX * 2 + (numbered ? NUM_W : 0) + 2)
  const h = lines.length * st.lh + st.padY * 2 + (chips.length ? CHIP_H + 4 : 0)
  return { w, h, lines, chips }
}

/** place every visible point. `sideOf` says which way each customer type grows: -1 to the left of the centre, 1 to the right */
export function layoutTree(tree: Tree, open: Set<string>, size: (id: string) => Size, sideOf: (typeId: string) => -1 | 1): Layout {
  const boxes = new Map<string, Box>()
  const order: string[] = []
  const block = new Map<string, number>()
  const shown = (id: string) => (open.has(id) ? tree.kids(id) : [])
  const measureBlock = (id: string, depth: number): number => {
    const ch = shown(id)
    const own = size(id).h
    if (!ch.length) return block.set(id, own), own
    const g = VGAP[Math.min(depth + 1, 2)]
    const sum = ch.reduce((a, c) => a + measureBlock(c.id, depth + 1), 0) + g * (ch.length - 1)
    const b = Math.max(own, sum)
    return block.set(id, b), b
  }
  const place = (id: string, depth: number, side: -1 | 1, edge: number, top: number, parent: string) => {
    const s = size(id)
    const b = block.get(id)!
    const ch = shown(id)
    boxes.set(id, { id, x: edge + (side * s.w) / 2, y: top + b / 2, w: s.w, h: s.h, depth, side, parent, kids: tree.kids(id).length, open: open.has(id) })
    order.push(id)
    if (!ch.length) return
    const g = VGAP[Math.min(depth + 1, 2)]
    const sum = ch.reduce((a, c) => a + block.get(c.id)!, 0) + g * (ch.length - 1)
    let t = top + (b - sum) / 2
    const childEdge = edge + side * (s.w + HGAP[Math.min(depth + 1, 2)])
    for (const c of ch) {
      place(c.id, depth + 1, side, childEdge, t, id)
      t += block.get(c.id)! + g
    }
  }
  const types = tree.kids(null)
  boxes.set(ROOT, { id: ROOT, x: 0, y: 0, w: ROOT_SIZE, h: ROOT_SIZE, depth: -1, side: -1, parent: null, kids: types.length, open: true })
  order.push(ROOT)
  const sides: [(typeof types), -1 | 1][] = [[types.filter((t) => sideOf(t.id) === -1), -1], [types.filter((t) => sideOf(t.id) === 1), 1]]
  for (const [list, side] of sides) {
    if (!list.length) continue
    const sum = list.reduce((a, t) => a + measureBlock(t.id, 0), 0) + VGAP[0] * (list.length - 1)
    let top = -sum / 2
    for (const t of list) {
      place(t.id, 0, side, side * (ROOT_SIZE / 2 + HGAP[0]), top, ROOT)
      top += block.get(t.id)! + VGAP[0]
    }
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const b of boxes.values()) {
    x0 = Math.min(x0, b.x - b.w / 2)
    x1 = Math.max(x1, b.x + b.w / 2)
    y0 = Math.min(y0, b.y - b.h / 2)
    y1 = Math.max(y1, b.y + b.h / 2)
  }
  return { boxes, order, bbox: { x0, y0, x1, y1 } }
}

/** the curve from a parent to a child: leaves the parent's outer edge level, arrives at the child's near edge level */
export function linkPath(p: { x: number; y: number; w: number }, c: { x: number; y: number; w: number }, side: -1 | 1): string {
  const sx = p.x + (side * p.w) / 2, sy = p.y
  const ex = c.x - (side * c.w) / 2, ey = c.y
  const dx = (ex - sx) * 0.55
  return `M${sx.toFixed(1)} ${sy.toFixed(1)}C${(sx + dx).toFixed(1)} ${sy.toFixed(1)} ${(ex - dx).toFixed(1)} ${ey.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
}
