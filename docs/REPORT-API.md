# Report API – Autoškola Zvyky (zvyky.sk)

Jeden endpoint, ktorý vráti **všetky údaje pre klientsky report**: prihlášky, návštevnosť, zdroje, lievik od príchodu po odoslanie prihlášky, kliknutia a aktuálnu ponuku (termíny, ceny). Je určený pre AI agenta, ktorý z neho automaticky píše a posiela reporty klientovi.

- **Klient:** Autoškola Zvyky – SFP - SERVICE FOR PEOPLE, s.r.o. (dve pobočky: **Malacky** a **Bratislava**)
- **Web:** https://www.zvyky.sk (React + Vercel, databáza Neon Postgres)
- **Spravuje:** NextLayer Studio

---

## 1. Volanie

```
GET https://www.zvyky.sk/api/report
Authorization: Bearer <REPORT_API_KEY>
```

Namiesto `Authorization` môžeš poslať aj hlavičku `X-API-Key: <REPORT_API_KEY>`. Kľúč nikdy nedávaj do URL.

### Obdobie

| Parameter | Príklad | Význam |
|---|---|---|
| *(nič)* | `/api/report` | posledných 30 dní vrátane dneška |
| `mesiac` | `/api/report?mesiac=2026-10` | celý kalendárny mesiac – **na mesačné reporty** |
| `od` + `do` | `/api/report?od=2026-10-01&do=2026-10-15` | vlastné obdobie, oba dni vrátane |

- Dni sa počítajú v slovenskom čase (`Europe/Bratislava`).
- Najdlhšie obdobie je 366 dní (viac Vercel neuchováva).
- Ku každému obdobiu sa automaticky vypočíta **predchádzajúce obdobie rovnakej dĺžky** (napr. pre október je to 31 dní pred ním) na porovnanie.

### Príklad (curl)

```bash
curl -s -H "Authorization: Bearer $ZVYKY_REPORT_API_KEY" \
  "https://www.zvyky.sk/api/report?mesiac=2026-10" | jq .
```

### Odpovede

| Kód | Kedy |
|---|---|
| `200` | OK, JSON nižšie |
| `400` | zlé obdobie (`{"error": "..."}`) |
| `401` | chýbajúci / zlý kľúč |
| `503` | na serveri nie je nastavený `REPORT_API_KEY` |

Ak jeden zdroj dát zlyhá (napr. Vercel nedostupný), odpoveď je stále `200`, daná sekcia je `null` a dôvod je v `zdroje_dat.chyby`. **Pred písaním reportu vždy skontroluj `zdroje_dat`.**

---

## 2. Štruktúra odpovede

```
{
  api, obdobie, predchadzajuce_obdobie, zdroje_dat,
  prihlasky,      ← z databázy webu
  navstevnost,    ← z Vercel Web Analytics
  kliknutia,      ← vlastné udalosti z Vercel Web Analytics
  ponuka,         ← termíny a ceny z databázy
  obmedzenia_dat  ← čo dáta NEvedia (vždy prečítaj)
}
```

### 2.1 `obdobie`, `predchadzajuce_obdobie`, `zdroje_dat`

| Pole | Význam |
|---|---|
| `obdobie.od`, `obdobie.do` | prvý a posledný deň reportu (vrátane) |
| `obdobie.dni` | počet dní |
| `predchadzajuce_obdobie.od/do` | obdobie, s ktorým sa porovnáva (rovnaká dĺžka hneď pred) |
| `zdroje_dat.prihlasky_a_ponuka` | `ok` alebo `chyba` |
| `zdroje_dat.navstevnost_a_kliknutia` | `ok`, `chyba` alebo `nedostupné` |
| `zdroje_dat.chyby` | technický popis chyby podľa sekcie (prázdny objekt = všetko OK) |

---

### 2.2 `prihlasky` – online prihlášky na kurz

Zdroj: databáza webu. **Žiadne osobné údaje** (mená, e-maily, telefóny, rodné čísla, adresy) sa nevracajú.

**Kam prihláška putuje:** uchádzač vyplní formulár na `/malacky/registracia` alebo `/bratislava/registracia` → prihláška sa uloží do databázy → autoškola ju vidí v admin paneli `zvyky.sk/admin/registracie`, kde ju označí ako *Schválená* alebo *Zamietnutá*. Uchádzačovi sa zároveň stiahne vyplnená úradná žiadosť v PDF. **Web neposiela žiadne e-mailové notifikácie** – ani autoškole, ani uchádzačovi. Pobočka v prihláške určuje, ktorá prevádzka ju vybavuje. Toto je aj v poli `kam_prihlasky_putuju`.

