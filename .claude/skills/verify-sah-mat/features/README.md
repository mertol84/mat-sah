# sah-mat verification map

This directory is the maintained source for verifying what a user sees and does in sah-mat. Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Launch a new run as described in [SKILL.md](../SKILL.md). The profile is empty, so the student has 0 points and no saved game.
- Run `doctor` and require exit code 0.
- Use a viewport of 1280x900 unless a recipe sets another size. A layout change also needs 390x844 and 320x568.
- Never drive an instance that this verification run did not start.

## Driving conventions

- `drive` in the recipes means `node .claude/skills/verify-sah-mat/drive.mjs <run>`, with your own run name.
- Start each recipe from the baseline unless its preconditions say otherwise.
- Treat commands as literal. The app's text is Romanian: keep quoted names as written.
- The screen shows most text in capitals. The commands use the real text, for example `Mai departe`.
- Boards print with rank 8 at the top. Capitals are White pieces, small letters are Black. The line above the board says which side is at the bottom of the screen.
- Moves use squares, for example `g6g8`. The app writes Romanian notation: `R` is the king (rege), `D` queen, `T` rook, `N` bishop (nebun), `C` knight (cal).
- `open` does nothing when the address already has that route. Lessons, problems and summaries do not change the address, so leave them with `drive click Închide` or the button on the screen.
- After a move that gets an answer, use `wait` with the text from the recipe before the next move. A move made too early is ignored without a message.

## Proof and skip reporting

- Capture the user action and the state after it, not only the last screen.
- Prove a saved change twice: with `storage`, and on the screen after `reload`.
- Name the feature file, the sub-feature ID and the entry point with each piece of evidence.
- Report a path that you could not reach with the command that failed and the precondition that was not met.
- Do not report an entry point as verified because a different entry point worked.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph that describes the behaviour. Then it has exactly four H2 sections in this order:

1. `Sub-features` lists short IDs with one line for each behaviour.
2. `How to get to it (user POV)` lists every entry point.
3. `Driving it with drive.mjs` starts with `Preconditions:` and pairs each user action with an exact command and the observable result.
4. `Gotchas` lists traps that waste or invalidate a run.

Keep implementation details out of the map.

## Features

- [Daily training](./daily-training.md): the mate problems of a day, two chances, hints, scores and repeating mistakes.
- [Lessons and openings](./lessons-and-openings.md): guided lessons, exercise series, pawn lessons and openings.
- [Mate against a lone king](./lone-king-mates.md): giving mate to a king that runs away, in 50 moves.
- [Play against the robot](./play-robot.md): a full game with levels, hints, undo and a saved position.
- [Progress and parent page](./progress-and-parent.md): statistics, badges, report, settings and deleting results.
