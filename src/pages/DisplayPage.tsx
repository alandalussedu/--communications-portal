import { useCallback, useEffect, useRef, useState } from "react"
import { Copy, Expand, Lock, Moon, Sun, X } from "lucide-react"
import { toast } from "sonner"
import { useStore } from "@/data/store"
import { supabase } from "@/lib/backend"
import { isNative } from "@/lib/native"
import { SITE_URL } from "@/config"
import { PageHeader, Panel } from "@/components/common"
import { cn } from "@/lib/utils"

/**
 * «شاشة العرض»: the manager's big-screen views, for the platform owner and the editors
 * (the students view inside stays the owner's: the database gives studentCounts to the owner only).
 * The views themselves live in public/screen/ (one page for this tab and for the
 * TV in the manager's room). Here it runs in a frame with ?embed=1 and borrows
 * this page's own Supabase session through window.__andalusScreen; it never
 * refreshes the session itself, so it cannot sign the owner out. Day or night: the same stored choice as the
 * screen page (same origin, so the same localStorage key), sent to the frame and back by postMessage.
 * The frame names index.html: inside the app the file server answers any path without an extension
 * with the platform's own index.html, so «./screen/» showed the platform in its own frame.
 * Full screen: the browser's own where it has one for a frame; on the iPhone (Safari and the app have none)
 * the frame itself covers the page, turned to landscape while the phone is held upright.
 */
const SCREEN_PAGE = "./screen/index.html"
const STRIP = 52

const VIEWS = [
  { n: 1, title: "الطلاب والانسحاب", hint: "الإشغال والانسحاب والمستهدف" },
  { n: 2, title: "رضا العملاء", hint: "وجودة التواصل لكل فرع" },
  { n: 3, title: "المسؤولية المجتمعية", hint: "نظرة عامة وخطط الفروع" },
  { n: 4, title: "التواصل الاجتماعي", hint: "حسب المدارس والشركة" },
  { n: 5, title: "قنوات الواتساب", hint: "المشتركون ونسبتهم إلى الطلاب" },
  { n: 6, title: "السنترال · الفروع", hint: "استجابة كل تحويلات الفروع" },
  { n: 7, title: "السنترال · المسؤولون", hint: "كل مسؤول تواصل على تحويلته" },
  { n: 8, title: "الخطط العلاجية", hint: "تنفيذ خطط الفروع وأسبابها" },
  { n: 9, title: "المنافسون", hint: "الرسوم والقرب والقوة والضعف" },
  // the owner only, like the students view (the database gives rivalCompanies to nobody else)
  { n: 10, title: "الشركات المنافسة", hint: "نمو الأندلس وترتيبها" },
]
const COUNT = VIEWS.length
const VIEW_KEY = "andalus-display-view"
const THEME_KEY = "andalus-screen-theme" // the screen page reads the same key
type Theme = "light" | "dark"
type Bridge = { __andalusScreen?: { token(): Promise<string | null> } }

function storedView(): number {
  try {
    const v = Number(localStorage.getItem(VIEW_KEY))
    return v >= 1 && v <= COUNT ? v : 1
  } catch {
    return 1
  }
}

function storedTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark"
  } catch {
    return "dark"
  }
}

