import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const usage = 'Usage: node axe-scan.mjs http://127.0.0.1:3000/path [--viewport 390x844] [--state-selector CSS]';
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
export function parseArgs([raw, ...args]) {
  if (!raw || raw === '--help' || raw === '-h') return null;
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      url.username || url.password) throw new Error('Use a credential-free loopback HTTP(S) URL.');
  let viewport = {width: 1280, height: 800}, selector;
  while (args.length) {
    const [key, value] = args.splice(0, 2);
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${key}.`);
    if (key === '--state-selector') {
      if (value.length > 350) throw new Error('State selector too long.');
      selector = value;
    } else if (key === '--viewport') {
      const m = /^(\d{2,4})x(\d{2,4})$/.exec(value);
      if (!m || +m[1] < 200 || +m[2] < 200 || +m[1] > 4096 || +m[2] > 4096) throw new Error('Invalid viewport.');
      viewport = {width:+m[1],height:+m[2]};
    } else throw new Error(`Unknown option: ${key}.`);
  }
  return {url, viewport, selector};
}
function load(req, ids) {
  for (const id of ids) {
    try { return req(id); }
    catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  }
  throw new Error(`Missing project dependency: ${ids.join(' or ')}. Install only with approval, set NODE_PATH to an existing install, or use the project's existing test harness.`);
}
function clean(rules) {
  return rules.map(({id, impact, help, helpUrl, tags, nodes}) => ({
    id, impact: impact || null, help, helpUrl,
    tags: tags.filter(t=>t.startsWith('wcag')),
    targets: nodes.slice(0, 50).map(n => n.target),
    totalNodes:nodes.length,
  }));
}
export async function scan(cfg, {req = createRequire(join(process.cwd(),'package.json'))} = {}) {
  const { chromium } = load(req,['playwright','@playwright/test','playwright-core']);
  const axe = load(req,['axe-core']);
  const executablePath = process.env.A11Y_CHROMIUM_EXECUTABLE || undefined;
  const channel = process.env.A11Y_BROWSER_CHANNEL || undefined; // e.g. 'chrome' to reuse installed Chrome
  const browser = await chromium.launch({headless:true, ...(executablePath ? { executablePath } : {}), ...(channel && !executablePath ? { channel } : {})});
  try {
    const context = await browser.newContext({viewport:cfg.viewport, serviceWorkers:'block'});
    let blockedRequests = 0;
    await context.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin === cfg.url.origin) return route.continue();
      blockedRequests++;
      return route.abort();
    });
    const page = await context.newPage();
    const result = await page.goto(cfg.url.href,{waitUntil:'load', timeout:20000});
    if (!result || !result.ok() || new URL(page.url()).origin !== cfg.url.origin) {
      throw new Error('The requested local page did not load successfully.');
    }
    if (cfg.selector) await page.locator(cfg.selector).first().waitFor({state:'visible', timeout:9000});
    await page.evaluate(async () => {
      const fonts = document.fonts?.ready;
      if (fonts) await Promise.race([fonts, new Promise(r=>setTimeout(r,1500))]);
    });
    await page.addScriptTag({content:axe.source});
    const results = await page.evaluate((vals) => window.axe.run({runOnly:{type:'tag',values:vals}}), tags);
    return {
      route:new URL(page.url()).pathname,
      viewport:cfg.viewport,
      browser:browser.version(),
      axe:axe.version,
      mode:cfg.selector ? 'automated-visible-state' : 'automated-page-load',
      blockedPageRequests:blockedRequests,
      coverage:'Automated local UI snapshot only. Route filtering is not network isolation. Verify the target UI actually rendered, especially if requests were blocked. No keyboard, assistive technology, or conformance verdict.',
      violations:clean(results.violations),
      needsReview:clean(results.incomplete),
      passCount:results.passes.length,
      inapplicableCount:results.inapplicable.length,
    };
  } finally {
    await browser.close();
  }
}
async function main() {
  try {
    const cfg = parseArgs(process.argv.slice(2));
    if (!cfg) { console.log(usage);return; }
    const report = await scan(cfg);
    console.log(JSON.stringify(report,null,2));
    process.exitCode = report.violations.length ? 1 : 0;
  } catch(e) {
    console.error(JSON.stringify({error:String(e.message).split('\n')[0], coverage:'Not tested.'}));
    process.exitCode = 2;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
