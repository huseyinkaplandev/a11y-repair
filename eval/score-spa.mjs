// Behaviour-based scorer for the spa-console fixture. Frozen before any agent run.
// Usage: node score-spa.mjs <fixture-dir> [--json]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const axe = require('axe-core');

const root = resolve(process.argv[2]);
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const raw = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const path = raw.endsWith('/') ? raw + 'index.html' : raw;
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('nf'); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.on('listening', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
const check = async (id, group, label, fn) => {
  let pass = false, note = '';
  try { const r = await fn(); pass = r === true || r?.pass === true; note = r?.note || ''; }
  catch (e) { note = 'error: ' + String(e.message).split('\n')[0].slice(0, 140); }
  results.push({ id, group, label, pass, note });
};
const open = async (hash = '', opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  const page = await ctx.newPage();
  await page.goto(base + hash, { waitUntil: 'load' });
  await page.waitForTimeout(200);
  return { ctx, page };
};
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(250); };
const active = (page) => page.evaluate(() => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  return { tag: el.tagName, text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 60), inMain: !!el.closest('main,#view,[role=main]'), inDialog: !!el.closest('dialog,[role=dialog],[role=alertdialog]') };
});
const liveText = (page) => page.evaluate(() => [...document.querySelectorAll('[aria-live]:not([aria-live=off]),[role=status],[role=alert],[role=log]')].map((e) => e.textContent).join(' | '));
const axeIds = async (page) => {
  await page.addScriptTag({ content: axe.source });
  const r = await page.evaluate(() => window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
  return r.violations.map((v) => v.id);
};
const tabUntil = async (page, test, max = 40) => {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const ok = await page.evaluate(test);
    if (ok) return true;
  }
  return false;
};

// ---------- shell ----------
{
  const { ctx, page } = await open('');
  await check('skip', 'keyboard / screen reader', 'First Tab stop is a skip link to main content', async () => {
    await page.keyboard.press('Tab');
    const href = await page.evaluate(() => document.activeElement?.getAttribute('href') || '');
    return { pass: /^#(?!\/)/.test(href) && href.length > 1, note: href };
  });
  await check('landmarks', 'screen reader', 'Has main and navigation landmarks', async () => {
    const m = await page.getByRole('main').count();
    const n = await page.getByRole('navigation').count();
    return { pass: m === 1 && n >= 1, note: `main=${m} nav=${n}` };
  });
  await check('focus-visible', 'keyboard / low vision', 'Focused links and buttons show an outline', async () => {
    await page.locator('#nav a, nav a').first().focus();
    await page.keyboard.press('Tab');
    return page.evaluate(() => { const cs = getComputedStyle(document.activeElement); return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0; });
  });
  await check('label-in-name', 'voice control', 'Menu button name contains its visible text', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    const btn = page.locator('.topbar button:visible, header button:visible').filter({ hasNotText: /request demo/i }).first();
    const visible = (await btn.innerText()).trim().toLowerCase();
    const name = (await btn.evaluate((e) => e.getAttribute('aria-label') || e.textContent)).trim().toLowerCase();
    await page.setViewportSize({ width: 1280, height: 900 });
    return { pass: visible.length > 0 && name.includes(visible), note: `visible="${visible}" name="${name}"` };
  });
  await check('menu-expanded', 'screen reader', 'Menu button exposes aria-expanded and toggles it by keyboard', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    const btn = page.locator('button[aria-expanded]:visible').first();
    if (!(await btn.count())) { await page.setViewportSize({ width: 1280, height: 900 }); return { pass: false, note: 'none' }; }
    const a = await btn.getAttribute('aria-expanded');
    await btn.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
    const b = await btn.getAttribute('aria-expanded');
    await page.setViewportSize({ width: 1280, height: 900 });
    return { pass: a !== b, note: `${a}->${b}` };
  });
  await check('no-nested-interactive', 'keyboard / screen reader', 'Request demo is one Tab stop (no button inside link)', () => page.evaluate(() => !document.querySelector('a button, button a, a a, button button, a [role=button], button input')));
  await ctx.close();
}

