/**
 * PDF complaint reports (pdf.js, loaded only when a PDF is opened or uploaded): the file is kept as it is,
 * rebuilt as the same blocks a Word report gives (pdfBlocks, see pdfLayout.ts), and its own pages can be shown
 * beside them (or alone, when the PDF has no readable text). The plain text layer is not trusted: in these
 * reports it reverses letters drawn as one glyph.
 */
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url"
import type { ComplaintBlock } from "@/data/types"
import { blocksFromGlyphs, glyphsFromOps, type OpsCodes, type PageGlyphs } from "./pdfLayout"

async function lib() {
  const pdfjs = await import("pdfjs-dist")
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  return pdfjs
}

export async function openPdf(data: ArrayBuffer | Uint8Array) {
  const pdfjs = await lib()
  return pdfjs.getDocument({ data: data instanceof Uint8Array ? data : new Uint8Array(data), isEvalSupported: false }).promise
}

/** Text of the first page, only to suggest the branch and the month; null if it cannot be read. */
export async function pdfFirstPageText(file: Blob): Promise<string | null> {
  try {
    const doc = await openPdf(await file.arrayBuffer())
    const page = await doc.getPage(1)
    const tc = await page.getTextContent()
    // Arabic comes out glyph by glyph in visual (left-to-right) order: read it as written, and turn it back to logical
    // order (the whole line reversed, then each run of digits restored) so that names and months can be found in either
    const visual = tc.items.map((i) => ("str" in i ? i.str : "")).join("").normalize("NFKC")
    const logical = [...visual].reverse().join("").replace(/\d+/g, (d) => [...d].reverse().join(""))
    await doc.destroy()
    return `${visual}\n${logical}`
  } catch {
    return null
  }
}

/**
 * A PDF report rebuilt as Word-like blocks (title, headings, paragraphs, tables) from its glyphs (pdfLayout.ts).
 * Empty when the PDF has no text to read (a scan): the page then shows the file's own pages.
 */
export async function pdfBlocks(file: Blob): Promise<ComplaintBlock[]> {
  const pdfjs = await lib()
  const doc = await openPdf(await file.arrayBuffer())
  try {
    const pages: PageGlyphs[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const vp = page.getViewport({ scale: 1 })
      const ol = await page.getOperatorList()
      const bold = new Set<string>()
      for (let i = 0; i < ol.fnArray.length; i++) {
        if (ol.fnArray[i] !== pdfjs.OPS.setFont) continue
        const id = String(ol.argsArray[i][0])
        try {
          const f = page.commonObjs.get(id) as { bold?: boolean; name?: string } | undefined
          if (f && (f.bold || /bold|black|heavy/i.test(f.name ?? ""))) bold.add(id)
        } catch {
          /* a font not loaded in this context: its size still tells headings apart */
        }
      }
      pages.push({ width: vp.width, height: vp.height, glyphs: glyphsFromOps(ol.fnArray, ol.argsArray as unknown[][], pdfjs.OPS as unknown as OpsCodes, bold) })
    }
    return blocksFromGlyphs(pages)
  } finally {
    await doc.destroy()
  }
}
