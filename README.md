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

GitHub Actions rulează aceleași teste la fiecare pull request și la fiecare push pe `main`.

Pentru verificarea în browser, vezi [skill-ul verify-sah-mat](.claude/skills/verify-sah-mat/SKILL.md).

## Unde se află codul

| Loc | Conținut |
| --- | --- |
| `src/` | Codul aplicației. `app.js` pornește aplicația, `ai.js` este robotul |
| `data/` | Lecțiile și exercițiile |
| `vendor/` | Biblioteca `chess.js` |
| `tools/` | Generatorul de exerciții și măsurarea Elo a robotului |
| `styles.css` | Stilurile |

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
4. Mărește numărul total de lecții în `tests/test-endings.cjs`: `all.length, 35` și `lessons(35)`.
5. Actualizează versiunea și rulează `npm test`.

Lecțiile de pioni și maturile de bază sunt în `data/endings.js`. Un mat nou are nevoie și de o linie de joc în `LINES`, în `tests/test-endings.cjs`.

Lecțiile de tactică sunt în `data/tactics.js`. O lecție nouă are nevoie și de reguli pentru 50 de exerciții în `tools/generate.cjs`.

Nu schimba `id`-ul unei lecții existente, pentru că progresul copilului este salvat sub el.

## Actualizarea versiunii

Browserul păstrează fișierele în cache 10 minute. De aceea, adresele din `index.html` au la sfârșit o versiune comună, `?v=...`, calculată din conținutul fișierelor.

După orice modificare în `styles.css`, `src/`, `data/` sau `vendor/`, rulează `npm test`. Dacă versiunea este veche, testul afișează adresa corectă. Pune versiunea nouă în toate adresele cu `?v=` din `index.html`.

## Publicare

GitHub Pages publică ramura `main`. **Orice push sau merge pe `main` ajunge la utilizatori, chiar dacă testele eșuează.** Lucrează pe o ramură și fă merge numai după ce testele trec.

## Progresul salvat

Progresul stă numai în browserul copilului, în `localStorage`. Nu schimba numele sau formatul cheilor fără o migrare.

| Cheie | Conținut |
| --- | --- |
| `sahT1` | Rezultatele exercițiilor, cu punctajul primei încercări și data recapitulării |
| `sahPending` | Greșelile și indiciile din exercițiile neterminate |
| `sahLog` | Activitatea pe zile și cea mai lungă serie |
| `sahLec` | Lecțiile terminate |
| `sahOpt` | Sunetul și culoarea tablei |
| `sahJoc` | Partida salvată |
| `mat2s1` | Rezultate dintr-o versiune veche, citite la pornire |

## Modificarea din `chess.js`

`vendor/chess.js` are o adăugire locală: metoda `searchPosition`, folosită de robot pentru a calcula mai repede. Dacă actualizezi biblioteca, adaug-o din nou.

## Licențe

- `vendor/chess.js`: Jeff Hlywa, licență BSD. Textul este la începutul fișierului.
- Desenele pieselor din `index.html`: Colin M.L. Burnett, CC BY-SA 3.0.
