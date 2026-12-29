# Plan de reorganizare — Școala de șah

**30 decembrie 2026 · Propunere, bazată pe commitul `eb3f7fb`**

Scopul este ca un programator care preia proiectul să găsească repede codul unei funcționalități, să îl modifice și să verifice rezultatul. Comportamentul aplicației, designul, conținutul educațional și progresul copilului rămân neschimbate.

## 1. Situația actuală

Aplicația este un site static, fără build și fără dependențe instalate. `index.html` încarcă 10 scripturi clasice, care împart variabile globale.

| Fișier | Linii | Constatare |
|---|---:|---|
| `app.js` | 1.045 | Problema principală. Navigarea, ecranele, lecțiile, partida, raportul și salvarea stau într-un singur bloc. |
| `data.js` | 1 | Lecțiile de tactică și problemele săptămânale sunt pe o singură linie de 53 KB. Un text de lecție este greu de editat și de revizuit. |
| `index.html` | 67 | Conține tot CSS-ul, în patru blocuri `<style>`, și desenele pieselor. |
| `ai.js` | 413 | Motorul. Are un singur punct de intrare (`search`), nu folosește DOM și are teste proprii. |
| `training.js`, `board.js`, `progress.js` | 315, 165, 59 | Deja separate, cu responsabilități clare. |
| `openings.js`, `endings.js` | 285, 184 | Conținut lizibil, ușor de editat. |
| `practice.js` | 1 | Generat de `generate.cjs`. Nu se editează manual. |
| `chess.js` | 1.772 | Bibliotecă externă, cu o singură adăugire locală: `searchPosition`. |

**Referința este deja stabilită.** Toate cele cinci suite trec, în aproximativ 12 secunde în total. Generatorul rulat din nou produce un `practice.js` identic cu cel din repo.

## 2. Constrângeri

1. **Aplicația se deschide direct din `index.html`, prin `file://`.** Chrome blochează modulele ES în acest mod. Rămân scripturile clasice.
2. **`index.html` rămâne în rădăcină.** GitHub Pages publică rădăcina ramurii `main`. În plus, unele browsere leagă salvările de calea fișierului local, deci mutarea paginii poate ascunde progresul.
3. **Orice push pe `main` ajunge la copil.** Publicarea este automată și nu așteaptă testele. Fiecare etapă trebuie să lase aplicația funcțională.
4. **Scripturile au versiune în adresă (`?v=…`).** `test-practice.cjs` o calculează din conținutul scripturilor și afișează valoarea corectă când diferă. Se actualizează la fiecare modificare de script.
5. **Desenele pieselor rămân în `index.html`.** Referințele SVG către un fișier extern nu sunt sigure prin `file://`.

## 3. Structura țintă

```text
sah-mat/
├── index.html
├── styles.css
├── package.json            doar comenzi, fără dependențe
├── README.md
├── CODE_REVIEW_QA.md
├── src/
│   ├── app.js              pornire, navigare, acasă, liste, progres, sunet
│   ├── state.js            citirea, scrierea și starea salvată
│   ├── lessons.js          serii, lecții pas cu pas, mat regelui singur
│   ├── play.js             partida cu robotul
│   ├── parent.js           ecranul și raportul pentru părinte
│   ├── training.js
│   ├── progress.js
│   ├── board.js
│   └── ai.js
├── data/
│   ├── weeks.js            cele 65 de probleme săptămânale
│   ├── tactics.js          cele 8 lecții de tactică, pe mai multe linii
│   ├── practice.js         generat
│   ├── openings.js
│   └── endings.js
├── vendor/
│   └── chess.js
├── tools/
│   ├── generate.cjs
│   └── benchmark-elo.cjs
├── tests/
│   ├── test-practice.cjs
│   ├── test-openings.cjs
│   ├── test-endings.cjs
│   ├── test-engine.cjs
│   └── audit-practice.cjs
└── .github/workflows/test.yml
```

## 4. Etape

Fiecare etapă este un pull request separat. Mutările de fișiere, extragerile de cod și redenumirile nu se amestecă în același commit.

### Etapa 1 — Comandă unică și verificare automată

- `package.json` cu `npm test`, care rulează cele cinci suite, plus `npm run generate` și `npm run benchmark`.
- Un workflow GitHub Actions care rulează `npm test` la push și la pull request. Nu există dependențe de instalat.

**Gata când** `npm test` trece local și în GitHub Actions.

### Etapa 2 — Mutarea fișierelor

