/**
 * A PDF complaint report rebuilt as the same blocks a Word report gives (title, headings, paragraphs, tables),
 * from the PDF's drawing operations, glyph by glyph. The reports' PDFs carry a broken text layer: letters drawn as
 * one glyph (لا، لأ، لى) come out reversed («إىل» for «إلى») from any text extractor. Each glyph's own Unicode is
 * right, though, and so is its position: the text here is put back in reading order from those two alone.
 *  - a glyph without a real character (a zero-width mark the font maps to an ASCII letter, digit or «:») is left out;
 *  - short vowels (ُ ٍ …) are left out: the font maps one letter shape to one string, so a mark met once (سُجل)
 *    sticks to every later use of that shape (باسُميهما); the letters themselves are exact;
 *  - text repeated at the same place on every page (the letterhead) and the logo's lettering are left out;
 *  - the page number at the foot of a page is left out;
 *  - nothing is added, reworded or computed.
 * Pure functions: the pdf.js part (loading, operator lists) is in pdf.ts.
 */
import type { ComplaintBlock } from "@/data/types"

/** one drawn glyph, in page units (origin bottom left) */
export type Glyph = { ch: string; x: number; w: number; y: number; size: number; font: string; bold: boolean }
type Op = { fn: number; args: unknown[] }
type PdfGlyph = { unicode?: string; width?: number; isSpace?: boolean; fontChar?: string } | number | null
export type OpsCodes = Record<string, number>

type M = [number, number, number, number, number, number]
const mul = (a: M, b: M): M => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]]
const ID: M = [1, 0, 0, 1, 0, 0]