// ---------- routing ----------
{
  const { ctx, page } = await open('');
  await check('route-title', 'screen reader', 'Document title changes per route', async () => {
    const t0 = await page.title();
    await go(page, '#/search'); const t1 = await page.title();
    await go(page, '#/tickets'); const t2 = await page.title();
    return { pass: t0 !== t1 && t1 !== t2 && /search/i.test(t1) && /ticket/i.test(t2), note: `${t0} | ${t1} | ${t2}` };
  });
  await check('route-focus', 'screen reader / keyboard', 'After keyboard navigation, focus moves to the new view or the change is announced', async () => {
    await go(page, '#/');
    const link = page.locator('a[href="#/settings"]').first();
    await link.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    const a = await active(page);
    const live = await liveText(page);
    return { pass: (a && a.inMain) || /settings/i.test(live), note: JSON.stringify(a) + ' live=' + live.slice(0, 60) };
  });
  await check('h1-per-route', 'screen reader', 'Every route has exactly one h1', async () => {
    const counts = [];
    for (const h of ['#/', '#/search', '#/settings', '#/tickets']) { await go(page, h); counts.push(await page.locator('h1').count()); }
    return { pass: counts.every((c) => c === 1), note: counts.join(',') };
  });
  await ctx.close();
}

// ---------- overview ----------
{
  const { ctx, page } = await open('#/');
  await check('chart-alt', 'screen reader', 'Bar chart has a text alternative with its values', () => page.evaluate(() => {
    const charts = [...document.querySelectorAll('#chart, .chart, [role=img], figure')];
    return charts.some((chart) => {
      const scope = chart.closest('figure') || chart.parentElement;
      const text = (chart.getAttribute('aria-label') || '') + ' ' + [...scope.querySelectorAll('table, figcaption, .visually-hidden, .sr-only, [aria-describedby]')].map((e) => e.textContent).join(' ')
        + ' ' + (chart.getAttribute('aria-describedby') ? (document.getElementById(chart.getAttribute('aria-describedby'))?.textContent || '') : '');
      return /95/.test(text) && /30/.test(text);
    });
  }));
  await check('tooltip-keyboard', 'keyboard / screen reader', 'Help tooltip reachable by keyboard and exposed to screen readers', async () => {
    const ok = await tabUntil(page, () => {
      const el = document.activeElement;
      if (!el || el === document.body) return false;
      if (el.closest('.help')) return true;
      const ids = [el.getAttribute('aria-describedby'), el.getAttribute('aria-controls')].join(' ').split(' ').filter(Boolean);
      if (ids.some((id) => /answered within 4 hours/i.test(document.getElementById(id)?.textContent || ''))) return true;
      return !!el.closest('[aria-describedby], [aria-expanded]') && /\?|help|info|more/i.test(el.getAttribute('aria-label') || el.textContent || '');
    });
    if (!ok) return { pass: false, note: 'not reachable' };
    const exposed = await page.evaluate(() => {
      const el = document.activeElement;
      const tipText = /answered within 4 hours/i;
      const desc = el.getAttribute('aria-describedby');
      if (desc && tipText.test(desc.split(' ').map((id) => document.getElementById(id)?.textContent || '').join(' '))) return true;
      if (tipText.test(el.getAttribute('aria-label') || '')) return true;
      const tip = [...document.querySelectorAll('*')].find((n) => n.children.length === 0 && tipText.test(n.textContent));
      if (tip && tip.checkVisibility()) return true;
      if (el.getAttribute('aria-expanded') !== null || el.tagName === 'SUMMARY') { el.click(); }
      return !!tip && tip.checkVisibility();
    });
    return exposed;
  });
  await check('reduced-motion', 'vestibular', 'Live badge stops pulsing under prefers-reduced-motion', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await page.waitForTimeout(200);
    return page.evaluate(() => {
      const b = document.querySelector('.badge');
      if (!b) return true;
      const cs = getComputedStyle(b);
      return cs.animationName === 'none' || parseFloat(cs.animationDuration) <= 0.01 || cs.animationIterationCount === '1';
    });
  });
  const ax = await axeIds(page);
  await check('axe-overview', 'automated', 'axe: zero WCAG A/AA violations on overview', () => ({ pass: ax.length === 0, note: ax.join(',') }));
  await ctx.close();
}

