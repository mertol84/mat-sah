# Code review și QA — Antrenament de șah

## Runda de îmbunătățire din 30 decembrie 2026 — ramura `quality/scores`

Toate componentele au fost modificate după revizia `eb3f7fb`. Cinci au fost apoi notate de evaluatori separați, care nu au făcut modificările. Motorul și testele nu au fost notate din nou, pentru că runda s-a oprit la cererea proprietarului.

**Cum se citesc notele.** O notă pornește de la 10 și scade cu 3 pentru P1, 1 pentru P2 și 0,25 pentru P3. Scara se termină la 10. Punctele 11–13 sunt trei verificări suplimentare, definite pentru această rundă de autorul modificărilor, și se dau numai peste un 10 întreg. Nota strictă numără orice problemă reprodusă. Nota permisivă lasă deoparte problemele discutabile sau pe cele care cer o valoare pe care aplicația nu o scrie niciodată.

| Componentă | Înainte | Strict | Permisiv | Commit notat |
|---|---:|---:|---:|---|
| Corectitudinea exercițiilor | 7,8 | 13 | 13 | `17df7f3` |
| Deschideri și apărări | 8,8 | 12 | 13 | `5adf7d8` |
| Finaluri | 8,8 | 9,75 | 13 | `5adf7d8` |
| Sistem de progres | 7,8 | 9,5 | 13 | `199a7ed` |
| Organizarea codului | 6,5 | 7,5 | 9,0 | `8c8242a` |
| Motorul de joc | 7,5 | nenotat | nenotat | — |
| Acoperirea testelor | 7,3 | nenotat | nenotat | — |

Nu există o notă generală nouă, pentru că două componente nu au fost notate. Regula rundei este că nota generală este cea mai mică dintre note, deci nu poate depăși 7,5 strict sau 9,0 permisiv. Notele din coloana „Înainte” vin din aprecierea unui alt evaluator, nu din această formulă, deci diferențele sunt doar orientative.

- Nicio notă nu este pentru codul final. După fiecare notare s-au schimbat fișiere ale componentei respective. Pe codul final au rulat doar testele și o verificare scurtă în Chrome.
- Problemele găsite la organizarea codului la `8c8242a` au fost corectate în `2f2f208`, dar corecturile nu au fost notate.
- La exerciții, nota 13 vine de la același evaluator, care a verificat din nou indiciul corectat după nota 12.
- Evaluatorii exercițiilor și ai organizării codului au văzut câteva titluri de commit, deci reviziile lor nu au fost complet oarbe.
- Pentru deschideri și finaluri s-au păstrat scripturile evaluatorilor, dar nu și un raport scris.
- Textul sistemului Londra și o propoziție despre pionii de pe coloanele a și h au fost reformulate după notare.

**Motorul, măsurat de cel care l-a modificat, înaintea ultimelor îmbinări**

| Măsurătoare | „Greu” – „Mediu” | „Mediu” – „Ușor” |
|---|---|---|
| 200 de partide, ceas simulat | 97 victorii, 3 remize, 0 înfrângeri | 100 victorii din 100 |
| 200 de partide, rulare anterioară, ceas simulat | 97 victorii, 1 remiză, 2 înfrângeri | 100 victorii din 100 |
| 40 de partide, ceas real | 19 victorii, 1 înfrângere | 20 victorii din 20 |

Nu a apărut nicio mutare ilegală și nicio excepție. Timpul pe mutare vine numai din cele 40 de partide cu ceas real, percentila 99 și maximul: „Ușor” 112/185 ms, „Mediu” 700/713 ms, „Greu” 1960/1973 ms. Contra regelui singur, robotul a dat mat în 432 din 432 de partide. După îmbinările următoare, răspunsurile la 820 de poziții au rămas identice.

**Testele, măsurate cu `tools/mutate.cjs` pe codul final `8bba024`.** Unealta pune câte o greșeală în cod și verifică dacă testele o observă. Unealta și o parte dintre teste au același autor, deci rezultatul nu este o notă independentă.

| Eșantion | Greșeli puse | Observate | Neobservate | Rată |
|---|---:|---:|---:|---:|
| 1 | 231 | 214 | 17 | 92,6% |
| 2 | 231 | 216 | 15 | 93,5% |

Pragul de 90% este atins, cel suplimentar de 95% nu. Rata include și schimbări care nu modifică purtarea aplicației, deci nu pot fi observate. Cea mai slabă acoperire o are `src/ai.js`: 76,2% și 85,7%. Toate cele 121 de teste trec. Pașii din Chrome adăugați în `.github/workflows/test.yml` trec local și pe GitHub; publicarea depinde acum de ei.

### Punctele deschise, închise pe ramura `fix/qa-open-items`

Tabelul de note de mai sus nu s-a schimbat: nimic nu a fost notat din nou după aceste corecturi. Toate cele 127 de teste trec. Un Chrome real a deschis toate cele șase ecrane, a jucat două mutări cu răspuns și a păstrat partida după reîncărcare, fără erori.

