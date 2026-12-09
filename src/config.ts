/**
 * Supabase project for the public site and the app. Both values are public by
 * design (the anon key only allows what the database rules in
 * supabase/schema.sql allow: nothing at all before signing in).
 */
export const SUPABASE_URL = "https://mzuqpvqqkdolseglgvfy.supabase.co"
export const SUPABASE_ANON_KEY = "sb_publishable_KckG1geNxChv5VgyBRuUfA_Zb6hOxf_"

/** The site's public address: links meant to be shared or opened elsewhere (the app's own address is internal). */
export const SITE_URL = "https://alandalussedu.github.io/--communications-portal/"

/** The commit this build came from (vite.config.ts); shown in the phone «المزيد» sheet and compared by the app's live updates. */
export const BUILD_ID: string = __BUILD_ID__
