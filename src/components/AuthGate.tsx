import type { ReactNode } from "react"
import { Loader2, LogOut, MonitorPlay, RotateCw } from "lucide-react"
import { backendConfigured, signOut, useSession } from "@/lib/backend"
import { standalonePage } from "@/lib/runtime"
import { useStore } from "@/data/store"
import { LOGO_WHITE } from "@/assets/logo"
import { LatticeCanvas } from "@/lib/motion"
import { Chevrons, Octagram } from "./common"
import { ChangePasswordForm, LoginForm } from "./EditorLogin"

/**
 * The whole platform is for members only (decision of the platform manager, 8 Dec 2026):
 * on the site and in the app nothing opens before signing in. The database enforces the
 * same rule (docs_read is for members only), this screen only keeps the empty shell out
 * of sight. Inside Claude the platform runs on Claude's own database as before.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const session = useSession()
  const { member, connection, reconnect } = useStore()
  if (!backendConfigured || !standalonePage()) return <>{children}</>
  if (session === undefined) return <Splash />
  if (session === null)
    return (
      <AuthLayout title="تسجيل الدخول" lead="ادخل برقم جوالك وكلمة المرور.">
        <LoginForm />
      </AuthLayout>
    )
  // the member check must belong to this account (right after signing in it still describes the visitor)
  const resolved = member.checked && member.uid === session.user.id
  if (!resolved) {
    if (connection.kind !== "unavailable") return <Splash />
    return (
      <AuthLayout title="تعذّر الاتصال بالمنصة" lead="لم تصل الصفحة إلى قاعدة بيانات المنصة. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.">
        <Retry onClick={reconnect} />
        <SignOut />
      </AuthLayout>
    )
  }
  if (member.failed)
    return (
      <AuthLayout title="تعذّر التحقق من حسابك" lead="لم تصل الصفحة إلى قاعدة بيانات المنصة. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.">
        <Retry onClick={member.recheck} />
        <SignOut />
      </AuthLayout>
    )
  if (!member.role)
    return (
      <AuthLayout title="الحساب غير مفعّل" lead="هذا الحساب غير مفعّل في المنصة أو أُوقف. تواصل مع إدارة التواصل المؤسسي.">
        <SignOut primary />
      </AuthLayout>
    )
  if (member.mustChange)
    return (
      <AuthLayout title="اختر كلمة مرور خاصة بك" lead="دخلت بكلمة مرور مؤقتة. اختر كلمة مرور جديدة لا يعرفها غيرك قبل المتابعة.">
        <ChangePasswordForm first />
        <SignOut />
      </AuthLayout>
    )
  // a «شاشة عرض» account only drives the wall screen (public/screen/); the database gives it nothing else here
  if (member.role === "screen")
    return (
      <AuthLayout title="هذا الحساب لشاشة العرض" lead="حساب «شاشة عرض» يفتح شاشة العرض فقط، ولا يرى أقسام المنصة.">
        <a href="./screen/index.html" className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-[16px] font-bold text-primary-foreground hover:bg-primary/90">
          <MonitorPlay className="h-4 w-4" aria-hidden="true" />
          فتح شاشة العرض
        </a>
        <SignOut />
      </AuthLayout>
    )
  return <>{children}</>
}

function Splash() {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-band text-band-foreground" role="status" aria-label="جارٍ التحميل">
      <div className="flex flex-col items-center gap-6">
        <img src={LOGO_WHITE} alt="شركة الأندلس التعليمية" className="h-14 w-auto" />
        <Loader2 className="h-5 w-5 animate-spin text-band-soft" aria-hidden="true" />
      </div>
    </div>
  )
}

function AuthLayout({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <aside className="relative overflow-hidden bg-band text-band-foreground" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
        <LatticeCanvas />
        <Octagram className="pointer-events-none absolute -end-28 -top-28 h-[22rem] w-[22rem] text-white/[0.08] lg:-bottom-48 lg:-end-48 lg:top-auto lg:h-[46rem] lg:w-[46rem]" strokeWidth={0.6} />
        <div className="gutter relative flex flex-col gap-8 pb-14 pt-8 lg:h-full lg:justify-between lg:!px-14 lg:py-14">
          <img src={LOGO_WHITE} alt="شركة الأندلس التعليمية" className="h-12 w-auto self-start lg:h-14" />
          <div>
            <p className="flex items-center gap-2 text-[14px] text-band-soft">
              <Chevrons className="h-2.5 w-3 text-gold" />
              إدارة التواصل المؤسسي
            </p>
            <h1 className="mt-2 font-display text-[32px] font-bold leading-[1.15] sm:text-[38px] lg:text-[50px]">بوابة التواصل المؤسسي</h1>
            <p className="mt-3 max-w-md text-[16px] leading-relaxed text-band-soft">منصة داخلية لفريق التواصل المؤسسي ومسؤولي التواصل في مدارس الأندلس.</p>
          </div>
          <p className="hidden text-[13px] text-band-soft lg:block">شركة الأندلس التعليمية</p>
        </div>
      </aside>
      <main className="gutter relative -mt-6 pb-[calc(env(safe-area-inset-bottom,0px)+24px)] lg:mt-0 lg:flex lg:flex-col lg:items-center lg:justify-center lg:py-14">
        <div className="relative mx-auto w-full max-w-[26rem] rounded-2xl border bg-card p-6 shadow-[0_18px_40px_-28px_hsl(var(--band)/0.6)] sm:p-8">
          <h2 className="text-[24px] font-bold leading-tight">{title}</h2>
          {lead && <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{lead}</p>}
          <div className="mt-6">{children}</div>
        </div>
        <nav className="mx-auto mt-6 flex max-w-[26rem] justify-center gap-6 text-[13px] text-muted-foreground lg:mt-10" aria-label="روابط">
          <a href="./privacy.html" className="hover:text-foreground hover:underline">سياسة الخصوصية</a>
          <a href="./support.html" className="hover:text-foreground hover:underline">الدعم</a>
        </nav>
      </main>
    </div>
  )
}

function Retry({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-[16px] font-bold text-primary-foreground hover:bg-primary/90">
      <RotateCw className="h-4 w-4" aria-hidden="true" />
      أعد المحاولة
    </button>
  )
}

function SignOut({ primary = false }: { primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => void signOut()}
      className={
        primary
          ? "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border px-5 text-[15px] hover:bg-accent"
          : "mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-[15px] text-muted-foreground hover:bg-accent"
      }
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
      تسجيل الخروج
    </button>
  )
}
