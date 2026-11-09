import type { VercelRequest, VercelResponse } from '@vercel/node'
import { timingSafeEqual } from 'crypto'
import { withPrisma } from './lib/prisma.js'
import { DEFAULT_PRICES } from './lib/prices.js'
import { addDays, daysBetween, isIsoDate, localDate, localHour, localWeekday, startOfLocalDay, TIME_ZONE } from './lib/time.js'
import { queryAnalytics, totals, webAnalyticsConfigured, type Row } from './lib/webAnalytics.js'

/**
 * GET /api/report — one JSON with everything a monthly client report needs:
 * registrations (from the DB, no personal data), traffic, sources, funnel and
 * click events (from Vercel Web Analytics), plus current course dates/prices.
 *
 * Auth: `Authorization: Bearer <REPORT_API_KEY>` or `X-API-Key: <REPORT_API_KEY>`.
 * Period: ?mesiac=YYYY-MM, or ?od=YYYY-MM-DD&do=YYYY-MM-DD (both inclusive),
 * default = last 30 days including today. Field-by-field docs: docs/REPORT-API.md
 */

const API_VERSION = '1.0'
const MAX_DAYS = 366 // Vercel Pro keeps analytics for the last 366 days

// ── Labels ───────────────────────────────────────────────────────────────────

const STATUS_LABELS: Record<string, string> = {
  pending: 'Čakajúca (autoškola ju ešte nespracovala)',
  approved: 'Schválená',
  rejected: 'Zamietnutá',
}

const ZAKLAD_LABELS: Record<string, string> = {
  kurzSkuska: 'Vodičský kurz a skúška',
  osobitnaSkuska: 'Osobitná skúška',
  osobitnyVycvik: 'Osobitný výcvik',
}

const WEEKDAYS = ['pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota', 'nedeľa']

const PAGE_NAMES: Record<string, string> = {
  '/': 'Úvodná stránka – výber pobočky (sem vedú reklamy)',
  '/tree': 'Rozcestník s odkazmi na sociálne siete',
  '/malacky': 'Malacky – domov',
  '/malacky/kurzy': 'Malacky – prehľad kurzov',
  '/malacky/kurzy/b': 'Malacky – kurz B (auto)',
  '/malacky/kurzy/a1': 'Malacky – kurz A1 (motorka do 125 cm³)',
  '/malacky/kurzy/a2': 'Malacky – kurz A2 (motorka do 35 kW)',
  '/malacky/kurzy/a': 'Malacky – kurz A (motorka bez obmedzenia)',
  '/malacky/vozidla': 'Malacky – vozidlá',
  '/malacky/dokumenty': 'Malacky – dokumenty na stiahnutie',
  '/malacky/kontakt': 'Malacky – kontakt',
  '/malacky/registracia': 'Malacky – online prihláška',
  '/bratislava': 'Bratislava – domov',
  '/bratislava/kurzy': 'Bratislava – prehľad kurzov',
  '/bratislava/kurzy/b': 'Bratislava – kurz B (auto)',
  '/bratislava/kurzy/b-en': 'Bratislava – kurz B v angličtine',
  '/bratislava/vozidla': 'Bratislava – vozidlá',
  '/bratislava/dokumenty': 'Bratislava – dokumenty na stiahnutie',
  '/bratislava/kontakt': 'Bratislava – kontakt',
  '/bratislava/registracia': 'Bratislava – online prihláška',
}

function pageName(path: string): string {
  if (PAGE_NAMES[path]) return PAGE_NAMES[path]
  if (path === 'Others') return 'Ostatné stránky (Vercel ich zlúčil)'
  const legal = path.match(/^\/(malacky|bratislava)\/(gdpr|cookies|obchodne-podmienky|fakturacne-udaje)$/)
  if (legal) return `${legal[1] === 'malacky' ? 'Malacky' : 'Bratislava'} – právne info (${legal[2]})`
  if (path.startsWith('/admin')) return 'Admin panel autoškoly (interné)'
  return path
}