/** the area a form shows (its BBox) in page units; what the form draws outside it is not on the page */
type Box = [number, number, number, number]
function boxOf(b: ArrayLike<number>, m: M): Box {
  const xs = [b[0], b[2], b[0], b[2]].map((x, i) => x * m[0] + (i < 2 ? b[1] : b[3]) * m[2] + m[4])
  const ys = [b[0], b[2], b[0], b[2]].map((x, i) => x * m[1] + (i < 2 ? b[1] : b[3]) * m[3] + m[5])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** the glyphs of one page, positioned by following the text state through its operator list */
export function glyphsFromOps(fnArray: number[], argsArray: unknown[][], OPS: OpsCodes, boldFonts: Set<string>): Glyph[] {
  const out: Glyph[] = []
  let ctm: M = ID
  const stack: M[] = []
  // a logo cut out of another report carries that report's whole text, hidden by the form's box
  const boxes: Box[] = []
  const hidden = (x: number, y: number) => boxes.some((b) => x < b[0] - 1 || x > b[2] + 1 || y < b[1] - 1 || y > b[3] + 1)
  let tm: M = ID, tlm: M = ID
  let font = "", size = 0, tc = 0, tw = 0, th = 1, tl = 0, rise = 0
  const ops: Op[] = fnArray.map((fn, i) => ({ fn, args: argsArray[i] ?? [] }))
  for (const { fn, args } of ops) {
    switch (fn) {
      case OPS.save: stack.push(ctm); break
      case OPS.restore: ctm = stack.pop() ?? ID; break
      case OPS.transform: ctm = mul(args as M, ctm); break
      // a form (the logo, a stamp) draws in its own coordinates
      case OPS.paintFormXObjectBegin: stack.push(ctm); if (Array.isArray(args[0])) ctm = mul(args[0] as M, ctm); boxes.push(args[1] ? boxOf(args[1] as ArrayLike<number>, ctm) : [-Infinity, -Infinity, Infinity, Infinity]); break
      case OPS.paintFormXObjectEnd: ctm = stack.pop() ?? ID; boxes.pop(); break
      case OPS.beginText: tm = ID; tlm = ID; break
      case OPS.setFont: font = String(args[0]); size = Number(args[1]); break
      case OPS.setCharSpacing: tc = Number(args[0]); break
      case OPS.setWordSpacing: tw = Number(args[0]); break
      case OPS.setHScale: th = Number(args[0]) / 100; break
      case OPS.setLeading: tl = Number(args[0]); break
      case OPS.setTextRise: rise = Number(args[0]); break
      case OPS.setTextMatrix: tm = tlm = args as M; break
      case OPS.moveText: tlm = mul([1, 0, 0, 1, Number(args[0]), Number(args[1])], tlm); tm = tlm; break
      case OPS.setLeadingMoveText: tl = -Number(args[1]); tlm = mul([1, 0, 0, 1, Number(args[0]), Number(args[1])], tlm); tm = tlm; break
      case OPS.nextLine: tlm = mul([1, 0, 0, 1, 0, -tl], tlm); tm = tlm; break
      case OPS.showText:
      case OPS.showSpacedText: {
        const list = (args[0] as PdfGlyph[]) ?? []
        for (const g of list) {
          if (g == null) continue
          if (typeof g === "number") {
            tm = mul([1, 0, 0, 1, (-g / 1000) * size * th, 0], tm)
            continue
          }
          const adv = (((g.width ?? 0) / 1000) * size + tc + (g.isSpace ? tw : 0)) * th
          const m = mul(mul([1, 0, 0, 1, 0, rise], tm), ctm)
          const scale = Math.hypot(m[2], m[3]) || 1
          const ch = (g.unicode ?? "").replace(/[\u064B-\u0652\u0670]/g, "") || (g.unicode ?? "")
          // a zero-width glyph mapped to an ASCII character (a letter, «:», even a digit or a control code) is a mark drawn over a
          // letter, which the font gives no real character: left out, or it would read as a stray digit or colon
          const ghost = (g.width ?? 0) === 0 && /^[\x00-\x1F\x21-\x7F]$/.test(ch)
          if (ch && !ghost && !hidden(m[4], m[5])) out.push({ ch, x: m[4], w: adv * Math.hypot(ctm[0], ctm[1]), y: m[5], size: size * scale, font, bold: boldFonts.has(font) })
          tm = mul([1, 0, 0, 1, adv, 0], tm)
        }
        break
      }
    }
  }
  return out
}

/* ------------------------------------------------------------ glyphs to lines and words */
const ARABIC = /[؀-ۿݐ-ݿ]/
const PRESENTATION = /[ﭐ-﷿ﹰ-﻿]/
const STRONG_LTR = /[A-Za-z0-9٠-٩]/
const isSpace = (s: string) => /^\s+$/.test(s)
type Line = { y: number; size: number; bold: boolean; glyphs: Glyph[]; left: number; right: number }
type Seg = { left: number; right: number; text: string; glyphs: Glyph[] }

function lines(glyphs: Glyph[]): Line[] {
  const sorted = glyphs.filter((g) => !isSpace(g.ch)).sort((a, b) => b.y - a.y || b.x - a.x)
  const out: Line[] = []
  for (const g of sorted) {
    const l = out.find((x) => Math.abs(x.y - g.y) <= Math.max(2, Math.min(x.size, g.size) * 0.35))
    if (l) l.glyphs.push(g)
    else out.push({ y: g.y, size: g.size, bold: g.bold, glyphs: [g], left: 0, right: 0 })
  }
  for (const l of out) {
    l.size = Math.max(...l.glyphs.map((g) => g.size))
    const big = l.glyphs.filter((g) => g.size >= l.size - 0.5)
    l.bold = big.filter((g) => ARABIC.test(g.ch)).length > 0 && big.filter((g) => ARABIC.test(g.ch)).every((g) => g.bold)
    l.left = Math.min(...l.glyphs.map((g) => g.x))
    l.right = Math.max(...l.glyphs.map((g) => g.x + g.w))
  }
  return out.sort((a, b) => b.y - a.y)
}

/** a line split where the gap between glyphs is wide (table cells); each part read right to left */
function segments(l: Line, cellGap: number): Seg[] {
  const g = l.glyphs.slice().sort((a, b) => b.x - a.x)
  const parts: Glyph[][] = []
  for (const x of g) {
    const cur = parts[parts.length - 1]
    const prev = cur?.[cur.length - 1]
    if (cur && prev && prev.x - (x.x + x.w) <= cellGap) cur.push(x)
    else parts.push([x])
  }
  return parts.map((p) => ({ left: Math.min(...p.map((x) => x.x)), right: Math.max(...p.map((x) => x.x + x.w)), text: readRtl(p, l.size), glyphs: p }))
}

/**
 * Glyphs of one stretch (sorted right to left) as logical text. Arabic and neutral glyphs read right to left;
 * a run of digits or Latin letters (with what binds to it: . , % : / -) keeps its own left-to-right order.
 * A space goes where the gap between two glyphs is wider than a fraction of the font size.
 */
function readRtl(glyphs: Glyph[], size: number): string {
  const gapSpace = size * 0.18
  // words: split by gaps
  type Tok = { s: string; ltr: boolean; neutral: boolean; left: number; right: number }
  const toks: Tok[] = []
  const strongL = (ch: string) => STRONG_LTR.test(ch)
  const binds = (ch: string) => /^[.,%:/\-+٫٬]$/.test(ch)
  let i = 0
  while (i < glyphs.length) {
    const g = glyphs[i]
    if (strongL(g.ch)) {
      // a left-to-right run: collect while glyphs are strong LTR, or binding marks followed by more LTR
      const run: Glyph[] = [g]
      let j = i + 1
      while (j < glyphs.length) {
        const n = glyphs[j]
        const gap = run[run.length - 1].x - (n.x + n.w)
        if (gap > gapSpace * 2.5) break
        if (strongL(n.ch) || (binds(n.ch) && j + 1 < glyphs.length && strongL(glyphs[j + 1].ch) && run[run.length - 1].x - (glyphs[j + 1].x + glyphs[j + 1].w) < gapSpace * 2.5)) {
          run.push(n)
          j++
        } else break
      }
      run.sort((a, b) => a.x - b.x)
      let s = ""
      for (let k = 0; k < run.length; k++) {
        if (k && run[k].x - (run[k - 1].x + run[k - 1].w) > gapSpace) s += " "
        s += run[k].ch
      }
      toks.push({ s, ltr: true, neutral: false, left: run[0].x, right: run[run.length - 1].x + run[run.length - 1].w })
      i = j
    } else {
      toks.push({ s: g.ch, ltr: false, neutral: !ARABIC.test(g.ch), left: g.x, right: g.x + g.w })
      i++
    }
  }
  // neutral marks that bind to a number («%» after «50» drawn to its left) join the number they touch
  let out = ""
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k]
    if (k) {
      const prev = toks[k - 1]
      if (prev.left - t.right > gapSpace) out += " "
    }
    out += t.s
  }
  // a percent sign drawn on the number's right reads first in this order: written as the number then «%», as in the Word reports
  return out.replace(/\s+/g, " ").trim().replace(/%(\d+(?:[.,٫]\d+)?)/g, "$1%")
}

