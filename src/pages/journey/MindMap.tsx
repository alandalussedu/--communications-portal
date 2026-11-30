/**
 * The journey as a living mind map: a canvas that pans and zooms, branches that open where you press, and a gold
 * trail from «العملاء» to wherever you are. Points are real buttons (keyboard, screen readers); the curves are one SVG.
 *  - press a point: it becomes the place you are. Its branch opens (a chain A → B → C unfolds down to its first fork), every other
 *    deep branch folds, and the camera travels to it;
 *  - the knob on a point's edge opens or folds that point alone;
 *  - drag to move, Ctrl + wheel or two fingers to zoom, arrows to walk the tree;
 *  - «تتبّع الرحلة خطوة خطوة» starts at the first point, and the card's «التالي» walks on in reading order.
 * The search, the controls and the detail card float inside the canvas, so full screen keeps them.
 * Geometry is in layout.ts; positions are tweened here so a branch grows out of its parent.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { ChevronsDownUp, ChevronsUpDown, ExternalLink, Expand, Footprints, Minus, Plus, Scan, Shrink, Timer, UserRound } from "lucide-react"
import { reducedMotion } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { LoadingBlock, Octagram } from "@/components/common"
import { LINKS, ROOT, ROOT_TITLE, TONES, type ToneKey, type Tree } from "./model"
import { BRANCH_FONT, CHIP_FONT, STYLE, layoutTree, linkPath, sizeOf, type Box, type Layout, type Measure, type Size } from "./layout"

type Pt = { x: number; y: number }
type Cam = { x: number; y: number; k: number }
const K_MIN = 0.3, K_MAX = 1.6
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const FIT = "__fit"

/* ------------------------------------------------------------ measuring text with the page's own font */
function useFontsReady(): boolean {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    let dead = false
    const done = () => !dead && setOk(true)
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts
    if (!fonts) return done(), undefined
    const wanted = [...STYLE.map((s) => s.font), BRANCH_FONT, CHIP_FONT]
    void Promise.all(wanted.flatMap((f) => [fonts.load(f, "ع"), fonts.load(f, "A1")])).then(done, done)
    const t = window.setTimeout(done, 2500) // a blocked font must not hold the map back
    return () => {
      dead = true
      window.clearTimeout(t)
    }
  }, [])
  return ok
}
function useMeasure(ready: boolean): Measure {
  return useMemo(() => {
    const ctx = document.createElement("canvas").getContext("2d")
    const cache = new Map<string, number>()
    return (text: string, font: string) => {
      const key = font + "|" + text
      let w = cache.get(key)
      if (w === undefined) {
        if (ctx) {
          ctx.font = font
          w = ctx.measureText(text).width
        } else w = text.length * 8
        cache.set(key, w)
      }
      return w
    }
    // measured again once the font has arrived
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])
}

