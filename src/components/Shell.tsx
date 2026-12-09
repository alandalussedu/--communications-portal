import { useState, type ReactNode } from "react"
import { type ReactNode as RN } from "react"
import { BarChart3, BusFront, CalendarDays, Ellipsis, FolderOpen, HandHeart, House, Loader2, Lock, LockOpen, Megaphone, PhoneCall, Route as RouteIcon, UserRound } from "lucide-react"
import { cn } from "@/lib/utils"
import { LOCKED_PAGES, useRouter, type Route } from "@/lib/router"
import { useStore } from "@/data/store"
import { formatDate, formatTime } from "@/lib/format"
import { LOGO_WHITE } from "@/assets/logo"
import { Chevrons, Dot, Octagram } from "./common"
import { LatticeCanvas, Pill, useSlidingPill } from "@/lib/motion"
import { EditorLogin } from "./EditorLogin"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { BUILD_ID } from "@/config"

// رابط دخول المشرف (اختياري). فارغ = لا تظهر الأيقونة. في نسخة GitHub لا يوجد تعديل حي.
const ADMIN_URL = ""

/** `short` is the label under the icon in the phone tab bar, where width is tight. */
const NAV: { page: Route["page"]; label: string; short: string; icon: typeof House; also?: Route["page"][]; locked?: boolean }[] = [
  { page: "overview", label: "الرئيسية", short: "الرئيسية", icon: House },
  { page: "library", label: "المكتبة", short: "المكتبة", icon: FolderOpen },
  { page: "calendar", label: "تقويم التواصل", short: "التقويم", icon: CalendarDays },
  { page: "social", label: "التواصل الاجتماعي", short: "التواصل", icon: Megaphone, also: ["whatsapp"] },
  { page: "csr", label: "المسؤولية المجتمعية", short: "المجتمع", icon: HandHeart },
  { page: "journey", label: "رحلة العميل", short: "الرحلة", icon: RouteIcon, locked: true },
  { page: "contacts", label: "دليل الأرقام", short: "الأرقام", icon: PhoneCall },
  { page: "transport", label: "النقل المدرسي", short: "النقل", icon: BusFront },
  { page: "indicators", label: "الأداء والتطوير", short: "الأداء", icon: BarChart3, also: LOCKED_PAGES, locked: true },
]

/** Phone tab bar, right to left: four tabs around home in the middle; every other section opens from «المزيد». */
const PHONE_BAR: Route["page"][] = ["social", "library", "overview", "contacts"]
const PHONE_MORE: Route["page"][] = ["calendar", "csr", "journey", "transport", "indicators"]

function PhoneTab({ icon: Icon, label, title, active, locked, onClick, tall, home }: { icon: typeof House; label: string; title?: string; active: boolean; locked?: boolean; onClick: () => void; tall?: boolean; home?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-label={title}
      className={cn("relative z-10 flex w-full flex-col items-center justify-center gap-0.5 text-[11px] transition-colors", tall ? "h-20 rounded-2xl text-[13px]" : "h-14", active ? "font-bold text-primary" : "text-muted-foreground", tall && active && "bg-primary/10")}
    >
      <span className="inline-flex h-9 w-14 items-center justify-center">
        {home ? (
          // home: the same slot as the other tabs, set apart only by the navy circle and gold icon
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-band text-gold ring-2 ring-gold">
            <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
          </span>
        ) : (
          <Icon className="h-[26px] w-[26px]" aria-hidden="true" />
        )}
      </span>
      <span className="inline-flex items-center gap-1 leading-tight">
        {label}
        {locked && <Lock className="h-3 w-3 opacity-70" aria-hidden="true" />}
      </span>
    </button>
  )
}