/* ------------------------------------------------------------ lines to blocks */
export type PageGlyphs = { width: number; height: number; glyphs: Glyph[] }

/** text drawn at the same place on every page (letterhead) and the logo's lettering */
function dropChrome(pages: PageGlyphs[]): PageGlyphs[] {
  const key = (g: Glyph) => `${Math.round(g.x)}:${Math.round(g.y)}:${g.ch}`
  const counts = new Map<string, number>()
  if (pages.length > 1) for (const p of pages) for (const k of new Set(p.glyphs.map(key))) counts.set(k, (counts.get(k) ?? 0) + 1)
  // only in the top band of the page, where the letterhead is: a glyph of the body may fall at the same place by chance
  const top = (p: PageGlyphs, g: Glyph) => g.y > p.height * 0.82
  // a font drawn mostly in presentation forms is lettering (the logo), not text of the report: all of it is left out
  const shaped = new Set<string>()
  const byFont = new Map<string, { all: number; pres: number }>()
  for (const p of pages) for (const g of p.glyphs) {
    const f = byFont.get(g.font) ?? { all: 0, pres: 0 }
    f.all++
    if (PRESENTATION.test(g.ch)) f.pres++
    byFont.set(g.font, f)
  }
  for (const [f, c] of byFont) if (c.pres >= c.all * 0.4) shaped.add(f)
  return pages.map((p) => ({ ...p, glyphs: p.glyphs.filter((g) => !shaped.has(g.font) && !PRESENTATION.test(g.ch) && !(pages.length > 1 && top(p, g) && counts.get(key(g)) === pages.length)) }))
}

/** line pitch, in font sizes, up to which a line that fills the column goes on in the next one */
const WRAP = 2.3

