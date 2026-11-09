import { Link, useSearchParams } from 'react-router-dom'
import { useCourseData } from '../../context/CourseDataContext'
import VzdelanieNotice from '../../components/VzdelanieNotice'
import CoursePrice from '../../components/CoursePrice'

type Lang = 'en' | 'sk'

const TEXT = {
  en: {
    switchLabel: 'Slovensky',
    switchLang: 'sk' as Lang,
    title: 'Course B in English',
    subtitle: 'The standard group B course, taught in English, includes theory lessons and practical driving lessons.',
    theory: 'Theory',
    practice: 'Practice',
    price: 'Price',
    hours: 'hours',
    hoursShort: 'hrs',
    details: 'Course details',
    introLead: 'Want to get your driving licence calmly and without unnecessary stress?',
    introBody: 'The standard group B course includes theory lessons, driving lessons and a first aid course. Everything you need is included in the price. Our experienced instructors will guide you through every step so you are well prepared for the exam and feel confident.',
    introLicence: 'The course prepares you for a group B driving licence, which allows you to drive passenger vehicles up to 3.5 tonnes.',
    textbookTitle: 'English textbook included',
    textbookBody: 'The whole course is taught in English and you will receive an English textbook to study the traffic rules and prepare for the theory test.',
    vehiclesTitle: 'Which vehicles you can drive',
    vehicles: [
      ['BI', 'heavy quadricycles (L7e)'],
      ['B', 'passenger vehicles up to 3.5 t'],
      ['AM', 'small motorcycles up to 50 cm³'],
    ],
    phase1: 'Phase 1: Theory',
    phase1Total: '(32 hours in total)',
    lessonNote: '(1 lesson = 45 minutes)',
    theoryItems: [
      ['Road traffic rules', 20],
      ['Vehicle knowledge and maintenance', 2],
      ['Theory of driving', 3],
      ['Safe driving principles', 4],
      ['Revision and summary', 3],
    ],
    phase2: 'Phase 2: Practical training',
    phase2Total: '(38 hours / 1710 minutes in total)',
    phase2Body: 'You will take your driving lessons in the cars from our fleet.',
    practiceItems: [
      ['Training ground', 4],
      ['Driving in traffic', 28],
      ['Flexi time for improvement', 6],
    ],
    total: 'Total',
    firstAidTitle: 'First aid course',
    firstAidBody: 'Before the exam you also need to complete a first aid course, and we are happy to help you with it.',
    feeTitle: 'Administrative fee (stamp)',
    feeBody: (
      <>
        The administrative fee (stamp) is not included in the course price and is paid at the end of the course. For group B the fee is <strong className="text-black">50 €</strong>.
      </>
    ),
    feeNote: '* The administrative fee may change according to current regulations',
    back: 'Back to courses',
  },
  sk: {
    switchLabel: 'English',
    switchLang: 'en' as Lang,
    title: 'Kurz B v angličtine',
    subtitle: 'Štandardný kurz skupiny B v angličtine obsahuje teoretickú prípravu a praktické jazdy.',
    theory: 'Teória',
    practice: 'Prax',
    price: 'Cena',
    hours: 'hodín',
    hoursShort: 'hod.',
    details: 'Podrobnosti kurzu',
    introLead: 'Chceš vodičák na auto zvládnuť pokojne a bez zbytočného stresu?',
    introBody: 'Štandardný kurz skupiny B obsahuje teoretickú prípravu, praktické jazdy aj kurz prvej pomoci. Všetko potrebné máš zahrnuté v cene. Naši skúsení inštruktori ťa prevedú každým krokom tak, aby si sa na skúšku pripravil optimálne a bez obáv.',
    introLicence: 'Náš kurz ťa pripraví na získanie vodičského oprávnenia skupiny B, ktoré ti umožní riadiť osobné vozidlá do 3,5 tony.',
    textbookTitle: 'Anglická učebnica v cene',
    textbookBody: 'Celý kurz prebieha v angličtine a dostaneš anglickú učebnicu, z ktorej sa naučíš pravidlá cestnej premávky a pripravíš sa na teoretický test.',
    vehiclesTitle: 'Pre ktoré vozidlá získavaš oprávnenie',
    vehicles: [
      ['BI', 'ťažké štvorkolky (L7e)'],
      ['B', 'osobné vozidlá do 3,5 t'],
      ['AM', 'malé motocykle do 50 cm³'],
    ],
    phase1: '1. fáza: Teoretická príprava',
    phase1Total: '(spolu 32 hodín)',
    lessonNote: '(1 vyučovacia hodina = 45 minút)',
    theoryItems: [
      ['Predpisy o cestnej premávke', 20],
      ['Náuka o vozidlách a údržba', 2],
      ['Teória vedenia vozidla', 3],
      ['Zásady bezpečnej jazdy', 4],
      ['Opakovanie a súhrn', 3],
    ],
    phase2: '2. fáza: Praktický výcvik',
    phase2Total: '(spolu 38 hodín / 1710 minút)',
    phase2Body: 'Praktické jazdy absolvuješ na našich vozidlách z vozového parku.',
    practiceItems: [
      ['Cvičisko', 4],
      ['Jazda v premávke', 28],
      ['Flexi čas na zdokonalenie', 6],
    ],
    total: 'Spolu',
    firstAidTitle: 'Kurz prvej pomoci',
    firstAidBody: 'Pred skúškou musíš absolvovať aj kurz prvej pomoci s ktorým ti radi pomôžeme.',
    feeTitle: 'Správny poplatok (kolok)',
    feeBody: (
      <>
        Správny poplatok (kolok) nie je zahrnutý v cene kurzu a hradíš ho na konci kurzu. Pre skupinu B je správny poplatok <strong className="text-black">50 €</strong>.
      </>
    ),
    feeNote: '* Správny poplatok sa môže meniť podľa aktuálnych predpisov',
    back: 'Späť na kurzy',
  },
}

