import type { ReactNode } from "react"
import type { PlanCount } from "@/data/types"
import { formatNumber } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Panel, PanelHeader } from "@/components/common"

/** بطاقة رقم: القيمة ثم «من كذا» ثم سطر يشرحها. */
export function Stat({ label, value, of, sub, accent }: { label: string; value: number; of?: number; sub: ReactNode; accent?: boolean }) {
  return (
    <li className="rise min-w-0 rounded-2xl border bg-card px-5 py-4">
      <p className="text-[14px] leading-snug text-muted-foreground">{label}</p>
      <p className={cn("num mt-1.5 text-[32px] font-extrabold leading-none", accent && "text-primary")}>
        {formatNumber(value)}
        {of !== undefined && <span className="ms-1.5 text-[16px] font-bold text-muted-foreground">من {formatNumber(of)}</span>}
      </p>
      <p className="mt-2 text-[13px] leading-snug text-muted-foreground">{sub}</p>
    </li>
  )
}

/** شريطان مستقلان على عدد المخطط: المعتمد، والمؤشَّر عليه «تم التنفيذ». */
export function PlanMeter({ c, compact = false }: { c: PlanCount; compact?: boolean }) {
  const [planned, approved, done] = c
  if (!planned) return <span className="text-[14px] text-muted-foreground">لا برامج مكتوبة</span>
  const w = (n: number) => `${Math.min(100, (n / planned) * 100)}%`
  const bar = (label: string, n: number, cls: string) => (
    <div className="flex items-center gap-2">
      <span className="w-14 shrink-0 text-[13px] text-muted-foreground">{label}</span>
      <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className={cn("absolute inset-y-0 start-0 rounded-full", cls)} style={{ width: w(n) }} />
      </span>
      <span className="num w-9 shrink-0 text-end text-[14px] font-bold">{formatNumber(n)}</span>
    </div>
  )
  return (
    <div className={cn("min-w-0", compact ? "space-y-1" : "space-y-1.5")}>
      {!compact && (
        <p className="text-[14px]">
          <span className="num text-[20px] font-extrabold">{formatNumber(planned)}</span> <span className="text-muted-foreground">مخططة</span>
        </p>
      )}
      {bar("معتمدة", approved, "bg-sky")}
      {bar("منفّذة", done, "bg-primary")}
    </div>
  )
}

/** «ملاحظات على الملف»: تُعرض كما هي، والتصحيح في ملف الفرع نفسه. */
export function FileNotes({ groups, single = false }: { groups: { key: string; name: string; notes: string[]; onOpen?: () => void }[]; single?: boolean }) {
  const shown = groups.filter((g) => g.notes.length)
  if (!shown.length) return null
  const total = shown.reduce((a, g) => a + g.notes.length, 0)
  return (
    <Panel className="mt-5">
      <PanelHeader
        title={single ? "ملاحظات على الملف" : "ملاحظات على الملفات"}
        hint={`${formatNumber(total)} ${total === 1 ? "ملاحظة" : "ملاحظات"} ظاهرة في الإدخال. تُعرض كما هي، والتصحيح في ملف الفرع.`}
      />
      {single ? (
        <ul className="list-disc space-y-1.5 px-5 py-4 ps-10 text-[15px] leading-relaxed marker:text-warn">
          {shown[0].notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y">
          {shown.map((g) => (
            <li key={g.key}>
              <details className="group px-5 py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[16px] [&::-webkit-details-marker]:hidden">
                  <span className="font-bold">{g.name}</span>
                  <span className="num shrink-0 rounded-full bg-warn-soft px-2.5 py-0.5 text-[14px] font-medium text-warn">{formatNumber(g.notes.length)}</span>
                </summary>
                <ul className="mt-2 list-disc space-y-1.5 ps-5 text-[15px] leading-relaxed marker:text-warn">
                  {g.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
                {g.onOpen && (
                  <button type="button" onClick={g.onOpen} className="mt-2 text-[15px] font-bold text-primary hover:underline">
                    فتح صفحة الفرع
                  </button>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