const EVENT_LABELS: Record<string, string> = {
  vyber_pobocky: 'Na úvodnej stránke si vybral pobočku (Malacky / Bratislava)',
  klik_prihlaska: 'Klikol na tlačidlo / odkaz „prihlásiť sa“ (vedie na online prihlášku)',
  zaciatok_vyplnania: 'Začal vypĺňať online prihlášku',
  prihlaska_odoslana: 'Úspešne odoslal online prihlášku',
  prihlaska_chyba: 'Pokus o odoslanie prihlášky zlyhal (nevyplnené polia alebo chyba servera)',
  klik_telefon: 'Klikol na telefónne číslo (na mobile = začal hovor)',
  klik_email: 'Klikol na e-mailovú adresu (otvoril e-mail)',
  klik_socialne_siete: 'Klikol na odkaz na Facebook / Instagram',
  stiahnutie_dokumentu: 'Stiahol / otvoril dokument (tlačivá, vzor dokladu)',
  otvorenie_mapy: 'Otvoril mapu s polohou autoškoly',
  klik_hladame_lektora: 'Klikol na oznam „Hľadáme nového lektora“',
}

function sourceLabel(hostname: string): string {
  const h = hostname.toLowerCase()
  if (!h) return 'Priamo / bez odkazu (napísaná adresa, záložka, appky, časť reklám)'
  if (h === 'others') return 'Ostatné (Vercel ich zlúčil)'
  if (h.includes('facebook') || h === 'fb.me') return 'Facebook'
  if (h.includes('instagram')) return 'Instagram'
  if (h === 'com.google.android.gm' || h.includes('mail')) return 'E-mail'
  if (h.includes('google')) return 'Google (vyhľadávanie)'
  if (h.includes('bing') || h.includes('seznam') || h.includes('duckduckgo') || h.includes('yahoo')) return 'Iné vyhľadávače'
  if (h.includes('tiktok')) return 'TikTok'
  if (h.includes('youtube')) return 'YouTube'
  if (h.includes('zvyky')) return 'zvyky.sk (prechod v rámci webu)'
  if (h.includes('vercel')) return 'Vercel (interné – správa webu)'
  return hostname
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null)
const change = (now: number, before: number) =>
  before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null

function countBy<T>(items: T[], key: (item: T) => string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const item of items) out[key(item)] = (out[key(item)] ?? 0) + 1
  return out
}

const sortedEntries = (rec: Record<string, number>) => Object.entries(rec).sort((a, b) => b[1] - a[1])

function checkKey(req: VercelRequest): 'ok' | 'missing-config' | 'denied' {
  const expected = process.env.REPORT_API_KEY?.trim()
  if (!expected) return 'missing-config'
  const auth = String(req.headers['authorization'] ?? '')
  const given = auth.startsWith('Bearer ') ? auth.slice(7).trim() : String(req.headers['x-api-key'] ?? '').trim()
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b) ? 'ok' : 'denied'
}

function resolvePeriod(q: VercelRequest['query']): { od: string; do: string } | { error: string } {
  const today = localDate(new Date())
  const mesiac = typeof q.mesiac === 'string' ? q.mesiac : undefined
  if (mesiac) {
    if (!/^\d{4}-\d{2}$/.test(mesiac)) return { error: 'mesiac musí byť v tvare YYYY-MM' }
    const [y, m] = mesiac.split('-').map(Number)
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
    return { od: `${mesiac}-01`, do: last }
  }
  const od = q.od ?? q.from
  const doParam = q.do ?? q.to
  if (od === undefined && doParam === undefined) return { od: addDays(today, -29), do: today }
  if (!isIsoDate(od) || !isIsoDate(doParam)) return { error: 'od aj do musia byť v tvare YYYY-MM-DD' }
  if (od > doParam) return { error: 'od musí byť pred do' }
  if (daysBetween(od, doParam) > MAX_DAYS) return { error: `obdobie môže mať najviac ${MAX_DAYS} dní` }
  return { od, do: doParam }
}

// ── Sections ─────────────────────────────────────────────────────────────────

