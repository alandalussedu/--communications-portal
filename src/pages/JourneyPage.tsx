import { useEffect, useMemo, useState, type ReactNode } from "react"
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, CornerDownLeft, ExternalLink, Gauge, Loader2, Pencil, Plus, ShieldCheck, Timer, Trash2, UserRound, Zap } from "lucide-react"
import { useStore } from "@/data/store"
import type { JourneyDoc, JourneyNode, JourneySituation } from "@/data/types"
import { useRouter, type Route } from "@/lib/router"
import { normalize } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Gate } from "@/components/Gate"
import { EmptyState, LoadingBlock, Octagram, PageHeader, Panel, SearchField } from "@/components/common"
import { LoginForm } from "@/components/EditorLogin"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"

/**
 * «رحلة العميل»: the customer journey map as a page people act from. A customer type, its stages as stations,
 * and under each station its procedures, each opening on its details. «عندي موقف» jumps from an everyday situation
 * to its procedure. For signed-in members; the management team (editors) adds and edits everything from here.
 * The content lives in the collection «journey»; nothing is fixed in the code but the links to the portal's pages.
 */

const TONES: Record<NonNullable<JourneyNode["tone"]>, { label: string; bg: string }> = {
  violet: { label: "بنفسجي", bg: "#6f5bd6" },
  teal: { label: "أخضر مزرق", bg: "#12806e" },
  orange: { label: "برتقالي", bg: "#c2521a" },
  navy: { label: "كحلي", bg: "#24385b" },
}
/** pages of the portal a point can open */
const LINKS: Record<string, { label: string; route: Route }> = {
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
const inputCls = "h-11 w-full rounded-lg border border-input bg-card px-3 text-[16px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
const small = "inline-flex h-9 items-center justify-center gap-1.5 rounded-full border bg-card px-3 text-[14px] hover:bg-accent disabled:opacity-50"
const icon = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
const newId = () => "j" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

type Tree = { byId: Map<string, JourneyNode>; kids: (id: string | null) => JourneyNode[]; path: (id: string) => JourneyNode[] }
function buildTree(nodes: JourneyNode[]): Tree {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const groups = new Map<string | null, JourneyNode[]>()
  for (const n of nodes) {
    const k = n.parent && byId.has(n.parent) ? n.parent : null
    groups.set(k, [...(groups.get(k) ?? []), n])
  }
  for (const l of groups.values()) l.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const path = (id: string) => {
    const out: JourneyNode[] = []
    for (let n = byId.get(id), guard = 0; n && guard < 30; n = n.parent ? byId.get(n.parent) : undefined, guard++) out.unshift(n)
    return out
  }
  return { byId, kids: (id) => groups.get(id) ?? [], path }
}

type Editing = { kind: "node"; node: JourneyNode | null; parent: string | null } | { kind: "situation"; item: JourneySituation | null }

export function JourneyPage({ id }: { id?: string }) {
  const { vault, canEdit, data } = useStore()
  const { go } = useRouter()
  const open = vault.status === "unlocked"
  const [q, setQ] = useState("")
  const [view, setView] = useState<"path" | "map">("path")
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<Editing | null>(null)

  const nodes = useMemo(() => data.journey.filter((d): d is JourneyNode => d.kind === "node"), [data.journey])
  const situations = useMemo(() => data.journey.filter((d): d is JourneySituation => d.kind === "situation").sort((a, b) => a.order - b.order), [data.journey])
  const tree = useMemo(() => buildTree(nodes), [nodes])
  const types = tree.kids(null)
  const path = id ? tree.path(id) : []
  const type = path[0] ?? types[0] ?? null
  const stations = type ? tree.kids(type.id) : []
  const station = path[1] ?? stations[0] ?? null
  const tone = TONES[type?.tone ?? "navy"].bg

  // the way to the chosen point opens, and the point comes into view
  useEffect(() => {
    if (!id) return
    const p = tree.path(id)
    if (p.length > 2) {
      setExpanded((s) => new Set([...s, ...p.slice(2).map((n) => n.id)]))
      const t = window.setTimeout(() => document.getElementById(`jn-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 80)
      return () => window.clearTimeout(t)
    }
  }, [id, tree])

  const pick = (nid: string) => (setQ(""), setView("path"), go({ page: "journey", id: nid }))
  const toggle = (nid: string) => setExpanded((s) => (s.has(nid) ? new Set([...s].filter((x) => x !== nid)) : new Set([...s, nid])))

  const header = <PageHeader eyebrow="علاقات العملاء" title="رحلة العميل" description="اختر نوع العميل ثم المرحلة، وافتح الإجراء لترى ما يُعمل فيه. أو ابدأ من موقفك." />

  if (vault.status === "loading")
    return (
      <>
        {header}
        <Panel>
          <LoadingBlock rows={3} label="جارٍ التحقق من الدخول…" />
        </Panel>
      </>
    )
  if (!open)
    return (
      <>
        {header}
        <SignIn />
      </>
    )

  const results = q.trim() ? nodes.filter((n) => normalize([n.title, n.note, n.owner, n.standard, n.kpi].filter(Boolean).join(" ")).includes(normalize(q.trim()))) : []

  return (
    <>
      {header}
      <Gate needs={["journey"]}>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <SearchField id="journey-q" value={q} onChange={setQ} placeholder="ابحث في المراحل والإجراءات" className="min-w-[240px] flex-1" />
          <div className="inline-flex gap-1 rounded-full bg-muted p-1" role="group" aria-label="طريقة العرض">
            {([["path", "المسار"], ["map", "الخريطة كاملة"]] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={view === k} onClick={() => (setView(k), setQ(""))} className={cn("h-9 rounded-full px-4 text-[15px]", view === k && !q ? "bg-card font-bold shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {nodes.length === 0 ? (
          <Panel>
            <EmptyState title="لم تُضف الخريطة بعد" body={canEdit ? "ابدأ بإضافة نوع العميل الأول." : "يضيفها فريق الإدارة."} />
            {canEdit && (
              <div className="pb-6 text-center">
                <button type="button" onClick={() => setEditing({ kind: "node", node: null, parent: null })} className={small}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  إضافة نوع عميل
                </button>
              </div>
            )}
          </Panel>
        ) : q.trim() ? (
          <Panel>
            {results.length === 0 ? (
              <EmptyState title="لا نتائج" body="جرّب كلمة أخرى، أو افتح «الخريطة كاملة»." />
            ) : (
              <ul className="divide-y">
                {results.slice(0, 40).map((n) => (
                  <li key={n.id}>
                    <button type="button" onClick={() => pick(n.id)} className="flex w-full items-center gap-3 px-5 py-3 text-start hover:bg-accent/50">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-bold">{n.title}</span>
                        <span className="block truncate text-[13px] text-muted-foreground">{tree.path(n.id).slice(0, -1).map((p) => p.title).join(" ‹ ") || "نوع عميل"}</span>
                      </span>
                      <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ) : view === "map" ? (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            {types.map((t) => (
              <Panel key={t.id} className="overflow-hidden">
                <div className="h-1.5" style={{ background: TONES[t.tone ?? "navy"].bg }} aria-hidden="true" />
                <div className="p-5">
                  <button type="button" onClick={() => pick(t.id)} className="text-[20px] font-extrabold hover:text-primary hover:underline">{t.title}</button>
                  <Outline tree={tree} parent={t.id} onPick={pick} depth={0} />
                </div>
              </Panel>
            ))}
          </div>
        ) : (
          <div className="space-y-5">
            {/* عندي موقف */}
            {(situations.length > 0 || canEdit) && (
              <Panel className="p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-[18px] font-extrabold">
                    <Zap className="h-5 w-5 text-gold-ink" aria-hidden="true" />
                    عندي موقف
                  </h2>
                  {canEdit && (
                    <button type="button" onClick={() => setEditing({ kind: "situation", item: null })} className={small}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      إضافة موقف
                    </button>
                  )}
                </div>
                {situations.length === 0 ? (
                  <p className="text-[15px] text-muted-foreground">أضف المواقف المتكررة ليصل الموظف إلى إجرائها بضغطة.</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {situations.map((s) => (
                      <li key={s.id} className="inline-flex items-center">
                        <button type="button" onClick={() => tree.byId.has(s.target) && pick(s.target)} className={cn("inline-flex min-h-11 items-center gap-2 border bg-background px-4 py-2 text-start text-[15px] font-bold hover:border-gold hover:bg-gold-soft", canEdit ? "rounded-s-full" : "rounded-full", id === s.target && "border-gold bg-gold-soft")}>
                          <CornerDownLeft className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          {s.title}
                        </button>
                        {canEdit && (
                          <button type="button" onClick={() => setEditing({ kind: "situation", item: s })} aria-label={`تعديل الموقف: ${s.title}`} className="inline-flex min-h-11 items-center self-stretch rounded-e-full border border-s-0 bg-background px-3 text-muted-foreground hover:bg-accent hover:text-foreground">
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            )}

            {/* نوع العميل */}
            <div role="radiogroup" aria-label="نوع العميل" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {types.map((t) => {
                const on = t.id === type?.id
                return (
                  <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => pick(t.id)} className={cn("relative overflow-hidden rounded-2xl border bg-card p-4 text-start transition-colors hover:bg-accent/60", on && "ring-2 ring-offset-2 ring-offset-background")} style={on ? ({ "--tw-ring-color": TONES[t.tone ?? "navy"].bg } as React.CSSProperties) : undefined}>
                    <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: TONES[t.tone ?? "navy"].bg }} aria-hidden="true" />
                    <span className="mt-1 block text-[18px] font-extrabold">{t.title}</span>
                    {t.note && <span className="mt-1 block text-[13.5px] leading-relaxed text-muted-foreground">{t.note}</span>}
                  </button>
                )
              })}
            </div>

            {type && (
              <Panel className="overflow-hidden">
                {/* المحطات */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
                  <h2 className="text-[18px] font-extrabold">{type.title}</h2>
                  {canEdit && (
                    <span className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setEditing({ kind: "node", node: type, parent: null })} className={small}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        تعديل النوع
                      </button>
                      <button type="button" onClick={() => setEditing({ kind: "node", node: null, parent: type.id })} className={small}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        إضافة مرحلة
                      </button>
                      <button type="button" onClick={() => setEditing({ kind: "node", node: null, parent: null })} className={small}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        نوع عميل جديد
                      </button>
                    </span>
                  )}
                </div>
                {stations.length === 0 ? (
                  <p className="p-6 text-center text-muted-foreground">لا مراحل لهذا النوع بعد.</p>
                ) : (
                  <ol className="flex gap-1 overflow-x-auto px-3 py-4 sm:px-4" aria-label={`مراحل ${type.title}`}>
                    {stations.map((s, k) => {
                      const on = s.id === station?.id
                      return (
                        <li key={s.id} className="relative min-w-[118px] flex-1">
                          {k > 0 && <span className="absolute end-1/2 top-[22px] h-0.5 w-full bg-border" aria-hidden="true" />}
                          <button type="button" onClick={() => pick(s.id)} aria-current={on ? "step" : undefined} className="group relative flex w-full flex-col items-center gap-2 rounded-xl px-2 py-1.5 text-center hover:bg-accent/60">
                            <span className={cn("num flex h-9 w-9 items-center justify-center rounded-full border-2 text-[15px] font-bold transition-colors", on ? "text-white" : "bg-card text-muted-foreground group-hover:text-foreground")} style={on ? { background: tone, borderColor: tone } : undefined}>{k + 1}</span>
                            <span className={cn("text-[14px] leading-snug", on ? "font-extrabold" : "text-muted-foreground group-hover:text-foreground")}>{s.title}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ol>
                )}

                {/* بطاقة المحطة */}
                {station && (
                  <div className="border-t p-4 sm:p-5" id={`jn-${station.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-[22px] font-extrabold leading-snug">{station.title}</h3>
                        {station.note && <p className="mt-1 text-[15.5px] leading-relaxed text-muted-foreground">{station.note}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <PortalLink n={station} />
                        {canEdit && <NodeTools n={station} tree={tree} onEdit={setEditing} />}
                      </div>
                    </div>
                    <Meta n={station} className="mt-3" />
                    <div className="mt-4">
                      {tree.kids(station.id).length === 0 ? (
                        <p className="rounded-xl border border-dashed px-4 py-5 text-center text-[15px] text-muted-foreground">لم تُكتب إجراءات هذه المرحلة بعد.{canEdit ? " أضفها من «إضافة»." : ""}</p>
                      ) : (
                        <Steps tree={tree} parent={station.id} expanded={expanded} toggle={toggle} target={id} canEdit={canEdit} onEdit={setEditing} tone={tone} />
                      )}
                    </div>
                  </div>
                )}
              </Panel>
            )}
          </div>
        )}
      </Gate>
      {canEdit && editing?.kind === "node" && <NodeSheet key={editing.node?.id ?? "new" + editing.parent} initial={editing.node} parent={editing.parent} tree={tree} all={data.journey} onClose={() => setEditing(null)} onDeleted={(to) => (setEditing(null), go({ page: "journey", id: to ?? undefined }))} />}
      {canEdit && editing?.kind === "situation" && <SituationSheet key={editing.item?.id ?? "new"} initial={editing.item} tree={tree} count={situations.length} onClose={() => setEditing(null)} />}
    </>
  )
}

/* ------------------------------------------------------------ pieces */
function Meta({ n, className }: { n: JourneyNode; className?: string }) {
  const items: [typeof UserRound, string, string][] = []
  if (n.owner) items.push([UserRound, "المسؤول", n.owner])
  if (n.standard) items.push([Timer, "المعيار", n.standard])
  if (n.kpi) items.push([Gauge, "المؤشر", n.kpi])
  if (!items.length) return null
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {items.map(([Icon, label, v]) => (
        <li key={label} className="inline-flex max-w-full items-start gap-1.5 rounded-lg bg-muted px-2.5 py-1 text-[13.5px]">
          <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>
            <span className="text-muted-foreground">{label}: </span>
            <span className="font-bold">{v}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function PortalLink({ n }: { n: JourneyNode }) {
  const { go } = useRouter()
  const l = n.link ? LINKS[n.link] : null
  if (!l) return null
  return (
    <button type="button" onClick={() => go(l.route)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-secondary px-3 text-[14px] font-bold text-secondary-foreground hover:bg-secondary/80">
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      {l.label}
    </button>
  )
}

/** move a point among its siblings (orders may repeat in old data, so the whole row is renumbered) */
function useMove(tree: Tree) {
  const { saveJourney } = useStore()
  return (n: JourneyNode, d: -1 | 1) => {
    const sibs = tree.kids(n.parent)
    const k = sibs.findIndex((x) => x.id === n.id)
    const o = sibs[k + d]
    if (k < 0 || !o) return Promise.resolve(false)
    const next = [...sibs]
    next[k] = o
    next[k + d] = n
    return saveJourney(next.map((x, i) => ({ ...x, order: i + 1 })).filter((x) => x.id === n.id || x.id === o.id || x.order !== sibs.find((y) => y.id === x.id)!.order), "تغيّر الترتيب")
  }
}

/** edit, and add under */
function NodeTools({ n, onEdit }: { n: JourneyNode; tree?: Tree; onEdit: (e: Editing) => void }) {
  return (
    <span className="inline-flex items-center">
      <button type="button" onClick={() => onEdit({ kind: "node", node: n, parent: n.parent })} className={icon} aria-label={`تعديل: ${n.title}`} title="تعديل">
        <Pencil className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" onClick={() => onEdit({ kind: "node", node: null, parent: n.id })} className={icon} aria-label={`إضافة تحت: ${n.title}`} title="إضافة تحته">
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </span>
  )
}

function Steps({ tree, parent, expanded, toggle, target, canEdit, onEdit, tone }: { tree: Tree; parent: string; expanded: Set<string>; toggle: (id: string) => void; target?: string; canEdit: boolean; onEdit: (e: Editing) => void; tone: string }) {
  const list = tree.kids(parent)
  return (
    <ol className="space-y-2">
      {list.map((n, k) => {
        const kids = tree.kids(n.id)
        const isOpen = expanded.has(n.id)
        const hasMore = kids.length > 0
        const Body: ReactNode = (
          <>
            <span className="num mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-[12.5px] font-bold text-muted-foreground">{k + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-bold leading-snug">{n.title}</span>
              {n.note && <span className="mt-0.5 block text-[14px] leading-relaxed text-muted-foreground">{n.note}</span>}
            </span>
            {hasMore && (
              <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-[13px] text-muted-foreground">
                <span className="num">{kids.length}</span>
                <ChevronDown className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180")} aria-hidden="true" />
              </span>
            )}
          </>
        )
        return (
          <li key={n.id} id={`jn-${n.id}`} className={cn("rounded-xl border bg-background", target === n.id && "border-gold ring-2 ring-gold/35")}>
            <div className="flex flex-wrap items-start justify-end gap-x-1 pe-1">
              {hasMore ? (
                <button type="button" onClick={() => toggle(n.id)} aria-expanded={isOpen} className="flex min-h-11 min-w-[150px] flex-1 items-start gap-2 rounded-xl px-2 py-2.5 text-start hover:bg-accent/50 sm:gap-3 sm:px-3">{Body}</button>
              ) : (
                <div className="flex min-h-11 min-w-[150px] flex-1 items-start gap-2 px-2 py-2.5 sm:gap-3 sm:px-3">{Body}</div>
              )}
              {canEdit && <span className="py-1"><NodeTools n={n} tree={tree} onEdit={onEdit} /></span>}
            </div>
            {(n.owner || n.standard || n.kpi || (n.link && LINKS[n.link])) && (
              <div className="flex flex-wrap items-center gap-2 px-2 pb-2.5 sm:px-3 sm:ps-12">
                <Meta n={n} />
                <PortalLink n={n} />
              </div>
            )}
            {hasMore && isOpen && (
              <div className="mx-1 mb-2 border-s-2 ps-2 sm:mx-3 sm:mb-3 sm:ps-3" style={{ borderColor: tone }}>
                <Steps tree={tree} parent={n.id} expanded={expanded} toggle={toggle} target={target} canEdit={canEdit} onEdit={onEdit} tone={tone} />
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** the whole map as an outline: every title opens its place on the path */
function Outline({ tree, parent, onPick, depth }: { tree: Tree; parent: string; onPick: (id: string) => void; depth: number }) {
  const list = tree.kids(parent)
  if (!list.length) return null
  return (
    <ul className={cn("mt-2 space-y-1", depth > 0 && "border-s ps-3")}>
      {list.map((n, k) => (
        <li key={n.id}>
          <button type="button" onClick={() => onPick(n.id)} className={cn("rounded px-1 text-start hover:bg-accent hover:text-primary", depth === 0 ? "text-[16px] font-bold" : "text-[14.5px]")}>
            {depth === 0 && <span className="num text-muted-foreground">{k + 1}. </span>}
            {n.title}
          </button>
          <Outline tree={tree} parent={n.id} onPick={onPick} depth={depth + 1} />
        </li>
      ))}
    </ul>
  )
}

function SignIn() {
  const { member, connection } = useStore()
  return (
    <section className="rise mx-auto mt-4 max-w-[520px] overflow-hidden rounded-2xl border bg-card">
      <div className="pattern-stars relative overflow-hidden bg-band px-6 py-6 text-band-foreground">
        <Octagram className="pointer-events-none absolute -end-10 -top-12 h-40 w-40 text-gold/25" strokeWidth={1} />
        <div className="relative flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[14px] text-band-soft">رحلة العميل</p>
            <h2 className="text-[24px] font-extrabold leading-tight">سجّل الدخول</h2>
          </div>
        </div>
      </div>
      <div className="px-6 py-6">
        <p className="mb-5 text-[16px] leading-relaxed text-muted-foreground">خريطة رحلة العميل وإجراءاتها لمسؤولي التواصل وفريق إدارة التواصل المؤسسي.</p>
        {connection.kind === "unavailable" ? (
          <p className="text-[15px] text-muted-foreground">{connection.reason}</p>
        ) : member.enabled ? (
          member.mustChange ? <p className="text-[15px] text-muted-foreground">اختر كلمة مرور جديدة من النافذة الظاهرة للمتابعة.</p> : <LoginForm />
        ) : (
          <p className="text-[15px] text-muted-foreground">افتح قسم «الأداء والتطوير» بكلمة المرور، ثم عد إلى هذه الصفحة.</p>
        )}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------ editing (the management team) */
function Label({ htmlFor, children, hint }: { htmlFor: string; children: ReactNode; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[14px] font-bold">
      {children}
      {hint && <span className="ms-2 text-[12.5px] font-normal text-muted-foreground">{hint}</span>}
    </label>
  )
}

function NodeSheet({ initial, parent, tree, all, onClose, onDeleted }: { initial: JourneyNode | null; parent: string | null; tree: Tree; all: JourneyDoc[]; onClose: () => void; onDeleted: (to: string | null) => void }) {
  const { saveJourney, deleteJourney } = useStore()
  const depth = initial ? tree.path(initial.id).length - 1 : parent ? tree.path(parent).length : 0
  const what = depth === 0 ? "نوع عميل" : depth === 1 ? "مرحلة" : "إجراء"
  const [n, setN] = useState<JourneyNode>(() => initial ?? { id: newId(), kind: "node", parent, title: "", order: Math.max(0, ...tree.kids(parent).map((x) => x.order)) + 1, tone: depth === 0 ? "navy" : undefined })
  const [saving, setSaving] = useState(false)
  const [tried, setTried] = useState(false)
  const set = <K extends keyof JourneyNode>(k: K, v: JourneyNode[K]) => setN((x) => ({ ...x, [k]: v }))
  const under = parent ? tree.byId.get(parent)?.title : null
  const move = useMove(tree)
  const sibs = initial ? tree.kids(initial.parent) : []
  const at = initial ? sibs.findIndex((x) => x.id === initial.id) : -1
  const text = (k: "note" | "owner" | "standard" | "kpi", label: string, hint: string, placeholder?: string) => (
    <div>
      <Label htmlFor={`jn-f-${k}`} hint={hint}>{label}</Label>
      <input id={`jn-f-${k}`} value={n[k] ?? ""} onChange={(e) => set(k, e.target.value)} className={inputCls} placeholder={placeholder} />
    </div>
  )
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-lg" dir="rtl">
        <SheetHeader className="pe-8 text-start">
          <SheetTitle className="text-start text-[22px] font-bold">{initial ? `تعديل ${what}` : `إضافة ${what}`}</SheetTitle>
          <SheetDescription className="text-start text-[15px]">{under && !initial ? `تحت «${under}». ` : ""}العنوان وحده مطلوب، والباقي يُملأ حين يُعرف.</SheetDescription>
        </SheetHeader>
        <form
          className="mt-5 space-y-3"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault()
            setTried(true)
            if (!n.title.trim()) return
            setSaving(true)
            const clean = (v?: string) => (v && v.trim() ? v.trim() : undefined)
            const doc: JourneyNode = { id: n.id, kind: "node", parent: n.parent, title: n.title.trim(), order: (initial && tree.byId.get(initial.id)?.order) || n.order, note: clean(n.note), owner: clean(n.owner), standard: clean(n.standard), kpi: clean(n.kpi), link: n.link || undefined, tone: depth === 0 ? n.tone ?? "navy" : undefined }
            const ok = await saveJourney([JSON.parse(JSON.stringify(doc)) as JourneyNode], initial ? "حُفظت التعديلات" : `أُضيف: ${doc.title}`)
            setSaving(false)
            if (ok) onClose()
          }}
        >
          <div>
            <Label htmlFor="jn-f-title">العنوان</Label>
            <input id="jn-f-title" value={n.title} onChange={(e) => set("title", e.target.value)} className={inputCls} aria-invalid={tried && !n.title.trim()} autoFocus />
            {tried && !n.title.trim() && <p className="mt-1 text-[12px] font-bold text-bad" role="alert">اكتب العنوان.</p>}
          </div>
          {text("note", depth === 1 ? "الهدف" : "توضيح", "اختياري")}
          {depth > 0 && (
            <>
              {text("owner", "المسؤول", "اختياري", "مثال: التواصل المؤسسي")}
              {text("standard", "المعيار", "اختياري", "مثال: خلال 12 ساعة")}
              {text("kpi", "المؤشر", "اختياري")}
              <div>
                <Label htmlFor="jn-f-link" hint="اختياري">يفتح في البوابة</Label>
                <select id="jn-f-link" value={n.link ?? ""} onChange={(e) => set("link", e.target.value || undefined)} className={inputCls}>
                  <option value="">بلا رابط</option>
                  {Object.entries(LINKS).map(([k, l]) => <option key={k} value={k}>{l.label}</option>)}
                </select>
              </div>
            </>
          )}
          {depth === 0 && (
            <div>
              <Label htmlFor="jn-f-tone">اللون</Label>
              <select id="jn-f-tone" value={n.tone ?? "navy"} onChange={(e) => set("tone", e.target.value as JourneyNode["tone"])} className={inputCls}>
                {Object.entries(TONES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
              </select>
            </div>
          )}
          {initial && sibs.length > 1 && (
            <div>
              <p className="mb-1 text-[14px] font-bold">الترتيب <span className="num ms-2 text-[12.5px] font-normal text-muted-foreground">{at + 1} من {sibs.length}</span></p>
              <div className="flex gap-2">
                <button type="button" disabled={saving || at <= 0} onClick={() => void move(initial, -1)} className={small}>
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  تقديم
                </button>
                <button type="button" disabled={saving || at >= sibs.length - 1} onClick={() => void move(initial, 1)} className={small}>
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  تأخير
                </button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
            <button type="submit" disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {initial ? "حفظ التعديلات" : "إضافة"}
            </button>
            {initial && (
              <button
                type="button"
                disabled={saving}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full border px-4 text-[15px] text-bad hover:bg-bad-soft disabled:opacity-50"
                onClick={async () => {
                  const ids: string[] = []
                  const walk = (id: string) => (ids.push(id), tree.kids(id).forEach((c) => walk(c.id)))
                  walk(initial.id)
                  const sits = all.filter((d) => d.kind === "situation" && ids.includes(d.target)).map((d) => d.id)
                  const extra = ids.length > 1 ? ` ومعه ${ids.length - 1} مما تحته` : ""
                  if (!window.confirm(`حذف «${initial.title}»${extra}؟ لا يمكن التراجع.`)) return
                  setSaving(true)
                  const ok = await deleteJourney([...ids, ...sits], "حُذف")
                  setSaving(false)
                  if (ok) onDeleted(initial.parent)
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                حذف
              </button>
            )}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}

function SituationSheet({ initial, tree, count, onClose }: { initial: JourneySituation | null; tree: Tree; count: number; onClose: () => void }) {
  const { saveJourney, deleteJourney } = useStore()
  const [s, setS] = useState<JourneySituation>(() => initial ?? { id: newId(), kind: "situation", title: "", target: "", order: count + 1 })
  const [saving, setSaving] = useState(false)
  const [tried, setTried] = useState(false)
  const options = useMemo(() => {
    const out: { id: string; label: string }[] = []
    const walk = (id: string | null, depth: number) => tree.kids(id).forEach((n) => (out.push({ id: n.id, label: "— ".repeat(depth) + n.title }), walk(n.id, depth + 1)))
    walk(null, 0)
    return out
  }, [tree])
  const err = !s.title.trim() ? "اكتب الموقف." : !tree.byId.has(s.target) ? "اختر الإجراء الذي يذهب إليه." : ""
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-lg" dir="rtl">
        <SheetHeader className="pe-8 text-start">
          <SheetTitle className="text-start text-[22px] font-bold">{initial ? "تعديل موقف" : "إضافة موقف"}</SheetTitle>
          <SheetDescription className="text-start text-[15px]">موقف يتكرر على الموظف، والمكان الذي يجد فيه إجراءه.</SheetDescription>
        </SheetHeader>
        <form
          className="mt-5 space-y-3"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault()
            setTried(true)
            if (err) return
            setSaving(true)
            const ok = await saveJourney([{ ...s, title: s.title.trim() }], initial ? "حُفظت التعديلات" : "أُضيف الموقف")
            setSaving(false)
            if (ok) onClose()
          }}
        >
          <div>
            <Label htmlFor="js-title">الموقف</Label>
            <input id="js-title" value={s.title} onChange={(e) => setS((x) => ({ ...x, title: e.target.value }))} className={inputCls} placeholder="مثال: ولي أمر اشتكى" autoFocus />
          </div>
          <div>
            <Label htmlFor="js-target">يذهب إلى</Label>
            <select id="js-target" value={s.target} onChange={(e) => setS((x) => ({ ...x, target: e.target.value }))} className={inputCls}>
              <option value="">اختر</option>
              {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>
          {tried && err && <p className="text-[12px] font-bold text-bad" role="alert">{err}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
            <button type="submit" disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {initial ? "حفظ التعديلات" : "إضافة"}
            </button>
            {initial && (
              <button type="button" disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-full border px-4 text-[15px] text-bad hover:bg-bad-soft disabled:opacity-50" onClick={async () => { if (!window.confirm(`حذف الموقف «${initial.title}»؟`)) return; setSaving(true); const ok = await deleteJourney([initial.id], "حُذف الموقف"); setSaving(false); if (ok) onClose() }}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                حذف
              </button>
            )}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
