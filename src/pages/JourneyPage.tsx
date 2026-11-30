import { useEffect, useRef, useState, useMemo, type ReactNode } from "react"
import { ChevronLeft, ChevronRight, List, Network, Pencil, Plus, ShieldCheck, Zap } from "lucide-react"
import { useStore } from "@/data/store"
import type { JourneyNode, JourneySituation } from "@/data/types"
import { useRouter } from "@/lib/router"
import { normalize } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Gate } from "@/components/Gate"
import { EmptyState, LoadingBlock, Octagram, PageHeader, Panel, SearchField } from "@/components/common"
import { LoginForm } from "@/components/EditorLogin"
import { TONES, buildTree, type Tree } from "./journey/model"
import { MindMap } from "./journey/MindMap"
import { Detail } from "./journey/Detail"
import { NodeSheet, SituationSheet, type Editing } from "./journey/sheets"

/**
 * «رحلة العميل»: the company's customer journey map as a living mind map (journey/MindMap.tsx). A point pressed
 * becomes the place you are: its branch opens, the camera travels to it, and a card says what is done there.
 * «عندي موقف» and the search jump straight to a point; «قائمة» is the same map as a plain outline.
 * For signed-in members; the management team (editors) adds and edits everything from here.
 * The content lives in the collection «journey»; nothing is fixed in the code but the links to the portal's pages.
 */
