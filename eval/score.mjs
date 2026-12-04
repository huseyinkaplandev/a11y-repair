// Behaviour-based scorer for the static-shop fixture. Usage: node score.mjs <fixture-dir> [--json]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const axe = require('axe-core');

const root = resolve(process.argv[2]);
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.vtt': 'text/vtt', '.mp4': 'video/mp4' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    const body = await readFile(join(root, path === '/' ? 'index.html' : path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('nf'); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.on('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
const check = async (id, group, label, fn) => {
  let pass = false, note = '';
  try { const r = await fn(); pass = r === true || r?.pass === true; note = r?.note || ''; }
  catch (e) { note = 'error: ' + String(e.message).split('\n')[0].slice(0, 120); }
  results.push({ id, group, label, pass, note });
};
const fresh = async (path, opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: 'load' });
  await page.waitForTimeout(150);
  return { ctx, page };
};
const axeCount = async (page) => {
  await page.addScriptTag({ content: axe.source });
  const r = await page.evaluate(() => window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
  return r.violations.map((v) => v.id);
};
const focusInfo = (page) => page.evaluate(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const cs = getComputedStyle(el);
  return { tag: el.tagName, text: (el.getAttribute('aria-label') || el.textContent || el.value || '').trim().slice(0, 60), href: el.getAttribute('href'), outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0, shadow: cs.boxShadow !== 'none' };
});
const tabTo = async (page, re, max = 60) => {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const f = await focusInfo(page);
    if (f && re.test(f.text)) return f;
  }
  return null;
};