async function registrationsSection(since: Date, until: Date, prevSince: Date, od: string, doDate: string) {
  const { rows, prevCount, allTime, first } = await withPrisma(async prisma => {
    const [rows, prevCount, allTime, first] = await Promise.all([
      // Only non-personal columns — the report goes to an external AI.
      prisma.registration.findMany({
        where: { createdAt: { gte: since, lt: until } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true, createdAt: true, location: true, courseType: true, status: true,
          isMinor: true, hasFirstAid: true, studujeNaSlovensku: true, zakladNa: true,
          drzitelSkupiny: true, preferredStartDate: true, notes: true,
        },
      }),
      prisma.registration.count({ where: { createdAt: { gte: prevSince, lt: since } } }),
      prisma.registration.count(),
      prisma.registration.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    ])
    return { rows, prevCount, allTime, first }
  })

  const total = rows.length

  // Every day of the period, zeros included, so charts don't skip days.
  const perDay = countBy(rows, r => localDate(r.createdAt))
  const days: { datum: string; pocet: number }[] = []
  for (let d = od; d <= doDate; d = addDays(d, 1)) days.push({ datum: d, pocet: perDay[d] ?? 0 })

  const perWeekday = countBy(rows, r => String(localWeekday(r.createdAt)))
  const perHour = countBy(rows, r => String(localHour(r.createdAt)))
  const pairs = countBy(rows, r => `${r.location}|${r.courseType}`)
  const studuje = { ano: 0, nie: 0, neuvedene: 0 }
  for (const r of rows) {
    if (r.studujeNaSlovensku === true) studuje.ano++
    else if (r.studujeNaSlovensku === false) studuje.nie++
    else studuje.neuvedene++
  }

  return {
    spolu: total,
    predchadzajuce_obdobie: prevCount,
    zmena_percent: change(total, prevCount),
    od_spustenia_spolu: allTime,
    prva_prihlaska_v_systeme: first ? localDate(first.createdAt) : null,
    priemer_za_den: Math.round((total / days.length) * 100) / 100,
    kam_prihlasky_putuju:
      'Prihláška sa uloží do databázy webu a autoškola ju vidí v admin paneli zvyky.sk/admin/registracie ' +
      '(stav Čakajúca → Schválená / Zamietnutá). Uchádzačovi sa po odoslaní stiahne vyplnená žiadosť v PDF. ' +
      'Web NEPOSIELA autoškole ani uchádzačovi žiadny e-mail – prihlášky treba v admine kontrolovať ručne. ' +
      'Pobočka (Malacky / Bratislava) určuje, ktorá prevádzka prihlášku vybavuje.',
    podla_pobocky: countBy(rows, r => r.location),
    podla_kurzu: sortedEntries(countBy(rows, r => r.courseType)).map(([kurz, pocet]) => ({ kurz, pocet, podiel_percent: pct(pocet, total) })),
    podla_pobocky_a_kurzu: sortedEntries(pairs).map(([k, pocet]) => {
      const [pobocka, kurz] = k.split('|')
      return { pobocka, kurz, pocet }
    }),
    podla_stavu: Object.entries(countBy(rows, r => r.status)).map(([stav, pocet]) => ({
      stav, popis: STATUS_LABELS[stav] ?? stav, pocet,
    })),
    podla_dna: days,
    podla_dna_v_tyzdni: WEEKDAYS.map((den, i) => ({ den, pocet: perWeekday[String(i)] ?? 0 })),
    podla_hodiny: Array.from({ length: 24 }, (_, h) => ({ hodina: h, pocet: perHour[String(h)] ?? 0 })),
    profil_uchadzacov: {
      maloleti_so_zakonnym_zastupcom: rows.filter(r => r.isMinor).length,
      maju_kurz_prvej_pomoci: rows.filter(r => r.hasFirstAid).length,
      uz_vlastnia_inu_skupinu: rows.filter(r => r.drzitelSkupiny.trim() !== '').length,
      zvolili_preferovany_termin: rows.filter(r => r.preferredStartDate).length,
      napisali_poznamku: rows.filter(r => r.notes && r.notes.trim() !== '').length,
      studuje_na_slovensku: studuje,
      zaklad_ziadosti: Object.entries(countBy(rows, r => r.zakladNa)).map(([k, pocet]) => ({
        zaklad: ZAKLAD_LABELS[k] ?? k, pocet,
      })),
    },
    zoznam: rows.map(r => ({
      id: r.id,
      datum: localDate(r.createdAt),
      hodina: localHour(r.createdAt),
      pobocka: r.location,
      kurz: r.courseType,
      stav: r.status,
      maloletý: r.isMinor,
      preferovany_termin: r.preferredStartDate ?? null,
    })),
  }
}

