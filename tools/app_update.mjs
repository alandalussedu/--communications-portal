// يكتب app/update.json في الموقع المبني: النسخة التي ينزّلها تطبيقا iOS وأندرويد بالتحديث المباشر
// (src/lib/liveUpdate.ts). يُشغَّل في .github/workflows/pages.yml بعد البناءين:
//   node tools/app_update.mjs dist dist-android
// iOS يأخذ ملفات الموقع نفسها (البناء نفسه). أندرويد يُبنى بـ --mode android، وما اختلف من ملفاته
// يُنسخ إلى app/android/ وما تطابق يُنزَّل من مكانه في الموقع.
// لا بيانات هنا: ملفات الواجهة فقط، وهي منشورة أصلًا في الموقع.
import { createHash } from "node:crypto"
import { execSync } from "node:child_process"
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative, sep } from "node:path"

// أقل نسخة متجر تعمل عليها الواجهة الحالية. ارفعه إلى نسخة المتجر الجديدة عندما تحتاج الواجهة
// إضافة أصلية (plugin) أو إذنًا جديدًا ليس في النسخ الأقدم، فتبقى الأجهزة القديمة على نسختها حتى تحدّث من المتجر.
const MIN_NATIVE = "1.0.1"

const [distDir = "dist", androidDir = "dist-android"] = process.argv.slice(2)
const SITE_URL = readFileSync("src/config.ts", "utf8").match(/SITE_URL\s*=\s*"([^"]+)"/)?.[1]
if (!SITE_URL || !SITE_URL.startsWith("https://") || !SITE_URL.endsWith("/")) throw new Error("SITE_URL not found in src/config.ts")

const git = (args) => execSync(`git ${args}`).toString().trim()
const version = (process.env.GITHUB_SHA || git("rev-parse HEAD")).slice(0, 7)
const time = Number(git("log -1 --format=%ct"))

function files(root) {
  const out = []
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      const rel = relative(root, full).split(sep).join("/")
      if (rel === "app" || rel === ".nojekyll") continue
      if (statSync(full).isDirectory()) walk(full)
      else out.push(rel)
    }
  }
  walk(root)
  return out.sort()
}
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex")
const url = (path) => `${SITE_URL}${path.split("/").map(encodeURIComponent).join("/")}?v=${version}`

const ios = files(distDir).map((rel) => ({ file_name: rel, file_hash: sha(join(distDir, rel)), download_url: url(rel) }))
const byPath = new Map(ios.map((e) => [e.file_name, e.file_hash]))

let android = []
let copied = 0
if (existsSync(androidDir)) {
  android = files(androidDir).map((rel) => {
    const hash = sha(join(androidDir, rel))
    if (byPath.get(rel) === hash) return { file_name: rel, file_hash: hash, download_url: url(rel) }
    const target = join(distDir, "app", "android", rel)
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(join(androidDir, rel), target)
    copied++
    return { file_name: rel, file_hash: hash, download_url: url(`app/android/${rel}`) }
  })
}

for (const list of [ios, android]) if (list.length && !list.some((e) => e.file_name === "index.html")) throw new Error("index.html missing from the build")

mkdirSync(join(distDir, "app"), { recursive: true })
writeFileSync(join(distDir, "app", "update.json"), JSON.stringify({ version, time, minNative: MIN_NATIVE, ios, android }))
console.log(`app/update.json: ${version} · iOS ${ios.length} files · Android ${android.length} files (${copied} own)`)