const HourList = ({ items, total, unit, totalLabel }: {
  items: (string | number)[][]
  total: string
  unit: string
  totalLabel: string
}) => (
  <div className="bg-white rounded-2xl shadow-lg p-6 md:p-8">
    <ul className="space-y-4">
      {items.map(([label, hrs]) => (
        <li key={label} className="flex justify-between items-start gap-4 pb-4 border-b border-gray-100 last:border-0">
          <span className="text-gray-700 flex-1">{label}</span>
          <span className="font-bold text-black text-right">{hrs} {unit}</span>
        </li>
      ))}
      <li className="flex justify-between items-start gap-4 pt-4 border-t-2 border-zvyky-blue">
        <span className="text-gray-900 font-bold flex-1">{totalLabel}</span>
        <span className="font-bold text-zvyky-blue text-xl text-right">{total}</span>
      </li>
    </ul>
  </div>
)

const BratislavaKurzBEnglish = () => {
  const { prices } = useCourseData()
  const [searchParams, setSearchParams] = useSearchParams()
  const lang: Lang = searchParams.get('lang') === 'sk' ? 'sk' : 'en'
  const t = TEXT[lang]

  const switchLang = () => {
    setSearchParams(t.switchLang === 'en' ? {} : { lang: t.switchLang }, { replace: true })
  }

  return (
    <div className="min-h-screen bg-gray-50" lang={lang}>
      <section className="py-12 md:py-16">
        <div className="container mx-auto px-4 sm:px-6 md:px-8 lg:px-16 max-w-5xl">
          {/* Language switch */}
          <div className="flex justify-end mb-6">
            <button
              type="button"
              onClick={switchLang}
              lang={t.switchLang}
              className="inline-flex items-center gap-2 border-2 border-zvyky-blue text-zvyky-blue hover:bg-zvyky-blue hover:text-white px-4 py-2 rounded-xl transition-all font-semibold text-sm font-albert"
            >
              <span className="text-xs font-extrabold uppercase">{t.switchLang}</span>
              {t.switchLabel}
            </button>
          </div>

          {/* Header */}
          <div className="mb-12 md:mb-16">
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-black mb-6 font-inter">{t.title}</h1>
            <p className="text-lg md:text-xl text-gray-700 max-w-4xl leading-relaxed mb-8">
              {t.subtitle}
            </p>

            {/* Key Info Boxes */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
              <div className="bg-white rounded-2xl shadow-lg p-6 border-l-4 border-zvyky-blue">
                <div className="text-sm font-semibold uppercase tracking-wide mb-2 text-gray-600">{t.theory}</div>
                <div className="text-3xl md:text-4xl font-bold text-black">32 {t.hours}</div>
              </div>
              <div className="bg-white rounded-2xl shadow-lg p-6 border-l-4 border-blue-500">
                <div className="text-sm font-semibold uppercase tracking-wide mb-2 text-gray-600">{t.practice}</div>
                <div className="text-3xl md:text-4xl font-bold text-black">38 {t.hours}</div>
              </div>
              <div className="bg-gradient-to-br from-zvyky-blue to-blue-600 rounded-2xl shadow-lg p-6 text-white">
                <div className="text-sm font-semibold uppercase tracking-wide mb-2 text-white/90">{t.price}</div>
                <div className="text-3xl md:text-4xl font-bold">
                  <CoursePrice amount={prices.bratislava_B_english} suffix=" €" />
                </div>
              </div>
            </div>
          </div>

          <h2 className="text-3xl md:text-4xl font-bold text-black mb-8 md:mb-12 font-inter">{t.details}</h2>

          {/* Introduction */}
          <div className="space-y-6 mb-12">
            <p className="text-xl md:text-2xl font-semibold text-gray-800">{t.introLead}</p>
            <p className="text-base md:text-lg text-gray-700 leading-relaxed">{t.introBody}</p>
            <p className="text-base md:text-lg text-gray-700 leading-relaxed">{t.introLicence}</p>
          </div>

          {/* English textbook */}
          <div className="bg-orange-50 border-2 border-orange-200 rounded-2xl shadow-lg p-6 md:p-8 mb-12 flex items-start gap-4">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-orange-500 text-white shrink-0" aria-hidden>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </span>
            <div>
              <h3 className="text-xl md:text-2xl font-bold text-black mb-2 font-inter">{t.textbookTitle}</h3>
              <p className="text-base md:text-lg text-gray-700 leading-relaxed">{t.textbookBody}</p>
            </div>
          </div>

          {/* Vehicle Categories */}
          <div className="bg-white rounded-2xl shadow-lg p-6 md:p-8 mb-12">
            <h3 className="text-xl md:text-2xl font-bold text-black mb-4 font-inter">{t.vehiclesTitle}</h3>
            <ul className="space-y-2 text-gray-700">
              {t.vehicles.map(([code, desc]) => (
                <li key={code} className="flex items-start gap-3">
                  <span className="text-zvyky-blue font-bold mt-1">•</span>
                  <span><strong className="text-black">{code}</strong> - {desc}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Phase 1: Theoretical Preparation */}
          <div className="mb-12">
            <h3 className="text-2xl md:text-3xl font-bold text-black mb-2 font-inter">{t.phase1}</h3>
            <p className="text-sm text-gray-600 mb-6">{t.phase1Total}</p>
            <p className="text-sm text-gray-600 mb-6 italic">{t.lessonNote}</p>
            <HourList items={t.theoryItems} total={`32 ${t.hours}`} unit={t.hoursShort} totalLabel={t.total} />
          </div>

          {/* Phase 2: Practical Training */}
          <div className="mb-12">
            <h3 className="text-2xl md:text-3xl font-bold text-black mb-2 font-inter">{t.phase2}</h3>
            <p className="text-sm text-gray-600 mb-6">{t.phase2Total}</p>
            <p className="text-base md:text-lg text-gray-700 leading-relaxed mb-6">{t.phase2Body}</p>
            <HourList items={t.practiceItems} total={`38 ${t.hours}`} unit={t.hoursShort} totalLabel={t.total} />
          </div>

          {/* First Aid Course */}
          <div className="bg-gradient-to-br from-green-50 to-blue-50 rounded-2xl shadow-lg p-6 md:p-8 mb-12">
            <h3 className="text-xl md:text-2xl font-bold text-black mb-4 font-inter">{t.firstAidTitle}</h3>
            <p className="text-base md:text-lg text-gray-700 leading-relaxed">{t.firstAidBody}</p>
          </div>

          {/* Education requirement */}
          <div className="mb-12">
            <VzdelanieNotice lang={lang} />
          </div>

          {/* Administrative Fee */}
          <div className="bg-yellow-50 border-2 border-yellow-200 rounded-2xl shadow-lg p-6 md:p-8 mb-12">
            <h3 className="text-xl md:text-2xl font-bold text-black mb-4 font-inter">{t.feeTitle}</h3>
            <p className="text-base md:text-lg text-gray-700 leading-relaxed mb-4">{t.feeBody}</p>
            <p className="text-sm text-gray-600">{t.feeNote}</p>
          </div>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              to="/bratislava/kurzy"
              className="border-2 border-zvyky-blue text-zvyky-blue hover:bg-zvyky-blue hover:text-white px-8 py-4 rounded-xl transition-all font-semibold uppercase text-center font-albert"
            >
              {t.back}
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}

export default BratislavaKurzBEnglish
