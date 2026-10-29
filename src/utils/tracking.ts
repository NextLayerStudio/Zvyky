import { track } from '@vercel/analytics'

/**
 * Every custom event the site sends to Vercel Web Analytics.
 * /api/report reads these back for client reports — rename one here and the
 * report (api/lib/reportEvents.ts) and docs/REPORT-API.md must follow.
 * Vercel keeps at most 2 properties per event on our plan: `pobocka` + `ciel`.
 */
export type TrackEvent =
  | 'vyber_pobocky'           // úvodná stránka → klik na Malacky / Bratislava
  | 'klik_prihlaska'          // klik na odkaz, ktorý vedie na online prihlášku
  | 'zaciatok_vyplnania'      // prvé vyplnené pole vo formulári prihlášky
  | 'prihlaska_odoslana'      // prihláška úspešne uložená
  | 'prihlaska_chyba'         // odoslanie zlyhalo (validácia alebo server)
  | 'klik_telefon'
  | 'klik_email'
  | 'klik_socialne_siete'
  | 'stiahnutie_dokumentu'
  | 'otvorenie_mapy'
  | 'klik_hladame_lektora'

export type Pobocka = 'Malacky' | 'Bratislava' | 'nezname'

export function pobockaFromPath(path: string): Pobocka {
  if (path.startsWith('/malacky')) return 'Malacky'
  if (path.startsWith('/bratislava')) return 'Bratislava'
  return 'nezname'
}

export function trackEvent(name: TrackEvent, props: { pobocka?: Pobocka; ciel?: string } = {}) {
  try {
    track(name, {
      pobocka: props.pobocka ?? pobockaFromPath(window.location.pathname),
      ciel: (props.ciel ?? '').slice(0, 100),
    })
  } catch {
    // Analytics must never break the page.
  }
}
