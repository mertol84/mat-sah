# Plan de reorganizare și refactorizare — Școala de șah

**30 decembrie 2026 · Propunere pentru discuție**

Scopul este ca un programator care preia proiectul să poată găsi rapid codul unei funcționalități, să îl modifice și să verifice rezultatul. Reorganizarea va păstra comportamentul aplicației, designul, conținutul educațional și progresul copilului.

Documentul descrie arhitectura propusă. Directoarele, comenzile și instrumentele prezentate mai jos urmează să fie introduse treptat.

## 1. Organizarea fișierelor

Structura țintă grupează codul după responsabilitate. Un modul sau un director va fi creat când există cod care justifică separarea lui.

```text
sah-mat/
├── index.html
├── README.md
├── AGENTS.md
├── package.json
├── .gitignore
├── .editorconfig
├── .prettierrc
├── eslint.config.js
├── src/
│   ├── main.js
│   ├── core/
│   │   ├── navigation.js
│   │   ├── settings.js
│   │   ├── constants.js
│   │   └── storage/
│   │       ├── storage.js
│   │       ├── schema.js
│   │       ├── migrations.js
│   │       └── backup.js
│   ├── chess/
│   │   ├── board.js
│   │   ├── notation.js
│   │   ├── position.js
│   │   └── rules.js
│   ├── engine/
│   │   ├── engine.js
│   │   ├── evaluation.js
│   │   ├── search.js
│   │   ├── endgame.js
│   │   ├── opening-book.js
│   │   └── worker.js
│   ├── features/
│   │   ├── home/
│   │   ├── lessons/
│   │   ├── openings/
│   │   ├── endings/
│   │   ├── training/
│   │   ├── play/
│   │   ├── progress/
│   │   └── parent/
│   ├── components/
│   │   ├── buttons.js
│   │   ├── cards.js
│   │   ├── progress-bar.js
│   │   └── navigation.js
│   └── utils/
│       ├── audio.js
│       └── dates.js
├── styles/
│   ├── variables.css
│   ├── global.css
│   ├── layout.css
│   ├── board.css
│   ├── components.css
│   ├── training.css
│   └── responsive.css
├── data/
│   ├── lessons/
│   ├── exercises/
│   │   ├── forks.js
│   │   ├── pins.js
│   │   ├── discovered-attacks.js
│   │   ├── skewers.js
│   │   ├── deflections.js
│   │   ├── back-rank.js
│   │   ├── smothered-mate.js
│   │   └── king-and-pawn.js
│   ├── openings/
│   ├── endings/
│   └── curriculum/
├── assets/
│   ├── pieces/
│   ├── icons/
│   └── sounds/
├── vendor/
│   └── chess.js
├── scripts/
│   ├── generate-exercises.cjs
│   ├── validate-exercises.cjs
│   └── benchmark-elo.cjs
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── engine/
│   ├── chess/
│   └── e2e/
├── docs/
│   ├── ARCHITECTURE.md
│   ├── CURRICULUM.md
│   ├── ENGINE.md
│   ├── TESTING.md
│   └── CHANGELOG.md
└── .github/
    └── workflows/
        └── ci.yml
```

## 2. Separarea responsabilităților

| Fișier actual | Destinație și responsabilități |
|---|---|
| `app.js` | `main.js` pornește aplicația. Navigarea și setările trec în `core/`, iar fiecare ecran în `features/`. |
| `ai.js` | `engine/` separă căutarea, evaluarea, finalurile, repertoriul și comunicarea cu Worker. |
| `index.html` | Păstrează structura paginii. Stilurile și resursele vizuale trec în directoare proprii. |
| `board.js` | `chess/board.js` gestionează desenarea tablei, orientarea și interacțiunile prin atingere, mouse și tastatură. |
| `training.js` | `features/training/` gestionează sesiunile, încercările, indiciile și redarea soluțiilor. |
| `practice.js` | `data/exercises/` grupează exercițiile pe capitole. Generatorul rămâne sursa datelor generate. |
| `data.js` | Lecțiile și programul săptămânal trec în `data/lessons/` și `data/curriculum/`. |
| `endings.js` | Explicațiile și pozițiile trec în `data/endings/`. Algoritmul de apărare trece în `engine/`. |
| `openings.js` | `data/openings/` grupează deschiderile, apărările și capcanele. Motorul folosește aceleași linii verificate. |
| `progress.js` | `features/progress/` calculează punctajul și statisticile. `features/parent/` prezintă raportul. |
| `chess.js` | Biblioteca trece în `vendor/`. Adaptorul local pentru căutare, licența și modificările față de versiunea originală trebuie documentate. |

O modificare a textului unei lecții ar trebui să poată fi făcută și verificată fără intervenții în motor sau în interfața tablei.

## 3. Convenții pentru cod

- Denumiri în engleză pentru cod și texte în română pentru copil și părinte.
- Nume descriptive pentru variabilele care reprezintă starea aplicației.
- Prettier pentru formatare și ESLint pentru verificări automate.
- JSDoc pentru tipurile de date și contractele dintre module.
- Funcții cu responsabilități clare, dependențe explicite și cât mai puține variabile globale.
- Tratarea consecventă a erorilor de salvare, încărcare și calcul.
- Comentarii pentru deciziile greu de dedus din cod, în special în algoritmii șahistici.

