# Progress and parent page

The progress page shows the student's level, points, results, activity and badges. The parent page has a report to copy, advice, settings for sound and board colours, and a button that deletes the results after a confirmation.

## Sub-features

- `stats`: solved on the first try, on the second try, and failed.
- `badges`: a badge changes from "Încă nu" to "O ai".
- `report`: `Copiază raportul` copies a text report.
- `settings`: sound on or off, and three board colours.
- `wipe`: `Șterge rezultatele` asks for a second press, then deletes the results and lessons.

## How to get to it (user POV)

- Menu, `Progres`. The summary at the end of a day also has a `Progres` button.
- Menu, `Părinte`.

## Driving it with drive.mjs

Preconditions: new run. Solve one problem first: `drive click Începe`, `drive move g6g8`, `drive click Închide`.

- **Statistics:** `drive click Progres`. The text has "10 puncte", "1 din prima" and "Prima problemă O ai".
- **Report:** `drive click Părinte`, `drive click "Copiază raportul"`, `drive wait "Raport copiat."`
- **Sound:** `drive click "Sunet pornit"`. The button becomes `Sunet oprit`.
- **Board colour:** `drive click Lemn`. After `drive click Acasă` and `drive click "Mai departe"`, `drive shot wood` shows a brown board. Return with `drive click Închide` and `drive click Părinte`.
- **Wipe, not confirmed:** `drive click "Șterge rezultatele"` changes the button to "Sigur? Apasă din nou". Then `drive wait "Șterge rezultatele" 6` shows the first label again, and `drive storage sahT1` still has the result.
- **Wipe, confirmed:** `drive click "Șterge rezultatele"` and, within 4 seconds, `drive click "Sigur? Apasă din nou"`. The text says "Rezultatele au fost șterse."
- **Proof:** `drive storage sahT1` prints `{}` after the wipe, and `drive click Acasă` shows "0 din 150 de puncte". `drive storage sahOpt` prints `{"sound":0,"board":1}`, so the settings stay. Repeat the check after `drive reload`.

## Gotchas

- Run the wipe last. It deletes the state that the other checks need.
- The two presses of the confirmed wipe must be separate commands sent one directly after the other.
- The wipe keeps the saved robot game and the settings.
- If the browser refuses the clipboard, the page shows the report text instead of "Raport copiat." In a trial run the copy did not change the clipboard of the computer, so do not look for the report there.
- Badges for several days or weeks need a clock change. Report them as skipped.
