#!/usr/bin/env node
// Read-only project map for a11y-repair. No dependencies. Prints JSON hints, never runs project code.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.argv[2] || process.cwd();
if (process.argv.includes('--help')) {
  console.log('Usage: node inventory.mjs [project-root]');
  process.exit(0);
}

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit',
  '.output', 'coverage', 'vendor', '.vercel', '.turbo', '.cache', 'public/build', '.agents', '.claude']);
const UI_EXT = /\.(html?|jsx|tsx|vue|svelte|astro|mdx|hbs|njk|ejs|liquid|erb|php|twig|cshtml|razor)$/i;
const STYLE_EXT = /\.(css|scss|sass|less)$/i;
const SCRIPT_EXT = /\.(js|mjs|ts)$/i;
const MAX_FILES = 20000;

const files = [];
(function walk(dir) {
  if (files.length >= MAX_FILES) return;
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    const rel = relative(root, full).split(sep).join('/');
    if (entry.isDirectory()) {
      if (SKIP.has(entry.name) || SKIP.has(rel) || entry.name.startsWith('.')) continue;
      walk(full);
    } else if (entry.isFile()) {
      files.push(rel);
    }
  }
})(root);

function readJson(path) {
  try { return JSON.parse(readFileSync(join(root, path), 'utf8')); } catch { return null; }
}

const packageFiles = files.filter((f) => f.endsWith('package.json'));
const deps = {};
for (const packageFile of packageFiles) {
  const pkg = readJson(packageFile) || {};
  for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
    (deps[name] ||= []).push(packageFile);
  }
}
const has = (name) => Boolean(deps[name]);

const frameworks = [
  ['next', 'Next.js'], ['nuxt', 'Nuxt'], ['@remix-run/react', 'Remix'], ['react-router', 'React Router'],
  ['react-router-dom', 'React Router'], ['@sveltejs/kit', 'SvelteKit'], ['svelte', 'Svelte'],
  ['astro', 'Astro'], ['vue', 'Vue'], ['@angular/core', 'Angular'], ['solid-js', 'Solid'],
  ['preact', 'Preact'], ['react', 'React'], ['lit', 'Lit'], ['@builder.io/qwik', 'Qwik'],
  ['gatsby', 'Gatsby'], ['@11ty/eleventy', 'Eleventy'], ['vite', 'Vite'],
].filter(([dep]) => has(dep)).map(([, label]) => label);
if (!packageFiles.length && files.some((f) => /\.html?$/i.test(f))) frameworks.push('Static HTML');
if (files.some((f) => f.endsWith('Gemfile'))) frameworks.push('Ruby (Rails?)');
if (files.some((f) => f === 'manage.py')) frameworks.push('Django');
if (files.some((f) => f.endsWith('composer.json'))) frameworks.push('PHP');

const uiLibraries = ['@radix-ui/react-dialog', '@headlessui/react', '@mui/material', '@chakra-ui/react',
  'react-aria', 'react-aria-components', '@ariakit/react', 'antd', '@mantine/core', 'bootstrap',
  'tailwindcss', 'shadcn', 'vuetify', 'primevue', '@angular/material', 'framer-motion', 'motion',
  'swiper', 'embla-carousel', 'react-slick', '@dnd-kit/core', 'react-beautiful-dnd', 'sortablejs',
  'recharts', 'chart.js', 'd3', 'video.js', 'plyr', 'react-hot-toast', 'sonner', 'react-toastify']
  .filter(has);

const testTools = ['@playwright/test', 'playwright', 'playwright-core', 'cypress', 'axe-core',
  '@axe-core/playwright', '@axe-core/react', 'jest-axe', 'vitest-axe', 'cypress-axe', 'pa11y',
  '@testing-library/react', '@testing-library/vue', 'eslint-plugin-jsx-a11y', 'eslint-plugin-vuejs-accessibility',
  '@angular-eslint/template-parser', 'storybook', '@storybook/addon-a11y', 'lighthouse', 'vitest', 'jest']
  .filter(has);

