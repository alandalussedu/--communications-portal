import { execSync } from "child_process";
import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// رقم النسخة = الـ commit الذي بُنيت منه، ووقته. التطبيق يقارنه بـ app/update.json على الموقع
// ليعرف هل نُشرت نسخة أحدث (التحديث المباشر، src/lib/liveUpdate.ts).
function git(args: string, fallback: string) {
  try {
    return execSync(`git ${args}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || fallback;
  } catch {
    return fallback;
  }
}
const BUILD_ID = (process.env.GITHUB_SHA || git("rev-parse HEAD", "dev")).slice(0, 7);
const BUILD_TIME = Number(git("log -1 --format=%ct", "0")) || 0;

// base "./" : الموقع يعمل من أي مسار (GitHub Pages يخدمه تحت /اسم-المستودع/)
export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: { outDir: "dist" },
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
    __BUILD_TIME__: JSON.stringify(BUILD_TIME),
  },
});
