# Daily training

Each day has 6 or 7 chess problems. The student moves on the board, has two chances for each problem, and can ask for a hint or for the answer. Points and mistakes are saved, and mistakes come back later.

## Sub-features

- `solve`: a correct mate on the first try gives "Din prima!" and 10 points.
- `second-chance`: after a wrong move the student tries again, for 5 points.
- `hint`: `Ajutor` gives an idea, and a second press marks the piece.
- `reveal`: `Arată-mi` ends the problem with 0 points and shows the answer.
- `two-moves`: in "mat în 2" problems Black answers between the two moves.
- `day-end`: the last problem opens a summary with the score.
- `repeat`: `Refă greșelile` gives the failed problems again.
- `input`: the board accepts click, drag and keyboard.

## How to get to it (user POV)

- Home (`Acasă`), button `Începe`. It becomes `Mai departe` when the day is started.
- Home, a day in the list, for example `Ziua 2 Ultima linie`.
- Home, button `Refă greșelile`, after at least one mistake.

## Driving it with drive.mjs

Preconditions: new run, nothing solved. Follow the bullets in order.

- **Start:** press the start button. `drive click Începe` shows "1 din 7", "Albul dă mat în 1" and "2 șanse".
- **Solve:** move the rook. `drive move g6g8` shows "Din prima! Șah mat."
- **Second chance:** `drive click "Mai departe"`, then the wrong move `drive move c5c4`. The message says "Mai ai o șansă" and the screen shows "o șansă". `drive click "Mai încerc"` returns the pieces.
- **Hint:** `drive click Ajutor` shows "Caută toate șahurile. Doar unul e mat." The same command again adds "Mută piesa marcată."
- **Drag:** `drive drag e7a7` shows "Bravo! Șah mat.", not "Din prima!".
- **Reveal:** `drive click "Mai departe"`, then `drive click Arată-mi`. The message says "O faci iar peste 2 zile." and the answer line shows "Răspuns: 1. Da1#".
- **Mate in two:** `drive click "Mai departe"`, `drive move e2g2`, `drive wait "Mai mută"`, `drive move f4h4`. The last message is "Din prima! Șah mat."
- **Leave and repeat:** `drive click Închide` shows "4 din 7" and 25 points at home. `drive click "Refă greșelile"` shows "1 din 2". Solve the two problems with `drive move e7a7`, `drive click "Mai departe"`, `drive move f1a1`.
- **Whole day:** in another new run, solve all 7 problems, with `drive click "Mai departe"` between them:
  1. `g6g8`
  2. `e7a7`
  3. `f1a1`
  4. `e2g2`, wait, `f4h4`
  5. `d8d7`, wait, `c6c8`
  6. `f4c7`, wait, `h6h8`
  7. `d8d7`, wait, `g3b8`

  "wait" is `drive wait "Mai mută"`. Then `drive click Gata` shows "Toate din prima!", "7/7" and "+70 puncte".
- **Keyboard:** on the first problem, `drive focus-board` puts the cursor on e2. Then `drive key ArrowRight 2`, `drive key ArrowUp 4`, `drive key Space`, `drive key ArrowUp 2`, `drive key Enter` plays g6g8 and shows "Din prima! Șah mat."
- **Proof:** `drive storage sahT1` has one entry for each finished problem. `first` is 2 for the first try, 1 for the second try or a hint, and 0 for a revealed answer. `drive reload` keeps the points and the "din 7" count. Take `drive shot <name>` on the solved board.

## Gotchas

- Black's answers in "mat în 2" problems are chosen at random. The second moves above matched the answers seen in trial runs. If a second move is refused, read the board from `state` and find the mate in the position on the screen.
- An illegal move is ignored without a message, and the student keeps both chances. To test a wrong answer, use a legal move that does not give mate.
- Repeating a failed problem on the same day does not add points. The button says "Mai bine poimâine", but it works.
- Mistakes become due after 2 days. This harness does not change the clock, so report that part as skipped.
- The summary screen has no `Închide`. Leave it with `drive click Acasă`.
- Several days have the same name in different weeks. Use the full label from the `buttons:` line.
