# Needs matrix: who is blocked, what to check, what to add

Walk every group for every item on the coverage list. Recipes are in [patterns.md](patterns.md). WCAG numbers are 2.2 success criteria; AAA items are marked and are optional.

## Blind and screen reader users
They hear the page as a linear list of names, roles and states.
- Page `lang` set; foreign phrases have their own `lang` (3.1.1, 3.1.2).
- Unique, descriptive `<title>` per page or route; SPAs update it and move focus or announce on route change (2.4.2).
- Landmarks: `header`, `nav`, `main`, `footer`; one `h1`, headings in order and used for every section title (1.3.1, 2.4.6).
- Skip link to `main` as the first Tab stop (2.4.1).
- Every image has `alt`: meaningful text for content, `alt=""` for decoration; SVG icons `aria-hidden="true"` inside a named control (1.1.1).
- Every control has a role and an accessible name: real `<button>` and `<a href>`, icon buttons named, name contains visible label text (4.1.2, 2.5.3).
- States exposed: `aria-expanded`, `aria-pressed`, `aria-current`, `aria-invalid`, selected tab, open dialog (4.1.2).
- Dynamic changes announced: cart counts, toasts, form results, loading and async results via a live region that exists before it changes (4.1.3).
- Tables use `th` with `scope`; data charts have a text or table alternative (1.3.1, 1.1.1).
- Link text makes sense out of context; no "click here" (2.4.4).

## Keyboard, switch and voice control users
They use Tab, Shift+Tab, Enter, Space, Escape, arrows, or speak control names.
- Everything clickable is reachable and operable by keyboard; no `div`/`span` click handlers without button semantics (2.1.1).
- No keyboard traps; dialogs trap focus intentionally and release it on close (2.1.2).
- Logical focus order; no positive `tabindex` (2.4.3).
- Visible focus indicator on every focusable element, never `outline: none` without a replacement, not hidden behind sticky headers (2.4.7, 2.4.11).
- Dialogs: focus moves in, Escape closes, focus returns to the trigger, background inert. Menus: Escape closes, focus returns.
- Voice control: visible label text is part of the accessible name (2.5.3).
- Keyboard shortcuts of a single character can be turned off or remapped (2.1.4).

## Low vision users (zoom, magnifier, high contrast)
- Zoom not blocked: no `user-scalable=no` or `maximum-scale=1` (1.4.4).
- Reflow: no horizontal scroll at 320 CSS px width; no fixed pixel widths on layout containers (1.4.10).
- Text contrast 4.5:1 (3:1 for large text); UI component and focus indicator contrast 3:1 (1.4.3, 1.4.11). Check hover, disabled-looking, placeholder and on-image text.
- Text spacing override doesn't break layout (1.4.12).
- `forced-colors: active` (Windows High Contrast): focus rings, borders of custom controls and icons still visible; use `outline` (survives) rather than `box-shadow` (removed) for focus.
- Content on hover/focus (tooltips) is dismissible, hoverable and persistent (1.4.13).

## Colour blind users (about 1 in 12 men)
- Meaning never by colour alone: stock dots, status chips, required fields "in red", error borders, chart series, links inside text all get text, icon, pattern or underline as well (1.4.1).

## Deaf and hard of hearing users
- Prerecorded video with speech or meaningful sound has synchronised captions: `<track kind="captions" srclang=".." label="..">` pointing to a WebVTT file (1.2.2). If you cannot write accurate captions, wire the track and a placeholder file marked TODO and report it.
- Audio-only content has a transcript (1.2.1); live media has a caption plan (1.2.4).
- No information, alert, or error conveyed only by sound.
- Video player controls (play, mute, captions toggle) are keyboard operable.

## Motor, tremor and limited dexterity
- Pointer targets at least 24x24 CSS px or spaced so 24 px circles don't overlap (2.5.8); 44 px is better on touch.
- Every drag operation has a single-pointer and keyboard alternative such as "Move up"/"Move down" buttons (2.5.7).
- No path-based or multipoint gestures required (2.5.1); actions fire on release, not press (2.5.2).
- Forms use `autocomplete` and correct input `type` to cut typing (1.3.5); no redundant re-entry (3.3.7).
- Time limits can be turned off, adjusted or extended (2.2.1).

## Cognitive, learning, dyslexia, ADHD, memory
- Clear labels and instructions before the field, not placeholder-only (3.3.2).
- Required fields marked in text ("required" or `*` explained), not colour (3.3.2, 1.4.1).
- Errors: identify the field, say what's wrong and how to fix it, keep user input, move focus to the first error or an error summary (3.3.1, 3.3.3).
- Success and status messages stay long enough to read; don't auto-dismiss essential confirmations.
- Consistent navigation and help location across pages (3.2.3, 3.2.6).
- Accessible authentication: no memory or transcription puzzle; allow paste and password managers (3.3.8).
- No unexpected context change on focus or input (3.2.1, 3.2.2).

## Vestibular disorders, migraine, seizure risk
- Respect `prefers-reduced-motion: reduce`: stop auto-rotation, parallax, looping and large transitions; swap to fades or nothing.
- Anything that moves, blinks or scrolls automatically for more than 5 s has pause/stop/hide (2.2.2); autoplay video gets controls or doesn't autoplay.
- Nothing flashes more than 3 times per second (2.3.1).

## Older users and situational limits
Older users often combine several of the above (lower vision, tremor, hearing loss). Bright sunlight, a broken arm, a noisy train or a slow phone create the same needs temporarily. The groups above already cover them; mention it in the report.