| Pole | Význam |
|---|---|
| `spolu` | počet prihlášok odoslaných v období |
| `predchadzajuce_obdobie` | počet v predchádzajúcom období |
| `zmena_percent` | zmena oproti predchádzajúcemu obdobiu v % (`null`, ak predtým bolo 0) |
| `od_spustenia_spolu` | všetky prihlášky v systéme od začiatku |
| `prva_prihlaska_v_systeme` | dátum úplne prvej prihlášky (odkedy existujú dáta) |
| `priemer_za_den` | `spolu / dni` |
| `podla_pobocky` | `{ "Malacky": n, "Bratislava": n }` – chýbajúca pobočka = 0 |
| `podla_kurzu[]` | `{ kurz, pocet, podiel_percent }` zoradené od najčastejšieho |
| `podla_pobocky_a_kurzu[]` | `{ pobocka, kurz, pocet }` |
| `podla_stavu[]` | `{ stav, popis, pocet }` – `pending` = autoškola ešte nespracovala, `approved` = schválená, `rejected` = zamietnutá. **Stav je aktuálny k momentu volania**, nie k dátumu odoslania. |
| `podla_dna[]` | `{ datum, pocet }` – každý deň obdobia, aj s nulami (vhodné na graf) |
| `podla_dna_v_tyzdni[]` | `{ den, pocet }` pondelok → nedeľa |
| `podla_hodiny[]` | `{ hodina, pocet }` 0–23, slovenský čas – kedy ľudia prihlášky posielajú |
| `profil_uchadzacov.maloleti_so_zakonnym_zastupcom` | prihlášky neplnoletých (vyplnený zákonný zástupca) |
| `profil_uchadzacov.maju_kurz_prvej_pomoci` | uviedli, že už majú kurz prvej pomoci |
| `profil_uchadzacov.uz_vlastnia_inu_skupinu` | už majú vodičský preukaz inej skupiny (napr. AM, B pri motorke) |
| `profil_uchadzacov.zvolili_preferovany_termin` | vybrali si konkrétny termín začiatku kurzu |
| `profil_uchadzacov.napisali_poznamku` | vyplnili voľnú poznámku |
| `profil_uchadzacov.studuje_na_slovensku` | `{ ano, nie, neuvedene }` – `neuvedene` = prihlášky spred 21. 9. 2026, keď otázka ešte nebola |
| `profil_uchadzacov.zaklad_ziadosti[]` | `{ zaklad, pocet }` – Vodičský kurz a skúška / Osobitná skúška / Osobitný výcvik |
| `zoznam[]` | anonymný zoznam: `{ id, datum, hodina, pobocka, kurz, stav, maloletý, preferovany_termin }` |

**Kódy kurzov:** `B` = auto (osobné vozidlo do 3,5 t) · `B-EN` = kurz B v angličtine (len Bratislava, s anglickou učebnicou) · `A1` = motocykel do 125 cm³ · `A2` = motocykel do 35 kW · `A` = motocykel bez obmedzenia · `Kondičné` = kondičné jazdy (pre ľudí, čo už vodičák majú) · `Osobitný` = osobitný výcvik. Motorky (A1, A2, A) ponúka len pobočka Malacky.

---

### 2.3 `navstevnost` – návštevnosť webu

Zdroj: Vercel Web Analytics (bez cookies, rovnaké čísla ako v dashboarde Vercelu). Zapnuté od **30. 7. 2026**.

| Pole | Význam |
|---|---|
| `navstevnici` | unikátni návštevníci v období (pozri obmedzenia nižšie) |
| `zobrazenia_stranok` | počet zobrazených stránok („pozretia“) |
| `zobrazeni_na_navstevnika` | koľko stránok si človek v priemere pozrel |
| `predchadzajuce_obdobie` | `{ navstevnici, zobrazenia }` za predchádzajúce obdobie |
| `zmena_navstevnikov_percent` | zmena návštevníkov v % |
| `konverzia_navstevnik_na_prihlasku_percent` | prihlášky / návštevníci × 100 – **hlavné číslo úspešnosti webu** |
| `casovy_rad_granularita` | `den` (obdobie ≤ 92 dní), `tyzden` (≤ 182 dní), `mesiac` (dlhšie) |
| `casovy_rad[]` | `{ od, navstevnici, zobrazenia }` – začiatok dňa / týždňa / mesiaca |
| `lievik[]` | cesta návštevníka k prihláške, pozri nižšie |
| `pobocky[]` | to isté rozdelené podľa pobočky, pozri nižšie |
| `rozcestnik_tree_navstevnici` | návštevníci stránky `/tree` (skrytý rozcestník s odkazmi na Instagram, Facebook a web – používa sa ako link na sociálnych sieťach) |
| `stranky[]` | `{ cesta, nazov, navstevnici, zobrazenia }` – najnavštevovanejšie stránky, `nazov` je ľudský popis |
| `zdroje[]` | `{ zdroj, navstevnici, zobrazenia, podiel_percent }` – odkiaľ ľudia prišli, zlúčené (Facebook = facebook.com + m.facebook.com + l.facebook.com…) |
| `zdroje_detail[]` | to isté po jednotlivých doménach, bez zlučovania |
| `zariadenia[]` | `mobile` / `desktop` / `tablet` |
| `krajiny[]` | ISO kód krajiny (`SK`, `CZ`, …) |
| `prehliadace[]`, `operacne_systemy[]` | technické rozdelenie |

