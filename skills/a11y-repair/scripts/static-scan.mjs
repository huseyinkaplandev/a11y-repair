#!/usr/bin/env node
// Source-level accessibility lead list for a11y-repair. No dependencies, reads only.
// Every hit is a lead to confirm in source and in the browser, not a verdict.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('Usage: node static-scan.mjs [project-root] [--json]');
  process.exit(0);
}
const root = args.find((a) => !a.startsWith('--')) || process.cwd();
const asJson = args.includes('--json');

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit',
  '.output', 'coverage', 'vendor', '.vercel', '.turbo', '.cache', '.agents', '.claude']);
const EXT = /\.(html?|jsx|tsx|vue|svelte|astro|mdx|hbs|njk|ejs|liquid|erb|php|twig|cshtml|razor|css|scss|sass|less|js|mjs|ts)$/i;

const rules = [
  // id, group, wcag, test files, regex, message
  ['zoom-blocked', 'low vision', '1.4.4', /\.(html?|jsx|tsx|vue|svelte|astro|php|erb|hbs|njk|ejs|ts|js)$/i,
    /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i, 'Viewport blocks pinch zoom'],
  ['html-no-lang', 'screen reader', '3.1.1', /\.(html?|php|erb|hbs|njk|ejs|astro)$/i,
    /<html(?![^>]*\blang=)[^>]*>/i, '<html> without lang'],
  ['generic-title', 'screen reader', '2.4.2', /\.(html?|php|erb|hbs|njk|ejs|astro)$/i,
    /<title>\s*(page|untitled|home|document|index|react app|vite app)?\s*<\/title>/i, 'Missing or generic <title>'],
  ['img-no-alt', 'screen reader', '1.1.1', /\.(html?|jsx|tsx|vue|svelte|astro|mdx|php|erb|hbs|njk|ejs)$/i,
    /<img\b(?![^>]*\balt\s*=)[^>]*>/i, '<img> without alt'],
  ['click-on-non-interactive', 'keyboard', '2.1.1, 4.1.2', /\.(html?|jsx|tsx|vue|svelte|astro|php|erb|hbs|njk|ejs)$/i,
    /<(div|span|li|td|img|p|section|article|i|svg)\b[^>]*\b(onclick|onClick|@click|v-on:click|on:click|\(click\))\s*=/, 'Click handler on non-interactive element'],
  ['positive-tabindex', 'keyboard', '2.4.3', EXT, /tabindex\s*=\s*["'{]?\s*[1-9]/i, 'Positive tabindex'],
  ['outline-none', 'keyboard / low vision', '2.4.7', /\.(css|scss|sass|less|html?|jsx|tsx|vue|svelte|astro)$/i,
    /outline\s*:\s*(none|0)\b|\boutline-none\b|focus:outline-none/i, 'Focus outline removed (check a visible replacement exists)'],
  ['placeholder-only', 'cognitive / screen reader', '3.3.2', /\.(html?|jsx|tsx|vue|svelte|astro|php|erb|hbs|njk|ejs)$/i,
    /<input\b(?=[^>]*\bplaceholder=)(?![^>]*\b(aria-label|aria-labelledby|id)\s*=)[^>]*>/i, 'Input with placeholder and no label hook'],
  ['autoplay', 'vestibular / Deaf / cognitive', '1.4.2, 2.2.2', EXT, /\bautoplay\b|autoPlay\b/, 'Autoplaying media'],
  ['video-no-track', 'Deaf and hard of hearing', '1.2.2', /\.(html?|jsx|tsx|vue|svelte|astro|mdx|php|erb)$/i,
    /<video\b(?:(?!<\/video>)[\s\S])*<\/video>/i, 'Video element: confirm a captions <track>', (m) => !/<track\b[^>]*kind=["']?(captions|subtitles)/i.test(m)],
  ['timer', 'cognitive / motor / vestibular', '2.2.1, 2.2.2', /\.(js|mjs|ts|jsx|tsx|vue|svelte)$/i,
    /setInterval\s*\(|setTimeout\s*\([^,]+,\s*\d{3,}/, 'Timer or auto-advance (check pause, extend, reduced motion, toasts that vanish)'],
  ['draggable', 'motor / keyboard', '2.5.7, 2.1.1', EXT, /draggable\s*=|ondragstart|onDragStart|@dragstart|useDraggable|useSortable|Sortable\.create/, 'Drag interaction (needs a non-drag alternative)'],
  ['vague-link', 'screen reader', '2.4.4', /\.(html?|jsx|tsx|vue|svelte|astro|mdx|php|erb|hbs|njk|ejs)$/i,
    />\s*(click here|here|read more|more|learn more|link)\s*</i, 'Vague link or button text'],
  ['empty-button', 'screen reader', '4.1.2', /\.(html?|jsx|tsx|vue|svelte|astro|php|erb|hbs|njk|ejs)$/i,
    /<button\b(?![^>]*\baria-label)[^>]*>\s*(<(svg|i|span|img)\b[^>]*\/?>\s*(<\/(svg|i|span)>)?\s*)?<\/button>/i, 'Button with no text name (icon only?)'],
  ['role-menu-nav', 'screen reader / keyboard', '4.1.2', EXT, /role\s*=\s*["']menu["']/, 'role="menu" (site navigation should be a list of links, not a menu)'],
  ['aria-hidden-focusable', 'screen reader', '4.1.2', /\.(html?|jsx|tsx|vue|svelte|astro)$/i,
    /<(a|button|input|select|textarea)\b[^>]*aria-hidden=["']?true/i, 'Focusable element hidden from screen readers'],
  ['fixed-width', 'low vision', '1.4.10', /\.(css|scss|sass|less)$/i, /(^|[;{\s])(min-)?width\s*:\s*([5-9]\d{2}|\d{4,})px/, 'Fixed width over 500px (check 320px reflow)'],
  ['infinite-animation', 'vestibular / seizure', '2.2.2, 2.3.3', /\.(css|scss|sass|less|jsx|tsx|vue|svelte)$/i, /animation[^;]*infinite|animate-(spin|ping|pulse|bounce)/, 'Infinite animation (check pause and prefers-reduced-motion)'],
  ['color-only-hint', 'colour blind', '1.4.1', EXT, /(required|error|invalid|in stock|out of stock)[^<]{0,40}(red|green)|(red|green)[^<]{0,40}(required|error|invalid)/i, 'Meaning described by colour'],
  ['table-no-th', 'screen reader', '1.3.1', /\.(html?|jsx|tsx|vue|svelte|astro|php|erb)$/i,
    /<table\b(?:(?!<\/table>)[\s\S])*<\/table>/i, 'Table without <th>', (m) => !/<th\b/i.test(m) && !/role=["']presentation/i.test(m)],
  ['paste-blocked', 'cognitive / motor', '3.3.8', EXT, /onpaste\s*=\s*["']?return false|onPaste=\{[^}]*preventDefault|addEventListener\(\s*['"]paste['"][^)]*preventDefault/, 'Paste blocked'],
];

const projectWide = [
  ['no-reduced-motion', 'vestibular / seizure', '2.3.3 (AAA), 2.2.2', /prefers-reduced-motion/, 'No prefers-reduced-motion handling anywhere'],
  ['no-focus-visible', 'keyboard / low vision', '2.4.7', /:focus-visible|focus-visible:/, 'No :focus-visible style anywhere'],
  ['no-live-region', 'screen reader', '4.1.3', /aria-live|role=["'{]?(status|alert|log)/, 'No live region anywhere (status messages are probably silent)'],
  ['no-skip-link', 'keyboard / screen reader', '2.4.1', /skip|#main|#content/i, 'No skip link found'],
  ['no-forced-colors', 'low vision (high contrast)', '1.4.11', /forced-colors|-ms-high-contrast/, 'No forced-colors handling (check focus rings and custom controls in Windows High Contrast)'],
];

const files = [];
(function walk(dir) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name) && !entry.name.startsWith('.')) walk(join(dir, entry.name));
    } else if (EXT.test(entry.name) && !/\.min\.(js|css)$/.test(entry.name)) {
      const full = join(dir, entry.name);
      try { if (statSync(full).size < 1_000_000) files.push(full); } catch {}
    }
  }
})(root);

const hits = [];
const seen = Object.fromEntries(projectWide.map(([id]) => [id, false]));
for (const file of files) {
  const rel = relative(root, file).split(sep).join('/');
  const text = readFileSync(file, 'utf8');
  for (const [id, , , pattern] of projectWide.map((r) => [r[0], r[1], r[2], r[3]])) {
    if (!seen[id] && pattern.test(text)) seen[id] = true;
  }
  for (const [id, group, wcag, fileTest, pattern, message, filter] of rules) {
    if (!fileTest.test(file)) continue;
    const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
    let match;
    let count = 0;
    while ((match = global.exec(text)) && count < 20) {
      if (match[0].length === 0) { global.lastIndex++; continue; }
      if (filter && !filter(match[0])) continue;
      const line = text.slice(0, match.index).split('\n').length;
      hits.push({ id, group, wcag, file: rel, line, message, snippet: match[0].slice(0, 120).replace(/\s+/g, ' ') });
      count++;
    }
  }
}
for (const [id, group, wcag, , message] of projectWide) {
  if (!seen[id] && files.length) hits.push({ id, group, wcag, file: '(project)', line: 0, message, snippet: '' });
}

if (asJson) {
  console.log(JSON.stringify({ root, filesScanned: files.length, note: 'Leads, not verdicts.', hits }, null, 2));
} else {
  const byGroup = {};
  for (const hit of hits) (byGroup[hit.group] ||= []).push(hit);
  console.log(`Scanned ${files.length} files under ${root}. Leads, not verdicts.\n`);
  for (const [group, list] of Object.entries(byGroup)) {
    console.log(`## ${group} (${list.length})`);
    for (const hit of list.slice(0, 40)) {
      console.log(`- [${hit.id}] ${hit.file}${hit.line ? ':' + hit.line : ''}  ${hit.message} (WCAG ${hit.wcag})${hit.snippet ? '  `' + hit.snippet + '`' : ''}`);
    }
    if (list.length > 40) console.log(`- ... ${list.length - 40} more`);
    console.log('');
  }
  if (!hits.length) console.log('No leads. This does not mean the project is accessible; run the browser checks.');
}
