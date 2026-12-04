# Assistive technology and user acceptance

Use this for the human-work section of every report, and in depth when the request prioritizes blind, low-vision, Deaf, hard-of-hearing, or other users; a change affects announcements, keyboard journeys, media or audio cues; or a release will claim accessibility benefits. Test the real task flow the person needs to finish, not only individual elements.

## Evidence levels

- **Source only:** markup/CSS review. Record as source-only.
- **Browser:** DOM, accessibility tree, keyboard, reflow, automated rule check. Record browser, viewport and state. Browser semantics are not actual screen-reader announcements.
- **Assistive technology:** real OS, browser and AT pairing on the actual app or equivalent staging build. Record versions, language, input method, and the result. Never promote a browser-only result to this level.
- **User evaluation:** people who use the relevant assistive technology in everyday life complete representative tasks, with informed consent and no sensitive data. Report their experience separately from conformance checks. Ask before contacting, recruiting, or recording people. Use synthetic or approved test data.

For every required task and setup record **pass**, **fail**, **not tested**, or **not applicable** with why. A task passes only if it can be completed independently with the required modality. A release can claim only the specific rows actually passed, not universal screen-reader compatibility, a population-level percentage, or WCAG certification.

## Grounded assessment by use case

**Blind and low-vision users:** choose target pairings using project audience/platform needs. A practical starting set: NVDA + Firefox and/or Chrome on Windows, JAWS + Chrome or Edge on Windows, VoiceOver + Safari on macOS and iOS as separate runs, and TalkBack + Chrome on Android. This is a selection, not an exhaustive list. Include relevant keyboard-only and zoom/magnification checks independently. On the same synthetic inputs before and after, test heading/landmark navigation, forms and error recovery, modal initial focus/count/return, slider name and value, and whether important async state is actually announced. Test reading and interaction modes where relevant. Do not assume only one exact spoken phrase is correct; rate whether the useful context was communicated. Record timing, duplicate/missing status announcements, and unexpected focus movement.

**Deaf and hard-of-hearing users:** replay the critical task with sound muted. Ensure no instruction, status, error, or security step is conveyed only by sound. For public media, verify accurate synchronized captions including meaningful sounds and speaker changes, plus a transcript when appropriate. Check live caption usability for relevant live flows and a comparable text-based path for voice-only interactions. If audio/video/voice are absent from the tested task, record the applicability check rather than claiming they pass. For users who cannot see essential visual information in media, evaluate description or a descriptive transcript as the criterion and context require.

**Motor, cognitive, and other access needs:** where relevant, test keyboard or alternative inputs without fine dragging, remappable/non-disruptive controls, readable instructions and recovery, and time limits. Do not treat one assistive technology as a proxy for all disabilities.

## Release record

For each row, write: route + version | testing setup | user task | expected usable outcome | before | after | evidence | remaining blockers. Use a short task list that matches the release; e.g. complete a synthetic form, recover from one validation error, operate a slider, or receive a meaningful confirmation without sound. Record limitations in the launch copy. If devices, software or people were unavailable, finish the source/browser work but mark the missing rows **not tested** and say exactly what access is needed.

Primary sources: [WAI involving users](https://www.w3.org/WAI/test-evaluate/involving-users/), [WAI evaluation](https://www.w3.org/WAI/test-evaluate/), [WAI audio/video planning](https://www.w3.org/WAI/media/av/planning/), [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