Doar `git mv` și actualizarea căilor, fără alte schimbări. `data.js` devine `data/weeks.js`, iar lecțiile rămân în el până la etapa 3.

| Loc | Ce se schimbă |
|---|---|
| `index.html` | Cele 10 căi și versiunea |
| `ai.js` | `importScripts` trece la `../vendor/chess.js`; calea este relativă la Worker |
| `app.js` | Adresa de rezervă a motorului devine `src/ai.js` |
| `generate.cjs`, `benchmark-elo.cjs` | Căile de citire și scriere |
| Teste | Căile și comparațiile după nume, de exemplu `file === 'app.js'` |
| `test-engine.cjs` | Valoarea așteptată pentru `importScripts` |

**Gata când** testele trec, `npm run generate` nu modifică `practice.js`, iar robotul răspunde pe GitHub Pages cu Worker și prin `file://`.

GitHub Pages păstrează paginile în cache 10 minute. Imediat după publicare, o pagină veche poate cere fișiere mutate. Reîncărcarea după expirarea cache-ului rezolvă problema.

### Etapa 3 — Lecțiile de tactică, ușor de editat

- Cele 8 lecții trec din `weeks.js` în `data/tactics.js`, pe mai multe linii, în stilul din `openings.js`.
- Titlurile seriilor („Calul atacă două piese”, „Șah cu calul” etc.) trec din `app.js` în lecția corespunzătoare.
- `generate.cjs` citește acum `data.js` ca JSON, prin tăierea textului la poziții fixe. Va încărca ambele fișiere cu `vm`, ca testele.

**Gata când** `practice.js` regenerat este identic, iar lecțiile comparate înainte și după diferă numai prin titlurile de serii adăugate.

### Etapa 4 — Împărțirea `app.js`

Se folosește modelul existent, `createTrainer({...})`: o funcție care primește explicit ce îi trebuie. Fiecare punct este un commit separat, în această ordine.

1. **`state.js`** — `load`, `store` și un singur obiect de stare pentru `R`, `LOG`, `LD`, `O`, `GM` și exercițiile neterminate. Azi, „Șterge rezultatele” înlocuiește variabilele `R`, `LOG` și `LD`, așa că un modul extras ar rămâne cu valorile vechi. Un obiect comun rezolvă problema și înlocuiește `results: () => R`.
2. **`play.js`** — funcția `play`, aproximativ 330 de linii.
3. **`lessons.js`** — `practiceSets`, `learned`, `lesson` și `ending`, aproximativ 230 de linii.
4. **`parent.js`** — ecranul pentru părinte, aproximativ 110 linii.

În `app.js` rămân aproximativ 350 de linii.

Două detalii ușor de greșit:

- `engineUrl` se calculează din `document.currentScript` în `app.js` și se transmite către `play.js`.
- `view` oprește robotul prin `cancelBot`. După extragere, ieșirea din partidă trebuie să anuleze în continuare calculul.

Numele scurte ale stării (`R`, `LD`, `GM`) primesc nume descriptive când trec în `state.js`. Restul codului nu se redenumește.

**Gata când** testele trec după fiecare commit și o verificare ESLint `no-undef`, rulată ocazional și neadăugată în repo, nu găsește variabile lipsă. Pentru fiecare modul extras se introduce intenționat un defect, ca să se confirme că testele îl prind.

### Etapa 5 — CSS separat

Cele patru blocuri `<style>` trec în `styles.css`, în aceeași ordine, câte o regulă pe linie. Fișierul primește versiune în adresă, verificată de același test ca scripturile.

**Gata când** capturile de ecran înainte și după coincid la 320 px, pe tabletă și pe desktop, în tema luminoasă și în cea întunecată.

### Etapa 6 — README

Un singur document scurt: pornire, teste, regenerarea exercițiilor, adăugarea unei lecții, actualizarea versiunii, publicare, cheile de salvare, modificarea locală din `chess.js` și licențele.

## 5. Salvarea progresului

Numele cheilor și formatul lor nu se schimbă, deci nu este nevoie de migrare.

| Cheie | Conținut |
|---|---|
| `sahT1` | Rezultatele exercițiilor, inclusiv punctajul primei încercări și data recapitulării |
| `sahPending` | Greșelile și indiciile din exercițiile neterminate |
| `sahLog` | Activitatea pe zile și cea mai lungă serie |
| `sahLec` | Lecțiile terminate |
| `sahOpt` | Sunetul și culoarea tablei |
| `sahJoc` | Partida salvată |
| `mat2s1` | Rezultate dintr-o versiune veche, citite la pornire |