export function SyncStatus({ onBand = false }: { onBand?: boolean }) {
  const { connection, allLoaded, lastSync, snapshotAt } = useStore()
  let tone: "ok" | "bad" | "neutral" = "neutral"
  let text = ""
  let spin = false
  if (connection.kind === "connecting" || (connection.kind === "ready" && !allLoaded)) {
    spin = true
    text = "جارٍ تحميل البيانات"
  } else if (connection.kind === "ready" && snapshotAt) {
    tone = "ok"
    text = `آخر تحديث ${formatDate(snapshotAt)} · ${formatTime(new Date(snapshotAt))}`
  } else if (connection.kind === "ready") {
    tone = "ok"
    text = lastSync ? `متصل · آخر قراءة ${formatTime(lastSync)}` : "متصل"
  } else if (connection.kind === "unavailable") {
    text = "قاعدة البيانات غير متاحة"
  } else {
    tone = "bad"
    text = "فشل الاتصال"
  }
  const pill = (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[14px]",
        onBand ? "bg-white/10 text-white ring-1 ring-white/15" : "bg-muted text-foreground",
      )}
      role="status"
      aria-live="polite"
    >
      {spin ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <span className={cn("inline-flex rounded-full", tone === "ok" && "status-pulse")}><Dot tone={tone} /></span>}
      <span className="num">{text}</span>
    </span>
  )
  if (!snapshotAt || !ADMIN_URL) return pill
  return (
    <span className="inline-flex items-center gap-2">
      {pill}
      <a
        href={ADMIN_URL}
        target="_blank"
        rel="noopener noreferrer"
        title="دخول المشرف"
        aria-label="دخول المشرف"
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors",
          onBand ? "bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/20" : "bg-muted text-foreground hover:bg-muted/70",
        )}
      >
        <UserRound className="h-4 w-4" aria-hidden="true" />
      </a>
    </span>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const { route, go } = useRouter()
  const { vault } = useStore()
  const open = vault.status === "unlocked"
  const isActive = (n: (typeof NAV)[number]) => route.page === n.page || !!n.also?.includes(route.page)
  const activeKey = NAV.find(isActive)?.page
  const moreActive = PHONE_MORE.includes(activeKey as Route["page"])
  const [more, setMore] = useState(false)
  const dock = useSlidingPill<HTMLUListElement>(activeKey)
  const bar = useSlidingPill<HTMLUListElement>(activeKey)
  const badge: Partial<Record<Route["page"], RN>> = {}
  return (
    <div className="min-h-full">
      {/* «ضوء المشربية»: decorative lattice in the side margins only (wide screens) */}
      <div className="lattice-frame" aria-hidden="true" />
      <header className="relative overflow-hidden bg-band text-band-foreground" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
        <LatticeCanvas />
        <Octagram className="pointer-events-none absolute -end-20 -top-28 h-80 w-80 text-white/[0.08]" strokeWidth={0.8} />
        <div className="gutter relative mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 py-3">
          <button type="button" onClick={() => go({ page: "overview" })} className="flex items-center gap-4 text-start">
            <img src={LOGO_WHITE} alt="شركة الأندلس التعليمية" className="h-10 w-auto sm:h-11" />
            <span className="hidden h-9 w-px bg-white/25 sm:block" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block font-display text-[20px] font-bold leading-tight sm:text-[22px]">بوابة التواصل المؤسسي</span>
              <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-band-soft">
                <Chevrons className="h-2.5 w-3 text-gold" />
                إدارة التواصل المؤسسي · 2026/2027
              </span>
            </span>
          </button>
          <span className="inline-flex items-center gap-2">
            <SyncStatus onBand />
            <EditorLogin onBand />
          </span>
        </div>
      </header>

      {/* tablets and up: the row of tabs under the header */}
      <nav className="nav-glint sticky top-0 z-30 hidden border-b bg-background/80 backdrop-blur-md md:block" style={{ top: "env(safe-area-inset-top, 0px)" }} aria-label="أقسام المنصة">
        <div className="gutter mx-auto max-w-[1200px]">
          <ul ref={dock.ref} className="relative flex gap-1 overflow-x-auto py-2 [scrollbar-width:none]">
            <Pill box={dock.box} ready={dock.ready} className="rounded-full bg-primary shadow-[0_6px_16px_-8px_hsl(var(--primary)/0.7)]" />
            {NAV.map((n) => {
              const active = route.page === n.page || n.also?.includes(route.page)
              const Icon = n.icon
              return (
                <li key={n.page} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => go({ page: n.page } as Route)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative z-10 inline-flex h-10 items-center gap-1.5 rounded-full px-2 text-[14px] transition-colors duration-300",
                      active ? "font-bold text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    {n.label}
                    {n.locked && (open ? <LockOpen className="h-3.5 w-3.5 opacity-70" aria-label="مفتوح" /> : <Lock className="h-3.5 w-3.5 opacity-70" aria-label="يتطلب كلمة مرور" />)}
                    {badge[n.page]}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </nav>

      {/* phones: five tabs at the bottom as in a native app; home in the middle, the rest under «المزيد» */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        aria-label="أقسام المنصة"
      >
        <ul ref={bar.ref} className="relative mx-auto grid max-w-[560px] grid-cols-5">
          <Pill box={activeKey !== "overview" && bar.box ? { ...bar.box, x: bar.box.x + (bar.box.w - 56) / 2, y: 3, w: 56, h: 36 } : null} ready={bar.ready} className="rounded-full bg-primary/10" />
          {PHONE_BAR.map((page) => {
            const n = NAV.find((x) => x.page === page)!
            const active = isActive(n)
            const Icon = n.icon
            return <li key={page}><PhoneTab icon={Icon} label={n.short} title={n.label} active={active} locked={n.locked && !open} onClick={() => go({ page: n.page } as Route)} home={page === "overview"} /></li>
          })}
          <li>
            <PhoneTab icon={Ellipsis} label="المزيد" active={moreActive} onClick={() => setMore(true)} />
          </li>
        </ul>
      </nav>
      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="rounded-t-3xl px-4 pt-5 md:hidden" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)" }}>
          <SheetHeader className="text-start">
            <SheetTitle>المزيد</SheetTitle>
            <SheetDescription className="sr-only">بقية أقسام المنصة</SheetDescription>
          </SheetHeader>
          <ul className="mt-4 grid grid-cols-3 gap-y-2">
            {PHONE_MORE.map((page) => {
              const n = NAV.find((x) => x.page === page)!
              return <li key={page}><PhoneTab icon={n.icon} label={n.label} active={isActive(n)} locked={n.locked && !open} onClick={() => (setMore(false), go({ page: n.page } as Route))} tall /></li>
            })}
          </ul>
          <p className="mt-4 text-center text-[12px] text-muted-foreground" dir="ltr">
            <span dir="rtl">نسخة الواجهة</span> {BUILD_ID}
          </p>
        </SheetContent>
      </Sheet>

      <main className="gutter relative mx-auto max-w-[1200px] pb-16">
        <div key={route.page} className="page-enter">{children}</div>
      </main>

      <footer className="gutter relative mx-auto max-w-[1200px] pb-28 md:pb-10">
        <div className="flex items-center gap-3 text-primary">
          <span className="h-px flex-1 bg-primary/40" aria-hidden="true" />
          <Octagram className="h-7 w-7 text-sky" strokeWidth={4} />
          <Chevrons className="h-4 w-5 text-gold" />
        </div>
        <p className="mt-3 text-[14px] text-muted-foreground">
          إدارة التواصل المؤسسي · شركة الأندلس التعليمية. بيانات المؤشرات منقولة من ملفات Google Sheets المعتمدة ولا يطّلع عليها إلا المسجّلون، والمنصة لا تعدّل تلك الملفات.
        </p>
      </footer>
    </div>
  )
}