async function trafficSection(
  since: Date, until: Date, prevSince: Date, od: string, doDate: string,
  registrations: number | null, branchRegistrations: Record<string, number> | null,
) {
  if (!webAnalyticsConfigured()) return null

  const visits = (by: string, limit = 50, filter?: string) => queryAnalytics('visits', since, until, { by, limit, filter })
  const days = (until.getTime() - since.getTime()) / 86_400_000
  // Vercel caps a query at 100 rows and 26 weeks.
  const granularity = days <= 92 ? 'day' : days <= 182 ? 'week' : 'month'

  const [
    all, prev, series, paths, referrers, devices, countries, browsers, oses,
    fHome, fBranch, fCourses, fForm,
    mHome, mCourses, mForm, bHome, bCourses, bForm, tree,
  ] = await Promise.all([
    totals(since, until),
    totals(prevSince, since),
    // Vercel buckets by UTC calendar days, so the series uses UTC day bounds.
    queryAnalytics('visits', new Date(`${od}T00:00:00Z`), new Date(`${addDays(doDate, 1)}T00:00:00Z`), { by: granularity, limit: 100 }),
    visits('requestPath', 60),
    visits('referrerHostname', 40),
    visits('deviceType', 10),
    visits('country', 15),
    visits('browserName', 10),
    visits('osName', 10),
    totals(since, until, "requestPath eq '/'"),
    totals(since, until, "startswith(requestPath,'/malacky') or startswith(requestPath,'/bratislava')"),
    totals(since, until, "contains(requestPath,'/kurzy')"),
    totals(since, until, "endswith(requestPath,'/registracia')"),
    totals(since, until, "startswith(requestPath,'/malacky')"),
    totals(since, until, "startswith(requestPath,'/malacky/kurzy')"),
    totals(since, until, "requestPath eq '/malacky/registracia'"),
    totals(since, until, "startswith(requestPath,'/bratislava')"),
    totals(since, until, "startswith(requestPath,'/bratislava/kurzy')"),
    totals(since, until, "requestPath eq '/bratislava/registracia'"),
    totals(since, until, "requestPath eq '/tree'"),
  ])
  if (!all) return { chyba: 'Vercel Web Analytics neodpovedalo – skús znova o pár minút.' }

  const formStarts = await queryAnalytics('events', since, until, {
    by: 'eventName', filter: "eventName eq 'zaciatok_vyplnania'",
  })
  const started = formStarts?.[0] ? Number(formStarts[0].visitors ?? 0) : null

  const grouped: Record<string, { navstevnici: number; zobrazenia: number }> = {}
  for (const r of referrers ?? []) {
    const label = sourceLabel(String(r.referrerHostname ?? ''))
    grouped[label] ??= { navstevnici: 0, zobrazenia: 0 }
    grouped[label].navstevnici += Number(r.visitors ?? 0)
    grouped[label].zobrazenia += Number(r.pageviews ?? 0)
  }

  const dim = (rows: Row[] | null, key: string, rename?: (v: string) => string) =>
    (rows ?? []).map(r => ({
      hodnota: rename ? rename(String(r[key] ?? '')) : String(r[key] ?? '') || 'neznáme',
      navstevnici: Number(r.visitors ?? 0),
      zobrazenia: Number(r.pageviews ?? 0),
      podiel_navstevnikov_percent: pct(Number(r.visitors ?? 0), all.navstevnici),
    }))

  const step = (krok: string, popis: string, n: number | null | undefined) => ({
    krok, popis, navstevnici: n ?? null,
  })
  const funnel = [
    step('1_uvodna_stranka', 'Prišli na úvodnú stránku zvyky.sk (výber pobočky)', fHome?.navstevnici),
    step('2_web_pobocky', 'Pokračovali na web pobočky Malacky alebo Bratislava', fBranch?.navstevnici),
    step('3_kurzy', 'Pozreli si stránku s kurzami', fCourses?.navstevnici),
    step('4_formular', 'Otvorili online prihlášku', fForm?.navstevnici),
    step('5_zacali_vyplnat', 'Začali vypĺňať prihlášku (meria sa od nasadenia API)', started),
    step('6_odoslane', 'Odoslali prihlášku (počet prihlášok z databázy)', registrations),
  ].map((s, i, arr) => ({
    ...s,
    konverzia_z_predosleho_kroku_percent: i > 0 && s.navstevnici != null && arr[i - 1].navstevnici != null
      ? pct(s.navstevnici, arr[i - 1].navstevnici as number) : null,
    konverzia_zo_vsetkych_navstevnikov_percent: s.navstevnici != null ? pct(s.navstevnici, all.navstevnici) : null,
  }))

  const branch = (name: string, home: typeof mHome, courses: typeof mCourses, form: typeof mForm) => {
    const sent = branchRegistrations ? branchRegistrations[name] ?? 0 : null
    return {
      pobocka: name,
      navstevnici_webu_pobocky: home?.navstevnici ?? null,
      zobrazenia_stranok: home?.zobrazenia ?? null,
      pozreli_kurzy: courses?.navstevnici ?? null,
      otvorili_prihlasku: form?.navstevnici ?? null,
      odoslane_prihlasky: sent,
      konverzia_navstevnik_na_prihlasku_percent: home?.navstevnici && sent != null ? pct(sent, home.navstevnici) : null,
    }
  }

  return {
    navstevnici: all.navstevnici,
    zobrazenia_stranok: all.zobrazenia,
    zobrazeni_na_navstevnika: all.navstevnici ? Math.round((all.zobrazenia / all.navstevnici) * 100) / 100 : null,
    predchadzajuce_obdobie: prev,
    zmena_navstevnikov_percent: prev ? change(all.navstevnici, prev.navstevnici) : null,
    konverzia_navstevnik_na_prihlasku_percent: registrations == null ? null : pct(registrations, all.navstevnici),
    casovy_rad_granularita: ({ day: 'den', week: 'tyzden', month: 'mesiac' } as const)[granularity],
    casovy_rad: (series ?? [])
      .map(r => ({
        od: String(r.timestamp).slice(0, 10),
        navstevnici: Number(r.visitors ?? 0),
        zobrazenia: Number(r.pageviews ?? 0),
      }))
      // Vercel also returns the bucket after `until`; drop days outside the period.
      .filter(r => granularity !== 'day' || (r.od >= od && r.od <= doDate)),
    lievik: funnel,
    pobocky: [branch('Malacky', mHome, mCourses, mForm), branch('Bratislava', bHome, bCourses, bForm)],
    rozcestnik_tree_navstevnici: tree?.navstevnici ?? null,
    stranky: (paths ?? []).map(r => ({
      cesta: String(r.requestPath ?? ''),
      nazov: pageName(String(r.requestPath ?? '')),
      navstevnici: Number(r.visitors ?? 0),
      zobrazenia: Number(r.pageviews ?? 0),
    })),
    zdroje: Object.entries(grouped)
      .sort((a, b) => b[1].navstevnici - a[1].navstevnici)
      .map(([zdroj, v]) => ({ zdroj, ...v, podiel_percent: pct(v.navstevnici, all.navstevnici) })),
    zdroje_detail: dim(referrers, 'referrerHostname', v => v || '(bez odkazu)'),
    zariadenia: dim(devices, 'deviceType'),
    krajiny: dim(countries, 'country'),
    prehliadace: dim(browsers, 'browserName'),
    operacne_systemy: dim(oses, 'osName'),
  }
}

