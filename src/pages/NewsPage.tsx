import { useMemo, useState } from "react"
import { ExternalLink, Link2, Loader2, PencilLine } from "lucide-react"
import { useStore } from "@/data/store"
import type { Branch, WebsiteNews } from "@/data/types"
import { branchNews, type BranchNews, isSplit, NEWS_SECTIONS, newsKey, newsKeys } from "@/data/news"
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
 * Most branches are entered in two sections, أهلي and عالمي (src/data/news.ts).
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
        description="عدد الأخبار التي نشرها كل فرع على الموقع خلال الشهر، للأهلي والعالمي."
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
              اكتب عدد الأخبار التي نشرها كل فرع على الموقع هذا الشهر، للأهلي والعالمي في الفروع ذات القسمين. اكتب 0 لمن لم ينشر، واترك الخانة فارغة إن لم تعرف بعد. الروابط اختيارية.
            </SheetDescription>
          </SheetHeader>
          {editing && <NewsForm key={month} month={month} doc={doc} branches={branches} onDone={() => setEditing(false)} />}
        </SheetContent>
      </Sheet>
    </>
  )
}

/* ------------------------------------------------------------ the month */
const ROW = "grid grid-cols-[minmax(0,1fr)_4rem_4rem_4rem] items-start gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem]"
/** the total to compare with another month: none while a section is missing */
const whole = (n: BranchNews) => (n.partial ? null : n.total)

function Count({ n, small }: { n: number | null; small?: boolean }) {
  if (n === null) return <span className="text-center text-[13px] text-muted-foreground">لم يُسجَّل</span>
  return <span className={cn("num text-center font-extrabold leading-none", small ? "text-[16px]" : "text-[20px]", n === 0 && "text-bad")}>{formatNumber(n)}</span>
}