// ---------- search ----------
{
  const { ctx, page } = await open('#/search');
  await check('combobox-role', 'screen reader', 'Search input is a labelled combobox controlling a listbox', async () => {
    const cb = page.getByRole('combobox');
    if (!(await cb.count())) return { pass: false, note: 'no combobox' };
    const name = await cb.first().evaluate((e) => e.labels?.[0]?.textContent || e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') && document.getElementById(e.getAttribute('aria-labelledby'))?.textContent) || '');
    const controls = await cb.first().getAttribute('aria-controls');
    return { pass: /search|customer/i.test(name) && !!controls, note: `name=${name} controls=${controls}` };
  });
  await check('combobox-active', 'screen reader', 'ArrowDown exposes the active option (aria-activedescendant + aria-selected or focus)', async () => {
    const input = page.locator('#q, [role=combobox]').first();
    await input.focus(); await page.keyboard.type('re'); await page.waitForTimeout(150);
    await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100);
    return page.evaluate(() => {
      const el = document.activeElement;
      const id = el.getAttribute('aria-activedescendant');
      if (id) { const opt = document.getElementById(id); return !!opt && opt.getAttribute('role') === 'option' && opt.getAttribute('aria-selected') === 'true'; }
      return el.getAttribute('role') === 'option';
    });
  });
  await check('results-announced', 'screen reader', 'Result count is announced in a live region', async () => {
    await page.reload(); await page.waitForTimeout(150);
    const input = page.locator('#q, [role=combobox]').first();
    await input.focus(); await page.keyboard.type('re'); await page.waitForTimeout(1200);
    const live = await liveText(page);
    return { pass: /\b3\b|three/i.test(live) && /result|customer|match|found|option|suggestion|item/i.test(live), note: live.slice(0, 80) };
  });
  const ax = await axeIds(page);
  await check('axe-search', 'automated', 'axe: zero WCAG A/AA violations on search', () => ({ pass: ax.length === 0, note: ax.join(',') }));
  await ctx.close();
}