| Punct | Remediere |
|---|---|
| `sahOpt` cu tabla `"length"` sau `"__proto__"` | O tablă care nu este un număr întreg devine tabla implicită |
| „1.5 șanse” | Numărătorile fracționare sunt ignorate la pornire |
| Avertismentul de salvare rămânea până la reîncărcare | Ce nu s-a salvat se încearcă din nou la salvarea următoare. Avertismentul dispare când totul este salvat |
| Partida cu mutări stricate revenea la „Ușor” | Își păstrează nivelul și culoarea |
| Un Worker mereu lent întârzia fiecare mutare | După două răspunsuri întârziate la rând, robotul calculează în pagină până la reîncărcare |
| Robotul putea răspunde de două ori după o filă adormită | Înainte să mute, robotul compară partida cu cea salvată. Dacă diferă, o preia și nu mută |
| Meniul acoperea ecranul la 568x320 | Pe ecrane joase, late de 560–859 px, meniul are un singur rând și nu mai acoperă tabla. De la 860 px, meniul lateral se derulează; la 896x414, „Părinte” nu putea fi apăsat |
| „14 zile” în două locuri | Numărul apare numai în `src/app.js` |
| Mărimea seriei în comentariul din `data/tactics.js` | Comentariul nu mai repetă numărul |
| Harta din README | Testul respinge și rândurile duble; trei descrieri au fost completate |
| Cele cinci teste care lipseau | Adăugate. Testele pentru tablă și meniu au fost verificate stricând linia pe care o apără |
| `h8=Q` în lecția `patrat-negru` | Corectat în `h8=Q+`. Din 1.544 de mutări scrise în texte, era singura greșită |

Răspunsul dublu al robotului a fost reprodus numai în teste. În Chrome real nu a apărut în două încercări, nici înainte de corectură.

`src/ai.js` nu s-a schimbat, dar are teste noi pentru finaluri cu pioni și pentru matul într-o mutare fără timp. Măsurat cu 160 de greșeli puse pe eșantion, rata a crescut de la 79,4% la 83,1% pe eșantionul folosit la scrierea testelor și de la 78,1% la 79,4% pe unul nefolosit. Cifrele nu se compară direct cu cele din tabelul de mai sus, care are alte eșantioane.

### Lăsate așa, cu motiv

- **Două file care salvează în aceeași clipă.** Cealaltă filă află de salvare în cel mult 5 ms. Recitirea înainte de scriere nu ajută, pentru că întoarce tot valoarea veche.
- **Listele de niveluri din unelte.** Numele vin deja din `RobotGame.LEVELS`; se repetă numai indicii.
- **Tipurile de exerciții.** Listele au texte diferite pentru același cod, deci nu sunt o copie.
- **Descrierile din harta README.** Testul verifică dacă fiecare fișier are un rând, nu și dacă descrierea este adevărată. Un test automat nu poate judeca un text. Descrierile au fost comparate de mână cu fișierele și nu s-a găsit niciuna greșită.

### Ultimele puncte deschise, închise pe ramura `fix/qa-remaining`

| Punct | Remediere |
|---|---|
| Pe 320x568 și 360x640, nivelurile și jocul nou cereau derulare | Pe telefoane, tabla, nivelurile și butoanele de joc nou încap fără derulare. La fel la 390x844 și 896x414, unde problema nu era în raport. În schimb, pe telefoanele scurte, meniul din ecranul de joc cere derulare |
| Ecranele culcate mai înguste de 560 px păstrau aranjarea veche | Aranjarea pentru ecrane joase începe acum de la 480 px |
| Aranjarea nu avea test automat | `drive.mjs layout` verifică jocul, antrenamentul și o lecție la 15 mărimi de ecran și rulează pe GitHub înainte de publicare. Cu stilurile vechi găsește 9 probleme, cu cele noi niciuna |
| Pionul liber de pe coloanele g și h din `src/ai.js` | Are test. Trei greșeli puse în acea condiție sunt observate |
| Semnul scorului la 32 de semimutări din `src/ai.js` | Limita a fost ștearsă. Pe 122 de poziții, cea mai adâncă linie a avut 17 semimutări, iar răspunsurile au rămas aceleași |

Toate cele 129 de teste trec. Toate cele 11 lecții de finaluri au fost jucate până la capăt, prin clicuri, într-un Chrome real. În Edge, aranjarea este bună la toate mărimile, iar robotul răspunde și partida se salvează.

**Neverificat:** Firefox, Safari, telefoane reale, un cititor de ecran real, schimbarea reală a orei, un disc cu adevărat plin, `benchmark-elo.cjs` și dacă un copil înțelege textele.

---

## Stadiul remedierilor — 30 decembrie 2026

Toate cele **11 probleme noi** din revizia `eb3f7fb` sunt remediate. Commiturile de mai jos se publică împreună, la îmbinarea ramurii `fix/qa-findings` în `main`. Textul reviziilor de mai jos a rămas neschimbat și descrie starea de la data fiecăreia.

| Nr. | Problemă | Stare | Remediere |
|---:|---|---|---|
| 1 | Mutare fără captură cu „Ai câștigat o piesă” (`b4p4`) | Remediat, `cbf1816` | Da8+ nu mai este acceptată. Indiciul întreabă de f7, unde chiar este o piesă |
| 2 | Indiciul cere un șah când mutarea bună este o captură (`b4p5`) | Remediat, `16af8d9` | Indiciul se alege după mutarea acceptată |
| 3 | „Ușor” nu poate da mat unui rege singur | Remediat, `cd6c531` | Contra unui rege singur, „Ușor” joacă la adâncimea nivelului „Mediu”, fără mutări la întâmplare. A câștigat 300 din 300 de partide simulate |
| 4 | `sahJoc` cu `pgn` care nu este text | Remediat, `acde5cd` | Partida se reia numai dacă `pgn` este text; altfel începe una nouă |
| 5 | Intrări corupte în `sahT1` | Remediat, `1976e29` | Intrările fără rezultat valid sunt ignorate la pornire, iar salvarea merge mai departe |
| 6 | Intrări corupte în `sahPending` | Remediat, `1976e29` | Greșelile și indiciile devin numere la pornire |
| 7 | „Mai bine poimâine” pentru o greșeală de ieri | Remediat, `f1833e5` | Textul spune „mâine” sau „poimâine” după cea mai veche greșeală |
| 8 | Remiză fără motiv | Remediat, `d8b49f4` | Mesajul spune motivul: prea puține piese, repetare sau 50 de mutări |
| 9 | „20 zile la rând” | Remediat, `f1833e5` | „20 de zile la rând” |
| 10 | Motorul mai slab după o depășire de timp | Remediat, `9b985a6` | Mutarea următoare pornește un Worker nou |
| 11 | Indiana regelui: promisiunea falsă a capturii | Remediat, `8f52146` | „Calul iese și păzește e4.” |