/* ------------------------------------------------------------ positions that travel instead of jumping */
/** the first drawing opens a ring at a time: the centre, the types, their stages (ms a point of this depth waits) */
const bloomWait = (depth: number) => Math.min(depth + 1, 3) * 170
function useTweened(layout: Layout, parentOf: (id: string) => string | null): Map<string, Pt> {
  const [shown, setShown] = useState<Map<string, Pt>>(() => new Map([[ROOT, { x: 0, y: 0 }]]))
  const ref = useRef(shown)
  useEffect(() => {
    const target = layout.boxes
    const set = (m: Map<string, Pt>) => {
      ref.current = m
      setShown(m)
    }
    if (reducedMotion()) {
      set(new Map([...target].map(([id, b]) => [id, { x: b.x, y: b.y }])))
      return
    }
    const bloom = ref.current.size <= 1 && target.size > 1
    const wait = (b: Box) => (bloom ? bloomWait(b.depth) : 0)
    let longest = 0
    const from = new Map<string, Pt>()
    for (const [id, b] of target) {
      longest = Math.max(longest, wait(b))
      let src = ref.current.get(id)
      const pb = b.parent ? target.get(b.parent) : undefined
      // in the first drawing a point waits beside where its parent will be, not at the centre
      if (!src && bloom && pb && b.parent !== ROOT) src = { x: pb.x + b.side * (pb.w / 2 + b.w / 2 + 6), y: pb.y }
      if (!src) {
        // a point that just appeared grows out of its nearest visible ancestor's outer edge
        let a = parentOf(id)
        while (a && !ref.current.has(a)) a = parentOf(a)
        const ap = a ? ref.current.get(a) : undefined
        const ab = a ? target.get(a) : undefined
        src = ap && ab ? { x: ap.x + b.side * (ab.w / 2 + b.w / 2 + 6), y: ap.y } : { x: b.x, y: b.y }
      }
      from.set(id, src)
    }
    const t0 = performance.now()
    const D = 420
    let raf = 0
    const step = (now: number) => {
      const cur = new Map<string, Pt>()
      for (const [id, b] of target) {
        const f = from.get(id)!
        const t = clamp((now - t0 - wait(b)) / D, 0, 1)
        const e = 1 - Math.pow(1 - t, 3)
        cur.set(id, { x: f.x + (b.x - f.x) * e, y: f.y + (b.y - f.y) * e })
      }
      set(cur)
      if (now - t0 < D + longest) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [layout, parentOf])
  return shown
}

/* ------------------------------------------------------------ one point */
type NodeProps = {
  b: Box
  x: number
  y: number
  title: string
  size: Size
  step: number | null
  tone: ToneKey
  selected: boolean
  onPath: boolean
  dim: boolean
  tabbable: boolean
  /** ms before it appears (the first drawing only) */
  delay: number
  onPick: (id: string) => void
  onToggle: (id: string) => void
}
const CHIP_ICON = { standard: Timer, owner: UserRound, link: ExternalLink } as const
const NodeView = memo(function NodeView({ b, x, y, title, size, step, tone, selected, onPath, dim, tabbable, delay, onPick, onToggle }: NodeProps) {
  const style = {
    transform: `translate(${(x - b.w / 2).toFixed(1)}px,${(y - b.h / 2).toFixed(1)}px)`,
    width: b.w,
    height: b.h,
    "--t": `var(--jm-${tone})`,
    "--ts": `var(--jm-${tone}-soft)`,
    "--tf": TONES[tone].fill,
    "--ti": TONES[tone].ink,
    "--d": `${delay}ms`,
  } as CSSProperties
  return (
    <div className={cn("jm-node", `d${Math.min(b.depth, 2)}`, b.kids > 0 && "has-kids", selected && "is-sel", onPath && "is-path", dim && "is-dim")} data-id={b.id} data-side={b.side} style={style}>
      <button type="button" className="jm-body" dir="rtl" tabIndex={tabbable ? 0 : -1} aria-expanded={b.kids ? b.open : undefined} aria-current={selected ? "true" : undefined} onClick={() => onPick(b.id)}>
        {step !== null && <span className="jm-num num">{step}</span>}
        <span className="jm-txt">
          {size.lines.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
          {size.chips.length > 0 && (
            <span className="jm-chips">
              {size.chips.map((c) => {
                const Icon = CHIP_ICON[c.kind]
                return (
                  <span key={c.kind} className={cn("jm-chip", c.kind === "link" && "is-link")}>
                    <Icon aria-hidden="true" />
                    {c.text}
                  </span>
                )
              })}
            </span>
          )}
        </span>
      </button>
      {b.kids > 0 && (
        <button type="button" className="jm-knob num" tabIndex={-1} aria-label={b.open ? `طيّ ما تحت: ${title}` : `فتح ما تحت: ${title}`} title={b.open ? "طيّ" : "فتح"} onClick={() => onToggle(b.id)}>
          {b.open ? <Minus aria-hidden="true" /> : b.kids}
        </button>
      )}
    </div>
  )
})

/* ------------------------------------------------------------ the map */
export function MindMap({
  tree,
  selected,
  onSelect,
  detailOpen,
  search,
  children,
}: {
  tree: Tree
  /** the point the reader is at, or null for the whole map */
  selected: string | null
  onSelect: (id: string | null) => void
  /** the detail card is showing: the camera keeps the point clear of it */
  detailOpen: boolean
  /** the search field: floats at the canvas's top corner */
  search?: ReactNode
  /** the detail card: docked beside the map, on the side its branch does not grow towards */
  children?: ReactNode
}) {
  const view = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const cam = useRef<Cam>({ x: 0, y: 0, k: 1 })
  const [vp, setVp] = useState<{ w: number; h: number } | null>(null)
  const [full, setFull] = useState(false)
  const fullRef = useRef(false)
  fullRef.current = full
  // where the canvas starts on the page: on a wide screen it fills what is left of the first screen
  const [frame, setFrame] = useState<{ top: number; wide: boolean } | null>(null)
  const fontsReady = useFontsReady()
  const measure = useMeasure(fontsReady)
  const types = tree.kids(null)
  const narrow = !!vp && vp.w < 700

  /* ---- sizes and layout */
  const sizes = useMemo(() => {
    const m = new Map<string, Size>()
    for (const n of tree.byId.values()) m.set(n.id, sizeOf(n, tree.depth(n.id), tree.step(n.id) !== null, tree.kids(n.id).length > 0, n.link && LINKS[n.link] ? LINKS[n.link].label : null, measure))
    return m
  }, [tree, measure])
  const [open, setOpen] = useState<Set<string> | null>(null)
  // a request to travel is answered by the layout that comes after it (the one with the branch opened), never the one before
  const pendingFly = useRef<{ id: string; animate: boolean; after: Layout | null } | null>(null)
  const layoutRef = useRef<Layout | null>(null)
  // which way each customer type grows. On a phone all to one side, so there is one direction to travel. On a wide
  // screen the two sides are balanced by how many stages each type has (fixed: a type never changes side as it opens),
  // the first type on the right, where an Arabic page begins.
  const sideOf = useMemo(() => {
    const m = new Map<string, -1 | 1>()
    let l = 0, r = 0
    for (const t of [...types].sort((a, b) => tree.kids(b.id).length - tree.kids(a.id).length)) {
      const w = Math.max(1, tree.kids(t.id).length)
      if (narrow) m.set(t.id, -1)
      else if (r <= l) (m.set(t.id, 1), (r += w))
      else (m.set(t.id, -1), (l += w))
    }
    return m
  }, [tree, types, narrow])
  const layout = useMemo(() => {
    if (!open || !vp) return null
    return layoutTree(tree, open, (id) => sizes.get(id)!, (id) => sideOf.get(id) ?? -1)
  }, [tree, open, sizes, vp === null, sideOf]) // eslint-disable-line react-hooks/exhaustive-deps

  layoutRef.current = layout

  /* ---- the viewport */
  useLayoutEffect(() => {
    const el = view.current
    if (!el) return
    const read = () => {
      setVp((p) => (p && p.w === el.clientWidth && p.h === el.clientHeight ? p : { w: el.clientWidth, h: el.clientHeight }))
      if (fullRef.current) return
      const top = Math.round(el.getBoundingClientRect().top + window.scrollY)
      const wide = window.innerWidth >= 768
      setFrame((p) => (p && p.top === top && p.wide === wide ? p : { top, wide }))
    }
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    window.addEventListener("resize", read)
    return () => {
      ro.disconnect()
      window.removeEventListener("resize", read)
    }
  }, [])

  /* ---- the camera: kept out of React, a drag must not re-render the tree */
  const applyCam = useCallback((c: Cam, animate: boolean) => {
    cam.current = c
    const w = world.current, v = view.current
    if (!w || !v) return
    w.classList.toggle("is-fly", animate)
    v.classList.toggle("is-fly", animate)
    w.style.transform = `translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px) scale(${c.k.toFixed(4)})`
    v.style.backgroundPosition = `${c.x.toFixed(1)}px ${c.y.toFixed(1)}px`
    v.style.backgroundSize = `${(24 * c.k).toFixed(2)}px ${(24 * c.k).toFixed(2)}px`
  }, [])
  // the card docks on the side the branch does not grow towards (under the map on a phone)
  const selType = selected ? tree.path(selected)[0]?.id : undefined
  const dock: "l" | "r" | "b" = narrow ? "b" : (selType && sideOf.get(selType)) === 1 ? "l" : "r"
  /** the part of the canvas left free by the top bar, the card and the button at the bottom */
  const usable = useCallback(() => {
    const w = vp?.w ?? 0, h = vp?.h ?? 0
    const side = detailOpen && !narrow ? 372 : 0
    const top = 66
    const bottom = detailOpen ? (narrow ? Math.round(h * 0.44) + 14 : 18) : 70
    return { x: (dock === "l" ? side : 0) + 24, y: top, w: Math.max(120, w - side - 48), h: Math.max(120, h - top - bottom) }
  }, [vp, detailOpen, narrow, dock])
  const flyTo = useCallback(
    (id: string, animate: boolean, lay: Layout) => {
      const u = usable()
      const motion = animate && !reducedMotion()
      if (id === FIT) {
        const { x0, y0, x1, y1 } = lay.bbox
        const k = clamp(Math.min(u.w / (x1 - x0), u.h / (y1 - y0)), K_MIN, 1)
        // on a phone the centre keeps to the starting edge at a readable size instead of shrinking the whole map
        if (narrow && k < 0.7) return applyCam({ k: 0.82, x: u.x + u.w - (ROOT_HALF + 14) * 0.82, y: u.y + u.h / 2 }, motion)
        return applyCam({ k, x: u.x + u.w / 2 - ((x0 + x1) / 2) * k, y: u.y + u.h / 2 - ((y0 + y1) / 2) * k }, motion)
      }
      const b = lay.boxes.get(id)
      if (!b) return
      // the point with what is open under it (a whole unfolded branch when it is small, else its children)
      const under: Box[] = []
      const walk = (pid: string, all: boolean) => {
        for (const c of tree.kids(pid)) {
          const cb = lay.boxes.get(c.id)
          if (!cb) continue
          under.push(cb)
          if (all) walk(c.id, true)
        }
      }
      walk(id, true)
      if (under.length > 14) {
        under.length = 0
        walk(id, false)
      }
      let x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, y0 = b.y - b.h / 2, y1 = b.y + b.h / 2
      for (const c of under) {
        x0 = Math.min(x0, c.x - c.w / 2)
        x1 = Math.max(x1, c.x + c.w / 2)
        y0 = Math.min(y0, c.y - c.h / 2)
        y1 = Math.max(y1, c.y + c.h / 2)
      }
      // where you came from stays in the picture when there is room for it at full size
      const pb = b.parent ? lay.boxes.get(b.parent) : undefined
      if (pb) {
        const px0 = Math.min(x0, pb.x - pb.w / 2), px1 = Math.max(x1, pb.x + pb.w / 2), py0 = Math.min(y0, pb.y - pb.h / 2), py1 = Math.max(y1, pb.y + pb.h / 2)
        if (Math.min(u.w / (px1 - px0 + 40), u.h / (py1 - py0 + 40)) >= 0.92) (x0 = px0), (x1 = px1), (y0 = py0), (y1 = py1)
      }
      // never smaller than readable: a branch too big for the view runs off its far edge instead
      const k = clamp(Math.min(u.w / (x1 - x0 + 40), u.h / (y1 - y0 + 40), 1), 0.8, 1)
      let x = u.x + u.w / 2 - ((x0 + x1) / 2) * k
      let y = u.y + u.h / 2 - ((y0 + y1) / 2) * k
      // a branch wider or taller than the view: the point itself stays in sight and its branch runs off the far edge
      if ((x1 - x0) * k > u.w) x = b.side === -1 ? u.x + u.w - 14 - (b.x + b.w / 2) * k : u.x + 14 - (b.x - b.w / 2) * k
      if ((y1 - y0) * k > u.h) y = u.y + u.h / 2 - b.y * k
      applyCam({ x, y, k }, motion)
    },
    [usable, applyCam, tree, narrow],
  )

  /* ---- opening and folding */
  const reveal = useCallback(
    (prev: Set<string>, id: string): Set<string> => {
      const path = new Set(tree.path(id).map((n) => n.id))
      const under = (x: string) => {
        for (let p = tree.parentOf(x); p && p !== ROOT; p = tree.parentOf(p)) if (p === id) return true
        return false
      }
      // one deep branch at a time: the customer types keep their stages, everything else off this path folds
      const next = new Set([...prev].filter((x) => tree.depth(x) <= 0 || path.has(x) || under(x)))
      for (const p of path) if (p !== id) next.add(p)
      if (tree.kids(id).length) {
        next.add(id)
        // a chain under it (A, then B, then C) unfolds whole, down to the first point that forks
        for (let n = id, guard = 0; tree.kids(n).length === 1 && guard < 40; guard++) {
          n = tree.kids(n)[0].id
          if (tree.kids(n).length) next.add(n)
        }
      }
      return next
    },
    [tree],
  )
  // first layout: the types with their stages where they fit, the types alone on a phone or a short screen
  const inited = useRef(false)
  const base = useRef(new Set<string>())
  useEffect(() => {
    if (inited.current || !fontsReady || !vp) return
    inited.current = true
    // the stages show from the start when the whole of them is readable in this canvas, else the types alone
    let first = new Set<string>()
    if (vp.w >= 700) {
      const all = new Set(types.map((t) => t.id))
      const { x0, y0, x1, y1 } = layoutTree(tree, all, (id) => sizes.get(id)!, (id) => sideOf.get(id) ?? -1).bbox
      if (Math.min((vp.w - 48) / (x1 - x0), (vp.h - 136) / (y1 - y0)) >= 0.74) first = all
    }
    base.current = first
    if (selected && tree.byId.has(selected)) first = reveal(first, selected)
    pendingFly.current = { id: selected && tree.byId.has(selected) ? selected : FIT, animate: false, after: layoutRef.current }
    setOpen(first)
  }, [fontsReady, vp, types, selected, tree, reveal, sizes, sideOf])
  // the reader went somewhere (a press here, a situation, a search result, a link): open the way and travel
  const lastSel = useRef<string | null>(selected)
  useEffect(() => {
    if (!inited.current || lastSel.current === selected) return
    lastSel.current = selected
    if (selected && tree.byId.has(selected)) {
      pendingFly.current = { id: selected, animate: true, after: layoutRef.current }
      setOpen((prev) => reveal(prev ?? new Set(), selected))
      // the card must be in sight (on a phone the canvas runs under the bottom bar): margins are in extra.css
      if (!fullRef.current) view.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" })
    }
  }, [selected, tree, reveal])
  useEffect(() => {
    const p = pendingFly.current
    if (!layout || !p || p.after === layout) return
    pendingFly.current = null
    flyTo(p.id, p.animate, layout)
  }, [layout, flyTo])
  // the canvas changed size (full screen, a rotated phone, the card opening): keep the place in view
  const lastVp = useRef<string>("")
  useEffect(() => {
    if (!layout || !vp) return
    const key = `${vp.w}x${vp.h}:${detailOpen}:${dock}`
    if (lastVp.current && lastVp.current !== key && !pendingFly.current) flyTo(selected && layout.boxes.has(selected) ? selected : FIT, true, layout)
    lastVp.current = key
    // (also runs when the first layout arrives, so the very first change of size is not missed)
  }, [vp, detailOpen, dock, layout === null]) // eslint-disable-line react-hooks/exhaustive-deps

  const dragged = useRef(0)
  const pick = useCallback(
    (id: string) => {
      if (performance.now() - dragged.current < 120) return
      if (id === ROOT) {
        onSelect(null)
        pendingFly.current = { id: FIT, animate: true, after: layoutRef.current }
        setOpen((p) => new Set(p))
        return
      }
      if (id === lastSel.current) {
        // pressed again where you already are: fold it, or open it back
        pendingFly.current = { id, animate: true, after: layoutRef.current }
        setOpen((prev) => {
          const p = prev ?? new Set<string>()
          if (!p.has(id)) return reveal(p, id)
          const next = new Set(p)
          next.delete(id)
          return next
        })
        return
      }
      onSelect(id)
    },
    [onSelect, reveal],
  )
  const toggle = useCallback((id: string) => {
    if (performance.now() - dragged.current < 120) return
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])
  const openAll = () => {
    pendingFly.current = { id: FIT, animate: true, after: layoutRef.current }
    setOpen(new Set([...tree.byId.values()].filter((n) => tree.kids(n.id).length).map((n) => n.id)))
  }
  const foldAll = () => {
    pendingFly.current = { id: selected && tree.depth(selected) <= 1 ? selected : FIT, animate: true, after: layoutRef.current }
    setOpen(new Set(base.current))
    if (selected && tree.depth(selected) > 1) onSelect(null)
  }

  /* ---- drag, pinch, wheel */
  const ptrs = useRef(new Map<number, Pt>())
  const drag = useRef<{ id: number; sx: number; sy: number; cx: number; cy: number; moved: boolean } | null>(null)
  const pinch = useRef<{ d: number; k: number; wx: number; wy: number } | null>(null)
  const local = (e: { clientX: number; clientY: number }) => {
    const r = view.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const zoomAt = useCallback(
    (p: Pt, k: number, animate = false) => {
      const c = cam.current
      const nk = clamp(k, K_MIN, K_MAX)
      applyCam({ k: nk, x: p.x - ((p.x - c.x) / c.k) * nk, y: p.y - ((p.y - c.y) / c.k) * nk }, animate && !reducedMotion())
    },
    [applyCam],
  )
  const [touched, setTouched] = useState(false)
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-nopan]")) return
    if (!touched) setTouched(true)
    if (e.pointerType === "mouse" && e.button !== 0) return
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (ptrs.current.size === 1) drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, cx: cam.current.x, cy: cam.current.y, moved: false }
    else if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()]
      const m = local({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 })
      const c = cam.current
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: c.k, wx: (m.x - c.x) / c.k, wy: (m.y - c.y) / c.k }
      drag.current = null
      for (const id of ptrs.current.keys()) view.current?.setPointerCapture(id)
      dragged.current = performance.now()
    }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!ptrs.current.has(e.pointerId)) return
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()]
      const m = local({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 })
      const k = clamp((pinch.current.k * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.d, K_MIN, K_MAX)
      applyCam({ k, x: m.x - pinch.current.wx * k, y: m.y - pinch.current.wy * k }, false)
      dragged.current = performance.now()
      return
    }
    const g = drag.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientX - g.sx, dy = e.clientY - g.sy
    if (!g.moved) {
      if (Math.hypot(dx, dy) < 6) return
      g.moved = true
      view.current?.setPointerCapture(e.pointerId)
      view.current?.classList.add("is-drag")
    }
    dragged.current = performance.now()
    applyCam({ k: cam.current.k, x: g.cx + dx, y: g.cy + dy }, false)
  }
  const onPointerEnd = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId)
    if (ptrs.current.size < 2) pinch.current = null
    if (drag.current?.id === e.pointerId) {
      if (drag.current.moved) dragged.current = performance.now()
      drag.current = null
      view.current?.classList.remove("is-drag")
    }
  }
  useEffect(() => {
    const el = view.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest("[data-nopan]")) return
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        zoomAt(local(e), cam.current.k * Math.exp(-e.deltaY * 0.0022))
      } else if (full) {
        // nothing to scroll behind a full-screen map: the wheel moves it
        e.preventDefault()
        applyCam({ k: cam.current.k, x: cam.current.x - e.deltaX, y: cam.current.y - e.deltaY }, false)
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [zoomAt, applyCam, full])

  /* ---- full screen (a fixed layer: works where the Fullscreen API does not) */
  useEffect(() => {
    if (!full) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector('[role="dialog"]') && setFull(false)
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener("keydown", onKey)
    }
  }, [full])

  /* ---- keyboard: arrows walk the tree (towards the branch = deeper), Enter presses, Esc steps back */
  const viaKeys = useRef(false)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!layout || (e.target as HTMLElement).closest("[data-nopan]") || e.altKey || e.ctrlKey || e.metaKey) return
    const cur = selected && layout.boxes.has(selected) ? selected : ROOT
    const b = layout.boxes.get(cur)!
    const go = (id: string | null | undefined) => {
      if (!id) return
      e.preventDefault()
      viaKeys.current = true
      if (id === ROOT) pick(ROOT)
      else onSelect(id)
    }
    const sib = (d: 1 | -1) => {
      if (cur === ROOT) return null
      const list = tree.kids(tree.parentOf(cur)).filter((n) => layout.boxes.get(n.id)?.side === b.side)
      return list[list.findIndex((n) => n.id === cur) + d]?.id
    }
    const deeper = cur === ROOT ? null : b.side === -1 ? "ArrowLeft" : "ArrowRight"
    if (e.key === "ArrowUp") go(sib(-1))
    else if (e.key === "ArrowDown") go(sib(1))
    else if (cur === ROOT && (e.key === "ArrowLeft" || e.key === "ArrowRight")) go(types.find((t) => layout.boxes.get(t.id)?.side === (e.key === "ArrowLeft" ? -1 : 1))?.id)
    else if (e.key === deeper) {
      if (!b.open && b.kids) pick(cur)
      else go(tree.kids(cur)[0]?.id)
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") go(tree.parentOf(cur))
    else if (e.key === "Escape" && cur !== ROOT && !full) go(ROOT) // in full screen Esc leaves it, and the place stays
    else if (e.key === "+" || e.key === "=") zoomAt({ x: (vp?.w ?? 0) / 2, y: (vp?.h ?? 0) / 2 }, cam.current.k * 1.25, true)
    else if (e.key === "-") zoomAt({ x: (vp?.w ?? 0) / 2, y: (vp?.h ?? 0) / 2 }, cam.current.k / 1.25, true)
    else if (e.key === "0") flyTo(FIT, true, layout)
  }
  useEffect(() => {
    if (!viaKeys.current) return
    viaKeys.current = false
    const t = window.setTimeout(() => view.current?.querySelector<HTMLElement>(`[data-id="${selected ?? ROOT}"] .jm-body, [data-id="${selected ?? ROOT}"].jm-root`)?.focus({ preventScroll: true }), 30)
    return () => window.clearTimeout(t)
  }, [selected])

  /* ---- what to draw */
  const empty = useMemo<Layout>(() => ({ boxes: new Map(), order: [], bbox: { x0: 0, y0: 0, x1: 0, y1: 0 } }), [])
  const shown = useTweened(layout ?? empty, tree.parentOf)
  const trail = useMemo(() => new Set(selected ? tree.path(selected).map((n) => n.id) : []), [selected, tree])
  const near = useMemo(() => {
    // the place you are: its way, what is under it, and its siblings. The rest steps back.
    if (!selected || !layout) return null
    const s = new Set<string>([ROOT, ...trail])
    for (const n of tree.kids(tree.parentOf(selected))) s.add(n.id)
    for (const id of layout.order) for (let p = tree.parentOf(id); p && p !== ROOT; p = tree.parentOf(p)) if (p === selected) s.add(id)
    return s
  }, [selected, layout, trail, tree])

  // the first drawing blooms; whatever opens later appears at once
  const bloomAt = useRef(0)
  if (layout && !bloomAt.current) bloomAt.current = performance.now()
  const wait = (depth: number) => (!bloomAt.current || performance.now() - bloomAt.current > 900 || reducedMotion() ? 0 : bloomWait(depth))

  const ctl = "flex h-10 w-10 items-center justify-center border-s text-muted-foreground first:border-s-0 hover:bg-accent hover:text-foreground focus-visible:relative focus-visible:z-10 [&>svg]:h-[18px] [&>svg]:w-[18px]"
  const centre = () => ({ x: (vp?.w ?? 0) / 2, y: (vp?.h ?? 0) / 2 })
  return (
    <div
      ref={view}
      className={cn("jm outline-none", full ? "is-full" : "rounded-2xl border")}
      style={full ? undefined : { height: frame?.wide ? `clamp(380px, calc(100dvh - ${frame.top + 18}px), 900px)` : "clamp(460px, calc(100dvh - 190px), 900px)" }}
      role="group"
      aria-label="خريطة رحلة العميل"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onKeyDown={onKeyDown}
      // a focused point must not scroll the canvas itself: only the camera moves it
      onScroll={(e) => e.currentTarget === e.target && ((e.currentTarget.scrollLeft = 0), (e.currentTarget.scrollTop = 0))}
    >
      {!layout ? (
        <div className="p-6" data-nopan>
          <LoadingBlock rows={4} label="جارٍ رسم الخريطة…" />
        </div>
      ) : (
        <div ref={world} className="jm-world" dir="ltr">
          <svg className="jm-links" width="1" height="1" aria-hidden="true">
            {layout.order.map((id) => {
              const b = layout.boxes.get(id)!
              const p = b.parent ? layout.boxes.get(b.parent) : null
              const cp = shown.get(id), pp = b.parent ? shown.get(b.parent) : null
              if (!p || !cp || !pp) return null
              const d = linkPath({ ...pp, w: p.w }, { ...cp, w: b.w }, b.side)
              const lit = trail.has(id)
              return (
                <g key={id} style={{ "--t": `var(--jm-${tree.tone(id)})`, "--d": `${wait(b.depth)}ms` } as CSSProperties}>
                  <path d={d} className={cn("jm-link", lit && "is-lit", near && !near.has(id) && "is-dim")} strokeWidth={lit ? [5, 4, 3.2][Math.min(b.depth, 2)] : [4, 3, 2][Math.min(b.depth, 2)]} />
                  {lit && <path d={d} className="jm-flow" />}
                </g>
              )
            })}
          </svg>
          {shown.has(ROOT) && (
            <button
              type="button"
              className={cn("jm-root", !selected && "is-sel")}
              data-id={ROOT}
              dir="rtl"
              tabIndex={selected ? -1 : 0}
              aria-label={`${ROOT_TITLE}: عرض الخريطة كلها`}
              style={{ transform: `translate(${-ROOT_HALF}px,${-ROOT_HALF}px)` }}
              onClick={() => pick(ROOT)}
            >
              <Octagram className="jm-root-star" strokeWidth={1.1} />
              <span>{ROOT_TITLE}</span>
            </button>
          )}
          {layout.order.map((id) => {
            if (id === ROOT) return null
            const b = layout.boxes.get(id)!
            const p = shown.get(id)
            const n = tree.byId.get(id)
            if (!p || !n) return null
            return <NodeView key={id} b={b} x={p.x} y={p.y} title={n.title} size={sizes.get(id)!} step={tree.step(id)} tone={tree.tone(id)} selected={selected === id} onPath={selected !== id && trail.has(id)} dim={!!near && !near.has(id)} tabbable={selected === id} delay={wait(b.depth)} onPick={pick} onToggle={toggle} />
          })}
        </div>
      )}

      {layout && (
        <>
          <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-start gap-2" style={full ? { top: "calc(12px + env(safe-area-inset-top, 0px))" } : undefined}>
            {search && (
              <div data-nopan className="pointer-events-auto min-w-0 flex-1 sm:max-w-[290px]">
                {search}
              </div>
            )}
            <div data-nopan dir="rtl" className="pointer-events-auto ms-auto flex shrink-0 overflow-hidden rounded-xl border bg-card shadow-sm" role="group" aria-label="أدوات اللوحة">
              {!narrow && (
                <>
                  <button type="button" className={ctl} onClick={() => zoomAt(centre(), cam.current.k * 1.3, true)} aria-label="تكبير" title="تكبير">
                    <Plus aria-hidden="true" />
                  </button>
                  <button type="button" className={ctl} onClick={() => zoomAt(centre(), cam.current.k / 1.3, true)} aria-label="تصغير" title="تصغير">
                    <Minus aria-hidden="true" />
                  </button>
                </>
              )}
              <button type="button" className={ctl} onClick={() => flyTo(FIT, true, layout)} aria-label="عرض الخريطة كلها" title="عرض الخريطة كلها">
                <Scan aria-hidden="true" />
              </button>
              {!narrow && (
                <button type="button" className={ctl} onClick={openAll} aria-label="فتح كل الفروع" title="فتح كل الفروع">
                  <ChevronsUpDown aria-hidden="true" />
                </button>
              )}
              <button type="button" className={ctl} onClick={foldAll} aria-label="طيّ الفروع" title="طيّ الفروع">
                <ChevronsDownUp aria-hidden="true" />
              </button>
              <button type="button" className={ctl} onClick={() => setFull((v) => !v)} aria-pressed={full} aria-label={full ? "الخروج من ملء الشاشة" : "ملء الشاشة"} title={full ? "الخروج من ملء الشاشة" : "ملء الشاشة"}>
                {full ? <Shrink aria-hidden="true" /> : <Expand aria-hidden="true" />}
              </button>
            </div>
          </div>
          {!detailOpen && tree.walk.length > 0 && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-center justify-center" style={full ? { bottom: "calc(12px + env(safe-area-inset-bottom, 0px))" } : undefined}>
              <button type="button" data-nopan dir="rtl" onClick={() => onSelect(tree.walk[0])} className="jm-walk pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-primary-foreground hover:bg-primary/90">
                <Footprints className="h-[18px] w-[18px]" aria-hidden="true" />
                تتبّع الرحلة خطوة خطوة
              </button>
              {!touched && (
                <p dir="rtl" className="absolute end-0 hidden rounded-full border bg-card/90 px-3 py-1 text-[12.5px] text-muted-foreground xl:block" aria-hidden="true">
                  أو اضغط أي عنوان ليتفتح ما تحته، واسحب اللوحة لتتنقل
                </p>
              )}
            </div>
          )}
          {children && <div className={cn("jm-dock", `is-${dock}`)}>{children}</div>}
        </>
      )}
    </div>
  )
}
const ROOT_HALF = 59