Exemplu de redenumire în modulul de joc

```javascript
const game = new Chess()
let difficultyLevel = 0
let playerColor = 'w'
let highlightedSquares = []
```

Într-o funcție de căutare, abrevierile consacrate precum `ply`, `alpha` și `beta` pot fi păstrate. Redenumirile vor fi separate de schimbările de comportament pentru a simplifica revizia.

## 4. Arhitectura aplicației

| Nivel | Responsabilitate |
|---|---|
| Interfață | Afișează pagini, tablă, controale și mesaje. Trimite acțiunile utilizatorului către funcționalitatea activă. |
| Logica aplicației | Gestionează sesiuni, lecții, partide, progres, recapitulări și rapoarte. |
| Logica de șah | Validează mutări, interpretează poziții și notații, calculează răspunsuri și explică recomandările. |
| Date și stocare | Încarcă materialele educaționale și păstrează setările, progresul și partida salvată. |

Motorul trebuie să poată fi testat fără DOM. Un ecran va cere date printr-o interfață comună de stocare. Regulile de punctaj vor avea o singură implementare, folosită de antrenament, statistici și raportul pentru părinte.

## 5. Conținutul educațional

Fiecare exercițiu va avea un identificator permanent, o temă, o treaptă de dificultate și un obiectiv pedagogic. Schema trebuie să poată exprima mutări alternative, toate răspunsurile relevante ale adversarului și mai multe indicii.

Exemplu schematic pentru un exercițiu existent

```javascript
{
  id: 'furculita-v2-1',
  chapter: 'forks',
  difficulty: 1,
  theme: 'knight-fork',
  position: '4q3/8/4N3/5k2/8/K7/7R/8 w - - 0 1',
  solutions: [
    { moves: ['e6g7', 'f5f6', 'g7e8'] }
  ],
  hints: ['Ce câmp poate ataca și regele, și dama?'],
  learningObjective: 'Atacarea simultană a două piese'
}
```

Exemplul ilustrează o singură continuare. Migrarea reală va păstra întregul arbore de soluții. Înainte și după conversie se vor compara identificatorii, pozițiile, mutările acceptate și apartenența la serii.

Această organizare permite ulterior extinderea capitolelor la 100–200 de exerciții, introducerea unor niveluri suplimentare, recapitularea adaptivă, statistici pe motive tactice și programe de studiu mai lungi.

## 6. Salvarea progresului

Modulul de stocare va centraliza accesul la `localStorage`. Prima etapă va inventaria cheile existente, inclusiv `sahT1`, `sahPending`, `sahLog`, `sahLec`, `sahOpt` și `sahJoc`.

| Modul | Rol |
|---|---|
| `storage.js` | Citire, scriere și tratarea erorilor |
| `schema.js` | Definiția versiunii și validarea datelor |
| `migrations.js` | Conversia versiunilor vechi, cu teste pentru rulări repetate |
| `backup.js` | Export, import și recuperare, într-o etapă ulterioară |

Prioritatea este păstrarea punctajului primei încercări, a greșelilor programate pentru recapitulare, a indiciilor din sesiunile întrerupte, a lecțiilor terminate și a partidei salvate.

**Risc la schimbarea modului de pornire.** O pagină deschisă prin `file://`, un server local și GitHub Pages pot avea spații de stocare diferite. Înaintea unei schimbări de adresă trebuie verificat accesul la salvările vechi și prevăzut un mecanism de transfer dacă este necesar.

Profilurile multiple și sincronizarea între dispozitive sunt opțiuni pentru viitor, în afara reorganizării inițiale.

## 7. Testare și controlul calității

### Testele de referință existente

Aceste comenzi se pot rula din directorul principal înainte de mutarea fișierelor.

```powershell
node test-practice.cjs
node audit-practice.cjs
node test-openings.cjs
node test-endings.cjs
node test-engine.cjs
```

### Comenzi propuse după configurarea proiectului

```bash
npm test
npm run test:engine
npm run test:chess
npm run test:integration
npm run test:e2e
npm run benchmark
npm run lint
npm run format
npm run validate
```

| Categorie | Ce trebuie verificat |
|---|---|
| Teste unitare | Punctaj, date, notație, validare și migrarea salvărilor |
| Integrare | Navigare, lecții, reluarea sesiunilor, raportul pentru părinte |
| Corectitudine șahistă | Poziții legale, soluții alternative, apărări valide și rezultatele finalurilor |
| Motor | Mutări legale, calcul cu ambele culori, promovări, anulări, răspunsuri întârziate și funcționare fără Worker |
| Regresie | Cazurile documentate în [raportul de QA](./CODE_REVIEW_QA.md) |
| Browser | Parcursuri complete cu mouse, atingere și tastatură |
| Afișare | Telefon de 320 px, tabletă și desktop, inclusiv orientarea tablei pentru negru |
| Performanță | Timpul de calcul, durata blocării interfeței și viteza de încărcare |

