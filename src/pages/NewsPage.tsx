import { useMemo, useState } from "react"
import { ExternalLink, Link2, Loader2, PencilLine } from "lucide-react"
import { useStore } from "@/data/store"
import type { Branch, WebsiteNews } from "@/data/types"
import { monthLabel } from "@/lib/docx"
import { formatDate, formatNumber } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Gate } from "@/components/Gate"
import { EmptyState, PageHeader, Panel, PanelHeader } from "@/components/common"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"

/**
 * «أخبار الموقع»: how many news items each branch put on the website in a month, entered by hand.
 * Editors and the owner only (قرار مدير المنصة); the database refuses the collection to anyone else
 * (editor_collection in schema.sql). A branch left blank is «لم يُسجَّل», which is not the same as 0.
 * No target yet (قرار مدير المنصة), so no grading colours: only the counts and the change.
 */

const riyadhMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" }).slice(0, 7)
const shiftMonth = (m: string, by: number) => {
  const [y, mo] = m.split("-").map(Number)
  const d = new Date(Date.UTC(y, mo - 1 + by, 1))
  return d.toISOString().slice(0, 7)
}
const toDigits = (v: string) => v.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
const parseCount = (v: string) => {
  const d = toDigits(v).replace(/[,\s]/g, "")
  return /^\d{1,4}$/.test(d) ? Number(d) : null
}
const isUrl = (s: string) => {
  try {
    const u = new URL(s)
    return u.protocol === "https:" || u.protocol === "http:"
  } catch {
    return false
  }
}
const linesOf = (v: string) => v.split(/\s*\n\s*|\s+/).map((s) => s.trim()).filter(Boolean)
const few = (names: string[], max = 3) => (names.length <= max ? names.join("، ") : `${names.slice(0, max).join("، ")} و${formatNumber(names.length - max)} أخرى`)

export function NewsPage() {
  const { data, canEdit } = useStore()
  const branches = data.branches
  const docs = data.websiteNews
  const now = riyadhMonth()
  const [month, setMonth] = useState(now)
  const [editing, setEditing] = useState(false)

  const byMonth = useMemo(() => new Map(docs.map((d) => [d.month, d])), [docs])
  const options = useMemo(() => {
    const set = new Set<string>(docs.map((d) => d.month))
    for (let i = 0; i < 12; i++) set.add(shiftMonth(now, -i))
    return [...set].filter((m) => m <= now).sort().reverse()
  }, [docs, now])
  const doc = byMonth.get(month) ?? null
  const prevMonth = shiftMonth(month, -1)
  const prev = byMonth.get(prevMonth) ?? null

  if (!canEdit)
    return (
      <>
        <PageHeader eyebrow="الأداء والتطوير" title="أخبار الموقع الإلكتروني" />
        <Panel>
          <EmptyState title="هذه الصفحة لفريق الإدارة" body="أعداد أخبار الفروع على الموقع يراها المحررون ومدير المنصة فقط." />
        </Panel>
      </>
    )

  return (
    <>
      <PageHeader
        eyebrow="الأداء والتطوير"
        title="أخبار الموقع الإلكتروني"
        description="عدد الأخبار التي نشرها كل فرع على الموقع خلال الشهر."
        actions={
          <>
            <label className="sr-only" htmlFor="n-month">الشهر</label>
            <select
              id="n-month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-11 min-w-40 rounded-md border border-input bg-card px-3 text-[16px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
            >
              {options.map((m) => (
                <option key={m} value={m}>{monthLabel(m)}</option>
              ))}
            </select>
            <button type="button" onClick={() => setEditing(true)} className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-primary-foreground hover:bg-primary/90">
              <PencilLine className="h-4 w-4" aria-hidden="true" />
              {doc ? "تعديل أرقام الشهر" : "تسجيل أرقام الشهر"}
            </button>
          </>
        }
      />
      <Gate
        needs={["branches", "websiteNews"]}
        emptyWhen={!doc}
        emptyTitle={`لم تُسجَّل أرقام ${monthLabel(month)} بعد`}
        emptyBody="اضغط «تسجيل أرقام الشهر» واكتب عدد أخبار كل فرع. الفرع الذي تتركه فارغًا يظهر «لم يُسجَّل»."
      >
        {doc && <MonthView doc={doc} prev={prev} prevMonth={prevMonth} branches={branches} />}
      </Gate>

      <Sheet open={editing} onOpenChange={setEditing}>
        <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-2xl" dir="rtl">
          <SheetHeader className="pe-12 text-start">
            <SheetTitle className="text-start text-[22px] font-bold">أخبار {monthLabel(month)}</SheetTitle>
            <SheetDescription className="text-start text-[15px]">
              اكتب عدد الأخبار التي نشرها كل فرع على الموقع هذا الشهر. اكتب 0 للفرع الذي لم ينشر، واترك الخانة فارغة إن لم تعرف بعد. الروابط اختيارية.
            </SheetDescription>
          </SheetHeader>
          {editing && <NewsForm key={month} month={month} doc={doc} branches={branches} onDone={() => setEditing(false)} />}
        </SheetContent>
      </Sheet>
    </>
  )
}

