# a11y-repair

An Agent Skill that makes an existing web project usable by disabled people, then proves it.

Tell your coding agent "use the a11y-repair skill on this project". It maps every route and component, fixes barriers in the project's own code (shared code first), re-checks them by behaviour in a browser, and reports what each group of users gains and what still needs a human.

```bash
npx skills add huseyinkaplandev/a11y-repair
```

Then, in your agent:

```text
use the a11y-repair skill on this project
```

Add "audit only" for a read-only report, or name a page or component to keep it scoped.

## Who it works for

| Group | What it checks and adds |
|---|---|
| Blind and screen reader users | `lang`, per-route titles, landmarks, one `h1`, skip link, alt text, a role and name on every control, states (`aria-expanded`, `aria-current`, `aria-invalid`), live regions for status changes, chart text alternatives |
| Keyboard, switch and voice users | Everything operable without a mouse, visible `:focus-visible`, no lost focus after async actions, dialogs that take and return focus, Escape, visible label inside the accessible name |
| Low vision | Zoom not blocked, 320 px reflow, text contrast 4.5:1, focus rings that survive `forced-colors`, tooltips that stay |
| Colour blind | Errors, status and required fields carry text or an icon, not only colour |
| Deaf and hard of hearing | Caption `<track>` wiring (with a marked TODO, never invented captions), transcripts, no sound-only alerts |
| Motor and tremor | 24 px targets, a button or keyboard path for every drag, `autocomplete`, adjustable time limits |
| Cognitive and learning | Visible labels, errors that explain the fix and keep input, messages that stay long enough to read |
| Vestibular and seizure risk | `prefers-reduced-motion`, pause for anything moving over 5 s, no flashing |
| Older users and situational limits | Covered by the groups above; called out in the report |

The full checklist with WCAG 2.2 numbers is in [needs-matrix.md](skills/a11y-repair/references/needs-matrix.md).

## What a run looks like

1. **Map:** `scripts/inventory.mjs` lists frameworks, routes, layouts and components. Every item ends as fixed, verified-ok, blocked or not tested.
2. **Baseline:** `scripts/static-scan.mjs` (source anti-patterns), then the browser: Tab order, accessibility tree, each component by keyboard, 320 px, reduced motion, `scripts/contrast-check.js`, and `scripts/axe-scan.mjs` when Playwright and axe-core are already installed.
3. **Fix:** page shell, then shared components, then page content. Native HTML before ARIA. No overlays, no trackers, no new runtime dependencies, no installs without permission.
4. **Verify by behaviour:** the same checks again.
5. **Report:** a "who gains what" table, files changed, checks run, and the human work left (NVDA, JAWS, VoiceOver, TalkBack passes; captions and alt content; testing with disabled users). It never claims WCAG compliance.

All scripts are plain Node or browser JavaScript with no dependencies, except `axe-scan.mjs`, which uses the project's own Playwright and axe-core if present.

## Agents

