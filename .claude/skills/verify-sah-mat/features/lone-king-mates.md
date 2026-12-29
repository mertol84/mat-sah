# Mate against a lone king

The student has a king and a few pieces against a single black king, and must give mate in at most 50 moves. The black king runs away by itself, so each game is different.

## Sub-features

- `mate`: mate shows "Șah mat! Bravo!" and marks the exercise as done.
- `counter`: the screen counts the full moves, "N din 50".
- `undo`: `Înapoi` takes back the last move and Black's answer.
- `restart`: `Din nou` returns to the start position.

## How to get to it (user POV)

- `Lecții`, section "Mat regelui singur": `Două turnuri` and the other piece sets listed under it.
- `Mai departe` after a mate, which opens the next exercise.

## Driving it with drive.mjs

Preconditions: new run.

- **Open:** `drive open lectii`, `drive click "Două turnuri"`. White has a king on e1 and rooks on a1 and h1. Black has a king on d5. The message is "Joci cu albul. Dă mat în 50 de mutări."
- **Move and counter:** `drive move h1h4`, `drive wait "E rândul tău."`. The counter shows "1 din 50".
- **Undo:** `drive click Înapoi`. The counter shows "0 din 50" and the rook is on h1 again.
- **Restart:** `drive click "Din nou"`. The first message is back.
- **Mate:** repeat these steps, and read the board after each `drive wait "E rândul tău."`:
  1. If the king is next to a rook, move that rook along its rank to the far side of the board. Keep the two rooks on different files.
  2. If no rook is on the rank directly below the king, put one there.
  3. If one rook is there, give check with the other rook on the king's rank.

  An example that gave mate: `h1h4`, `a1a5`, `h4h6`, `a5a7`, `h6h8`.
- **Proof:** the message is "Șah mat! Bravo!" and `drive storage sahLec` contains `mat-2t`. Take `drive shot mate`. Then `drive click Închide` shows "✓ făcută" for `Două turnuri`.

## Gotchas

- The king's answers are partly random. Do not replay the example without reading the board.
- After mate there is no black answer, so `wait "E rândul tău."` stops with a timeout. Look for "Șah mat!" in the output of `move` first.
- The king can capture a rook that is next to it without protection. The message then asks if mate is still possible.
- The other piece sets need real chess technique. If you do not play them to the end, report their mate as skipped.
