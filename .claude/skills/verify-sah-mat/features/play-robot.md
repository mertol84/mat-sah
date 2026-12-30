# Play against the robot

The student plays a normal game against the computer, with White or Black, on one of ten levels. The student can ask for advice and take moves back. The game is saved and continues after the page closes.

## Sub-features

- `reply`: the robot answers each move.
- `level`: the list `Nivel` has `1` to `9`, then `Mare maestru`.
- `hint`: `Sfat` names a piece, then `Arată mutarea` shows the move and the reason.
- `undo`: `Înapoi` returns to the student's previous turn, also while the robot thinks.
- `new-game`: `Joc nou: alb` or `Joc nou: negru`. With Black, the board is turned and the robot starts.
- `resume`: the game survives a reload and a visit to another screen.
- `copy`: `Copiază partida` copies the moves.
- `promotion`: a pawn on the last rank asks which piece it becomes.

## How to get to it (user POV)

- Menu, `Joacă`.
- Home, the card `Joacă o partidă`. It says "Cu robotul", or "Ai una începută" when a game is saved.

## Driving it with drive.mjs

Preconditions: new run, no saved game.

- **Open:** `drive open joaca`. The message is "E rândul tău. Ce vrea robotul?" and White is at the bottom.
- **Level:** `drive focus-board`, `drive key Tab`, `drive key ArrowDown 2` selects level 3. On a Mac the arrow keys open the list instead.
- **Play:** `drive move e2e4` shows "Robotul se gândește...". `drive wait "E rândul tău"` then shows one black move after "1. e4".
- **Hint:** `drive click Sfat`, `drive wait "Unde poate merge"`, `drive click "Arată mutarea"`. The message has a move and a reason, for example "d4 · Ocupă centrul tablei."
- **Resume:** `drive reload` keeps the position and the moves. `drive click Acasă` shows "Ai una începută". `drive click "Joacă o partidă"` returns to the same position.
- **Undo:** `drive click Înapoi`. The move list says "Mutările apar aici." and the pawn is on e2.
- **Undo while the robot thinks:** select `Mare maestru` with `ArrowDown 9`, `drive move e2e4`, and immediately `drive click Înapoi`. The board is in the start position and stays there.
- **Play Black:** `drive click "Joc nou: negru"`, `drive wait "E rândul tău"`. The state says "Black at the bottom" and White has made one move.
- **Copy:** `drive click "Copiază partida"`, `drive wait "Partida e copiată"`.
- **Phone:** `drive size 390x844`, `drive move e7e5`, `drive shot phone`. The board fits the width and the menu is at the bottom. Restore with `drive size 1280x900`.
- **Proof:** `drive storage sahJoc` agrees with the screen. `pgn` has the moves, `me` is `w` or `b`, and `level` is 0 to 9 for the ten levels. Read it before and after `drive reload`.

## Gotchas

- The robot's moves vary. Check that it made one legal move, not which move it made.
- `pgn` uses English piece letters (`Nh3`), while the screen uses Romanian ones (`Ch3`).
- `state` does not show the selected level. Read `level` from `sahJoc`, or take a screenshot.
- `Sfat` is disabled while the robot thinks and after the end of the game.
- `move e7e5` with Black needs an empty e6 and e5. Choose another legal move if White's move prevents it.
- Promotion and the end of a game have no fixed recipe, because the robot varies. Report them as skipped unless you play that far. The promotion buttons are `Damă`, `Turn`, `Nebun`, `Cal` and `Renunță`.