Installed by [`skills`](https://github.com/vercel-labs/skills) into `.claude/skills` (Claude Code) and `.agents/skills` (Codex, OpenCode, Gemini CLI, Antigravity, Cursor and others).

| Agent | Status |
|---|---|
| Claude (Claude Code subagent, Opus) | Run on the SPA test project |
| Codex (desktop app CLI 0.167, gpt-6.2-sol) | Run on the SPA test project |
| OpenCode 1.19 (hy4-flash-free) | Run on both test projects |
| Gemini CLI, Antigravity, Cursor | Install path verified, not run |

## Results

SPA console (`score-spa.mjs`, 33 behaviour and axe checks). Baseline 0/33, reference fix 33/33.

| Agent | Prompt | Skill version | Score | Missed |
|---|---|---|---|---|
| Claude (subagent) | plain "make this accessible" | none requested | 33/33 | |
| Claude (subagent) | "use the a11y-repair skill" | 1.0.0 | 33/33 | |
| Codex | plain | none requested (loaded a global `accessibility` skill) | 33/33 | |
| Codex | a11y-repair | 1.0.0 | 33/33 | |
| Codex | a11y-repair | 1.0.1 | 32/33 | chart-alt: data table put in a `<details>` next to the figure, not linked to it |
| OpenCode | plain | none requested (loaded a global `accessibility` skill) | 31/33 | retry-focus, reflow |
| OpenCode | a11y-repair | 1.0.0 | 28/33 | contrast on 4 routes (axe missing, contrast skipped; a fix lowered a CTA to 3.1:1), results-announced |
| OpenCode (run A) | a11y-repair | 1.0.1 | 32/33 | label-in-name: visible text wraps onto two lines, name is the same words on one line (likely a scorer false negative on whitespace) |
| OpenCode (run B) | a11y-repair | 1.0.1 | 0/33 | did not finish: stalled on a browser tool call after about 6 minutes, killed by the 40 minute timeout before any real fix landed |

Both 1.0.1 OpenCode runs loaded the skill and ran `contrast-check.js`. Run A, which finished, had no contrast failures.

Static shop (`score.mjs`, 36 checks):

| Agent | Prompt | Skill version | Score | Missed |
|---|---|---|---|---|
| OpenCode | plain | none requested (global `accessibility` skill) | 36/36 | |
| OpenCode | a11y-repair | 0.2.1 (pre-release) | 30/36 | |
| OpenCode | a11y-repair | 1.0.0 | 35/36 | target-size on the skip link (scorer false negative) |

How to read this:

- These are single runs (n=1 per cell, except where noted) on two small projects seeded with common bugs. They show the skill works across agents; they don't prove it beats a plain prompt.
- Strong agents fixed nearly everything with a plain "make this accessible" prompt too. The skill's value there is the coverage list, the behaviour checks and the report of what is left, not a higher score.
- The "plain prompt" arms were not skill-free: OpenCode and Codex loaded a globally installed generic `accessibility` skill on their own. Which skills the Claude subagents could see was not recorded.
- Scorer edits after the first runs, each to accept a valid alternative implementation (baseline stayed 0/33, reference fix stayed 33/33): chart check now looks at every chart candidate, not the first `<figure>`; tooltip check accepts a help control found by structure (`.help`, `aria-describedby`/`aria-controls` pointing at the tip) and doesn't re-click an already open tip; `<summary>` counts as a disclosure; result announcements may say "suggestions". Known remaining false negative: the static-shop target-size check flags a skip link that is only visible on focus.

## Run the eval yourself

```bash
cd eval
npm install
node score-spa.mjs fixtures/spa-console              # 0/33 baseline
node score-spa.mjs fixtures/spa-console-reference    # 33/33 reference fix
node score.mjs fixtures/static-shop                  # static shop baseline
```

`--strict` adds 4 checks for the Retry control, on both the success and the failure path: focus lands on that row's Retry control, and the result itself (not only "Retrying") is announced. Focus and announcement are scored separately. `fixtures/spa-console-focus-only` is a negative control that keeps focus but never announces the result; it must pass the focus checks and fail the result checks:

```bash
node score-spa.mjs fixtures/spa-console-reference --strict   # 37/37
node score-spa.mjs fixtures/spa-console-focus-only --strict  # 35/37: both result checks fail
```

The control also shows a gap in the default `retry-announced` check: it passes on the progress message alone. It stays as is so the published scores remain comparable. The published results above use the default 33 checks.

Copy a fixture somewhere else, install the skill there (`npx skills add <path-or-repo> -a <agent> -y --copy`), run your agent with "use the a11y-repair skill on this project", then score the copy. The scorers launch your installed Chrome (`channel: 'chrome'`).

## Limits

- The browser accessibility tree is not a screen reader. Real NVDA, JAWS, VoiceOver and TalkBack passes are still needed and are listed in every report.
- Content the agent can't know (captions, image meaning, plain-language rewrites) is wired up and marked `TODO(a11y)`, not invented.
- It targets WCAG 2.2 A and AA. AAA items are optional.

## License

MIT
