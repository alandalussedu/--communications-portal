/** «رحلة العميل»: the forms the management team edits the map with (a point, a situation). */
import { useMemo, useState, type ReactNode } from "react"
import { ArrowDown, ArrowUp, Loader2, Trash2 } from "lucide-react"
import { useStore } from "@/data/store"
import type { JourneyDoc, JourneyNode, JourneySituation } from "@/data/types"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { LINKS, TONES, newId, type Tree } from "./model"

export type Editing = { kind: "node"; node: JourneyNode | null; parent: string | null } | { kind: "situation"; item: JourneySituation | null }

const inputCls = "h-11 w-full rounded-lg border border-input bg-card px-3 text-[16px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
const small = "inline-flex h-9 items-center justify-center gap-1.5 rounded-full border bg-card px-3 text-[14px] hover:bg-accent disabled:opacity-50"
const primary = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
const danger = "inline-flex h-11 items-center justify-center gap-2 rounded-full border px-4 text-[15px] text-bad hover:bg-bad-soft disabled:opacity-50"

function Label({ htmlFor, children, hint }: { htmlFor: string; children: ReactNode; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[14px] font-bold">
      {children}
      {hint && <span className="ms-2 text-[12.5px] font-normal text-muted-foreground">{hint}</span>}
    </label>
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

export function NodeSheet({ initial, parent, tree, all, onClose, onSaved, onDeleted }: { initial: JourneyNode | null; parent: string | null; tree: Tree; all: JourneyDoc[]; onClose: () => void; onSaved: (id: string) => void; onDeleted: (to: string | null) => void }) {
  const { saveJourney, deleteJourney } = useStore()
  const depth = initial ? tree.depth(initial.id) : parent ? tree.depth(parent) + 1 : 0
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
        <SheetHeader className="pe-12 text-start">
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
            const doc: JourneyNode = {
              id: n.id, kind: "node", parent: n.parent, title: n.title.trim(), order: (initial && tree.byId.get(initial.id)?.order) || n.order,
              note: clean(n.note), owner: clean(n.owner), standard: clean(n.standard), kpi: clean(n.kpi), link: n.link || undefined,
              tone: depth === 0 ? n.tone ?? "navy" : depth === 1 ? n.tone : undefined,
              numbered: depth === 1 && n.numbered === false ? false : undefined,
            }
            const ok = await saveJourney([JSON.parse(JSON.stringify(doc)) as JourneyNode], initial ? "حُفظت التعديلات" : `أُضيف: ${doc.title}`)
            setSaving(false)
            if (ok) onSaved(doc.id)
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
          {depth <= 1 && (
            <div>
              <Label htmlFor="jn-f-tone" hint={depth === 1 ? "يلوّن الفرع كله" : undefined}>اللون</Label>
              <select id="jn-f-tone" value={n.tone ?? (depth === 0 ? "navy" : "")} onChange={(e) => set("tone", (e.target.value || undefined) as JourneyNode["tone"])} className={inputCls}>
                {depth === 1 && <option value="">لون نوع العميل</option>}
                {Object.entries(TONES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
              </select>
            </div>
          )}
          {depth === 1 && (
            <label className="flex min-h-11 items-center gap-2.5 text-[15px]">
              <input type="checkbox" checked={n.numbered !== false} onChange={(e) => set("numbered", e.target.checked ? undefined : false)} className="h-5 w-5 accent-[hsl(var(--primary))]" />
              تأخذ رقمًا في تسلسل مراحل الرحلة
            </label>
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
            <button type="submit" disabled={saving} className={primary}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {initial ? "حفظ التعديلات" : "إضافة"}
            </button>
            {initial && (
              <button
                type="button"
                disabled={saving}
                className={danger}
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

export function SituationSheet({ initial, tree, count, onClose }: { initial: JourneySituation | null; tree: Tree; count: number; onClose: () => void }) {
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
        <SheetHeader className="pe-12 text-start">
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
            <button type="submit" disabled={saving} className={primary}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {initial ? "حفظ التعديلات" : "إضافة"}
            </button>
            {initial && (
              <button type="button" disabled={saving} className={danger} onClick={async () => { if (!window.confirm(`حذف الموقف «${initial.title}»؟`)) return; setSaving(true); const ok = await deleteJourney([initial.id], "حُذف الموقف"); setSaving(false); if (ok) onClose() }}>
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