/* ------------------------------------------------------------ the month */
function MonthView({ doc, prev, prevMonth, branches }: { doc: WebsiteNews; prev: WebsiteNews | null; prevMonth: string; branches: Branch[] }) {
  const has = (d: WebsiteNews | null, slug: string) => !!d && typeof d.counts[slug] === "number"
  const recorded = branches.filter((b) => has(doc, b.slug))
  const total = recorded.reduce((a, b) => a + doc.counts[b.slug], 0)
  const published = recorded.filter((b) => doc.counts[b.slug] > 0)
  const none = recorded.filter((b) => doc.counts[b.slug] === 0)
  const missing = branches.filter((b) => !has(doc, b.slug))
  // the change counts only branches recorded in both months, so a branch not entered yet does not read as a drop
  const both = branches.filter((b) => has(doc, b.slug) && has(prev, b.slug))
  const prevTotal = prev && both.length ? both.reduce((a, b) => a + prev.counts[b.slug], 0) : null
  const curBoth = both.reduce((a, b) => a + doc.counts[b.slug], 0)

  const rows = [...branches].sort((a, b) => {
    const x = has(doc, a.slug) ? doc.counts[a.slug] : -1
    const y = has(doc, b.slug) ? doc.counts[b.slug] : -1
    return y - x || a.order - b.order
  })

  let totalSub = `لا أرقام لـ${monthLabel(prevMonth)} للمقارنة`
  if (prevTotal !== null) {
    const d = curBoth - prevTotal
    const scope = both.length < branches.length ? ` (${formatNumber(both.length)} فرعًا مسجّلة في الشهرين)` : ""
    totalSub = (d === 0 ? `مثل ${monthLabel(prevMonth)}` : `${d > 0 ? "أكثر" : "أقل"} بـ${formatNumber(Math.abs(d))} من ${monthLabel(prevMonth)}`) + scope
  }

  return (
    <>
      <ul className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="مجموع الأخبار" value={formatNumber(total)} sub={totalSub} accent />
        <Stat
          label="فروع نشرت"
          value={formatNumber(published.length)}
          unit={`من ${formatNumber(branches.length)}`}
          sub={missing.length ? `لم يُسجَّل بعد: ${formatNumber(missing.length)}` : "كل الفروع مسجّلة"}
        />
        <Stat label="فروع بلا خبر" value={formatNumber(none.length)} sub={none.length ? few(none.map((b) => b.name)) : "لا يوجد"} warn={none.length > 0} />
      </ul>

      <Panel>
        <PanelHeader title="الفروع" hint={`من الأكثر نشرًا، والفرق عن ${monthLabel(prevMonth)}.`} />
        <div className="grid grid-cols-[minmax(0,1fr)_4rem_4rem_4rem] gap-2 border-b px-5 py-2.5 text-[13px] font-bold text-muted-foreground sm:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem]">
          <span>الفرع</span>
          <span className="text-center">هذا الشهر</span>
          <span className="text-center">السابق</span>
          <span className="text-center">الفرق</span>
        </div>
        <ul className="divide-y">
          {rows.map((b) => {
            const cur = has(doc, b.slug) ? doc.counts[b.slug] : null
            const before = has(prev, b.slug) ? prev!.counts[b.slug] : null
            const links = doc.links?.[b.slug] ?? []
            return (
              <li key={b.slug} className="grid grid-cols-[minmax(0,1fr)_4rem_4rem_4rem] items-start gap-2 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem]">
                <div className="min-w-0">
                  <p className="text-[15.5px] font-medium leading-snug">{b.name}</p>
                  {links.length > 0 && <Links links={links} />}
                </div>
                <span className="text-center">
                  {cur === null ? (
                    <span className="text-[13px] text-muted-foreground">لم يُسجَّل</span>
                  ) : (
                    <span className={cn("num text-[20px] font-extrabold leading-none", cur === 0 && "text-bad")}>{formatNumber(cur)}</span>
                  )}
                </span>
                <span className="num text-center text-[15px] text-muted-foreground">{before === null ? "—" : formatNumber(before)}</span>
                <span className="text-center"><Diff cur={cur} before={before} /></span>
              </li>
            )
          })}
        </ul>
      </Panel>
      <p className="mt-4 text-[13px] text-muted-foreground">آخر تعديل {formatDate(doc.updatedAt)}</p>
    </>
  )
}

