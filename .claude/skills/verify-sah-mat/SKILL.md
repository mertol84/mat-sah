---
name: verify-sah-mat
description: Drive the real sah-mat chess app (Romanian web UI for children) in a private headless Chrome and capture proof. Use after changing the app's scripts, index.html or lesson data, when asked to verify, reproduce or screenshot behaviour in the app, or before claiming that a UI change works.
---

# Verify sah-mat

sah-mat is a static web app: `index.html` plus plain scripts, with no build and no install. A user touches one page with six menu screens and a chess board. This skill drives that page with real mouse and keyboard events, then keeps the evidence.

The tests in `tests/` check data and logic without a browser. Run `npm test` too when you change code. They do not replace a run of this skill.

## Helpers

One script does everything. It needs Node 22 or later and Chrome or Edge, and no packages. Run it from the repo root:

```
node .claude/skills/verify-sah-mat/drive.mjs <run> <command> [arguments]
```

`<run>` is a name that you choose (letters, digits, `-`, `_`). Each run has its own port, Chrome, profile and evidence folder, so several runs can work side by side. Set `CHROME_PATH` if the script does not find the browser.

The examples below write `drive` for `node .claude/skills/verify-sah-mat/drive.mjs`, and use the run name `demo`.

## Launch

```
drive demo launch
```

The app is ready when the command prints `READY demo http://127.0.0.1:<port>/`. The menu is then on the screen and the profile is empty: no results, no saved game. No seed data is necessary.

Always finish with `drive demo stop`, also after a failure.

To check the published site, use `drive demo launch --live`. All other commands stay the same. Run it from a checkout of the deployed commit, after its deploy job is finished: `doctor` then compares the site with your files.

## Doctor

```
drive demo doctor
```

Run it after launch, and whenever something looks wrong. It changes nothing. Exit code 1 means that at least one line says `FAIL`.

- `FAIL server`: the port does not belong to this run. Stop, then launch under a new name.
- `FAIL page is older than ...`: you edited a file after the page loaded. Use `drive demo reload`.
- `FAIL site differs from this checkout in ...` (`--live` only): the deploy is not finished, or your checkout is not the deployed commit.
- `FAIL site still has ?v=dev` (`--live` only): the deploy job did not set the version.
- `WARN ... uncaught exceptions`: read them with `drive demo errors`.

## Drive

Read [features/README.md](features/README.md) first, then the file of the feature that you verify.

| Command | What it does |
| --- | --- |
| `click "<name>"` | Clicks the visible button with this text or ARIA label |
| `move e2e4` | Clicks the piece, then the target square |
| `drag e2e4` | Drags the piece to the target square |
| `focus-board`, `key ArrowUp 2`, `key Enter` | Plays with the keyboard |
| `wait "<text>" [seconds]` | Waits until the screen shows this text (10 seconds by default) |
| `state` | Prints the route, board, message, text, buttons and saved keys |
| `storage <key>` | Prints one saved value |
| `open <route>` | Changes the address to `#acasa`, `#lectii`, `#deschideri`, `#joaca`, `#progres` or `#parinte` |
| `reload` | Reloads the page and keeps the saved progress |
| `size 390x844` | Changes the viewport for all later commands |
| `shot <name>` | Saves a screenshot |
| `layout` | Opens the play screen, training and a lesson at 15 screen sizes. Checks that the board, the message and the main buttons show without scrolling. Exit code 1 means that a line says `FAIL` |
| `errors` | Prints the uncaught exceptions since launch |

`click`, `move`, `drag`, `key`, `wait`, `open` and `reload` print the new state, so a separate `state` is rarely necessary. A command that cannot do its job prints `ERROR` and exits with code 1.

`click` ignores case and diacritics. A part of the name is enough if only one visible button contains it. If more than one matches, the error lists all the visible names.

## Evidence

Evidence goes to `<system temp folder>/verify-sah-mat/<run>/evidence/`. `launch` and `stop` print the full path.

- `transcript.log`: every command with its time and output, written automatically.
- `<name>.png`: the screenshots.
- `chrome.log`: the browser log.

A proof must meet these standards:

- Use the path of a real user: buttons, board and menu. Do not call app functions and do not write to localStorage.
- Show the action and the state after it, not only the last screen.
- Check the side effect as well as the screen: read the saved key with `storage`, then `reload` and look again.
- Children use the app on phones. For a layout change, run `layout`, then repeat the proof at `size 390x844` and `size 320x568`: the message and the buttons under the board must be visible.
- Take a screenshot when the change is visual, and open it. The text output cannot show a wrong colour, an overlap or a wrong piece image.
- Finish with `errors`. The expected output is `none`.
- Do not mock the robot. It runs in the page and its answers are part of the behaviour.

## Cleanup

```
drive demo stop
```

This closes only the Chrome and the server that this run started, and deletes its profile. The evidence stays. Never end Chrome by process name, because the user's own browser has the same name.

A stopped run name cannot be used again while its evidence exists. Choose a new name.
