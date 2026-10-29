import { useEffect } from 'react'
import { pobockaFromPath, trackEvent, type TrackEvent } from '../utils/tracking'

/**
 * One document-level listener that turns clicks into analytics events, so
 * individual pages don't need tracking code. Elements can opt in explicitly
 * with data-track="<event>" (and optional data-track-ciel="..."); otherwise
 * links are classified by their href.
 */
function classifyLink(href: string, currentPath: string): { name: TrackEvent; ciel: string; pobocka?: 'Malacky' | 'Bratislava' } | null {
  if (href.startsWith('tel:')) return { name: 'klik_telefon', ciel: href.slice(4) }
  if (href.startsWith('mailto:')) return { name: 'klik_email', ciel: href.slice(7) }

  let url: URL
  try { url = new URL(href, window.location.origin) } catch { return null }

  if (url.origin !== window.location.origin) {
    const host = url.hostname.replace(/^www\./, '')
    if (host.includes('facebook')) return { name: 'klik_socialne_siete', ciel: 'facebook' }
    if (host.includes('instagram')) return { name: 'klik_socialne_siete', ciel: 'instagram' }
    if (host.includes('tiktok')) return { name: 'klik_socialne_siete', ciel: 'tiktok' }
    return null
  }

  const path = url.pathname
  if (/\.(pdf|docx?)$/i.test(path) || path === '/images/dokument.webp') {
    return { name: 'stiahnutie_dokumentu', ciel: decodeURIComponent(path.split('/').pop() || path) }
  }
  if (path.endsWith('/registracia')) {
    return { name: 'klik_prihlaska', ciel: `kurz ${url.searchParams.get('kurz') || 'nezvolený'}`, pobocka: pobockaFromPath(path) as 'Malacky' | 'Bratislava' }
  }
  if (currentPath === '/' && (path === '/malacky' || path === '/bratislava')) {
    const pobocka = path === '/malacky' ? 'Malacky' : 'Bratislava'
    return { name: 'vyber_pobocky', ciel: pobocka, pobocka }
  }
  return null
}

const ClickTracker = () => {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null
      if (!target?.closest) return
      const currentPath = window.location.pathname
      if (currentPath.startsWith('/admin')) return

      const explicit = target.closest<HTMLElement>('[data-track]')
      if (explicit) {
        trackEvent(explicit.dataset.track as TrackEvent, { ciel: explicit.dataset.trackCiel })
        return
      }

      const link = target.closest<HTMLAnchorElement>('a[href]')
      if (!link) return
      const hit = classifyLink(link.getAttribute('href') || '', currentPath)
      if (hit) trackEvent(hit.name, { ciel: hit.ciel, pobocka: hit.pobocka })
    }
    document.addEventListener('click', onClick, { capture: true })
    return () => document.removeEventListener('click', onClick, { capture: true })
  }, [])

  return null
}

export default ClickTracker
