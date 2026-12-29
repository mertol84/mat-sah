# Lessons and openings

A lesson explains one idea while the student plays the moves on the board and the app answers for the other side. The tactics lessons also have 50 exercises each, in series of 5. Pawn endings and openings use the same guided board.

## Sub-features

- `lesson`: the student plays the right moves and the lesson is marked as done, for 10 points.
- `wrong-move`: a wrong move goes back and the message starts with "Nu încă."
- `show-piece`: `Arată piesa` marks the piece to move.
- `series`: exercises in groups of 5, with their own count.
- `pawn-lesson`: king and pawn endings.
- `opening`: opening moves with White or Black. With Black, the board is turned.

## How to get to it (user POV)

- Home, the card with `Lecție nouă`. It opens the next lesson directly.
- `Lecții`, a tactics chapter, then `Vezi lecția` or a series.
- `Lecții`, a lesson under "Rege și pion".
- `Deschideri`, any opening.
- `Mai departe` or `Exerciții (50)` at the end of a lesson.

## Driving it with drive.mjs

Preconditions: new run, no lesson done.

- **Open a lesson:** `drive open lectii`, `drive click Furculița`, `drive click "Vezi lecția"`. The message is "Calul poate ataca regele și dama. De unde?"
- **Wrong move:** `drive move g4h6` shows "Nu încă." and the knight is on g4 again.
- **Show the piece:** `drive click "Arată piesa"`, then `drive shot marked`. Only the screenshot shows the mark.
- **Finish the lesson:** `drive move g4f6`, `drive wait "Regele a fugit"`, `drive move f6h7`. The message starts with "Regele trebuie să fugă din șah." and the buttons are `Mai departe`, `Exerciții (50)` and `Din nou`.
- **Exercise series:** `drive click "Exerciții (50)"`, `drive click "Seria 1 ·"`, `drive move h4g2`, `drive wait "Mai mută"`, `drive move g2f4`. The message starts with "Din prima!". After `drive click Închide`, series 1 shows "1 din 5".
- **Opening with Black:** `drive open deschideri`, `drive click "Matul în 2 mutări"`, `drive wait "Fă loc damei"`. The state says "Black at the bottom". Then `drive move e7e5`, `drive wait "Dă mat!"`, `drive move d8h4`. The list of moves ends in "2. g4 Dh4#".
- **Opening with White:** `drive click Închide`, `drive click "Matul în 4 mutări"`, `drive move e2e4`, `drive wait "Dama atacă"`, `drive move d1h5`, `drive wait "Două piese"`, `drive move f1c4`, `drive wait "Dă mat!"`, `drive move h5f7`. The list of moves ends in "4. Dxf7#".
- **Pawn lesson:** `drive open lectii`, `drive click "Pătratul: fugi"`, `drive move h4h5`, `drive wait "Pătratul e mai mic"`, `drive move h5h6`, `drive wait "Regele fuge"`, `drive move h6h7`, `drive wait "Încă un pas"`, `drive move h7h8`. The list of moves ends in "4. h8=D".
- **Proof:** `drive storage sahLec` has one dated entry for each finished lesson: `furculita`, `mat2`, `mat4`, `patrat-alb`. After `drive click Închide` and `drive reload`, the lesson shows "✓ făcută" instead of "+10".

## Gotchas

- The other side answers after a short pause. A move made during "Negrul mută..." or "Albul începe..." is ignored without a message, so always wait for the next text.
- `Seria 1` also matches `Seria 10`. Use `"Seria 1 ·"`.
- Closing a lesson early does not mark it as done.
- The home card always shows the next lesson that is not done. Its title changes after each finished lesson.
- In exercises, Black can have more than one answer. Read the board from `state` if the second move is refused.
