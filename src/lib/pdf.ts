/**
 * PDF complaint reports: the file is kept as it is and shown page by page as images of its pages
 * (pdf.js, loaded only when a PDF is opened or uploaded). Nothing is re-typed from it: Arabic text
 * pulled out of a PDF often comes back reordered, so the pages themselves are what the reader sees.
 */
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url"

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
