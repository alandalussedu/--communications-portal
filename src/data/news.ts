import type { WebsiteNews } from "./types"

/**
 * «أخبار الموقع»: which branches are counted in two sections, أهلي and عالمي (قرار مدير المنصة، 30 ديسمبر 2026).
 * A section's count is kept in `counts` under `<slug>:<section>`. A plain `<slug>` count of a split branch comes from
 * before the split: 0 means 0 in both sections, any other number stays «لم يُوزَّع» until the two are entered.
 */
export type NewsSection = "ahli" | "intl"
export const NEWS_SECTIONS: { id: NewsSection; label: string }[] = [
  { id: "ahli", label: "أهلي" },
  { id: "intl", label: "عالمي" },
]
/** branches with one number; the ones here with a section count in that section's total */
const SINGLE: Record<string, NewsSection | null> = { zahra: null, "shatee-gifted": null, rawdah: null, khamis: null, "shatee-intl": "intl" }

export const isSplit = (slug: string) => !(slug in SINGLE)
export const newsKey = (slug: string, s: NewsSection) => `${slug}:${s}`
/** the keys a branch is entered under */
export const newsKeys = (slug: string) => (isSplit(slug) ? NEWS_SECTIONS.map((s) => newsKey(slug, s.id)) : [slug])

export type BranchNews = {
  total: number | null
  /** the count of each section; null = not recorded */
  sections: Record<NewsSection, number | null>
  /** a split branch with one section recorded only */
  partial: boolean
  /** a split branch whose total was recorded without its sections */
  undivided: boolean
}

export function branchNews(doc: WebsiteNews | null, slug: string): BranchNews {
  const at = (k: string) => (typeof doc?.counts[k] === "number" ? doc.counts[k] : null)
  const whole = at(slug)
  if (!isSplit(slug)) {
    const only = SINGLE[slug]
    return { total: whole, sections: { ahli: only === "ahli" ? whole : null, intl: only === "intl" ? whole : null }, partial: false, undivided: false }
  }
  let ahli = at(newsKey(slug, "ahli"))
  let intl = at(newsKey(slug, "intl"))
  if (ahli === null && intl === null) {
    if (whole) return { total: whole, sections: { ahli, intl }, partial: false, undivided: true }
    if (whole === 0) ahli = intl = 0
  }
  const none = ahli === null && intl === null
  return { total: none ? null : (ahli ?? 0) + (intl ?? 0), sections: { ahli, intl }, partial: !none && (ahli === null || intl === null), undivided: false }
}