Benchmarkul Elo se va rula separat de testele funcționale, cu adversarul, controlul de timp și condițiile de rulare documentate.

## 8. GitHub și automatizare

Fluxul propus pentru GitHub Actions va porni la push și la deschiderea sau actualizarea unui pull request.

1. Instalarea reproductibilă a dependențelor.
2. Verificarea formatării și rularea ESLint.
3. Rularea testelor unitare, de integrare și de motor.
4. Validarea exercițiilor și a conținutului educațional.
5. Construirea aplicației și verificarea căilor către resurse.
6. Testarea versiunii construite într-un browser.

Publicarea pe GitHub Pages va rămâne o etapă distinctă. Configurația trebuie să funcționeze și atunci când aplicația este servită dintr-un subdirector.

## 9. Documentație

| Fișier | Conținut |
|---|---|
| `README.md` | Prezentare, pornire locală, utilizare offline și comenzi uzuale |
| `docs/ARCHITECTURE.md` | Module, dependențe și fluxul datelor |
| `docs/ENGINE.md` | Căutare, evaluare, repertoriu, finaluri, Worker și metodologia benchmarkurilor |
| `docs/CURRICULUM.md` | Obiective pedagogice, dificultate, structură și adăugarea lecțiilor |
| `docs/TESTING.md` | Teste automate, verificări manuale și reproducerea erorilor |
| `docs/CHANGELOG.md` | Modificări relevante pentru utilizatori și migrări |
| `AGENTS.md` | Convenții de lucru pentru agenții AI, comenzi de testare și protejarea datelor generate |

## 10. Tehnologii propuse

| Tehnologie | Recomandare |
|---|---|
| JavaScript modern și ES Modules | Pentru organizarea surselor și dependențe explicite |
| Vite | Pentru dezvoltare și construirea versiunii distribuite, după verificarea compatibilității offline |
| ESLint și Prettier | Pentru reguli și formatare consistente |
| Playwright | Pentru testarea în browser |
| GitHub Actions | Pentru verificări automate |
| TypeScript | Opțional, după stabilizarea modulelor și a schemelor |
| React, backend, bază de date externă | Nu sunt necesare pentru funcționalitățile actuale |

**Condiție pentru modul offline.** Deschiderea directă a fișierului `index.html` trebuie să rămână funcțională. Înainte de adoptarea ES Modules și Vite se va testa o versiune construită cu resurse locale, căi relative și o variantă de rezervă pentru motor. Dacă încărcarea modulelor prin `file://` este blocată, distribuția offline va folosi scripturi clasice generate la build.

## 11. Ordinea implementării

| Etapă | Activitate | Criteriu de finalizare |
|---:|---|---|
| 1 | Audit și teste de referință | Inventarul datelor, salvărilor și rezultatelor actuale este documentat. |
| 2 | Organizarea directoarelor | Căile din aplicație, generator și teste sunt actualizate. |
| 3 | Separarea HTML, CSS și resurselor | Aspectul este verificat la dimensiunile de ecran vizate. |
| 4 | Modularizarea aplicației | Navigarea și fluxurile copilului și părintelui funcționează. |
| 5 | Reorganizarea motorului | Testele trec atât cu Worker, cât și în modul local. |
| 6 | Standardizarea conținutului | Identificatorii, pozițiile și soluțiile sunt păstrate. |
| 7 | Centralizarea salvării | Progresul vechi și sesiunile întrerupte pot fi reluate. |
| 8 | Configurarea instrumentelor | Comenzile de dezvoltare, verificare și build sunt reproductibile. |
| 9 | Automatizarea testelor | Verificările rulează în GitHub Actions. |
| 10 | Documentație și QA final | Aplicația este verificată offline și în configurația GitHub Pages. |

După fiecare etapă se vor rula testele de regresie relevante. Modificările structurale vor fi grupate în commituri mici, ușor de verificat și de revenit asupra lor.

## 12. Criterii de acceptare

- [ ] Designul actual și interfața în limba română sunt păstrate.
- [ ] Toate cele 400 de exerciții sunt disponibile în 80 de serii.
- [ ] Cele 65 de probleme săptămânale și ordinea programului sunt păstrate.
- [ ] Toate cele 35 de lecții sunt accesibile, inclusiv deschiderile, apărările și finalurile.
- [ ] Motorul păstrează cele trei niveluri, repertoriul, sfaturile și alegerea piesei la promovare.
- [ ] Progresul existent, setările și partida salvată sunt recuperate corect.
- [ ] Aplicația poate fi deschisă direct prin `index.html` fără conexiune la internet.
- [ ] Versiunea pentru GitHub Pages încarcă toate resursele și motorul.
- [ ] Istoricul Git și informațiile despre licențele componentelor sunt păstrate.
- [ ] Testele automate și verificările vizuale sunt documentate.

**Primul pas recomandat** este stabilirea unei referințe verificabile pentru comportamentul actual al aplicației. După aceea, reorganizarea poate începe cu mutări de fișiere și extrageri de module, înainte de introducerea unor funcționalități noi.