**Găsite și remediate pe parcurs**

- `b1p2` avea aceeași greșeală ca `b4p4`: h6+ era acceptată fără să ia o piesă (`cbf1816`).
- Șase exerciții de tactică spuneau „Ai câștigat o piesă.” după un mat fără captură. Acum spun „Șah mat.” (`16af8d9`).
- Indiana regelui spunea că nebunul de pe g7 vede tot centrul, deși calul de pe f6 îi închide drumul (`8f52146`).

**Goluri de testare**

- Remediat: textul greșit de la Apărarea Franceză este acum prins de un test care verifică pe tablă 28 de afirmații despre câmpuri atacate.
- Adăugat: un test parcurge 4.378 de linii din exerciții și verifică indiciile de după prima mutare și mesajele finale.
- Remediat: punctele, pragul nivelului „Turn”, insigna „3 zile la rând” și termenul de repetare au acum teste (`f1833e5`, `a4545a4`).
- Remediat: ecranul de joc, limita de timp a motorului, mutările la întâmplare de la „Ușor” și regele singur care ia piesa au acum teste (`cd6c531`, `8717037`).

Este remediată și o problemă din revizia anterioară: raportul pentru părinte arată acum separat exercițiile întrerupte, cu greșelile și indiciile lor (`26c99f7`).

**Verificare.** Toate cele cinci suite trec. Problemele 1 și 2, partida cu robotul, exercițiul întrerupt și primul text de la Indiana regelui au fost verificate și în Chrome.

**Rămase, toate minore**

- Refacerea unei greșeli de ieri înainte de termen păstrează data veche: ecranul principal spune „mâine”, iar exercițiul spune „peste 2 zile”.
- „150 puncte” ar trebui să fie „150 de puncte”.
- O partidă salvată coruptă mai poate afișa „Ai una începută” pe ecranul principal (din citirea codului).
- Dacă Worker-ul nu răspunde niciodată, elevul așteaptă 3 secunde la fiecare mutare, nu doar o dată.
- Nu au fost verificate: Firefox, Safari, telefoane reale și `benchmark-elo.cjs`.

---

## Revizie independentă din 30 decembrie 2026 — commit `eb3f7fb`

Cea mai nouă revizie. A fost făcută de un evaluator separat, care nu a văzut remedierile și a verificat fiecare afirmație prin rulare. Cele cinci suite automate trec. Din cele 10 probleme ale reviziei pentru `d27906b`, **7 sunt remediate și 3 sunt remediate parțial**. Au apărut **11 probleme noi, trei P2 și opt P3**. Nicio problemă P1 și nicio pierdere de date în folosirea obișnuită.

Commiturile `faf07c6` și `27f7f10`, apărute în timpul reviziei, nu schimbă codul aplicației.

### Rezultatele testelor automate

| Suită | Rezultat |
|---|---|
| `test-openings.cjs` | Trece |
| `test-practice.cjs` | Trece |
| `audit-practice.cjs` | Trece |
| `test-endings.cjs` | Trece |
| `test-engine.cjs` | Trece |
| `benchmark-elo.cjs` | Nerulat: cere Stockfish, care nu este instalat |

### Starea celor 10 probleme din revizia pentru `d27906b`

| Nr. | Problemă | Stare | Dovadă |
|---:|---|---|---|
| 1 | Robotul nu câștigă finaluri simple | Parțial | „Mediu” și „Greu” dau mat în 6–30 de mutări în toate partidele simulate. „Ușor” face încă remiză: vezi problema nouă 3 |
| 2 | Testele nu acoperă motorul, ecranul de joc și progresul | Parțial | 28 din 43 de defecte introduse sunt prinse, față de 1 din 18. Golurile rămase sunt mai jos |
| 3 | `sahOpt` greșit oprește pornirea | Remediat | Pornește cu `{"board":7}`, `{"board":"x"}`, `5`, `"abc"` |
| 4 | Partidă salvată fără culoare | Remediat | `{"pgn":"1. e4"}` pornește cu albul, nivel „Ușor”. Un `pgn` care nu este text blochează încă ecranul: problema nouă 4 |
| 5 | „Copiază partida” după final | Remediat | Mesajul apare cu și fără clipboard |
| 6 | Finalul înregistrat de două ori | Remediat | Rămâne 1 după „Înapoi” și mat, și după ieșire și revenire |
| 7 | „Mai bine mâine” | Parțial | Textul nou, „Mai bine poimâine”, este greșit pentru o greșeală de ieri: problema nouă 7 |
| 8 | Worker fără versiune în adresă | Remediat | Prin citirea codului. Fără browser nu se poate confirma |
| 9 | Greșeala salvată după 600 ms | Remediat | `sahPending` conține greșeala imediat după mutare |
| 10 | Textul de la Apărarea Franceză | Remediat | Dama de pe b6 atacă b2 |