Polia v `zariadenia`, `krajiny`, `prehliadace`, `operacne_systemy`, `zdroje_detail` majú tvar `{ hodnota, navstevnici, zobrazenia, podiel_navstevnikov_percent }`.

#### Lievik (`lievik[]`)

Každý krok: `{ krok, popis, navstevnici, konverzia_z_predosleho_kroku_percent, konverzia_zo_vsetkych_navstevnikov_percent }`.

| Krok | Čo meria |
|---|---|
| `1_uvodna_stranka` | prišli na `zvyky.sk/` – stránka „Kde chceš zahájiť jazdu?“ s výberom pobočky. **Sem vedú platené reklamy na Facebooku a Instagrame.** |
| `2_web_pobocky` | pokračovali na ľubovoľnú stránku pobočky Malacky alebo Bratislava |
| `3_kurzy` | pozreli si stránku s kurzami (prehľad alebo detail kurzu) |
| `4_formular` | otvorili online prihlášku |
| `5_zacali_vyplnat` | začali vypĺňať formulár (udalosť `zaciatok_vyplnania`; meria sa od 29. 10. 2026, predtým `null`/0) |
| `6_odoslane` | odoslané prihlášky (z databázy) |

**Ako to čítať:** najväčší pokles je zvyčajne medzi krokom 1 a 2 – väčšina ľudí z reklamy vidí len výber pobočky a odíde. To je kľúčové zistenie pre odporúčania (napr. smerovať reklamy priamo na stránku pobočky). Kroky nie sú striktne za sebou: kto príde z Google rovno na `/malacky`, krok 1 preskočí.

#### Pobočky (`pobocky[]`)

`{ pobocka, navstevnici_webu_pobocky, zobrazenia_stranok, pozreli_kurzy, otvorili_prihlasku, odoslane_prihlasky, konverzia_navstevnik_na_prihlasku_percent }` – lievik zvlášť pre Malacky a Bratislavu.

---

### 2.4 `kliknutia` – čo ľudia na webe robili

Zdroj: vlastné udalosti vo Vercel Web Analytics, **merané od 29. 10. 2026**.

`kliknutia.udalosti[]`: `{ udalost, popis, pocet, navstevnici, podla_ciela[], podla_pobocky[], podla_stranky[] }`

- `pocet` = koľkokrát sa to stalo, `navstevnici` = koľko rôznych ľudí to urobilo
- `podla_ciela[]` = `{ ciel, pocet, navstevnici }` – na čo presne klikli (číslo, e-mail, súbor, kurz…)
- `podla_pobocky[]` = `{ pobocka, … }` – na webe ktorej pobočky (`nezname` = úvodná stránka / rozcestník)
- `podla_stranky[]` = `{ stranka, … }` – na ktorej stránke sa to stalo

| `udalost` | Čo znamená | `ciel` obsahuje |
|---|---|---|
| `vyber_pobocky` | na úvodnej stránke klikol na Malacky / Bratislava | názov pobočky |
| `klik_prihlaska` | klikol na tlačidlo / odkaz, ktorý vedie na online prihlášku | `kurz B`, `kurz A1`… alebo `kurz nezvolený` |
| `zaciatok_vyplnania` | začal vypĺňať prihlášku (prvé pole) | predvolený kurz |
| `prihlaska_odoslana` | prihláška úspešne odoslaná | kurz |
| `prihlaska_chyba` | odoslanie zlyhalo | `nevyplnené: <polia>` alebo `chyba servera` – ukazuje, kde ľudia vo formulári uviaznu |
| `klik_telefon` | klikol na telefónne číslo (na mobile = hovor) | telefónne číslo |
| `klik_email` | klikol na e-mail | e-mailová adresa |
| `klik_socialne_siete` | prekliknutie na Facebook / Instagram | `facebook` / `instagram` |
| `stiahnutie_dokumentu` | otvoril / stiahol dokument | názov súboru (`zvyky_tlaciva.pdf` = tlačivá, `dokument.webp` = vzor dokladu o vzdelaní) |
| `otvorenie_mapy` | otvoril mapu s polohou autoškoly | – |
| `klik_hladame_lektora` | klikol na oznam „Hľadáme nového lektora“ | – |

