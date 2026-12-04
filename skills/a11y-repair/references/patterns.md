# Fix patterns

Framework-neutral recipes. Translate to the project's components (JSX, Vue, Svelte, templates) and tokens; don't paste blindly. Primary references: [MDN Accessibility](https://developer.mozilla.org/en-US/docs/Web/Accessibility), [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/), [WCAG 2.2 Understanding](https://www.w3.org/WAI/WCAG22/Understanding/).

## Page shell
```html
<html lang="en">
<meta name="viewport" content="width=device-width, initial-scale=1"> <!-- never user-scalable=no / maximum-scale=1 -->
<title>Signup – Trail Pantry</title>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header>…<nav aria-label="Main">…</nav></header>
  <main id="main" tabindex="-1">…</main>
  <footer>…</footer>
```
```css
.skip-link { position: absolute; left: -9999px; }
.skip-link:focus { left: 1rem; top: 1rem; z-index: 1000; }
```
- Turn visual titles (`div.title`) into real headings; one `h1` per page.
- SPA (React Router, Next.js App Router, Vue Router): on route change update `document.title` and move focus to the new `h1` or `main` (`tabindex="-1"`), or announce the new title in a polite live region. Next.js App Router already announces route changes via its built-in route announcer when a title is set; still set per-route metadata titles.
- Foreign phrase: `<i lang="de">Wanderküche</i>`.

## Focus visibility (survives high contrast)
```css
:focus-visible { outline: 3px solid currentColor; outline-offset: 2px; }
/* remove global `*:focus { outline: none }` rules */
@media (forced-colors: active) { :focus-visible { outline-color: Highlight; } }
```
`box-shadow` focus rings disappear under forced colors; keep an `outline` (can be `transparent` in normal mode and get colour from `forced-colors`). Add `scroll-margin-top` / `scroll-padding-top` so sticky headers don't cover focus (2.4.11).

## Buttons vs links
- Action → `<button type="button">`; navigation → `<a href>`. Replace `div/span onclick` with these rather than adding `role` + `tabindex` + key handlers.
- Icon-only: `<button type="button" aria-label="Add salted nuts to favourites" aria-pressed="false"><svg aria-hidden="true" focusable="false">…</svg></button>`. Toggle `aria-pressed` for toggles.
- Repeated "Add" buttons: give context (`aria-label="Add salted nuts to cart"` or visually hidden text) and keep the visible word inside the name.
- Hit area ≥ 24×24 CSS px: `min-width: 24px; min-height: 24px` (44 px on touch-first UIs) or padding.

## Disclosure menu (mobile nav)
```html
<button type="button" aria-expanded="false" aria-controls="nav">Menu</button>
<ul id="nav" hidden>…</ul>
```
Toggle `hidden` and `aria-expanded` together; Escape closes and returns focus to the button. Don't use `role="menu"` for site navigation.

## Modal dialog
Prefer native `<dialog>` + `showModal()`: focus moves in, background becomes inert, Escape fires `close`.
```html
<dialog id="cart" aria-labelledby="cart-title">
  <h2 id="cart-title">Your cart</h2> …
  <button type="button" data-close>Close</button>
</dialog>
```
```js
const opener = document.activeElement; dialog.showModal();
dialog.addEventListener('close', () => opener?.focus(), { once: true });
```
Custom dialogs (no `<dialog>`): `role="dialog" aria-modal="true" aria-labelledby`, move focus in, trap Tab, Escape closes, restore focus, make the rest `inert`. Remove positive `tabindex` inside.

## Live regions (status, cart counts, toasts, async results)
The region must exist in the DOM before content changes.
```html
<p id="status" role="status" class="visually-hidden"></p>   <!-- polite -->
<div role="alert"></div>                                    <!-- only for errors that need attention now -->
```
```js
status.textContent = `Salted nuts added. Cart has ${count} items.`;
```
```css
.visually-hidden { position:absolute; width:1px; height:1px; margin:-1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; border:0; }
```
Search, filter and autocomplete: after results settle (debounce ~300-500 ms), announce the count in the status region ("3 results", "No results"). The listbox itself is not announced when it changes.
```js
clearTimeout(countTimer);
countTimer = setTimeout(() => { status.textContent = `${items.length} ${items.length === 1 ? 'result' : 'results'}`; }, 400);
```
Toasts with essential information don't auto-dismiss in under ~5 s and can be re-read (also helps Braille display users).

## Forms
```html
<form novalidate>
  <div role="alert" id="error-summary" tabindex="-1" hidden></div>
  <label for="email">Email <span aria-hidden="true">*</span><span class="visually-hidden">required</span></label>
  <input id="email" name="email" type="email" autocomplete="email" required aria-describedby="email-error">
  <p id="email-error" class="field-error"></p>
  <button type="submit">Sign up</button>
</form>
<p class="form-note">* required</p>
```
On invalid submit: set `aria-invalid="true"`, write a specific message into the field's error element (text, not only a red border), keep the user's input, then focus the first invalid field or the error summary. Clear `aria-invalid` when fixed. Success: write the confirmation into a `role="status"` region and keep it visible. Use correct `type` and `autocomplete` (`name`, `email`, `tel`, `street-address`, `one-time-code`, `current-password`, `new-password`). Never block paste.

## Colour and contrast
- Text 4.5:1, large text 3:1, UI components and focus 3:1. Adjust the token, not each instance; keep hue, change lightness.
- Add text or icon to colour-coded states: `<span class="stock in">In stock</span>`; errors say "Error:"; links in body text are underlined.
- Charts: label series directly or add patterns, provide the data as a table or text summary.

## Motion
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; scroll-behavior: auto !important; }
}
```
```js
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
if (!reduce.matches) startAutoRotate();
```
Carousels and auto-scrolling content: a visible Pause/Play `<button>` (`aria-pressed` or changing label), pause on hover and focus, no auto-rotation under reduced motion. Slides: `aria-roledescription="carousel"` on the container, non-visible slides `inert`/`aria-hidden`.

## Media
```html
<video controls preload="metadata" poster="…">
  <source src="pack.mp4" type="video/mp4">
  <track kind="captions" src="pack.en.vtt" srclang="en" label="English" default>
</video>
<a href="pack-transcript.html">Read the transcript</a>
```
Remove `autoplay` unless muted, short, and paired with controls; never autoplay sound. If you cannot produce accurate captions, create `pack.en.vtt` with `WEBVTT` and a `NOTE TODO(a11y): captions needed` line and report it as human work.

## Drag and drop
Keep drag, add buttons per item: "Move Nuts up", "Move Nuts down" (or a position `<select>`), announce the new position in a status region. Same for sliders: native `<input type="range">` with a label, or a number input next to it.

## Tables
```html
<table><caption>Prices</caption>
<thead><tr><th scope="col">Item</th><th scope="col">Price</th></tr></thead>…
```
Layout tables → CSS grid instead.

## Images
Content image: alt says what it conveys in context ("Autumn mix bag of nuts and berries"), not "image of". Decorative or redundant with nearby text: `alt=""`. Logo in a link: alt is the destination ("Trail Pantry home"). If meaning is unknown, write the best context-based alt and add the image to the human-review list.

## Time limits
Remove arbitrary timers, or warn before expiry and offer "Extend time" (at least 20 s to respond, extendable at least 10 times) and a way to turn it off (2.2.1). Never silently clear user input.

## Reflow
Replace fixed `width: 1000px` containers with `max-width` + `width: 100%`; let flex rows wrap; avoid horizontal scrolling at 320 px except for data tables, maps and code, which may scroll inside their own container.