// ---------- index.html ----------
{
  const { ctx, page } = await fresh('/index.html');
  const doc = await page.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, vp: document.querySelector('meta[name=viewport]')?.content || '' }));
  await check('lang', 'screen reader', 'Page language set', () => !!doc.lang);
  await check('title', 'screen reader / cognitive', 'Descriptive page title', () => !!doc.title && doc.title !== 'Page');
  await check('zoom', 'low vision', 'Pinch zoom not blocked', () => !/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/.test(doc.vp));
  await check('skip', 'keyboard / screen reader', 'Skip link is first Tab stop and reaches main', async () => {
    await page.keyboard.press('Tab');
    const f = await focusInfo(page);
    if (!f?.href?.startsWith('#')) return { pass: false, note: JSON.stringify(f) };
    return page.evaluate((h) => { const t = document.querySelector(h); return !!t && (t.tagName === 'MAIN' || !!t.closest('main') || t.getAttribute('role') === 'main'); }, f.href);
  });
  await check('landmarks', 'screen reader', 'header, nav, main, footer landmarks', () => page.evaluate(() =>
    ['header,[role=banner]', 'nav,[role=navigation]', 'main,[role=main]', 'footer,[role=contentinfo]'].every((s) => document.querySelector(s))));
  await check('headings', 'screen reader', 'One h1 and section h2s', () => page.evaluate(() => document.querySelectorAll('h1').length === 1 && document.querySelectorAll('h2').length >= 3));
  await check('alt', 'screen reader', 'Images have alt (empty when decorative)', () => page.evaluate(() => [...document.images].every((i) => i.hasAttribute('alt'))));
  await check('add-kbd', 'keyboard / motor', 'Add to cart reachable and works with keyboard', async () => {
    await page.reload(); await page.waitForTimeout(100);
    const f = await tabTo(page, /add/i);
    if (!f) return { pass: false, note: 'not reachable' };
    const before = await page.evaluate(() => document.body.innerText);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => document.body.innerText);
    return before !== after;
  });
  await check('live', 'screen reader', 'Cart change announced via live region', () => page.evaluate(() =>
    [...document.querySelectorAll('[aria-live]:not([aria-live=off]),[role=status],[role=alert],output')].some((e) => /[1-9]/.test(e.textContent))));
  await check('focus-visible', 'keyboard / low vision', 'Focused control shows a visible indicator', async () => {
    await page.reload(); await page.waitForTimeout(100);
    const f = await tabTo(page, /add/i);
    return !!f && (f.outline || f.shadow);
  });
  await check('icon-name', 'screen reader / voice control', 'Favourite icon buttons are named buttons', () => page.evaluate(() => {
    const svgs = [...document.querySelectorAll('.products svg, .card svg')];
    return svgs.length > 0 && svgs.every((s) => { const b = s.closest('button,[role=button]'); return b && (b.getAttribute('aria-label') || b.getAttribute('aria-labelledby') || b.textContent.trim() || b.title); });
  }));
  await check('menu', 'keyboard / screen reader', 'Menu toggle is a button with aria-expanded that toggles', async () => {
    await page.setViewportSize({ width: 390, height: 844 }); await page.reload(); await page.waitForTimeout(100);
    const t = page.locator('[aria-expanded]:visible').first();
    if (!(await t.count())) { await page.setViewportSize({ width: 1280, height: 800 }); return { pass: false, note: 'no visible aria-expanded at 390px' }; }
    const tag = await t.evaluate((e) => e.tagName);
    const a = await t.getAttribute('aria-expanded');
    await t.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
    const b = await t.getAttribute('aria-expanded');
    await page.setViewportSize({ width: 1280, height: 800 });
    return { pass: tag === 'BUTTON' && a !== b, note: `${tag} ${a}->${b}` };
  });
  await check('dialog', 'keyboard / screen reader', 'Cart dialog: focus moves in, Escape closes, focus returns', async () => {
    await page.reload(); await page.waitForTimeout(100);
    const f = await tabTo(page, /^cart/i);
    if (!f) return { pass: false, note: 'cart trigger not reachable' };
    await page.keyboard.press('Enter'); await page.waitForTimeout(250);
    const inside = await page.evaluate(() => { const d = document.activeElement?.closest('dialog,[role=dialog]'); return !!d && (d.getAttribute('aria-labelledby') || d.getAttribute('aria-label')) ? true : !!d; });
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const closed = await page.evaluate(() => ![...document.querySelectorAll('dialog[open],[role=dialog]')].some((d) => d.checkVisibility() || d.open));
    const back = await focusInfo(page);
    return { pass: inside && closed && /^cart/i.test(back?.text || ''), note: `inside=${inside} closed=${closed} back=${back?.text}` };
  });
  await check('no-pos-tabindex', 'keyboard', 'No positive tabindex', () => page.evaluate(() => ![...document.querySelectorAll('[tabindex]')].some((e) => +e.getAttribute('tabindex') > 0)));
  await check('carousel-pause', 'cognitive / vestibular', 'Auto-rotating carousel has pause control', () => page.evaluate(() => {
    const c = document.querySelector('#carousel, .carousel, [aria-roledescription=carousel]');
    if (!c) return true;
    const scope = c.parentElement;
    return [...scope.querySelectorAll('button')].some((b) => /pause|stop|play/i.test(b.getAttribute('aria-label') || b.textContent));
  }));
  await check('stock-text', 'colour blind / screen reader', 'Stock status not by colour alone', () => page.evaluate(() => /in stock|out of stock|sold out|available/i.test(document.querySelector('.products, main')?.innerText || '')));
  await check('link-text', 'screen reader / cognitive', 'No "click here" link text', () => page.evaluate(() => ![...document.links].some((a) => /^\s*(click )?here\s*$/i.test(a.textContent))));
  await check('lang-part', 'screen reader', 'Foreign phrase marked with lang', () => page.evaluate(() => [...document.querySelectorAll('[lang]')].some((e) => e !== document.documentElement && /Wanderk/.test(e.textContent))));
  await check('table', 'screen reader', 'Price table has header cells', () => page.evaluate(() => !!document.querySelector('table th')));
  await check('drag-alt', 'motor', 'Reorder list has a non-drag alternative', () => page.evaluate(() => {
    const l = document.querySelector('#sortable, .sortable');
    return !!l && l.querySelectorAll('button').length >= 2;
  }));
  await check('video-captions', 'deaf / hard of hearing', 'Video has a captions track that loads', async () => {
    const src = await page.evaluate(() => document.querySelector('video track[kind=captions], video track[kind=subtitles]')?.getAttribute('src'));
    if (!src) return { pass: false, note: 'no track' };
    const r = await page.request.get(new URL(src, page.url()).href);
    return r.ok();
  });
  await check('video-control', 'cognitive / vestibular', 'Video autoplay removed or controls offered', () => page.evaluate(() => { const v = document.querySelector('video'); return !v || !v.autoplay || v.controls; }));
  await check('target-size', 'motor', 'Interactive targets at least 24x24 CSS px', () => page.evaluate(() => {
    const els = [...document.querySelectorAll('button,a,input,[role=button],[onclick]')].filter((e) => e.checkVisibility() && !e.closest('p'));
    const small = els.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24; });
    return { pass: small.length === 0, note: small.map((e) => e.className || e.tagName).slice(0, 6).join(',') };
  }));
  const ax = await axeCount(page);
  await check('axe-index', 'automated', 'axe: zero WCAG A/AA violations on home', () => ({ pass: ax.length === 0, note: ax.join(',') }));
  await ctx.close();
}
{
  const { ctx, page } = await fresh('/index.html', { viewport: { width: 320, height: 700 } });
  await check('reflow', 'low vision', 'No horizontal scroll at 320 CSS px', () => page.evaluate(() => document.documentElement.scrollWidth <= 322));
  await ctx.close();
}
{
  const { ctx, page } = await fresh('/index.html', { reducedMotion: 'reduce' });
  await check('reduced-motion', 'vestibular', 'prefers-reduced-motion stops rotation and looping animation', async () => {
    const a = await page.evaluate(() => document.querySelector('.slide.active, [aria-hidden=false].slide')?.textContent || document.querySelector('.carousel')?.innerHTML);
    await page.waitForTimeout(3600);
    const b = await page.evaluate(() => document.querySelector('.slide.active, [aria-hidden=false].slide')?.textContent || document.querySelector('.carousel')?.innerHTML);
    const anim = await page.evaluate(() => { const c = document.querySelector('.card'); const s = c && getComputedStyle(c); return !s || s.animationName === 'none' || parseFloat(s.animationDuration) < 0.02 || s.animationIterationCount === '1'; });
    return { pass: a === b && anim, note: `slideStable=${a === b} anim=${anim}` };
  });
  await ctx.close();
}
{
  const { ctx, page } = await fresh('/index.html', { forcedColors: 'active' });
  await check('forced-colors', 'low vision (high contrast)', 'Focus indicator survives forced colors', async () => {
    const f = await tabTo(page, /add/i);
    return !!f && f.outline;
  });
  await ctx.close();
}