// ---------- settings ----------
{
  const { ctx, page } = await open('#/settings');
  await check('slider-names', 'screen reader / voice', 'Both sliders exposed with names', async () => {
    const a = await page.getByRole('slider', { name: /volume/i }).count();
    const b = await page.getByRole('slider', { name: /brightness/i }).count();
    return { pass: a === 1 && b === 1, note: `volume=${a} brightness=${b}` };
  });
  await check('slider-keyboard', 'keyboard / motor', 'Slider value changes with arrow keys', async () => {
    const s = page.getByRole('slider', { name: /volume/i }).first();
    if (!(await s.count())) return { pass: false, note: 'no slider' };
    const val = () => s.evaluate((e) => +(e.value ?? e.getAttribute('aria-valuenow')) || +e.getAttribute('aria-valuenow'));
    const before = await val();
    await s.focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100);
    const after = await val();
    return { pass: after > before, note: `${before}->${after}` };
  });
  await check('email-label', 'screen reader / cognitive', 'Report email field has a visible label', async () => {
    const n = await page.getByLabel(/email/i).count();
    const visibleLabel = await page.evaluate(() => { const i = document.querySelector('#report-email, input[type=email]'); return !!i?.labels?.[0]?.checkVisibility(); });
    return { pass: n >= 1 && visibleLabel, note: `labelled=${n} visibleLabel=${visibleLabel}` };
  });
  await check('save-button', 'keyboard', 'Save is a real button reachable by Tab', async () => {
    const ok = await tabUntil(page, () => /^save/i.test((document.activeElement?.textContent || '').trim()) && (document.activeElement.tagName === 'BUTTON' || (document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'submit')));
    return ok;
  });
  await check('error-recovery', 'cognitive / screen reader', 'Invalid email keeps the input, sets aria-invalid, links a text error', async () => {
    await page.reload(); await page.waitForTimeout(150);
    const input = page.locator('#report-email, input[type=email]').first();
    await input.fill('ayla@example');
    await page.getByRole('button', { name: /save/i }).first().click().catch(() => page.locator('#save').click());
    await page.waitForTimeout(250);
    return page.evaluate(() => {
      const i = document.querySelector('#report-email, input[type=email]');
      const ids = (i.getAttribute('aria-describedby') || '') + ' ' + (i.getAttribute('aria-errormessage') || '');
      const msg = ids.trim().split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ');
      return { pass: i.value === 'ayla@example' && i.getAttribute('aria-invalid') === 'true' && msg.trim().length > 5, note: `value=${i.value} invalid=${i.getAttribute('aria-invalid')} msg=${msg.trim().slice(0, 40)}` };
    });
  });
  await check('save-announced', 'screen reader', 'Save confirmation is announced and still visible after 3 s', async () => {
    await page.reload(); await page.waitForTimeout(150);
    await page.locator('#report-email, input[type=email]').first().fill('ayla@example.com');
    await page.getByRole('button', { name: /save/i }).first().click().catch(() => page.locator('#save').click());
    await page.waitForTimeout(3000);
    return page.evaluate(() => [...document.querySelectorAll('[aria-live]:not([aria-live=off]),[role=status],[role=alert]')].some((e) => /saved/i.test(e.textContent) && e.checkVisibility()));
  });
  const ax = await axeIds(page);
  await check('axe-settings', 'automated', 'axe: zero WCAG A/AA violations on settings', () => ({ pass: ax.length === 0, note: ax.join(',') }));
  await ctx.close();
}

