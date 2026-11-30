/**
 * The card beside the map for the point you are at: where it sits, what it says (owner, standard, KPI when the
 * map states them), the portal page that serves it, and what branches from it. Editors change the map from here.
 */
import type { CSSProperties } from "react"
import { ChevronLeft, ChevronRight, ExternalLink, Gauge, Pencil, Plus, Timer, UserRound, X } from "lucide-react"
import { useRouter } from "@/lib/router"
import { cn } from "@/lib/utils"
import { LINKS, ROOT_TITLE, TONES, type Tree } from "./model"
import type { Editing } from "./sheets"

export function Detail({ tree, id, canEdit, onPick, onEdit, onClose }: { tree: Tree; id: string; canEdit: boolean; onPick: (id: string | null) => void; onEdit: (e: Editing) => void; onClose: () => void }) {
  const { go } = useRouter()
  const n = tree.byId.get(id)
  if (!n) return null
  const path = tree.path(id)
  const kids = tree.kids(id)
  const tone = tree.tone(id)
  const step = tree.step(id)
  const link = n.link ? LINKS[n.link] : null
  const meta: [typeof UserRound, string, string][] = []
  if (n.owner) meta.push([UserRound, "المسؤول", n.owner])
  if (n.standard) meta.push([Timer, "المعيار", n.standard])
  if (n.kpi) meta.push([Gauge, "المؤشر", n.kpi])
  const bare = !n.note && !meta.length && !link && !kids.length
  // the walk: reading order across the whole map
  const at = tree.walk.indexOf(id)
  const prev = at > 0 ? tree.byId.get(tree.walk[at - 1]) : undefined
  const next = at >= 0 && at < tree.walk.length - 1 ? tree.byId.get(tree.walk[at + 1]) : undefined
  const small = "inline-flex h-9 items-center justify-center gap-1.5 rounded-full border bg-card px-3 text-[14px] hover:bg-accent"
  return (
    <aside
      data-nopan
      dir="rtl"
      aria-label={`تفاصيل: ${n.title}`}
      className="flex w-full flex-col overflow-hidden rounded-2xl border bg-card shadow-[0_18px_40px_-18px_rgb(20_20_80/0.45)]"
      style={{ "--t": `var(--jm-${tone})`, "--tf": TONES[tone].fill, "--ti": TONES[tone].ink } as CSSProperties}
    >
      <div className="h-1.5 shrink-0" style={{ background: "var(--tf)" }} aria-hidden="true" />
      <div className="flex items-start gap-2 px-4 pt-3">
        <nav aria-label="موقع النقطة في الخريطة" className="min-w-0 flex-1 text-[13px] leading-relaxed text-muted-foreground">
          <button type="button" onClick={() => onPick(null)} className="hover:text-foreground hover:underline">{ROOT_TITLE}</button>
          {path.slice(0, -1).map((p) => (
            <span key={p.id}>
              <ChevronLeft className="mx-0.5 inline h-3 w-3" aria-hidden="true" />
              <button type="button" onClick={() => onPick(p.id)} className="hover:text-foreground hover:underline">{p.title}</button>
            </span>
          ))}
        </nav>
        <button type="button" onClick={onClose} aria-label="إغلاق التفاصيل" className="-me-1.5 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-1">
        <h2 className="flex items-start gap-2.5 text-[20px] font-extrabold leading-snug">
          {step !== null && <span className="num mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[14px]" style={{ background: "var(--tf)", color: "var(--ti)" }}>{step}</span>}
          <span className="min-w-0">{n.title}</span>
        </h2>
        {n.note && <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{n.note}</p>}
        {meta.length > 0 && (
          <dl className="mt-3 space-y-1.5">
            {meta.map(([Icon, label, v]) => (
              <div key={label} className="flex items-start gap-2 rounded-xl bg-muted px-3 py-2 text-[14.5px]">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 font-bold">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {link && (
          <button type="button" onClick={() => go(link.route)} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-[14.5px] font-bold text-primary-foreground hover:bg-primary/90">
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            افتح {link.label}
          </button>
        )}
        {kids.length > 0 && (
          <>
            <h3 className="mb-1.5 mt-4 text-[13.5px] font-bold text-muted-foreground">
              يتفرع منه <span className="num">{kids.length}</span>
            </h3>
            <ol className="space-y-1">
              {kids.map((k, i) => {
                const more = tree.kids(k.id).length
                return (
                  <li key={k.id}>
                    <button type="button" onClick={() => onPick(k.id)} className="group flex min-h-10 w-full items-center gap-2.5 rounded-xl border bg-background px-3 py-1.5 text-start hover:border-[var(--t)]">
                      <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11.5px] font-bold text-muted-foreground">{tree.step(k.id) ?? i + 1}</span>
                      <span className="min-w-0 flex-1 text-[14.5px] font-bold leading-snug">{k.title}</span>
                      {more > 0 && <span className="num shrink-0 text-[12.5px] text-muted-foreground">{more}</span>}
                      <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ol>
          </>
        )}
        {bare && <p className="mt-3 rounded-xl border border-dashed px-3 py-3 text-[14.5px] text-muted-foreground">لم يُكتب تحت هذه النقطة شيء بعد.{canEdit ? " أضف المسؤول والمعيار من «تعديل»، أو إجراء تحتها." : ""}</p>}
        {canEdit && (
          <div className={cn("mt-4 flex flex-wrap gap-2 border-t pt-3")}>
            <button type="button" onClick={() => onEdit({ kind: "node", node: n, parent: n.parent })} className={small}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              تعديل
            </button>
            <button type="button" onClick={() => onEdit({ kind: "node", node: null, parent: n.id })} className={small}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              إضافة تحته
            </button>
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2 border-t px-3 py-2.5">
        <button type="button" disabled={!prev} onClick={() => prev && onPick(prev.id)} aria-label={prev ? `السابق: ${prev.title}` : "لا شيء قبل هذه النقطة"} title={prev ? `السابق: ${prev.title}` : undefined} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border bg-card text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40 disabled:hover:bg-card">
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
        {next ? (
          <button type="button" onClick={() => onPick(next.id)} className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-primary pe-3 ps-4 text-[14.5px] text-primary-foreground hover:bg-primary/90">
            <span className="shrink-0 opacity-80">التالي</span>
            <span className="min-w-0 flex-1 truncate text-start font-bold">{next.title}</span>
            <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <button type="button" onClick={() => onPick(tree.walk[0])} className="flex h-10 min-w-0 flex-1 items-center justify-center rounded-full border bg-card px-4 text-[14.5px] font-bold hover:bg-accent">
            انتهت الخريطة، عد إلى أولها
          </button>
        )}
      </div>
    </aside>
  )
}
