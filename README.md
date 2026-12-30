# Antrenament de șah

Aplicație web pentru copii care învață șah: lecții, exerciții, partide contra calculatorului și progres. Este publicată la https://mertol84.github.io/mat-sah/.

Aplicația nu are build și nici dependențe instalate.

## Pornire

Deschide `index.html` în browser, direct din folder. Merge și fără internet, dar cu fontul sistemului în locul celui de la Google.

De pe un server web, robotul calculează într-un Worker. La deschiderea directă calculează în pagină.

## Teste

Ai nevoie de Node 22 sau mai nou.

```
npm test
```

GitHub Actions rulează aceleași teste la fiecare pull request și înainte de fiecare publicare.

Pentru verificarea în browser, vezi [skill-ul verify-sah-mat](.claude/skills/verify-sah-mat/SKILL.md).

## Unde se află codul

| Loc | Conținut |
| --- | --- |
| `index.html` | Pagina, desenele pieselor și ordinea scripturilor |
| `styles.css` | Stilurile |
| `src/state.js` | Progresul salvat în browser și verificarea lui |
| `src/progress.js` | Regulile rezultatelor: puncte, reluări, raportul pentru părinte |
| `src/board.js` | Numele pieselor și tabla pe care se mută |
| `src/game.js` | Regulile partidei cu robotul, fără pagină. Remiza și mutările lecțiilor sunt tot aici |
| `src/training.js` | Rezolvarea exercițiilor |
| `src/lessons.js` | Lecțiile, seriile de exerciții și maturile de bază |
| `src/parent.js` | Ecranul pentru părinte |
| `src/robot.js` | Legătura cu motorul de șah, în Worker sau în pagină |
| `src/play.js` | Ecranul partidei cu robotul |
| `src/ai.js` | Motorul de șah. Tabela lui pentru rege și pion contra rege este folosită și de `tools/generate.cjs` |
| `src/app.js` | Pornirea aplicației, meniul, ecranul principal și listele |
| `data/weeks.js` | Exercițiile pe săptămâni și zile |
| `data/tactics.js` | Lecțiile de tactică |
| `data/practice.js` | Exercițiile generate pentru lecțiile de tactică |
| `data/openings.js` | Deschiderile |
| `data/endings.js` | Maturile de bază, cu apărarea regelui singur, și finalurile de pioni |
| `vendor/chess.js` | Biblioteca de reguli de șah |
| `tools/generate.cjs` | Generatorul de exerciții |
| `tools/benchmark-elo.cjs` | Măsurarea Elo a robotului, cu Stockfish |
| `tools/self-play.cjs` | Partide între nivelurile robotului |
| `tools/mutate.cjs` | Măsurarea testelor: câte greșeli puse în cod observă |
| `tests/` | Testele |

`tests/test-structure.cjs` compară tabelul cu fișierele din proiect.

Fișierele din `src/` și `data/` sunt scripturi obișnuite, încărcate în ordinea din `index.html`. Nu folosi module ES: browserul nu le încarcă la deschiderea directă din folder.

## Exercițiile generate

`data/practice.js` conține 400 de exerciții și este generat. Nu îl modifica manual. Schimbă regulile din `tools/generate.cjs`, apoi rulează:

```
npm run generate
```

Identificatorii exercițiilor sunt cheile sub care se salvează rezultatele. Dacă se schimbă regulile, același identificator poate ajunge la alt exercițiu.

## Adăugarea unei lecții

Cel mai simplu este să adaugi o deschidere:

