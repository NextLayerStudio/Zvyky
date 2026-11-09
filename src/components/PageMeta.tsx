import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

// Titulok, popis a canonical pre každú podstránku (kvôli Googlu a Mapám).
const BA = 'Bratislava – Záhradnícka, Ružinov'
const MA = 'Malacky'

const META: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'Autoškola Zvyky – autoškola Bratislava (Ružinov) a Malacky',
    description: 'Autoškola Zvyky – vodičský preukaz v Bratislave na Záhradníckej ulici v Ružinove a v Malackách. Kurzy, kondičné jazdy a online prihláška.',
  },
  '/bratislava': {
    title: `Autoškola Zvyky ${BA}`,
    description: 'Autoškola v Bratislave na Záhradníckej 46 v Ružinove. Vodičský preukaz skupiny B, kondičné jazdy, moderná učebňa a online prihláška na kurz.',
  },
  '/bratislava/kurzy': {
    title: `Kurzy vodičského preukazu | Autoškola Zvyky ${BA}`,
    description: 'Kurzy autoškoly Zvyky v Bratislave: vodičský preukaz skupiny B a kondičné jazdy. Termíny kurzov a ceny.',
  },
  '/bratislava/kurzy/b': {
    title: `Vodičák skupiny B v Bratislave | Autoškola Zvyky`,
    description: 'Kurz vodičského preukazu skupiny B v autoškole Zvyky na Záhradníckej ulici v Bratislave. Priebeh kurzu, cena a prihláška.',
  },
  '/bratislava/kurzy/b-en': {
    title: `Driving licence B in English, Bratislava | Autoškola Zvyky`,
    description: 'Group B driving course in English at Autoškola Zvyky, Záhradnícka street, Bratislava. English textbook included. Course details and price.',
  },
  '/bratislava/vozidla': {
    title: `Výcvikové vozidlá | Autoškola Zvyky ${BA}`,
    description: 'Autá, na ktorých sa v autoškole Zvyky v Bratislave učíte šoférovať.',
  },
  '/bratislava/dokumenty': {
    title: `Dokumenty na stiahnutie | Autoškola Zvyky Bratislava`,
    description: 'Dokumenty potrebné ku kurzu v autoškole Zvyky v Bratislave.',
  },
  '/bratislava/kontakt': {
    title: `Kontakt | Autoškola Zvyky ${BA}`,
    description: 'Autoškola Zvyky, Záhradnícka 4882/46, 821 08 Bratislava. Telefón 0905 55 66 77, e-mail zvykyba@gmail.com.',
  },
  '/bratislava/registracia': {
    title: `Prihláška na kurz | Autoškola Zvyky Bratislava`,
    description: 'Online prihláška do autoškoly Zvyky v Bratislave.',
  },
  '/malacky': {
    title: `Autoškola Zvyky ${MA}`,
    description: 'Autoškola v Malackách na Záhoráckej ulici. Vodičský preukaz skupín B, A1, A2 a A, kondičné jazdy a online prihláška.',
  },
  '/malacky/kurzy': {
    title: `Kurzy vodičského preukazu | Autoškola Zvyky ${MA}`,
    description: 'Kurzy autoškoly Zvyky v Malackách: skupiny B, A1, A2, A a kondičné jazdy.',
  },
  '/malacky/kurzy/b': {
    title: `Vodičák skupiny B v Malackách | Autoškola Zvyky`,
    description: 'Kurz vodičského preukazu skupiny B v autoškole Zvyky v Malackách.',
  },
  '/malacky/kurzy/a1': {
    title: `Vodičák skupiny A1 v Malackách | Autoškola Zvyky`,
    description: 'Kurz vodičského preukazu na motorku skupiny A1 v autoškole Zvyky v Malackách.',
  },
  '/malacky/kurzy/a2': {
    title: `Vodičák skupiny A2 v Malackách | Autoškola Zvyky`,
    description: 'Kurz vodičského preukazu na motorku skupiny A2 v autoškole Zvyky v Malackách.',
  },
  '/malacky/kurzy/a': {
    title: `Vodičák skupiny A v Malackách | Autoškola Zvyky`,
    description: 'Kurz vodičského preukazu na motorku skupiny A v autoškole Zvyky v Malackách.',
  },
  '/malacky/vozidla': {
    title: `Výcvikové vozidlá | Autoškola Zvyky ${MA}`,
    description: 'Autá a motorky, na ktorých sa v autoškole Zvyky v Malackách učíte jazdiť.',
  },
  '/malacky/dokumenty': {
    title: `Dokumenty na stiahnutie | Autoškola Zvyky ${MA}`,
    description: 'Dokumenty potrebné ku kurzu v autoškole Zvyky v Malackách.',
  },
  '/malacky/kontakt': {
    title: `Kontakt | Autoškola Zvyky ${MA}`,
    description: 'Autoškola Zvyky, Záhorácka 52/24, 901 01 Malacky. Telefón 0905 748 441, e-mail zvykyautoskola@gmail.com.',
  },
  '/malacky/registracia': {
    title: `Prihláška na kurz | Autoškola Zvyky ${MA}`,
    description: 'Online prihláška do autoškoly Zvyky v Malackách.',
  },
}

function setTag(selector: string, create: () => HTMLElement, attr: string, value: string) {
  let el = document.head.querySelector(selector) as HTMLElement | null
  if (!el) {
    el = create()
    document.head.appendChild(el)
  }
  el.setAttribute(attr, value)
}

export default function PageMeta() {
  const { pathname } = useLocation()

  useEffect(() => {
    const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname
    const meta = META[path] ?? META['/']
    document.title = meta.title
    setTag('meta[name="description"]', () => {
      const m = document.createElement('meta')
      m.setAttribute('name', 'description')
      return m
    }, 'content', meta.description)
    setTag('link[rel="canonical"]', () => {
      const l = document.createElement('link')
      l.setAttribute('rel', 'canonical')
      return l
    }, 'href', `https://www.zvyky.sk${path === '/' ? '/' : path}`)
  }, [pathname])

  return null
}
