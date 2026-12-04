# Report

Write in the user's language. Keep it short; put long evidence in a file only if asked.

## 1. Who gains what
One row per group from the needs matrix. Only list behaviours you verified; mark source-only ones.

| Who | Before | Now | How verified |
| --- | --- | --- | --- |
| Screen reader users | Cart count changed silently; icon buttons read as "button" | Cart updates announced; every button has a name | Browser, accessibility tree + live region check |
| Keyboard and switch users | Cart overlay unreachable, focus lost behind it | Native dialog: focus in, Escape closes, focus returns | Browser, keyboard only |
| Low vision | Zoom blocked; layout scrolled sideways at 320 px | Zoom allowed; no horizontal scroll at 320 px | Browser, 320 px viewport |
| Colour blind | Stock shown by dot colour only | "In stock" text next to the dot | Source + browser |
| Deaf and hard of hearing | Video without captions | Captions track wired; caption text TODO | Source-only, needs human |
| Motor and tremor | Reorder by drag only; 16 px icons | Move up/down buttons; 24 px targets | Browser |
| Cognitive and learning | Errors shown as red borders; 60 s timer wiped the form | Text errors with focus; timer removed | Browser |
| Vestibular and seizure | Carousel and pulse ran forever | Pause button; motion off under reduced motion | Browser, media emulation |

(Example rows. Replace with the project's real findings.) Add one line noting that older users and people with temporary or situational limits get the same benefits.

## 2. What changed
Files changed, grouped by shared shell, shared components, page content. One root cause per item, with WCAG criterion.

## 3. Checks run
Tools actually used (browser, emulations, axe, project tests) and their before/after results. Coverage list status: fixed, verified-ok, blocked, not tested.

## 4. Human work left
- Real screen reader passes on the main tasks: NVDA + Firefox/Chrome, JAWS + Chrome/Edge, VoiceOver + Safari (macOS, iOS), TalkBack + Chrome. See [assistive-testing.md](assistive-testing.md).
- Content only people can write: caption and transcript text, alt text for images whose meaning wasn't clear, plain-language rewrites.
- Brand decisions: colours that can't reach contrast without a design change.
- Testing with disabled users.

Never write "WCAG compliant", "fully accessible", "works for all disabled people" or a score without its coverage.