function Diff({ cur, before }: { cur: number | null; before: number | null }) {
  if (cur === null || before === null) return <span className="text-[15px] text-muted-foreground">—</span>
  const d = cur - before
  if (d === 0) return <span className="text-[15px] text-muted-foreground">لا تغيير</span>
  return (
    <span className={cn("num inline-flex items-center gap-0.5 text-[15px] font-bold", d > 0 ? "text-ok" : "text-bad")}>
      <span aria-hidden="true">{d > 0 ? "▲" : "▼"}</span>
      <span className="sr-only">{d > 0 ? "زيادة" : "نقص"}</span>
      {formatNumber(Math.abs(d))}
    </span>
  )
}

function Links({ links }: { links: string[] }) {
  return (
    <details className="group mt-1">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-md text-[13px] font-bold text-primary hover:underline">
        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
        الروابط ({formatNumber(links.length)})
      </summary>
      <ul className="mt-1 space-y-1">
        {links.map((u, i) => (
          <li key={i} className="min-w-0">
            <a href={u} target="_blank" rel="noreferrer noopener" dir="ltr" className="inline-flex max-w-full items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground hover:underline">
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{u.replace(/^https?:\/\/(www\.)?/, "")}</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  )
}

function Stat({ label, value, unit, sub, accent, warn }: { label: string; value: string; unit?: string; sub: string; accent?: boolean; warn?: boolean }) {
  return (
    <li className="rise min-w-0 rounded-2xl border bg-card px-5 py-4">
      <p className="text-[14px] leading-snug text-muted-foreground">{label}</p>
      <p className={cn("num mt-1.5 text-[32px] font-extrabold leading-none", accent && "text-primary", warn && "text-bad")}>
        {value}
        {unit && <span className="ms-1 text-[16px] font-bold text-muted-foreground">{unit}</span>}
      </p>
      <p className="mt-2 text-[13px] leading-snug text-muted-foreground">{sub}</p>
    </li>
  )
}

/* ------------------------------------------------------------ entry */
function NewsForm({ month, doc, branches, onDone }: { month: string; doc: WebsiteNews | null; branches: Branch[]; onDone: () => void }) {
  const { saveWebsiteNews } = useStore()
  const [counts, setCounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(branches.map((b) => [b.slug, doc && typeof doc.counts[b.slug] === "number" ? String(doc.counts[b.slug]) : ""])),
  )
  const [links, setLinks] = useState<Record<string, string>>(() => Object.fromEntries(branches.map((b) => [b.slug, (doc?.links?.[b.slug] ?? []).join("\n")])))
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(branches.map((b) => [b.slug, !!doc?.links?.[b.slug]?.length])))
  const [saving, setSaving] = useState(false)

  const badCount = branches.filter((b) => counts[b.slug].trim() !== "" && parseCount(counts[b.slug]) === null)
  const badLinks = branches.filter((b) => linesOf(links[b.slug]).some((u) => !isUrl(u)))
  const entered = branches.filter((b) => parseCount(counts[b.slug]) !== null)
  const total = entered.reduce((a, b) => a + (parseCount(counts[b.slug]) ?? 0), 0)
  const invalid = badCount.length + badLinks.length > 0

  const save = async () => {
    if (invalid) return
    setSaving(true)
    const c: Record<string, number> = {}
    const l: Record<string, string[]> = {}
    for (const b of branches) {
      const n = parseCount(counts[b.slug])
      if (n !== null) c[b.slug] = n
      const urls = [...new Set(linesOf(links[b.slug]))]
      if (urls.length) l[b.slug] = urls
    }
    const ok = await saveWebsiteNews({ id: month, month, counts: c, ...(Object.keys(l).length ? { links: l } : {}), updatedAt: new Date().toISOString() })
    setSaving(false)
    if (ok) onDone()
  }

  return (
    <div className="mt-5">
      <ul className="divide-y border-y">
        {branches.map((b) => {
          const wrongN = badCount.includes(b)
          const wrongL = badLinks.includes(b)
          return (
            <li key={b.slug} className="py-2.5">
              <div className="grid grid-cols-[minmax(0,1fr)_6.5rem_5.5rem] items-center gap-2">
                <label htmlFor={`nw-${b.slug}`} className="truncate text-[15px] font-medium">{b.name}</label>
                <input
                  id={`nw-${b.slug}`}
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="—"
                  value={counts[b.slug]}
                  onChange={(e) => setCounts((v) => ({ ...v, [b.slug]: e.target.value }))}
                  aria-invalid={wrongN}
                  className={cn("num h-10 w-full rounded-lg border bg-card px-3 text-center text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-ring/30", wrongN ? "border-bad" : "border-input focus-visible:border-ring")}
                />
                <button
                  type="button"
                  onClick={() => setOpen((o) => ({ ...o, [b.slug]: !o[b.slug] }))}
                  aria-expanded={open[b.slug]}
                  aria-controls={`nl-${b.slug}`}
                  className={cn("inline-flex h-10 w-full items-center justify-center gap-1 rounded-lg px-2 text-[13px] hover:bg-accent", linesOf(links[b.slug]).length ? "font-bold text-primary" : "text-muted-foreground")}
                >
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  {linesOf(links[b.slug]).length ? formatNumber(linesOf(links[b.slug]).length) : "روابط"}
                </button>
              </div>
              {open[b.slug] && (
                <div className="mt-2">
                  <label htmlFor={`nl-${b.slug}`} className="sr-only">روابط أخبار {b.name}</label>
                  <textarea
                    id={`nl-${b.slug}`}
                    dir="ltr"
                    rows={3}
                    placeholder="https://… (رابط في كل سطر)"
                    value={links[b.slug]}
                    onChange={(e) => setLinks((v) => ({ ...v, [b.slug]: e.target.value }))}
                    aria-invalid={wrongL}
                    className={cn("w-full rounded-lg border bg-card px-3 py-2 text-[14px] outline-none focus-visible:ring-2 focus-visible:ring-ring/30", wrongL ? "border-bad" : "border-input focus-visible:border-ring")}
                  />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <div className="mt-3 flex items-center justify-between rounded-xl bg-muted px-4 py-3 font-bold">
        <span>المجموع</span>
        <span className="num">{entered.length ? formatNumber(total) : "—"}</span>
      </div>
      <p className="mt-2 text-[13px] text-muted-foreground">
        {badCount.length ? (
          <span className="text-bad">اكتب رقمًا صحيحًا فقط في: {badCount.map((b) => b.name).join("، ")}.</span>
        ) : badLinks.length ? (
          <span className="text-bad">رابط غير صحيح عند: {badLinks.map((b) => b.name).join("، ")}. اكتب كل رابط كاملًا يبدأ بـ https://، في سطر مستقل.</span>
        ) : (
          `مُسجّل لـ ${formatNumber(entered.length)} من ${formatNumber(branches.length)} فرعًا.`
        )}
      </p>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={save} disabled={saving || invalid} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          حفظ أرقام الشهر
        </button>
        <button type="button" onClick={onDone} className="h-11 rounded-full border px-5 text-[15px] hover:bg-accent">إلغاء</button>
      </div>
    </div>
  )
}