async function clicksSection(since: Date, until: Date) {
  if (!webAnalyticsConfigured()) return null
  const ev = (by: string[], limit = 100) => queryAnalytics('events', since, until, { by, limit })
  const [byName, byTarget, byBranch, byPage] = await Promise.all([
    ev(['eventName'], 50),
    ev(['eventName', 'eventData/ciel']),
    ev(['eventName', 'eventData/pobocka']),
    ev(['eventName', 'requestPath']),
  ])
  if (!byName) return { chyba: 'Vercel Web Analytics neodpovedalo – skús znova o pár minút.' }

  const pick = (rows: Row[] | null, name: string, key: string, label: string) =>
    (rows ?? [])
      .filter(r => r.eventName === name)
      .map(r => ({ [label]: String(r[key] ?? '') || '(neuvedené)', pocet: Number(r.count ?? 0), navstevnici: Number(r.visitors ?? 0) }))

  const names = new Set([...Object.keys(EVENT_LABELS), ...byName.map(r => String(r.eventName))])
  return {
    poznamka: 'Kliknutia sa merajú od nasadenia report API (29. 10. 2026). Pred týmto dátumom sú všetky počty 0.',
    udalosti: [...names].map(name => {
      const row = byName.find(r => r.eventName === name)
      return {
        udalost: name,
        popis: EVENT_LABELS[name] ?? name,
        pocet: Number(row?.count ?? 0),
        navstevnici: Number(row?.visitors ?? 0),
        podla_ciela: pick(byTarget, name, 'eventData/ciel', 'ciel'),
        podla_pobocky: pick(byBranch, name, 'eventData/pobocka', 'pobocka'),
        podla_stranky: pick(byPage, name, 'requestPath', 'stranka'),
      }
    }).sort((a, b) => b.pocet - a.pocet),
  }
}

async function offerSection() {
  const today = localDate(new Date())
  const [dates, prices] = await withPrisma(prisma => Promise.all([
    prisma.courseDate.findMany({ where: { isActive: true }, orderBy: { startDate: 'asc' } }),
    prisma.coursePrice.findMany(),
  ]))
  const merged = { ...DEFAULT_PRICES }
  for (const p of prices) merged[p.key] = p.price
  return {
    nadchadzajuce_terminy: dates
      .filter(d => d.startDate >= today)
      .map(d => ({ pobocka: d.location, kurz: d.courseType, zaciatok: d.startDate, popis: d.description })),
    ceny_eur: merged,
  }
}