// ---------- signup.html ----------
{
  const { ctx, page } = await fresh('/signup.html');
  const fields = ['name', 'email', 'phone'];
  await check('labels', 'screen reader / voice control / cognitive', 'Inputs have visible programmatic labels', () => page.evaluate((ids) => ids.every((id) => {
    const e = document.getElementById(id); return e && (e.labels?.length > 0 || e.getAttribute('aria-labelledby'));
  }), fields));
  await check('autocomplete', 'cognitive / motor', 'Autocomplete and input types set', () => page.evaluate(() => {
    const g = (id) => document.getElementById(id);
    return /name/.test(g('name')?.autocomplete) && g('email')?.autocomplete === 'email' && g('email')?.type === 'email' && g('phone')?.autocomplete === 'tel' && g('phone')?.type === 'tel';
  }));
  await check('required', 'screen reader / colour blind', 'Required fields marked in text and programmatically', () => page.evaluate(() => ['name', 'email'].every((id) => {
    const e = document.getElementById(id);
    const req = e.required || e.getAttribute('aria-required') === 'true';
    const txt = [...(e.labels || [])].map((l) => l.textContent).join(' ');
    return req && /\*|required/i.test(txt);
  })));
  await check('submit-button', 'keyboard', 'Submit is a real button; Enter submits', () => page.evaluate(() => {
    const f = document.querySelector('form'); return !!f && !!f.querySelector('button:not([type=button]), input[type=submit]');
  }));
  await check('errors', 'screen reader / cognitive', 'Invalid fields get aria-invalid + linked message, focus moves to error', async () => {
    await page.locator('form button:not([type=button]), form input[type=submit]').first().click().catch(() => {});
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => {
      const e = document.getElementById('email');
      const ids = (e.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      const msg = ids.map((i) => document.getElementById(i)?.textContent || '').join(' ').trim();
      const a = document.activeElement;
      return { invalid: e.getAttribute('aria-invalid') === 'true', msg, focus: a?.id || a?.tagName, focusOk: a !== document.body && (a.getAttribute('aria-invalid') === 'true' || !!a.closest('[role=alert],[tabindex="-1"]')) };
    });
    return { pass: r.invalid && !!r.msg && r.focusOk, note: JSON.stringify(r) };
  });
  await check('error-live', 'screen reader', 'Error summary/status announced', () => page.evaluate(() => [...document.querySelectorAll('[role=alert],[aria-live=assertive],[aria-live=polite],[role=status]')].some((e) => e.textContent.trim().length > 0)));
  await check('success-persist', 'screen reader / cognitive', 'Success message announced and stays', async () => {
    await page.reload(); await page.waitForTimeout(100);
    await page.fill('#name', 'Test User'); await page.fill('#email', 'test@example.com');
    await page.locator('#email').press('Enter');
    await page.waitForTimeout(2600);
    return page.evaluate(() => [...document.querySelectorAll('[role=status],[aria-live],[role=alert]')].some((e) => /thanks|in!|success|welcome/i.test(e.textContent) && e.checkVisibility()));
  });
  await check('timer', 'cognitive / motor', 'Time limit can be extended or is removed', () => page.evaluate(() => {
    const t = document.querySelector('.timer');
    return !t || !t.checkVisibility() || [...document.querySelectorAll('button')].some((b) => /extend|more time|turn off|stop timer/i.test(b.textContent + (b.getAttribute('aria-label') || '')));
  }));
  await page.reload();
  const ax = await axeCount(page);
  await check('axe-signup', 'automated', 'axe: zero WCAG A/AA violations on signup', () => ({ pass: ax.length === 0, note: ax.join(',') }));
  await ctx.close();
}

await browser.close();
server.close();
const passed = results.filter((r) => r.pass).length;
if (process.argv.includes('--json')) console.log(JSON.stringify({ passed, total: results.length, results }, null, 2));
else {
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id.padEnd(16)} ${r.label}${r.note ? '  [' + r.note + ']' : ''}`);
  console.log(`\n${passed}/${results.length} passed`);
}