export function JourneyPage({ id }: { id?: string }) {
  const { vault, canEdit, data } = useStore()
  const { go } = useRouter()
  const open = vault.status === "unlocked"
  const [q, setQ] = useState("")
  const [view, setView] = useState<"map" | "list">("map")
  const [editing, setEditing] = useState<Editing | null>(null)

  const nodes = useMemo(() => data.journey.filter((d): d is JourneyNode => d.kind === "node"), [data.journey])
  const situations = useMemo(() => data.journey.filter((d): d is JourneySituation => d.kind === "situation").sort((a, b) => a.order - b.order), [data.journey])
  const tree = useMemo(() => buildTree(nodes), [nodes])
  const selected = id && tree.byId.has(id) ? id : null
  const pick = (nid: string | null) => go({ page: "journey", id: nid ?? undefined })
  const jump = (nid: string) => (setQ(""), setView("map"), pick(nid))

  const small = "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border bg-card px-3.5 text-[14.5px] hover:bg-accent"
  const tools = (
    <>
      <div className="inline-flex gap-1 rounded-full bg-muted p-1" role="group" aria-label="طريقة العرض">
        {([["map", "الخريطة", Network], ["list", "قائمة", List]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[15px] sm:px-3.5", view === k ? "bg-card font-bold shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {canEdit && (
        <button type="button" onClick={() => setEditing({ kind: "node", node: null, parent: null })} className={small}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          نوع عميل
        </button>
      )}
    </>
  )
  const header = <PageHeader eyebrow="علاقات العملاء" title="رحلة العميل" description="اضغط أي عنوان في الخريطة ليتفتح ما تحته، أو ابدأ من موقفك." actions={open && nodes.length > 0 ? tools : undefined} />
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
  const search = (
    <div className="relative">
      <SearchField id="journey-q" value={q} onChange={setQ} placeholder="ابحث في الخريطة" />
      {q.trim() && (
        <div className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-[320px] overflow-y-auto rounded-xl border bg-card shadow-[0_18px_40px_-18px_rgb(20_20_80/0.45)]">
          {results.length === 0 ? (
            <p className="px-4 py-3 text-[15px] text-muted-foreground">لا نتائج. جرّب كلمة أخرى.</p>
          ) : (
            <ul className="divide-y">
              {results.slice(0, 30).map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => jump(n.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-start hover:bg-accent/60">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TONES[tree.tone(n.id)].fill }} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15.5px] font-bold">{n.title}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">{tree.path(n.id).slice(0, -1).map((p) => p.title).join(" ‹ ") || "نوع عميل"}</span>
                    </span>
                    <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
  /* عندي موقف: one press from an everyday situation to its procedure */
  const strip = (situations.length > 0 || canEdit) && (
    <div className="flex min-w-0 items-center gap-2.5">
      <h2 className="flex shrink-0 items-center gap-1.5 text-[15.5px] font-extrabold">
        <Zap className="h-[18px] w-[18px] text-gold-ink" aria-hidden="true" />
        عندي موقف
      </h2>
      <Scroller>
        {situations.map((s) => {
          const on = selected === s.target
          return (
            <li key={s.id} className="flex shrink-0">
              <button type="button" onClick={() => tree.byId.has(s.target) && jump(s.target)} aria-pressed={on} className={cn("h-10 whitespace-nowrap border bg-card px-4 text-[14.5px] font-bold hover:border-gold hover:bg-gold-soft", canEdit ? "rounded-s-full" : "rounded-full", on && "border-gold bg-gold-soft")}>
                {s.title}
              </button>
              {canEdit && (
                <button type="button" onClick={() => setEditing({ kind: "situation", item: s })} aria-label={`تعديل الموقف: ${s.title}`} className="flex h-10 items-center rounded-e-full border border-s-0 bg-card px-2.5 text-muted-foreground hover:bg-accent hover:text-foreground">
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </li>
          )
        })}
        {canEdit && (
          <li className="shrink-0">
            <button type="button" onClick={() => setEditing({ kind: "situation", item: null })} className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-dashed px-3.5 text-[14.5px] text-muted-foreground hover:bg-accent hover:text-foreground">
              <Plus className="h-4 w-4" aria-hidden="true" />
              موقف
            </button>
          </li>
        )}
      </Scroller>
    </div>
  )

  return (
    <>
      {nodes.length === 0 ? (
        header
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-3 pt-6 sm:gap-x-4">
          <h1 className="shrink-0 text-[26px] font-bold leading-tight sm:text-[30px]">رحلة العميل</h1>
          {strip && <div className="order-last w-full min-w-0 lg:order-none lg:w-auto lg:flex-1">{strip}</div>}
          <div className="ms-auto flex shrink-0 items-center gap-2">{tools}</div>
        </div>
      )}
      <Gate needs={["journey"]}>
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
        ) : (
          <>
            {view === "map" ? (
              <MindMap tree={tree} selected={selected} onSelect={pick} detailOpen={!!selected} search={search}>
                {selected && <Detail tree={tree} id={selected} canEdit={canEdit} onPick={pick} onEdit={setEditing} onClose={() => pick(null)} />}
              </MindMap>
            ) : (
              <>
              <div className="mb-3 max-w-[340px]">{search}</div>
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                {tree.kids(null).map((t) => (
                  <Panel key={t.id} className="overflow-hidden">
                    <div className="h-1.5" style={{ background: TONES[tree.tone(t.id)].fill }} aria-hidden="true" />
                    <div className="p-5">
                      <button type="button" onClick={() => jump(t.id)} className="text-[20px] font-extrabold hover:text-primary hover:underline">{t.title}</button>
                      <Outline tree={tree} parent={t.id} onPick={jump} depth={0} />
                    </div>
                  </Panel>
                ))}
              </div>
              </>
            )}
          </>
        )}
      </Gate>
      {canEdit && editing?.kind === "node" && (
        <NodeSheet key={editing.node?.id ?? "new" + editing.parent} initial={editing.node} parent={editing.parent} tree={tree} all={data.journey} onClose={() => setEditing(null)} onSaved={(nid) => (setEditing(null), setView("map"), pick(nid))} onDeleted={(to) => (setEditing(null), pick(to))} />
      )}
      {canEdit && editing?.kind === "situation" && <SituationSheet key={editing.item?.id ?? "new"} initial={editing.item} tree={tree} count={situations.length} onClose={() => setEditing(null)} />}
    </>
  )
}

/** a row that scrolls sideways: its ends fade and carry an arrow while there is more that way */
function Scroller({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null)
  const [more, setMore] = useState({ back: false, on: false })
  const read = () => {
    const el = ref.current
    if (!el) return
    const pos = Math.abs(el.scrollLeft), max = el.scrollWidth - el.clientWidth
    setMore((p) => (p.back === pos > 4 && p.on === pos < max - 4 ? p : { back: pos > 4, on: pos < max - 4 }))
  }
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.addEventListener("scroll", read, { passive: true })
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => {
      el.removeEventListener("scroll", read)
      ro.disconnect()
    }
  }, [])
  useEffect(read) // the items themselves may have changed
  // onwards is leftwards on this page
  const go = (d: 1 | -1) => ref.current?.scrollBy({ left: -d * ref.current.clientWidth * 0.75, behavior: "smooth" })
  const fade = `linear-gradient(to right, transparent, #000 ${more.on ? 48 : 0}px, #000 calc(100% - ${more.back ? 48 : 0}px), transparent)`
  const arrow = "absolute top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border bg-card text-muted-foreground shadow-sm hover:bg-accent hover:text-foreground"
  return (
    <div className="relative min-w-0 flex-1">
      <ul ref={ref} className="flex gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ maskImage: fade, WebkitMaskImage: fade }}>
        {children}
      </ul>
      {more.back && (
        <button type="button" onClick={() => go(-1)} aria-label="المواقف السابقة" className={cn(arrow, "start-0")}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {more.on && (
        <button type="button" onClick={() => go(1)} aria-label="مواقف أخرى" className={cn(arrow, "end-0")}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

/** the whole map as an outline: every title opens its place on the map */
function Outline({ tree, parent, onPick, depth }: { tree: Tree; parent: string; onPick: (id: string) => void; depth: number }) {
  const list = tree.kids(parent)
  if (!list.length) return null
  return (
    <ul className={cn("mt-2 space-y-1", depth > 0 && "border-s ps-3")}>
      {list.map((n) => {
        const step = tree.step(n.id)
        return (
          <li key={n.id}>
            <button type="button" onClick={() => onPick(n.id)} className={cn("rounded px-1 text-start hover:bg-accent hover:text-primary", depth === 0 ? "text-[16px] font-bold" : "text-[14.5px]")}>
              {step !== null && <span className="num text-muted-foreground">{step}. </span>}
              {n.title}
            </button>
            <Outline tree={tree} parent={n.id} onPick={onPick} depth={depth + 1} />
          </li>
        )
      })}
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