function MonthView({ doc, prev, prevMonth, branches }: { doc: WebsiteNews; prev: WebsiteNews | null; prevMonth: string; branches: Branch[] }) {
  const list = branches.map((b) => ({ b, cur: branchNews(doc, b.slug), before: branchNews(prev, b.slug) }))
  const sum = (xs: (number | null)[]) => xs.reduce<number>((a, n) => a + (n ?? 0), 0)
  const total = sum(list.map((x) => x.cur.total))
  const bySection = NEWS_SECTIONS.map((s) => ({ ...s, n: sum(list.map((x) => x.cur.sections[s.id])) }))
  const other = total - sum(bySection.map((s) => s.n))
  const published = list.filter((x) => (x.cur.total ?? 0) > 0)
  // a split branch with nothing in either section is one line; with one empty section, that section is named
  const none = list.flatMap(({ b, cur }) => {
    if (cur.total === 0 && !cur.partial) return [b.name]
    return isSplit(b.slug) ? NEWS_SECTIONS.filter((s) => cur.sections[s.id] === 0).map((s) => `${b.name} ${s.label}`) : []
  })
  const missing = list.filter((x) => x.cur.total === null)
  const partial = list.filter((x) => x.cur.partial)
  // the change counts only branches fully recorded in both months, so one not entered yet does not read as a drop
  const both = list.filter((x) => whole(x.cur) !== null && whole(x.before) !== null)
  const prevTotal = both.length ? sum(both.map((x) => x.before.total)) : null
  const curBoth = sum(both.map((x) => x.cur.total))

  const rows = [...list].sort((x, y) => (y.cur.total ?? -1) - (x.cur.total ?? -1) || x.b.order - y.b.order)

  const split = [...bySection.map((s) => `${s.label} ${formatNumber(s.n)}`), ...(other ? [`بلا تصنيف ${formatNumber(other)}`] : [])].join("، ")
  let totalSub = `لا أرقام لـ${monthLabel(prevMonth)} للمقارنة`
  if (prevTotal !== null) {
    const d = curBoth - prevTotal
    const scope = both.length < branches.length ? ` (${formatNumber(both.length)} فرعًا مسجّلة في الشهرين)` : ""
    totalSub = (d === 0 ? `مثل ${monthLabel(prevMonth)}` : `${d > 0 ? "أكثر" : "أقل"} بـ${formatNumber(Math.abs(d))} من ${monthLabel(prevMonth)}`) + scope
  }

  return (
    <>
      <ul className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="مجموع الأخبار" value={formatNumber(total)} sub={split} sub2={totalSub} accent />
        <Stat
          label="فروع نشرت"
          value={formatNumber(published.length)}
          unit={`من ${formatNumber(branches.length)}`}
          sub={[missing.length ? `لم يُسجَّل بعد: ${formatNumber(missing.length)}` : "", partial.length ? `قسم واحد فقط: ${formatNumber(partial.length)}` : ""].filter(Boolean).join("، ") || "كل الفروع مسجّلة"}
        />
        <Stat label="فروع وأقسام بلا خبر" value={formatNumber(none.length)} sub={none.length ? few(none) : "لا يوجد"} warn={none.length > 0} />
      </ul>

      <Panel>
        <PanelHeader title="الفروع" hint={`من الأكثر نشرًا، والفرق عن ${monthLabel(prevMonth)}.`} />
        <div className={cn(ROW, "border-b px-5 py-2.5 text-[13px] font-bold text-muted-foreground")}>
          <span>الفرع</span>
          <span className="text-center">هذا الشهر</span>
          <span className="text-center">السابق</span>
          <span className="text-center">الفرق</span>
        </div>
        <ul className="divide-y">
          {rows.map(({ b, cur, before }) => (
            <li key={b.slug} className="px-5 py-3">
              <div className={ROW}>
                <div className="min-w-0">
                  <p className="text-[15.5px] font-medium leading-snug">{b.name}</p>
                  {cur.partial && <p className="text-[13px] text-muted-foreground">المجموع غير مكتمل</p>}
                  {cur.undivided && <p className="text-[13px] text-muted-foreground">لم يُوزَّع على الأهلي والعالمي بعد</p>}
                  <Links links={doc.links?.[b.slug]} />
                </div>
                <Count n={cur.total} />
                <span className="num text-center text-[15px] text-muted-foreground">{before.total === null ? "—" : formatNumber(before.total)}</span>
                <span className="text-center"><Diff cur={whole(cur)} before={whole(before)} /></span>
              </div>
              {isSplit(b.slug) && cur.total !== null && !cur.undivided && (
                <ul className="mt-2 space-y-1.5">
                  {NEWS_SECTIONS.map((s) => {
                    const was = before.sections[s.id]
                    return (
                      <li key={s.id} className={ROW}>
                        <div className="min-w-0 border-s-2 ps-3">
                          <p className="text-[14px] text-muted-foreground">{s.label}</p>
                          <Links links={doc.links?.[newsKey(b.slug, s.id)]} />
                        </div>
                        <Count n={cur.sections[s.id]} small />
                        <span className="num text-center text-[14px] text-muted-foreground">{was === null ? "—" : formatNumber(was)}</span>
                        <span className="text-center"><Diff cur={cur.sections[s.id]} before={was} /></span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </li>
          ))}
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

function Links({ links }: { links?: string[] }) {
  if (!links?.length) return null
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

function Stat({ label, value, unit, sub, sub2, accent, warn }: { label: string; value: string; unit?: string; sub: string; sub2?: string; accent?: boolean; warn?: boolean }) {
  return (
    <li className="rise min-w-0 rounded-2xl border bg-card px-5 py-4">
      <p className="text-[14px] leading-snug text-muted-foreground">{label}</p>
      <p className={cn("num mt-1.5 text-[32px] font-extrabold leading-none", accent && "text-primary", warn && "text-bad")}>
        {value}
        {unit && <span className="ms-1 text-[16px] font-bold text-muted-foreground">{unit}</span>}
      </p>
      <p className="mt-2 text-[13px] leading-snug text-muted-foreground">{sub}</p>
      {sub2 && <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{sub2}</p>}
    </li>
  )
}

/* ------------------------------------------------------------ entry */
function NewsForm({ month, doc, branches, onDone }: { month: string; doc: WebsiteNews | null; branches: Branch[]; onDone: () => void }) {
  const { saveWebsiteNews } = useStore()
  // one entry per number typed: a branch, or a section of it
  const fields = branches.flatMap((b) => newsKeys(b.slug).map((key, i) => ({ key, slug: b.slug, name: isSplit(b.slug) ? `${b.name} ${NEWS_SECTIONS[i].label}` : b.name })))
  const [counts, setCounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      branches.flatMap((b) => {
        const n = branchNews(doc, b.slug)
        const values = isSplit(b.slug) ? NEWS_SECTIONS.map((s) => n.sections[s.id]) : [n.total]
        return newsKeys(b.slug).map((k, i) => [k, values[i] === null ? "" : String(values[i])])
      }),
    ),
  )
  const [links, setLinks] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, (doc?.links?.[f.key] ?? []).join("\n")])))
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(fields.map((f) => [f.key, !!doc?.links?.[f.key]?.length])))
  const [saving, setSaving] = useState(false)

  const num = (k: string) => parseCount(counts[k])
  const badCount = fields.filter((f) => counts[f.key].trim() !== "" && num(f.key) === null)
  const badLinks = fields.filter((f) => linesOf(links[f.key]).some((u) => !isUrl(u)))
  // a total from before the split is kept until both sections are typed
  const undivided = (slug: string) => {
    const n = branchNews(doc, slug)
    return n.undivided && newsKeys(slug).every((k) => counts[k].trim() === "") ? n.total : null
  }
  const half = branches.filter((b) => branchNews(doc, b.slug).undivided && newsKeys(b.slug).filter((k) => num(k) !== null).length === 1)
  const totalOf = (slug: string) => {
    const ns = newsKeys(slug).map(num).filter((n) => n !== null)
    return ns.length ? ns.reduce((a, n) => a + n, 0) : undivided(slug)
  }
  const entered = branches.filter((b) => totalOf(b.slug) !== null)
  const total = entered.reduce((a, b) => a + (totalOf(b.slug) ?? 0), 0)
  const invalid = badCount.length + badLinks.length + half.length > 0

  const save = async () => {
    if (invalid) return
    setSaving(true)
    const c: Record<string, number> = {}
    const l: Record<string, string[]> = {}
    for (const f of fields) {
      const n = num(f.key)
      if (n !== null) c[f.key] = n
      const urls = [...new Set(linesOf(links[f.key]))]
      if (urls.length) l[f.key] = urls
    }
    for (const b of branches) {
      if (!isSplit(b.slug)) continue
      const n = undivided(b.slug)
      if (n !== null) c[b.slug] = n
      // links from before the split stay on the branch
      if (doc?.links?.[b.slug]?.length) l[b.slug] = doc.links[b.slug]
    }
    const ok = await saveWebsiteNews({ id: month, month, counts: c, ...(Object.keys(l).length ? { links: l } : {}), updatedAt: new Date().toISOString() })
    setSaving(false)
    if (ok) onDone()
  }

  const field = (key: string, label: string, name: string, sub = false) => {
    const wrongN = badCount.some((f) => f.key === key)
    const wrongL = badLinks.some((f) => f.key === key)
    const n = linesOf(links[key]).length
    return (
      <div key={key}>
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem_5.5rem] items-center gap-2">
          <label htmlFor={`nw-${key}`} className={cn("truncate", sub ? "border-s-2 ps-3 text-[14px] text-muted-foreground" : "text-[15px] font-medium")}>
            {sub && <span className="sr-only">{name.slice(0, -label.length)}</span>}
            {label}
          </label>
          <input
            id={`nw-${key}`}
            inputMode="numeric"
            dir="ltr"
            placeholder="—"
            value={counts[key]}
            onChange={(e) => setCounts((v) => ({ ...v, [key]: e.target.value }))}
            aria-invalid={wrongN}
            className={cn("num h-10 w-full rounded-lg border bg-card px-3 text-center text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-ring/30", wrongN ? "border-bad" : "border-input focus-visible:border-ring")}
          />
          <button
            type="button"
            onClick={() => setOpen((o) => ({ ...o, [key]: !o[key] }))}
            aria-expanded={open[key]}
            aria-controls={`nl-${key}`}
            className={cn("inline-flex h-10 w-full items-center justify-center gap-1 rounded-lg px-2 text-[13px] hover:bg-accent", n ? "font-bold text-primary" : "text-muted-foreground")}
          >
            <Link2 className="h-4 w-4" aria-hidden="true" />
            {n ? formatNumber(n) : "روابط"}
          </button>
        </div>
        {open[key] && (
          <div className="mt-2">
            <label htmlFor={`nl-${key}`} className="sr-only">روابط أخبار {name}</label>
            <textarea
              id={`nl-${key}`}
              dir="ltr"
              rows={3}
              placeholder="https://… (رابط في كل سطر)"
              value={links[key]}
              onChange={(e) => setLinks((v) => ({ ...v, [key]: e.target.value }))}
              aria-invalid={wrongL}
              className={cn("w-full rounded-lg border bg-card px-3 py-2 text-[14px] outline-none focus-visible:ring-2 focus-visible:ring-ring/30", wrongL ? "border-bad" : "border-input focus-visible:border-ring")}
            />
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="mt-5">
      <ul className="divide-y border-y">
        {branches.map((b) => {
          if (!isSplit(b.slug)) return <li key={b.slug} className="py-2.5">{field(b.slug, b.name, b.name)}</li>
          const sum = totalOf(b.slug)
          const old = branchNews(doc, b.slug)
          return (
            <li key={b.slug} className="space-y-2 py-2.5">
              <div className="grid grid-cols-[minmax(0,1fr)_6.5rem_5.5rem] items-center gap-2">
                <span className="truncate text-[15px] font-medium">{b.name}</span>
                <span className="text-center text-[14px] text-muted-foreground">المجموع <span className="num font-bold text-foreground">{sum === null ? "—" : formatNumber(sum)}</span></span>
              </div>
              {old.undivided && <p className="text-[13px] text-muted-foreground">سُجّل {formatNumber(old.total ?? 0)} قبل التقسيم. اكتب عدد الأهلي وعدد العالمي معًا لتوزيعه.</p>}
              {NEWS_SECTIONS.map((s) => field(newsKey(b.slug, s.id), s.label, `${b.name} ${s.label}`, true))}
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
        ) : half.length ? (
          <span className="text-bad">اكتب عدد الأهلي وعدد العالمي معًا في: {half.map((b) => b.name).join("، ")}.</span>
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