export function blocksFromGlyphs(input: PageGlyphs[]): ComplaintBlock[] {
  const pages = dropChrome(input)
  // the page's own number alone at its foot is not text of the report
  const isFolio = (l: Line, p: PageGlyphs, i: number) => l.y < p.height * 0.08 && l.glyphs.slice().sort((a, b) => a.x - b.x).map((g) => g.ch).join("") === String(i + 1)
  const pageLines = pages.map((p, i) => lines(p.glyphs).filter((l) => !isFolio(l, p, i)))
  const all = pageLines.flat()
  if (!all.length) return []
  const sizes = all.map((l) => Math.round(l.size * 2) / 2)
  const body = mode(sizes)
  const maxSize = Math.max(...sizes)
  const blocks: ComplaintBlock[] = []
  // the width a line of body text fills before it wraps
  const column = Math.max(...all.map((l) => l.right - l.left))
  for (const ls of pageLines) {
    let k = 0
    while (k < ls.length) {
      const l = ls[k]
      const gap = body * 0.9
      const segs = segments(l, gap)
      // a table: two lines or more in a row, each split in two cells or more, close to each other
      // a heading cell on two lines («رقم / الطلب»): its first line stands alone above the header row, over one of its cells
      // or over the rest of the same cell, just below that row
      const under = ls[k + 1] && l.y - ls[k + 1].y < body * WRAP && l.right - l.left < column * 0.2 ? segments(ls[k + 1], gap) : []
      const wrapsHead = segs.length === 1 && under.length >= 2 && [...under, ...(ls[k + 2] ? segments(ls[k + 2], gap) : [])].some((s) => Math.abs(s.left - segs[0].left) < body)
      if (segs.length >= 2 || wrapsHead) {
        const rows: { line: Line; segs: Seg[] }[] = [{ line: l, segs }]
        let j = k + 1
        while (j < ls.length) {
          const n = ls[j]
          const ns = segments(n, gap)
          const pitch = rows[rows.length - 1].line.y - n.y
          if (pitch > body * 4.5) break
          // a line with one cell belongs to the table when it is a cell wrapping: close under a row, or close above the next row
          const after = ls[j + 1]
          const wrapsAbove = !!after && n.y - after.y < body * 1.7 && segments(after, gap).length >= 2
          if (ns.length >= 2 || (!n.bold && ns.length >= 1 && (pitch < body * 1.7 || (wrapsAbove && pitch < body * 4.5)))) rows.push({ line: n, segs: ns })
          else break
          j++
        }
        if (rows.length >= 2) {
          blocks.push({ t: "table", rows: tableRows(rows, body) })
          k = j
          continue
        }
      }
      // a paragraph: the line and the lines wrapped under it (same size, close, not a cell)
      const text = [segs.map((s) => s.text).join(" ")]
      let j = k + 1
      while (j < ls.length) {
        const n = ls[j]
        const pitch = ls[j - 1].y - n.y
        if (Math.abs(n.size - l.size) > 0.5 || n.bold !== l.bold || pitch > l.size * (!l.bold && ls[j - 1].right - ls[j - 1].left > column * 0.88 ? WRAP : 1.75) || segments(n, gap).length >= 2) break
        text.push(segments(n, gap).map((s) => s.text).join(" "))
        j++
      }
      const s = text.join(" ").replace(/\s+/g, " ").trim()
      if (s) blocks.push({ t: "p", style: l.size >= maxSize - 0.5 && maxSize > body + 4 && !blocks.some((b) => b.t === "p" && b.style === "title") ? "title" : l.size > body + 1 || l.bold ? "h2" : "p", text: s })
      k = j
    }
  }
  return blocks
}

function mode(xs: number[]): number {
  const c = new Map<number, number>()
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1)
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
}

/** cells placed under the columns of the table: a column starts where cells of most rows start (left edges cluster).
 * A line with fewer cells is a cell wrapping onto two lines: it joins the nearer full row (above or below). */
function tableRows(rows: { line: Line; segs: Seg[] }[], body: number): string[][] {
  const lefts: number[] = []
  for (const r of rows) for (const s of r.segs) lefts.push(s.left)
  lefts.sort((a, b) => a - b)
  const cols: number[] = []
  for (const x of lefts) if (!cols.length || x - cols[cols.length - 1] > body * 1.5) cols.push(x)
  const n = cols.length
  const colOf = (s: Seg) => {
    let best = 0
    for (let c = 0; c < cols.length; c++) if (Math.abs(cols[c] - s.left) < Math.abs(cols[best] - s.left)) best = c
    return best
  }
  const cellsOf = (r: { segs: Seg[] }) => {
    const cells = new Array<string>(n).fill("")
    for (const s of r.segs) {
      const c = colOf(s)
      cells[c] = cells[c] ? `${cells[c]} ${s.text}` : s.text
    }
    return cells.reverse() // first column = rightmost
  }
  const full = (r: { segs: Seg[] }) => r.segs.length >= Math.max(2, Math.ceil(n / 2))
  const out: { y: number; cells: string[] }[] = []
  const pending: { y: number; cells: string[] }[] = []
  rows.forEach((r, i) => {
    const cells = cellsOf(r)
    if (full(r)) {
      // a partial line waiting above joins this row when it is nearer to it than to the row before
      const row = { y: r.line.y, cells }
      for (const p of pending) {
        const prev = out[out.length - 1]
        const target = prev && prev.y - p.y < p.y - row.y ? prev : row
        p.cells.forEach((t, c) => {
          if (!t) return
          target.cells[c] = target === row ? (row.cells[c] ? `${t} ${row.cells[c]}` : t) : target.cells[c] ? `${target.cells[c]} ${t}` : t
        })
      }
      pending.length = 0
      out.push(row)
    } else pending.push({ y: r.line.y, cells })
    if (i === rows.length - 1 && pending.length && out.length) for (const p of pending) p.cells.forEach((t, c) => { if (t) out[out.length - 1].cells[c] = out[out.length - 1].cells[c] ? `${out[out.length - 1].cells[c]} ${t}` : t })
  })
  return out.map((r) => r.cells)
}