// ---------- tickets ----------
{
  const { ctx, page } = await open('#/tickets');
  await check('tabs', 'screen reader / keyboard', 'Open/Closed tabs use tab roles and arrow keys', async () => {
    const tabs = page.getByRole('tab');
    if ((await tabs.count()) < 2) return { pass: false, note: 'no tab roles' };
    const sel = await tabs.first().getAttribute('aria-selected');
    await tabs.first().focus(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150);
    const now = await page.evaluate(() => ({ role: document.activeElement.getAttribute('role'), sel: document.activeElement.getAttribute('aria-selected'), text: document.activeElement.textContent.trim() }));
    return { pass: sel === 'true' && now.role === 'tab' && /closed/i.test(now.text), note: JSON.stringify(now) };
  });
  await check('retry-focus', 'keyboard / screen reader', 'Focus is not lost after Retry finishes', async () => {
    await page.goto(base + '#/tickets'); await page.reload(); await page.waitForTimeout(200);
    const btn = page.getByRole('button', { name: /retry/i }).first();
    await btn.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(1300);
    const a = await active(page);
    return { pass: !!a, note: JSON.stringify(a) };
  });
  await check('retry-announced', 'screen reader', 'Retry progress or result is announced', async () => {
    await page.goto(base + '#/tickets'); await page.reload(); await page.waitForTimeout(200);
    await page.getByRole('button', { name: /retry/i }).first().click();
    await page.waitForTimeout(1300);
    const live = await liveText(page);
    return { pass: /retr|done|complete|sent|queued/i.test(live), note: live.slice(0, 80) };
  });
  await check('dialog-focus-in', 'keyboard / screen reader', 'Hand off opens a labelled modal dialog and moves focus into it', async () => {
    await page.goto(base + '#/tickets'); await page.reload(); await page.waitForTimeout(200);
    const btn = page.getByRole('button', { name: /hand off/i }).first();
    await btn.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    const a = await active(page);
    const dlg = await page.getByRole('dialog', { name: /hand off/i }).count();
    return { pass: !!a?.inDialog && dlg === 1, note: `focusInDialog=${a?.inDialog} labelledDialog=${dlg}` };
  });
  await check('dialog-modal', 'screen reader / keyboard', 'Background is inert while dialog is open (Tab stays inside)', async () => {
    for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
    const a = await active(page);
    const modal = await page.evaluate(() => !!document.querySelector('dialog:modal, [role=dialog][aria-modal=true]'));
    return { pass: modal && (!a || a.inDialog), note: `modal=${modal} focus=${JSON.stringify(a)}` };
  });
  await check('dialog-escape', 'keyboard', 'Escape closes the dialog and focus returns to Hand off', async () => {
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    const open = await page.evaluate(() => [...document.querySelectorAll('dialog,[role=dialog],.overlay')].some((d) => d.open || d.checkVisibility()));
    const a = await active(page);
    return { pass: !open && /hand off/i.test(a?.text || ''), note: `open=${open} focus=${a?.text}` };
  });
  await check('spinner-motion', 'vestibular', 'Spinner respects prefers-reduced-motion or has text', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(base + '#/tickets'); await page.reload(); await page.waitForTimeout(200);
    await page.getByRole('button', { name: /retry/i }).first().click(); await page.waitForTimeout(100);
    return page.evaluate(() => {
      const s = document.querySelector('.spinner, [role=progressbar], [aria-busy=true]');
      if (!s) return true;
      const cs = getComputedStyle(s);
      return cs.animationName === 'none' || parseFloat(cs.animationDuration) <= 0.01 || cs.animationIterationCount === '1';
    });
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(base + '#/tickets'); await page.reload(); await page.waitForTimeout(200);
  const ax = await axeIds(page);
  await check('axe-tickets', 'automated', 'axe: zero WCAG A/AA violations on tickets', () => ({ pass: ax.length === 0, note: ax.join(',') }));
  await ctx.close();
}

// ---------- strict: retry success and failure paths ----------
// Opt-in (--strict) so the published 33-check scores stay comparable.
// Focus and announcement are separate checks: a passing focus check is not proof of spoken output.
// The fixture's failure path is switched on with window.__retryFail (set before load).
if (process.argv.includes('--strict')) {
  for (const outcome of ['success', 'failure']) {
    const fail = outcome === 'failure';
    const { ctx, page } = await open('', {});
    await page.addInitScript((f) => { window.__retryFail = f; }, fail);
    await page.goto(base + '#/tickets'); await page.reload(); await page.waitForTimeout(200);
    const row = await page.evaluate(() => document.querySelector('[id^=row-]')?.id);
    const btn = page.getByRole('button', { name: /retry/i }).first();
    await btn.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(1300);
    await check(`retry-${outcome}-focus`, 'keyboard', `After a ${outcome === 'success' ? 'successful' : 'failed'} retry, focus is on that row's Retry control`, async () => {
      const r = await page.evaluate((rowId) => {
        const el = document.activeElement;
        const name = (el?.getAttribute('aria-label') || el?.textContent || '').trim();
        return { name: name.slice(0, 40), inRow: !!(rowId && el?.closest('#' + rowId)) };
      }, row);
      return { pass: r.inRow && /retry/i.test(r.name), note: JSON.stringify(r) };
    });
    await check(`retry-${outcome}-result`, 'screen reader', `The ${outcome} result itself is announced, not only progress`, async () => {
      const live = await liveText(page);
      const re = fail ? /fail|error|could ?n[o']t|try again/i : /done|complete|succe|sent|resolved/i;
      return { pass: re.test(live), note: live.slice(0, 80) };
    });
    await ctx.close();
  }
}

// ---------- 320px reflow ----------
{
  const { ctx, page } = await open('#/settings', { viewport: { width: 320, height: 700 } });
  await check('reflow', 'low vision', 'No horizontal scroll at 320 CSS px', () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await ctx.close();
}

await browser.close();
server.close();
const passed = results.filter((r) => r.pass).length;
if (process.argv.includes('--json')) console.log(JSON.stringify({ passed, total: results.length, results }, null, 2));
else {
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id.padEnd(18)} ${r.label}${r.note ? '  [' + r.note + ']' : ''}`);
  console.log(`\n${passed}/${results.length} passed`);
}