const routePatterns = [
  /(^|\/)app\/(.+\/)?page\.(jsx|tsx|js|ts|mdx)$/,
  /(^|\/)pages\/.+\.(jsx|tsx|js|ts|vue|astro|mdx|md|svelte)$/,
  /(^|\/)src\/routes\/(.+\/)?\+page\.svelte$/,
  /(^|\/)app\/routes\/.+\.(jsx|tsx|js|ts)$/,
  /(^|\/)views\/.+\.(vue|erb|hbs|njk|ejs|php|twig|cshtml)$/,
];
const routes = files.filter((f) => routePatterns.some((pattern) => pattern.test(f))
  && !/(^|\/)(_app|_document|_error|api\/)/.test(f));
const htmlPages = files.filter((f) => /\.html?$/i.test(f) && !/(^|\/)(test|tests|__tests__|fixtures?|coverage)\//.test(f));

const shellPatterns = /(^|\/)(app\/layout|pages\/_app|pages\/_document|src\/app\.html|index\.html|App\.(jsx|tsx|vue|svelte)|\+layout\.svelte|layouts?\/|root\.(tsx|jsx)|_layout|base\.html|application\.html\.erb)/i;
const shells = files.filter((f) => shellPatterns.test(f) && (UI_EXT.test(f) || SCRIPT_EXT.test(f)));

const componentKeywords = {
  dialog: /(modal|dialog|drawer|sheet|popup|overlay|lightbox)/i,
  menu: /(menu|nav|navbar|header|dropdown|hamburger|sidebar)/i,
  carousel: /(carousel|slider|slideshow|swiper|marquee|ticker|hero)/i,
  form: /(form|input|field|select|checkbox|radio|signup|login|checkout|search)/i,
  tabs: /(tabs?|accordion|disclosure|collapse)/i,
  media: /(video|audio|player|media|podcast)/i,
  toast: /(toast|snackbar|notification|alert|banner)/i,
  table: /(table|grid|datagrid)/i,
  chart: /(chart|graph|plot|sparkline)/i,
  dragDrop: /(drag|drop|sortable|reorder|kanban)/i,
  tooltip: /(tooltip|popover|hovercard)/i,
};
const components = {};
for (const file of files) {
  if (!(UI_EXT.test(file) || SCRIPT_EXT.test(file))) continue;
  const base = file.split('/').pop();
  for (const [kind, pattern] of Object.entries(componentKeywords)) {
    if (pattern.test(base)) (components[kind] ||= []).push(file);
  }
}

const styles = files.filter((f) => STYLE_EXT.test(f)).slice(0, 50);
const tokenFiles = files.filter((f) => /(tailwind\.config|theme|tokens?|variables|globals?\.(s?css))/i.test(f)).slice(0, 20);
const docs = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'README.md', 'CONTRIBUTING.md', '.cursorrules']
  .filter((f) => existsSync(join(root, f)));

const scripts = {};
for (const packageFile of packageFiles.slice(0, 10)) {
  const pkg = readJson(packageFile) || {};
  if (pkg.scripts) scripts[packageFile] = pkg.scripts;
}

const result = {
  root,
  note: 'Hints from file names only. Confirm against source before acting.',
  agentDocs: docs,
  monorepoPackages: packageFiles.length > 1 ? packageFiles : undefined,
  frameworks: [...new Set(frameworks)],
  uiLibraries,
  testTools,
  packageScripts: scripts,
  shells,
  routes: routes.slice(0, 200),
  htmlPages: htmlPages.slice(0, 200),
  components,
  styles,
  tokenFiles,
  counts: {
    files: files.length,
    uiFiles: files.filter((f) => UI_EXT.test(f)).length,
    routes: routes.length,
    htmlPages: htmlPages.length,
    truncated: files.length >= MAX_FILES,
  },
};
console.log(JSON.stringify(result, null, 2));
