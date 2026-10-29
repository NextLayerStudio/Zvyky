/**
 * Read-only client for the Vercel Web Analytics query API — the same numbers
 * as the Vercel dashboard. Needs VERCEL_ANALYTICS_TOKEN (Vercel access token
 * for the NextLayer Studio team). Without it every query returns null and the
 * report says the section is unavailable instead of failing.
 */

const API_BASE = 'https://api.vercel.com/v1/query/web-analytics'
const DEFAULT_TEAM_ID = 'team_AVVn6QIwapkCLloHATavb3I8'
const DEFAULT_PROJECT_ID = 'prj_wjqzIJPz88PcWMSWR7oRXJqjRAJ2'

export type Row = Record<string, unknown> & { visitors?: number; pageviews?: number; count?: number }

export const webAnalyticsConfigured = () => Boolean(process.env.VERCEL_ANALYTICS_TOKEN?.trim())

export interface QueryOptions {
  by: string | string[]
  filter?: string
  limit?: number
}

export async function queryAnalytics(
  kind: 'visits' | 'events',
  since: Date,
  until: Date,
  { by, filter, limit }: QueryOptions,
): Promise<Row[] | null> {
  const token = process.env.VERCEL_ANALYTICS_TOKEN?.trim()
  if (!token) return null

  const search = new URLSearchParams({
    teamId: process.env.VERCEL_ANALYTICS_TEAM_ID?.trim() || DEFAULT_TEAM_ID,
    projectId: process.env.VERCEL_ANALYTICS_PROJECT_ID?.trim() || DEFAULT_PROJECT_ID,
    since: since.toISOString(),
    until: until.toISOString(),
    environment: 'production',
  })
  for (const b of Array.isArray(by) ? by : [by]) search.append('by', b)
  if (filter) search.set('filter', filter)
  if (limit) search.set('limit', String(limit))

  try {
    const res = await fetch(`${API_BASE}/${kind}/aggregate?${search}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) {
      console.error(`[web-analytics] ${kind} by=${by} filter=${filter ?? '-'}: HTTP ${res.status} ${await res.text()}`)
      return null
    }
    const json = (await res.json()) as { data?: Row[] }
    return json.data ?? []
  } catch (err) {
    console.error(`[web-analytics] ${kind} by=${by} failed:`, err)
    return null
  }
}

/** Unique visitors + pageviews matching a filter, or null when the query failed. */
export async function totals(since: Date, until: Date, filter?: string) {
  const rows = await queryAnalytics('visits', since, until, { by: 'environment', filter })
  if (!rows) return null
  const row = rows.find(r => r.environment === 'production') ?? rows[0]
  return { navstevnici: Number(row?.visitors ?? 0), zobrazenia: Number(row?.pageviews ?? 0) }
}