**Telefónne čísla a e-maily na webe:**
- Bratislava: `+421905556677`, `zvykyba@gmail.com`
- Malacky: `+421905748441`, `+421918472651`, `zvykyautoskola@gmail.com`

Kliknutia na telefón a e-mail sú dôležité – veľa ľudí sa autoškole ozve telefonicky namiesto online prihlášky. V reporte ich rátaj ako **kontakty / záujem** popri prihláškach.

---

### 2.5 `ponuka`

| Pole | Význam |
|---|---|
| `nadchadzajuce_terminy[]` | `{ pobocka, kurz, zaciatok, popis }` – aktívne termíny kurzov od dnes ďalej |
| `ceny_eur` | aktuálne ceny v €, kľúč `pobocka_kurz_variant` (napr. `malacky_B_student` = študentská cena B v Malackách, `bratislava_B_friend` = cena B „priveď priateľa“ v Bratislave, `bratislava_B_english` = kurz B v angličtine). Starý kľúč `bratislava_B_welcome` sa už na webe nepoužíva. |

---

## 3. Obmedzenia dát (`obmedzenia_dat`)

API ich vracia v každej odpovedi. Najdôležitejšie:

1. **Návštevník** = unikátny človek v rámci jedného dňa (Vercel nepoužíva cookies). Súčet z `casovy_rad` je preto vyšší ako `navstevnici` za obdobie – v reporte používaj `navstevnici`.
2. **UTM parametre** (ktorá konkrétna reklama priniesla návštevu) na našom pláne nie sú. Zdroj je len podľa odkazujúcej stránky.
3. **Reklamy:** výdavky, dosah, zobrazenia a kliknutia reklám nie sú v tomto API – sú v Meta Ads (reklamný účet NextLayer Studio, kampaň Zvyky). Návštevy z reklám sa tu ukážu ako zdroj Facebook / Instagram.
4. `casovy_rad` je po dňoch v UTC (posun 1–2 h oproti SK času); ostatné čísla sú v slovenskom čase.
5. Vercel Analytics beží od 30. 7. 2026; kliknutia od 29. 10. 2026; otázka „študuje na Slovensku“ od 21. 9. 2026.

---

## 4. Ako z toho písať report (odporúčanie pre AI)

Drž sa šablóny NLS „starostlivosť o klientov“: čísla patria do PDF prílohy, text e-mailu je krátky. Odporúčané poradie čísel:

1. **Výsledok:** počet prihlášok (`prihlasky.spolu`) + zmena oproti minulému obdobiu, rozdelenie podľa pobočky a kurzu.
2. **Záujem mimo formulára:** kliknutia na telefón a e-mail (`klik_telefon`, `klik_email`).
3. **Návštevnosť:** návštevníci, zobrazenia, zmena, zariadenia (prevažne mobil).
4. **Odkiaľ ľudia prišli:** `navstevnost.zdroje` (Facebook / Instagram = hlavne reklamy, Google = vyhľadávanie).
5. **Lievik:** kde ľudia odpadávajú a konverzia návštevník → prihláška.
6. **Najnavštevovanejšie stránky a kurzy.**
7. **Odporúčania** vyplývajúce z dát.

Pravidlá: plná slovenská diakritika, vykanie klientovi, percentá zaokrúhľuj na celé čísla, nevymýšľaj čísla, ktoré v odpovedi nie sú, a ak je sekcia `null`, napíš, že údaje za toto obdobie nie sú dostupné.

---

## 5. Technické poznámky (pre vývojárov)

- Kód: `api/report.ts`, pomocné `api/lib/webAnalytics.ts`, `api/lib/time.ts`, `api/lib/prices.ts`.
- Meranie kliknutí na webe: `src/components/ClickTracker.tsx` (jeden globálny listener, odkazy sa rozpoznajú podľa `href`; ľubovoľný prvok sa dá merať atribútom `data-track="nazov_udalosti"`) a `src/utils/tracking.ts` (zoznam udalostí). Formulár prihlášky posiela udalosti priamo v `src/pages/Registracia.tsx`.
- Pri pridaní novej udalosti ju doplň do `TrackEvent` v `src/utils/tracking.ts`, do `EVENT_LABELS` v `api/report.ts` a do tabuľky v tomto dokumente.
- Env premenné na Verceli: `REPORT_API_KEY` (kľúč pre volajúceho), `VERCEL_ANALYTICS_TOKEN` (Vercel token na čítanie analytiky). Voliteľne `VERCEL_ANALYTICS_TEAM_ID`, `VERCEL_ANALYTICS_PROJECT_ID`.
- Endpoint číta z databázy len neosobné stĺpce (`select` v `registrationsSection`). Pri úpravách to zachovaj – výstup ide externému AI.