// ── Handler ──────────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'GET') return res.status(405).json({ error: 'Len GET' })

  const auth = checkKey(req)
  if (auth === 'missing-config') return res.status(503).json({ error: 'REPORT_API_KEY nie je nastavený na serveri' })
  if (auth === 'denied') return res.status(401).json({ error: 'Neplatný alebo chýbajúci API kľúč' })

  const period = resolvePeriod(req.query)
  if ('error' in period) return res.status(400).json({ error: period.error })

  const length = daysBetween(period.od, period.do) + 1
  const prevOd = addDays(period.od, -length)
  const since = startOfLocalDay(period.od)
  const until = startOfLocalDay(addDays(period.do, 1))
  const prevSince = startOfLocalDay(prevOd)

  const errors: Record<string, string> = {}
  const safe = async <T>(name: string, fn: () => Promise<T>): Promise<T | null> => {
    try { return await fn() } catch (err) {
      console.error(`[report] ${name}:`, err)
      errors[name] = err instanceof Error ? err.message : String(err)
      return null
    }
  }

  const [prihlasky, ponuka, kliknutia] = await Promise.all([
    safe('prihlasky', () => registrationsSection(since, until, prevSince, period.od, period.do)),
    safe('ponuka', () => offerSection()),
    safe('kliknutia', () => clicksSection(since, until)),
  ])
  const navstevnost = await safe('navstevnost', () =>
    trafficSection(since, until, prevSince, period.od, period.do, prihlasky?.spolu ?? null, prihlasky?.podla_pobocky ?? null))

  return res.json({
    api: {
      verzia: API_VERSION,
      klient: 'Autoškola Zvyky (SFP - SERVICE FOR PEOPLE, s.r.o.) – web zvyky.sk',
      vygenerovane: new Date().toISOString(),
      dokumentacia: 'docs/REPORT-API.md v repe NextLayerStudio/Zvyky',
    },
    obdobie: { od: period.od, do: period.do, dni: length, casova_zona: TIME_ZONE },
    predchadzajuce_obdobie: { od: prevOd, do: addDays(period.od, -1) },
    zdroje_dat: {
      prihlasky_a_ponuka: prihlasky ? 'ok – databáza webu' : 'chyba',
      navstevnost_a_kliknutia: !webAnalyticsConfigured()
        ? 'nedostupné – na serveri chýba VERCEL_ANALYTICS_TOKEN'
        : navstevnost && !('chyba' in navstevnost) ? 'ok – Vercel Web Analytics' : 'chyba',
      chyby: errors,
    },
    prihlasky,
    navstevnost,
    kliknutia,
    ponuka,
    obmedzenia_dat: [
      'Návštevník = unikátny človek v rámci dňa (Vercel nepoužíva cookies, ten istý človek v iný deň sa počíta znova). Súčet návštevníkov po dňoch preto nie je počet unikátnych ľudí za celé obdobie.',
      'Údaje o návštevnosti sú len z produkčného webu zvyky.sk, bez interných náhľadov. Vercel Analytics beží od 30. 7. 2026 – staršie obdobia majú 0, a Vercel drží najviac 366 dní dozadu.',
      'Časový rad návštevnosti (casovy_rad) je po kalendárnych dňoch v UTC (o 1–2 hodiny posunutý oproti slovenskému času); súčty za obdobie a prihlášky sú podľa slovenského času.',
      'UTM parametre (napr. ktorá konkrétna reklama) Vercel na našom pláne neposkytuje – zdroj sa určuje podľa odkazujúcej stránky (Facebook, Instagram, Google…).',
      'Reklamy z Meta (Facebook/Instagram) sa v zdrojoch ukážu ako facebook.com / m.facebook.com / instagram.com. Výdavky, dosah a zobrazenia reklám sú v Meta Ads, nie v tomto API.',
      'Prihlášky sú bez osobných údajov (žiadne mená, kontakty, rodné čísla) – len agregované údaje a anonymný zoznam.',
      'Kliknutia (sekcia kliknutia, krok 5 lievika) sa merajú od 29. 10. 2026.',
      'Kroky lievika nie sú striktne za sebou – človek môže prísť napr. z Google rovno na stránku pobočky a úvodnú stránku preskočiť.',
    ],
  })
}
