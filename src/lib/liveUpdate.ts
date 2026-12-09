/**
 * Live updates for the iOS and Android apps (طلب مدير المنصة، 9 ديسمبر 2026: «حدث التطبيق بدون TestFlight»).
 *
 * Every deploy of the website (.github/workflows/pages.yml → tools/app_update.mjs) also publishes
 * app/update.json: the build (commit) id and time, the lowest store version it runs on, and for each
 * platform the list of files with their SHA-256 and address on the site. On launch, and when the app
 * comes back after 15 minutes or more, the app compares that build with its own (__BUILD_ID__). If the
 * site has a newer one, the plugin downloads only the files that changed (identical files are copied
 * from the installed build) and checks each hash. The new build is applied the next time the app goes
 * to the background, never while the member is using it, and keeps the open page.
 *
 * Safety: a build that does not reach notifyAppReady() within 10 seconds of starting rolls back to the
 * previous one by itself, and its version is remembered here so it is never downloaded again.
 * A store update (new native version) clears downloaded builds and starts from its own.
 * Nothing goes to Capgo: automatic checks and statistics are off in capacitor.config.ts.
 *
 * Native changes (a new plugin, permissions, icons) still need a store version: raise MIN_NATIVE in
 * tools/app_update.mjs to that version, so older installs keep their build until they update.
 */
import { App } from "@capacitor/app"
import { CapacitorUpdater, type BundleInfo } from "@capgo/capacitor-updater"
import { BUILD_ID, SITE_URL } from "@/config"

const BUILD_TIME: number = __BUILD_TIME__

const MANIFEST_URL = `${SITE_URL}app/update.json`
const FAILED_KEY = "andalus-ota-failed"
const RECHECK_MS = 15 * 60_000

type Entry = { file_name: string; file_hash: string; download_url: string }
type Manifest = { version: string; time: number; minNative: string; ios?: Entry[]; android?: Entry[] }
type Platform = "ios" | "android"

let busy = false
let lastCheck = 0

function failedVersions(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(FAILED_KEY) || "[]")
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []
  } catch {
    return []
  }
}

function rememberFailed(version: string) {
  try {
    const list = failedVersions().filter((v) => v !== version)
    localStorage.setItem(FAILED_KEY, JSON.stringify([...list, version].slice(-20)))
  } catch {
    /* private storage unavailable: the plugin still deletes the failed build */
  }
}

/** true when version a is higher than b ("1.0.10" > "1.0.9"). */
export function versionAbove(a: string, b: string) {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0)
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d) return d > 0
  }
  return false
}

const validEntry = (e: unknown): e is Entry => {
  const x = e as Entry
  return !!x && typeof x.file_name === "string" && /^[0-9a-f]{64}$/.test(x.file_hash ?? "") && typeof x.download_url === "string" && x.download_url.startsWith(SITE_URL)
}

async function check(platform: Platform) {
  if (busy) return
  busy = true
  lastCheck = Date.now()
  try {
    const res = await fetch(`${MANIFEST_URL}?t=${Date.now()}`, { cache: "no-store" })
    if (!res.ok) return
    const m = (await res.json()) as Manifest
    const files = m?.[platform]
    if (typeof m?.version !== "string" || m.version === BUILD_ID) return
    // only forward: a build older than this one (the store build can be newer than the site for a minute)
    if (!(Number(m.time) > BUILD_TIME)) return
    if (!Array.isArray(files) || !files.length || !files.every(validEntry) || !files.some((f) => f.file_name === "index.html")) return
    if (failedVersions().includes(m.version)) return
    const { version: native } = await App.getInfo()
    if (typeof m.minNative === "string" && versionAbove(m.minNative, native)) return

    const { bundles } = await CapacitorUpdater.list()
    // a download that broke off (no network) is retried from the start
    for (const b of bundles) if (b.version === m.version && b.status === "error") await CapacitorUpdater.delete({ id: b.id }).catch(() => {})
    let bundle: BundleInfo | undefined = bundles.find((b) => b.version === m.version && (b.status === "success" || b.status === "pending"))
    if (!bundle) bundle = await CapacitorUpdater.download({ url: MANIFEST_URL, version: m.version, manifest: files })
    await CapacitorUpdater.next({ id: bundle.id })
  } catch {
    /* offline, or the site is mid-deploy: the next check tries again */
  } finally {
    busy = false
  }
}

let started = false
/** Called once the page has rendered (NativeBridge effect), in the apps only. */
export function startLiveUpdates(platform: string) {
  if (started || (platform !== "ios" && platform !== "android")) return
  started = true
  // this build started fine; without this call a downloaded build rolls back after 10 seconds
  CapacitorUpdater.notifyAppReady().catch(() => {})
  void (async () => {
    // a build that failed to start and was rolled back: never download it again
    const failed = await CapacitorUpdater.getFailedUpdate().catch(() => null)
    if (failed?.bundle?.version) rememberFailed(failed.bundle.version)
    await check(platform)
  })()
  App.addListener("resume", () => {
    if (Date.now() - lastCheck > RECHECK_MS) void check(platform)
  }).catch(() => {})
}