export function DisplayPage() {
  const { vault, canEdit } = useStore()
  const frame = useRef<HTMLIFrameElement>(null)
  const [view, setView] = useState(storedView)
  const [theme, setTheme] = useState<Theme>(storedTheme)
  const [src] = useState(() => `${SCREEN_PAGE}?embed=1&view=${storedView()}&theme=${storedTheme()}`)
  // the frame covering the page (phones), and the window size it is laid out for
  const [cover, setCover] = useState(false)
  const [box, setBox] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))

  useEffect(() => {
    const w = window as unknown as Bridge
    w.__andalusScreen = {
      token: async () => {
        const sb = supabase()
        if (!sb) return null
        const { data } = await sb.auth.getSession()
        return data.session?.access_token ?? null
      },
    }
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return
      if (e.data?.type === "andalus-screen-view" && typeof e.data.view === "number") setView(e.data.view)
      else if (e.data?.type === "andalus-screen-theme" && (e.data.theme === "light" || e.data.theme === "dark")) setTheme(e.data.theme)
    }
    window.addEventListener("message", onMessage)
    return () => {
      delete w.__andalusScreen
      window.removeEventListener("message", onMessage)
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, String(view))
    } catch {
      /* the choice is only remembered when storage is allowed */
    }
  }, [view])

  const pick = useCallback((n: number) => {
    const v = ((n - 1 + COUNT) % COUNT) + 1
    setView(v)
    frame.current?.contentWindow?.postMessage({ type: "andalus-screen", view: v }, window.location.origin)
  }, [])
  const toggleTheme = useCallback(() => {
    const next: Theme = theme === "light" ? "dark" : "light"
    setTheme(next)
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      /* the choice is only remembered when storage is allowed */
    }
    frame.current?.contentWindow?.postMessage({ type: "andalus-screen", theme: next }, window.location.origin)
  }, [theme])
  const full = useCallback(() => {
    const el = frame.current as (HTMLIFrameElement & { webkitRequestFullscreen?: () => void }) | null
    if (!el) return
    const d = document as Document & { webkitFullscreenEnabled?: boolean }
    if (!isNative() && d.fullscreenEnabled && el.requestFullscreen) void el.requestFullscreen().then(() => el.focus()).catch(() => setCover(true))
    else if (!isNative() && d.webkitFullscreenEnabled && el.webkitRequestFullscreen) el.webkitRequestFullscreen()
    else setCover(true)
  }, [])

  // covering the page: follow the window (turning the phone), keep the page still, Escape / Android back closes
  useEffect(() => {
    if (!cover) return
    const size = () => setBox({ w: window.innerWidth, h: window.innerHeight })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCover(false)
    }
    size()
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = "hidden"
    window.addEventListener("resize", size)
    document.addEventListener("keydown", onKey)
    return () => {
      document.documentElement.style.overflow = overflow
      window.removeEventListener("resize", size)
      document.removeEventListener("keydown", onKey)
    }
  }, [cover])

  // the same keys as on the TV while the page (not the frame) has focus
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (new RegExp(`^[1-${COUNT}]$`).test(e.key)) pick(Number(e.key))
      else if (e.key === "ArrowLeft") pick(view + 1)
      else if (e.key === "ArrowRight") pick(view - 1)
      else if (e.key === "f" || e.key === "F") full()
      else if (e.key === "0") toggleTheme()
      else return
      e.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [view, pick, full, toggleTheme])

  if (!vault.isOwner && !canEdit)
    return (
      <Panel className="mx-auto mt-8 max-w-lg p-8 text-center">
        <Lock className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-3 text-[22px] font-bold">شاشة العرض لفريق الإدارة ومدير المنصة</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">هذه الصفحة متاحة لحسابات المحررين ومدير المنصة.</p>
      </Panel>
    )

  // the TV opens the site, never the app's internal address
  const tvLink = isNative() ? `${SITE_URL}screen/` : new URL("./screen/", window.location.href.split("#")[0]).href
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(tvLink)
      toast.success("نُسخ رابط التلفزيون", { description: "افتحه في متصفح التلفزيون وادخل بحساب «شاشة عرض»." })
    } catch {
      toast.message("رابط التلفزيون", { description: tvLink })
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-primary px-2.5 py-0.5 text-[12px] font-bold text-primary-foreground">
              <Lock className="h-3 w-3" aria-hidden="true" />
              فريق الإدارة
            </span>
            الأداء والتطوير
          </span>
        }
        title="شاشة العرض"
        description="عشرة عروض مختصرة للشاشة الكبيرة، بالوضع الليلي أو النهاري. اختر العرض بنفسك، ولا ينتقل وحده."
        actions={
          <>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "light" ? "الشاشة الآن بالوضع النهاري" : "الشاشة الآن بالوضع الليلي"}
              className="inline-flex h-11 items-center gap-2 rounded-full border bg-card px-4 text-[15px] font-bold text-primary hover:bg-accent"
            >
              {theme === "light" ? <Moon className="h-4 w-4" aria-hidden="true" /> : <Sun className="h-4 w-4" aria-hidden="true" />}
              {theme === "light" ? "الوضع الليلي" : "الوضع النهاري"}
            </button>
            <button type="button" onClick={copyLink} title={tvLink} className="inline-flex h-11 items-center gap-2 rounded-full border bg-card px-4 text-[15px] font-bold text-primary hover:bg-accent">
              <Copy className="h-4 w-4" aria-hidden="true" />
              رابط التلفزيون
            </button>
            <button type="button" onClick={full} className="hidden h-11 items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-primary-foreground hover:bg-primary/90 md:inline-flex">
              <Expand className="h-4 w-4" aria-hidden="true" />
              ملء الشاشة
            </button>
          </>
        }
      />
      <div className="flex flex-col">
      <div role="radiogroup" aria-label="العرض" className="order-3 mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:order-1 md:mb-4 md:mt-0 md:gap-3 lg:grid-cols-5">
        {VIEWS.map((v) => {
          const on = v.n === view
          return (
            <button
              key={v.n}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(v.n)}
              className={cn(
                "flex min-w-0 items-center gap-3 rounded-2xl border bg-card px-4 py-3.5 text-start lg:gap-2.5 lg:px-3 transition-colors hover:bg-accent",
                on && "border-gold bg-gold-soft ring-2 ring-gold/35 hover:bg-gold-soft",
              )}
            >
              <span className={cn("grid h-9 w-9 shrink-0 lg:h-8 lg:w-8 place-items-center rounded-[10px] text-[16px] font-bold", on ? "bg-gold text-[#12122a]" : "bg-muted")}>{v.n}</span>
              <span className="min-w-0">
                <span className="block truncate text-[16px] font-bold">{v.title}</span>
                <span className="block truncate text-[12.5px] leading-snug text-muted-foreground lg:whitespace-normal">{v.hint}</span>
              </span>
            </button>
          )
        })}
      </div>
      {/* one frame for both: moving it to another parent would reload the views */}
      <div
        className={cn(
          "order-1 md:order-2",
          theme === "light" ? "bg-[#e4e4ee]" : "bg-[#05050f]",
          cover ? "fixed left-0 top-0 z-[80]" : "relative overflow-hidden rounded-2xl border shadow-[0_20px_40px_-20px_rgb(20_20_80/0.45)]",
        )}
        style={
          !cover
            ? { aspectRatio: "16 / 9" }
            : box.h > box.w
              ? { width: box.h, height: box.w, transformOrigin: "top left", transform: `translateX(${box.w}px) rotate(90deg)` }
              : { width: box.w, height: box.h }
        }
        {...(cover ? { role: "dialog", "aria-modal": true, "aria-label": "شاشة العرض", "data-state": "open" } : {})}
      >
        <iframe
          ref={frame}
          src={src}
          title="شاشة العرض"
          className={cn("block h-full border-0", cover ? "absolute right-0 top-0" : "w-full")}
          // covering: a strip on the left keeps the close button off the board (and off the notch in landscape)
          style={cover ? { width: `calc(100% - ${STRIP}px${box.h > box.w ? "" : " - env(safe-area-inset-left, 0px)"})` } : undefined}
          allow="fullscreen; screen-wake-lock"
          allowFullScreen
        />
        {cover && (
          <button
            type="button"
            onClick={() => setCover(false)}
            aria-label="إغلاق ملء الشاشة"
            className="absolute top-2 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20"
            style={{ left: box.h > box.w ? 4 : "calc(4px + env(safe-area-inset-left, 0px))" }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
      {/* phones: the frame is small here, so the way to read it comes first */}
      <button type="button" onClick={full} className="order-2 mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-primary-foreground hover:bg-primary/90 md:hidden">
        <Expand className="h-4 w-4" aria-hidden="true" />
        عرض بملء الشاشة
      </button>
      <p className="order-3 mt-3 hidden flex-wrap justify-between gap-2 text-[13.5px] text-muted-foreground md:flex">
        <span>
          بلوحة المفاتيح: <kbd className="rounded border bg-card px-1.5 font-bold">1</kbd>–<kbd className="rounded border bg-card px-1.5 font-bold">9</kbd> أو الأسهم · <kbd className="rounded border bg-card px-1.5 font-bold">F</kbd> ملء الشاشة · <kbd className="rounded border bg-card px-1.5 font-bold">0</kbd> الوضع النهاري أو الليلي
        </span>
        <span>على التلفزيون: افتح الرابط وادخل بحساب «شاشة عرض» من صفحة الأعضاء، والتحكم بأرقام الريموت أو أسهمه.</span>
      </p>
      </div>
    </>
  )
}
