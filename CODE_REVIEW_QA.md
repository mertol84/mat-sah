# Code review și QA — Antrenament de șah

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