1. Copiază o intrare din `data/openings.js` și dă-i un `id` nou. Câmpurile cu nume scurt sunt explicate la începutul fișierului.
2. Scrie mutările din `m` în notația engleză. Linia se termină cu mutarea elevului.
3. Pune în `t` câte o explicație pentru fiecare mutare a elevului.
4. Pentru fiecare propoziție nouă, adaugă o verificare în `FACTS`, sub `id`-ul lecției, în `tests/test-openings.cjs`. Cheia începe cu locul propoziției: `n: `, `sub: `, `idea: `, `end: ` sau, la o explicație din `t`, mutarea: `'Nc3: Calul apără pionul e4.'`. Dacă propoziția este un sfat sau o părere, pune-o în `OPINIONS`, sub `id`-ul lecției, cu aceeași cheie. Explicația apare înainte de mutare: ce se întâmplă mai târziu se spune la viitor. Numele deschiderii și mutările care o definesc se adaugă în `NAMES`.
5. Măsoară fiecare mutare a elevului cu Stockfish 19 (`go depth 22`, apoi `go depth 22 searchmoves <mutarea>`) și adaugă un rând în `tests/openings-scores.tsv`. Dacă mutarea pierde 100 de puncte sau mai mult, explicația trebuie să spună de ce, cu „Nu e cea mai bună mutare: …”. Un plan (`Apoi…`, `Dacă…`) se măsoară după fiecare răspuns al adversarului. Se scrie pe un singur rând: poziția, mutarea, apoi câte o celulă `răspuns scorul-celei-mai-bune scorul-mutării`.
6. Mărește numărul total de lecții în `tests/test-endings.cjs`: `all.length, 35` și `lessons(35)`.
7. Rulează `npm test`.

Lecțiile de pioni și maturile de bază sunt în `data/endings.js`. Propozițiile lor se verifică în `tests/verify-endings.cjs`, în `FACTS` sau `ADVICE`. Un mat nou are nevoie și de o linie de joc în `LINES`, în `tests/test-endings.cjs`.

Lecțiile de tactică sunt în `data/tactics.js`. O lecție nouă are nevoie și de reguli pentru 50 de exerciții în `tools/generate.cjs`.

Nu schimba `id`-ul unei lecții existente, pentru că progresul copilului este salvat sub el.

## Publicare

Orice push sau merge pe `main` ajunge la utilizatori dacă testele trec. Dacă testele eșuează, rămâne publicată versiunea veche. Se publică numai cel mai nou commit de pe `main`: o rulare mai veche, terminată mai târziu, nu îl înlocuiește.

Browserul păstrează fișierele în cache 10 minute. De aceea, adresele din `index.html` se termină cu `?v=dev`, iar la publicare `dev` este înlocuit cu identificatorul commitului. Nu modifica `?v=dev` manual. Un fișier nou, încărcat din `index.html`, are nevoie de același final.

Se publică numai `index.html`, `styles.css`, `src/`, `data/` și `vendor/`. Lista este în `.github/workflows/test.yml`.

## Progresul salvat

Progresul stă numai în browserul copilului, în `localStorage`. Nu schimba numele sau formatul cheilor fără o migrare.

| Cheie | Conținut |
| --- | --- |
| `sahT1` | Rezultatele exercițiilor, cu punctajul primei încercări și data recapitulării |
| `sahPending` | Greșelile și indiciile din exercițiile neterminate |
| `sahLog` | Activitatea pe zile. Salvările vechi au și `best`, cea mai lungă serie |
| `sahLec` | Lecțiile terminate |
| `sahOpt` | Sunetul și culoarea tablei |
| `sahJoc` | Partida salvată. `level` este nivelul, de la 0 la 9. Salvările vechi au în loc `lv`, unul din trei niveluri. `tab` este fila care a salvat ultima: doar acolo răspunde robotul |
| `mat2s1` | Rezultate dintr-o versiune veche, citite la pornire |

## Modificarea din `chess.js`

`vendor/chess.js` are două modificări locale. Dacă actualizezi biblioteca, adaugă-le din nou:

- metoda `searchPosition`, folosită de robot și de `tools/generate.cjs` pentru a calcula mai repede;
- funcția `repetition_key`: la repetarea poziției, câmpul de en passant contează numai dacă o captură legală există.

## Licențe

- `vendor/chess.js`: Jeff Hlywa, licență BSD. Textul este la începutul fișierului.
- Desenele pieselor din `index.html`: Colin M.L. Burnett, CC BY-SA 3.0. Culorile sunt modificate.