Compatibilitatea cu salvările vechi există deja în `progress.js` și la pornirea din `app.js`. Codul respectiv se păstrează.

Înainte de etapele 2 și 4 se salvează o copie a acestor chei dintr-un browser cu progres real. După modificare se verifică punctajul, seria de zile, lecțiile și partida.

## 6. Verificare manuală

Testele simulează pagina, iar rapoartele QA nu includ un browser real. După etapele 2, 4 și 5 se verifică pe GitHub Pages și prin `file://`:

- [ ] O problemă rezolvată, una greșită, un indiciu, ieșire și reluare
- [ ] O lecție de tactică, una de deschidere cu negrul și un mat cu regele singur
- [ ] O partidă: răspunsul robotului, sfat, „Înapoi”, promovare, joc nou cu negrul
- [ ] Ieșirea din partidă în timp ce robotul gândește
- [ ] Reîncărcarea paginii, cu progresul și partida păstrate
- [ ] Mutări cu mouse-ul, prin atingere și din tastatură
- [ ] Raportul pentru părinte, sunetul și culoarea tablei
- [ ] Consola browserului fără erori

## 7. Ce nu facem acum

| Propunere din planul inițial | Motiv | Când merită reluată |
|---|---|---|
| ES Modules și Vite | Nu merg direct prin `file://`; ar cere build și două variante de distribuție | Dacă se renunță la deschiderea directă |
| Împărțirea motorului în 6 fișiere | `ai.js` are 413 linii, o singură intrare și teste; fiecare fișier în plus trebuie încărcat și de Worker | Dacă motorul crește mult |
| Schemă nouă pentru exerciții | Formatul actual păstrează deja alternativele, răspunsurile negrului și respingerile; conversia a 400 de exerciții aduce numai risc | Când o funcție nouă cere un câmp nou |
| Exerciții împărțite pe capitole | `practice.js` este generat și nu se citește manual | Dacă exercițiile vor fi scrise manual |
| `schema.js`, `migrations.js` | Formatul salvărilor nu se schimbă | La prima schimbare de format |
| `components/`, `utils/`, câte un director pentru fiecare ecran | Ar conține fișiere de câteva linii | Când același cod apare în mai multe ecrane |
| Prettier și ESLint în repo, TypeScript | Primele dependențe instalate, pentru un cod deja formatat consecvent | Când lucrează mai mulți oameni la proiect |
| Playwright | Lista din secțiunea 6 acoperă o reorganizare unică | Dacă verificarea manuală devine frecventă |
| Cinci documente în `docs/`, `AGENTS.md` | README ajunge la dimensiunea actuală | Când o secțiune din README devine prea lungă |

## 8. În afara reorganizării

Aceste puncte schimbă comportamentul și se tratează separat.

- **Raportul pentru părinte omite exercițiile întrerupte.** Constatarea P3-4 din [raportul de QA](./CODE_REVIEW_QA.md) este încă valabilă: raportul nu citește `sahPending`.
- **Eșecul salvării este ascuns.** Dacă browserul refuză scrierea, copilul pierde progresul fără niciun mesaj.
- **Fonturile vin de la Google.** Fără internet, aplicația folosește fontul sistemului și arată diferit.
- **Export și import pentru progres.** Datele există numai în browserul copilului. Aceasta este cea mai utilă funcție nouă legată de salvare.

## 9. Criterii finale de acceptare

- [ ] Cele 400 de exerciții, 80 de serii, 65 de probleme săptămânale și 35 de lecții sunt neschimbate.
- [ ] Robotul păstrează cele trei niveluri, repertoriul, sfaturile și alegerea piesei la promovare.
- [ ] Progresul, setările și partida salvate înainte de reorganizare se încarcă corect.
- [ ] Aplicația merge prin `file://`, fără internet, și pe GitHub Pages.
- [ ] Designul este neschimbat la 320 px, pe tabletă și pe desktop.
- [ ] `npm test` trece local și în GitHub Actions.
- [ ] Istoricul fișierelor mutate se poate urmări cu `git log --follow`.
- [ ] Licențele pentru `chess.js` și pentru desenele pieselor sunt păstrate.

**Primul pas** este etapa 1. Etapele 1–4 aduc cea mai mare parte din beneficiu; 5 și 6 pot urma oricând.