### Probleme noi

#### P2 — 1. O mutare fără captură primește „Ai câștigat o piesă”

[data.js](./data.js), problema `b4p4` (săptămâna 2, ziua 4)

**Reproducere.** Mutarea Da8+ este acceptată cu „Din prima! Ai câștigat o piesă.” și punctaj maxim. Nu se ia nicio piesă. Indiciul întreabă „Ce piesă poți lua pe a8?”, dar a8 este gol.

**Recomandare.** Scoate `a7a8` din mutările acceptate și construiește indiciul dintr-o mutare care chiar ia o piesă.

#### P2 — 2. Indiciul cere un șah când mutarea bună este o captură

[training.js:285](./training.js#L285), problema `b4p5` (săptămâna 2, ziua 4, mat în 3)

**Reproducere.** După Te1 și răspunsul negrului (Th2+, Tg2 sau Te2), singura mutare acceptată este o captură fără șah. Indiciul spune „Caută un șah. Regele să nu scape.” Reprodus pe toate cele trei ramuri.

**Recomandare.** Alege textul indiciului după mutarea acceptată, nu după tipul problemei.

#### P2 — 3. Robotul „Ușor” nu poate da mat unui rege singur

[ai.js:9](./ai.js#L9)

**Reproducere.** „Ușor” este nivelul implicit. Contra unui rege singur care mută la întâmplare, partida ajunge la remiza de 50 de mutări: rege și turn 3 remize din 3, rege și damă 2 din 3, pion pe a7 2 din 3, rege și pion 2 din 3. Sunt 3 partide pe final, deci procentele sunt orientative.

**Recomandare.** Când adversarul are doar regele, joacă fără mutări la întâmplare și la adâncimea nivelului „Mediu”.

#### P3 — 4–11. Probleme minore

| Nr. | Problemă | Loc | Dovadă | Recomandare |
|---:|---|---|---|---|
| 4 | `sahJoc` cu `pgn` care nu este text (`5`, `{}`, `[]`) oprește ecranul „Joacă”. Apare numai cu date corupte. | [app.js:721](./app.js#L721) | Rulat | Reia partida numai dacă `pgn` este text |
| 5 | `sahT1` cu o intrare coruptă arată „NaN puncte”. Dacă `sahT1` nu este obiect, rezultatele nu se mai salvează. | [app.js:65](./app.js#L65) | Rulat | Acceptă numai obiecte; ignoră intrările fără `s` numeric |
| 6 | O intrare coruptă în `sahPending` salvează `errors: null` sau „0a”. | [progress.js:6](./progress.js#L6) | Rulat | Transformă valorile în numere |
| 7 | „Mai bine poimâine” apare și pentru o greșeală de ieri, care se reface mâine. Testul de la [test-endings.cjs:366](./test-endings.cjs#L366) confirmă textul greșit. | [app.js:210](./app.js#L210) | Rulat | Alege „mâine” sau „poimâine” după cea mai veche greșeală |
| 8 | La remiză apare doar „Remiză.”, fără motiv (repetare, 50 de mutări, material insuficient). | [app.js:899](./app.js#L899) | Citire | Spune motivul |
| 9 | De la 20 de zile, seria apare „20 zile la rând” în loc de „20 de zile”. | [app.js:203](./app.js#L203) | Citire | Folosește `nr()`, care există deja |
| 10 | După o singură depășire de 3 secunde a Worker-ului, restul sesiunii rulează pe motorul din pagină, mai slab (670 ms în loc de 1.950 ms la „Greu”). | [app.js:800](./app.js#L800) | Citire | Încearcă din nou Worker-ul la mutarea următoare |
| 11 | Indiana regelui: „Calul păzește e4. Dacă pionul vine acolo, îl iei.” devine fals mai târziu în aceeași linie, când albul joacă e4 apărat de Cc3. | [openings.js:160](./openings.js#L160) | Citire | Reformulează fără promisiunea capturii |

### Defecte introduse intenționat

Am stricat câte un singur lucru într-o copie a codului și am rulat toate suitele. **28 din 43 de defecte au fost prinse (65%).** La revizia precedentă fusese prins 1 din 18.

Defecte care au trecut neobservate:

- **Progres:** rezolvarea din prima valorează 5 puncte în loc de 10; pragul nivelului „Turn” mutat de la 1200 la 1300; insigna „3 zile la rând” dată la 2 zile; termenul de repetare schimbat la înregistrarea rezultatului.
- **Ecranul de joc:** „Înapoi” retrage o singură mutare; istoricul partidei nu mai ajunge la motor; adresa Worker-ului pierde versiunea; sfatul cere nivelul „Ușor”; tabla nu se întoarce la „Joc nou: negru”; o partidă terminată și reluată poate fi înregistrată din nou.
- **Motor:** limita de timp scoasă; „Ușor” fără mutări la întâmplare.
- **Finaluri și texte:** regele singur nu mai ia piesa neapărată; textul greșit de la Apărarea Franceză readus.

### Verificat și fără probleme

- **Rege și pion:** în toate cele 55 de probleme, mutarea cerută este singura câștigătoare, conform unui rezolvitor scris separat. Mutările marcate ca greșite duc la remiză.
- **Lecții cu pioni:** fiecare mutare a elevului este singura bună, cu excepția h8=D față de h8=T.
- **Texte:** cele 16 deschideri și cele 6 poziții de start la finaluri nu conțin afirmații false, în afară de problema 11.
- **Motor:** nicio mutare ilegală sau lipsă, la toate nivelurile. Cea mai lungă mutare: „Ușor” 70 ms, „Mediu” 435 ms, „Greu” 1.950 ms, egală cu limita.
- **Date corupte:** `sahLog`, `sahLec`, `sahOpt` și JSON invalid pe orice cheie nu produc erori.

### Note

| Componentă | Notă | Înainte | Ce lipsește până la 10 |
|---|---:|---:|---|
| Corectitudinea exercițiilor | 7,8/10 | 9 | Problemele 1 și 2; verificarea independentă a celor 400 de poziții |
| Deschideri și apărări | 8,8/10 | 9 | Problema 11; un test care păzește textele |
| Finaluri | 8,8/10 | 9 | Test pentru regele singur care ia piesa |
| Sistem de progres | 7,8/10 | 8 | Problemele 5, 6, 7 și 9 |
| Motorul de joc | 7,5/10 | 7 | Problemele 3, 4, 8 și 10 |
| Organizarea codului | 6,5/10 | 8 | `app.js` are circa 1.040 de linii, cu `play()` de 330 de linii și stare cu nume de o literă |
| Acoperirea testelor | 7,3/10 | 6 | Defectele neprinse de mai sus; testul care confirmă textul greșit |
| **Evaluare generală** | **7,7/10** | **8** | |

Unele note au scăzut deși problemele vechi sunt remediate. Revizia aceasta a verificat pentru prima dată indiciile și mutările acceptate la exercițiile săptămânale și a notat mai strict organizarea codului.

**Limite.** Fără browser real: Worker-ul, clipboard-ul, sunetul, atingerea, așezarea în pagină și efectul versiunii `?v=` asupra cache-ului nu au fost verificate. `benchmark-elo.cjs` nu a fost rulat. Cele 400 de poziții de mat și tactică au fost verificate numai prin auditul proiectului, plus cele două defecte găsite manual. Problemele 8–11 provin din citirea codului.

---

## Revizia din 30 decembrie 2026

Toate cele patru suite automate au trecut. Cele șapte probleme semnalate pe 29 decembrie au fost remediate. Testele suplimentare au evidențiat **patru probleme noi, două P2 și două P3**. Nu am identificat probleme critice P1 în această revizie.

### Rezultatele testelor automate

| Componentă | Rezultat |
|---|---:|
| Exerciții | 400/400 |
| Serii de antrenament | 80/80 |
| Răspunsuri ale adversarului verificate | 2.503 |
| Finaluri cu o singură primă mutare câștigătoare | 50/50 |
| Probleme săptămânale | 65/65 |
| Deschideri, apărări și maturi rapide | 16/16 |
| Lecții cu rege și pion | 5/5 |
| Maturi contra regelui singur | 6/6 |
| Salvarea progresului | Test trecut |
| Anularea mutării robotului | Test trecut |
| Motorul de rezervă | Test trecut |

Comenzile se rulează din directorul proiectului.

```powershell
node test-openings.cjs
node test-practice.cjs
node test-endings.cjs
node audit-practice.cjs
```

### Remedieri verificate

| Problemă din 29 decembrie | Rezultat |
|---|---|
| Eroare la anularea mutării | Răspunsul întârziat este ignorat. |
| Blocare la pornirea motorului | Motorul local preia cererea când Worker nu pornește. |
| Sfaturi din partida precedentă | Sfatul vechi este ignorat. |
| Explicația matului cu nebun și cal | Textul descrie cum se poate forța matul. |
| Explicația opoziției | Textul distinge pionul de pe e7 de destinația regelui, e6. |
| Insigna „Toate lecțiile” | Condiția include toate cele 35 de lecții. |
| Testarea incompletă a robotului | Testele verifică răspunsul, anularea, schimbarea partidei și motorul de rezervă. |

### Probleme noi

#### P2 — 1. Partida se poate bloca după un răspuns invalid al motorului

[app.js, liniile 738–758](./app.js#L738) · [Validarea mutării, linia 791](./app.js#L791)

Am simulat un răspuns cu identificator corect, dar cu o mutare ilegală. Aplicația afișează „Robotul se gândește...”, deși nu mai există nicio cerere programată. Elevul nu poate muta. Codul nu stabilește nici o limită de așteptare dacă Worker nu răspunde.

**Recomandare.** Stabilește un timp maxim de așteptare. Dacă răspunsul lipsește sau mutarea este invalidă, invalidează cererea și încearcă motorul local. Dacă și acesta eșuează, afișează o eroare și o opțiune de reîncercare.

#### P2 — 2. Motorul local poate bloca temporar interfața

[app.js, linia 744](./app.js#L744) · [ai.js, linia 26](./ai.js#L26)

În absența unui Worker, motorul calculează pe firul principal al aplicației. O cerere de sfat a durat **1.805 ms** în mediul de testare. Aceasta este o măsurătoare individuală. Performanța pe telefon și tabletă nu a fost măsurată.

**Recomandare.** Redu timpul de calcul în modul local și împarte căutarea în etape care permit actualizarea interfeței.

#### P3 — 3. Schimbarea rapidă a partidei trimite cereri duplicate

[app.js, linia 815](./app.js#L815)

După ce albul joacă e4, elevul începe imediat o partidă nouă cu negrul. Înainte de expirarea celor 150 ms programate pentru răspunsul anterior, pornește calculul pentru partida nouă. La expirarea intervalului, aplicația trimite încă o cerere pentru aceeași poziție inițială. Protecția împotriva răspunsurilor vechi funcționează, însă motorul calculează de două ori.

**Recomandare.** Anulează apelul programat la schimbarea partidei sau verifică înainte de trimitere dacă partida și poziția sunt încă aceleași.

#### P3 — 4. Raportul pentru părinte omite exercițiile întrerupte

[app.js, linia 383](./app.js#L383) · [progress.js, linia 27](./progress.js#L27)

Am cerut un indiciu și am ieșit din exercițiu înainte de rezolvare. Aplicația a salvat indiciul separat, în `sahPending`, însă raportul a afișat următoarele valori.

| Indicator | Stare salvată | Raport |
|---|---|---|
| Indicii | 1 | 0 |
| Exercițiu început | Da | Nicio încercare |

**Recomandare.** Include separat exercițiile în curs și indiciile utilizate. După finalizare, numără fiecare indiciu o singură dată.

### Evaluarea calității

| Componentă | 29 decembrie | 30 decembrie |
|---|---:|---:|
| Corectitudinea exercițiilor | 9/10 | 9/10 |
| Deschideri și apărări | 9/10 | 9/10 |
| Finaluri | 8/10 | 9/10 |
| Sistem de progres | 8/10 | 8/10 |
| Motorul de joc | 6/10 | 8/10 |
| Organizarea codului | 8/10 | 8/10 |
| Acoperirea testelor | 7/10 | 9/10 |
| **Evaluare generală** | **8/10** | **8,6/10** |

Notele sunt aprecieri ale reviziei. Prioritățile sunt recuperarea după un răspuns invalid al motorului și reducerea timpului în care calculul local blochează interfața.

**Limite.** Interfața a fost simulată automat. Verificarea vizuală într-un browser real și testarea pe telefon sau tabletă rămân neefectuate. Cele patru constatări noi provin din teste suplimentare și din inspecția codului.

---

## Revizie independentă din 30 decembrie 2026 — commit `d27906b`

Revizie separată de cea de mai sus, făcută de un evaluator care nu a văzut remedierile. A găsit **10 probleme, două P2 și opt P3**, altele decât cele patru de mai sus. Niciuna nu întrerupe jocul.

**Ce nu acoperă.** Modificările necomise din directorul de lucru, făcute după `d27906b`: `ai.js` (motor rescris), `app.js`, `chess.js`, `index.html`, `test-endings.cjs`, `test-engine.cjs` și `benchmark-elo.cjs`. Motorul rescris pare să abordeze constatările 1 și 8, dar nu a fost evaluat. Notele pentru motor și teste de mai jos pot fi deja depășite.

### Probleme identificate

#### P2 — 1. Robotul nu câștigă finaluri simple

[ai.js](./ai.js) · [app.js, cererea către motor](./app.js#L733)

**Reproducere.** Robotul joacă împotriva unui rege singur care mută la întâmplare.

| Final | Rezultat |
|---|---|
| Rege și damă contra rege | „Ușor” și „Mediu”: 3 remize din 3. „Greu”: 2 remize din 3 |
| Rege și turn contra rege | 0 victorii în 9 partide, la toate nivelurile |
| Pion pe a7 cu promovare liberă | „Greu” promovează, apoi face remiză prin repetare, 4 din 4 |

Motorul primește doar poziția, fără istoricul partidei, deci nu vede repetarea. Evaluarea nu împinge regele advers spre margine. Copilul vede „Remiză.” în poziții pe care lecțiile le predau ca fiind câștigate.

**Recomandare.** Trimite istoricul pozițiilor și evaluează pozițiile repetate ca remiză. Adaugă în evaluare distanța regelui advers față de margine și distanța dintre regi, când adversarul are doar regele.

#### P2 — 2. Testele nu acoperă motorul, ecranul de joc și progresul

[test-endings.cjs](./test-endings.cjs)

**Dovadă.** Am stricat câte un singur lucru într-o copie a codului și am rulat toate suitele. Din 18 defecte introduse, 17 au trecut neobservate:

- **Progres:** insigna „Toate lecțiile” readusă la 8 lecții, seria de zile care ignoră pauzele, pragul unui nivel schimbat, punctele pentru lecții scoase, „Șterge rezultatele” care păstrează rezultatele, termenul de repetare schimbat.
- **Ecranul de joc:** partida salvată nu mai este reluată, mesajele de victorie și înfrângere inversate, sfârșitul partidei neînregistrat, tabla neîntoarsă pentru negru.
- **Motor:** matul într-o mutare ignorat, regula de pat scoasă, toate nivelurile la aceeași adâncime, limita de timp scoasă, alegerea celei mai slabe mutări, legătura cu Worker-ul stricată.
- **Finaluri:** remiza la 50 de mutări dezactivată.

Singurul defect prins a fost scoaterea resetării stării la „Înapoi”.

**Recomandare.** Adaugă un test pentru motor: mat într-o mutare, fără pat când câștigă, limită de timp, mutări legale într-o partidă întreagă. Adaugă verificări pentru reluarea partidei, mesajul de final, insigne, serie, niveluri și ștergere.

#### P3 — 3–10. Probleme minore

| Nr. | Problemă | Loc | Dovadă | Recomandare |
|---:|---|---|---|---|
| 3 | O valoare greșită în `sahOpt` (de exemplu `{"board":7}`) oprește pornirea aplicației. Apare numai cu date corupte. | [app.js:131](./app.js#L131) | Rulat | `TH[O.board] \|\| TH[0]` |
| 4 | O partidă salvată fără culoare (`{"pgn":"1. e4"}`) lasă ecranul pe „Robotul se gândește...” până la „Joc nou”. Apare numai cu date corupte. | [app.js:717](./app.js#L717) | Rulat | Culoare implicită albă; nivel limitat la 0–2 |
| 5 | „Copiază partida” nu afișează nimic după sfârșitul partidei. Fără clipboard, partida nu este nici copiată, nici afișată. | [app.js:769](./app.js#L769) | Rulat | Afișează confirmarea și după final |
| 6 | Mat, „Înapoi”, mat din nou: numărul de lucruri făcute azi crește de două ori. Seria și punctele nu sunt afectate. | [app.js:811](./app.js#L811) | Rulat | Înregistrează finalul o dată pe partidă |
| 7 | „Mai bine mâine” contrazice regula de două zile din restul aplicației. | [app.js:207](./app.js#L207) | Citire | „Mai bine poimâine” |
| 8 | Worker-ul și `chess.js` încărcat de el nu au versiune în adresă; browserul poate rula un motor vechi din cache. | [app.js:748](./app.js#L748) | Citire | Trimite aceeași versiune la Worker |
| 9 | Greșeala se salvează după 600 ms. Dacă elevul închide exercițiul înainte, rămâne „din prima”. | [training.js:196](./training.js#L196) | Citire | Salvează greșeala înainte de întârziere |
| 10 | Apărarea Franceză: textul spune că dama atacă d4. După 5...Db6, pionul de pe c5 îi blochează drumul. | [openings.js:129](./openings.js#L129) | Rulat | „Dama stă în spatele pionului c5 și atacă b2.” |

### Verificat și fără probleme

- **Răspunsuri întârziate:** ieșirea și revenirea în timp ce robotul gândește, schimbarea nivelului, „Joc nou: negru” în timpul gândirii, Worker care nu pornește sau cade.
- **Starea partidei:** reluarea cu elevul sau cu robotul la mutare; promovarea elevului.
- **Motor:** mat într-o mutare găsit la toate nivelurile; numai mutări legale în 15 partide complete; cea mai lungă mutare 1.808 ms față de limita de 1.800 ms.
- **Texte la finaluri:** pozițiile de start sunt valide; colțul a8 este alb; poziția finală de la opoziție corespunde textului.

### Note

| Componentă | Notă | Ce lipsește până la 10 |
|---|---:|---|
| Corectitudinea exercițiilor | 9/10 | Constatarea 9; verificarea independentă a celor 400 de poziții |
| Deschideri și apărări | 9/10 | Constatarea 10 |
| Finaluri | 9/10 | Verificarea mutărilor unice cu o bază de finaluri |
| Sistem de progres | 8/10 | Constatările 3, 6 și 7; teste pentru insigne, serie și niveluri |
| Motorul de joc | 7/10 | Constatările 1, 5 și 8 |
| Organizarea codului | 8/10 | `play` și ecranele stau într-un singur bloc de 880 de linii; `ai.js` este greu de modificat în siguranță |
| Acoperirea testelor | 6/10 | Constatarea 2 |
| **Evaluare generală** | **8/10** | |

Nota pentru teste este sub cea din revizia de mai sus (9/10) pentru că aici acoperirea a fost măsurată cu defecte introduse intenționat. Nota pentru motor este mai mică din cauza finalurilor pe care robotul nu le câștigă.

**Limite.** Fără browser real: așezarea în pagină, atingerea, sunetul, un Worker real și clipboard-ul nu au fost verificate. Cele 400 de poziții au fost verificate numai prin auditul proiectului.

---

## Istoric — revizia din 29 decembrie 2026

**29 decembrie 2026** · Raport pentru versiunea evaluată la data reviziei

Toate cele patru suite automate au trecut. Verificările suplimentare au identificat **7 probleme**, dintre care două pot întrerupe jocul împotriva calculatorului. Prioritatea este gestionarea răspunsurilor întârziate și a erorilor de pornire a motorului.

## 1. Rezultatele testelor

| Componentă | Rezultat |
|---|---|
| Exerciții tactice și finaluri | 400/400 |
| Serii de antrenament | 80/80 |
| Răspunsuri ale adversarului | 2.503 verificate |
| Probleme săptămânale | 65/65 |
| Deschideri, apărări și maturi rapide | 16/16 |
| Lecții cu rege și pion | 5/5 |
| Maturi contra regelui singur | 6/6 |
| Salvarea progresului | Testele au trecut |
| Joc împotriva calculatorului | Probleme reproduse în teste suplimentare |

Comenzile de mai jos rulează din directorul proiectului.

```powershell
node test-openings.cjs
node test-practice.cjs
node audit-practice.cjs
node test-endings.cjs
```

**Limite.** Interfața a fost testată prin simulare automată. Revizia nu a inclus o verificare vizuală într-un browser real. Testele suplimentare au simulat indisponibilitatea motorului și răspunsurile întârziate. Rularea celor patru comenzi nu reproduce singură toate constatările de mai jos.

## 2. Probleme identificate

### P1 — 1. Eroare la anularea mutării

[app.js, liniile 750–754](./app.js#L750) · [Aplicarea răspunsului, linia 787](./app.js#L787) · [Anularea, linia 839](./app.js#L839)

**Reproducere.** Elevul joacă e4 și apasă „Înapoi” după ce calculatorul a început să gândească. Răspunsul întârziat e5 ajunge după revenirea la poziția inițială, în care albul este la mutare.

Aplicația încearcă să citească proprietatea `captured` după ce `G.move(r)` a returnat `null`.

```text
Cannot read properties of null (reading 'captured')
```

**Remediere recomandată.** Compară identificatorul răspunsului cu cel al cererii active și verifică rezultatul mutării înainte de a-i accesa proprietățile. După anulare, răspunsul vechi trebuie ignorat, iar tabla trebuie să rămână utilizabilă.

### P1 — 2. Calculatorul poate rămâne blocat

[app.js, liniile 734–795](./app.js#L734)

**Reproducere.** Simulează eșecul inițializării motorului și joacă e4. Mesajul „Robotul nu merge aici.” este suprascris cu „Robotul se gândește...”. Elevul nu mai poate continua partida.

**Remediere recomandată.** Păstrează starea de eroare la actualizarea interfeței. Oferă o opțiune de reîncercare sau un motor de rezervă. Verifică separat eșecul inițializării și erorile apărute după pornire.

### P2 — 3. Un sfat vechi poate apărea în partida nouă

[app.js, gestionarea răspunsurilor](./app.js#L750) · [Partidă nouă, linia 827](./app.js#L827)

**Reproducere.** Cere un sfat, începe o partidă nouă și livrează apoi răspunsul la cererea anterioară. Sfatul vechi apare în partida nouă.

**Remediere recomandată.** Invalidează cererile de sfaturi și de mutări la schimbarea partidei. Un răspuns vechi nu trebuie să modifice mesajul, marcajele sau tabla curentă.

### P2 — 4. Explicație prea categorică la matul cu nebun și cal

[endings.js, linia 77](./endings.js#L77)

Lecția afirmă că matul se poate da doar în colțul de culoarea nebunului. Există și poziții în care matul este posibil pe un câmp alăturat. În exemplul verificat, albul joacă **Cc6#**, iar regele negru se află pe **b8**.

Poziția înainte de mutare, în format FEN, este `1k6/1B6/1K6/4N3/8/8/8/8 w - - 0 1`.

**Formulare recomandată pentru copil**

> Împinge regele spre un colț de culoarea nebunului tău. Acolo poți forța matul.

### P2 — 5. Explicație ambiguă la opoziție

[endings.js, linia 169](./endings.js#L169)

În poziția finală, pionul alb este pe **e7**. Câmpul **e6** este destinația regelui alb. Verificarea mutărilor legale confirmă că Re6 produce pat, iar după celelalte mutări negrul poate captura pionul.

**Formulare recomandată pentru copil**

> Dacă regele alb merge la e6 ca să apere pionul de pe e7, este pat. Dacă pleacă, iei pionul. Remiză!

### P3 — 6. Insigna „Toate lecțiile” se acordă prea devreme

[app.js, linia 286](./app.js#L286)

Condiția verifică numai cele 8 lecții tactice originale. Omite cele 5 lecții cu rege și pion, cele 6 maturi contra regelui singur și cele 16 lecții de deschideri, apărări și maturi rapide. Insigna poate fi obținută după **8 din 35 de lecții**.

**Remediere recomandată.** Verifică toate cele 35 de lecții pentru insigna generală. Dacă cele 8 lecții tactice reprezintă un obiectiv separat, denumește insigna „Toate lecțiile de tactică”.

### P3 — 7. Testarea motorului se oprește înainte de răspuns

[test-endings.cjs, liniile 105–106](./test-endings.cjs#L105)

Testul verifică mesajul „Robotul se gândește...” imediat după e4. Poate trece chiar dacă motorul nu pornește sau nu livrează nicio mutare.

**Remediere recomandată.** Așteaptă răspunsul, verifică legalitatea mutării și confirmă că elevul poate juca din nou. Adaugă teste pentru anulare, schimbarea partidei, sosirea unui sfat vechi și eșecul pornirii motorului.

## 3. Ordine de studiu recomandată pentru un copil de 6 ani

| Ordine | Temă | Dificultate estimată din 5 |
|---:|---|---:|
| 1 | Mat cu două turnuri | 1 |
| 2 | Mat cu damă și turn | 1 |
| 3 | Mat cu dama | 2 |
| 4 | Pătratul pionului | 2 |
| 5 | Mat cu turnul | 3 |
| 6 | Opoziția | 3 |
| 7 | Mat cu doi nebuni | 4 |
| 8 | Mat cu nebun și cal | 5 |

Ultimele două teme pot rămâne opționale în etapa inițială. Dificultatea este orientativă și se poate ajusta în funcție de rezultatele copilului.

## 4. Evaluare generală

| Componentă | Evaluare |
|---|---:|
| Corectitudinea exercițiilor | 9/10 |
| Deschideri și apărări | 9/10 |
| Finaluri | 8/10 |
| Sistem de progres | 8/10 |
| Motorul de joc | 6/10 |
| Organizarea codului | 8/10 |
| Acoperirea testelor | 7/10 |
| **Evaluare generală** | **8/10** |

Notele reprezintă aprecierea din revizie. Ordinea recomandată a intervențiilor este stabilizarea jocului împotriva calculatorului, completarea testelor motorului, corectarea explicațiilor și actualizarea criteriilor pentru insignă.
