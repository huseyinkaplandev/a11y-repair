# Project discovery

Don't assume the framework, file layout, auth model or home route. Scope is the repo the user gave you.

1. Read agent and repo docs (`AGENTS.md`, `CLAUDE.md`, `README`), then run `node <skill-dir>/scripts/inventory.mjs <root>`. It lists frameworks, UI and test libraries, package scripts, shells (layouts, `_app`, `index.html`), route files, HTML pages and component candidates by name (dialog, menu, carousel, form, tabs, media, toast, table, chart, drag and drop, tooltip). Names are hints; open the files.
2. Find what renders every page: the root layout or template, header/nav/footer, design-system primitives (`Button`, `Modal`, `Input`, `Toast`). A fix in a primitive fixes every consumer, so start there.
3. Coverage list. One row per route/page and per interactive component, with the state needed to see it (open menu, open dialog, invalid form, empty cart, logged in). Group pages that share a template; test one representative per group plus any page with unique components. Every row ends as fixed, verified-ok, blocked (why), or not tested (why).
4. Monorepo: choose the app the user meant; if unclear, pick the user-facing web app and say so. API-only or native-only repos are out of scope for the web checks; say that instead of applying web rules.
5. Running it: use the project's own dev or preview script after reading it. Don't install dependencies without permission; if `node_modules` is missing and the user hasn't allowed `npm install`, work source-only and say so. Static sites can be served with any local static server. Login walls: ask the user to sign in themselves in the test browser; never read or type credentials. Otherwise mark those routes blocked.
6. Component libraries (Radix, Headless UI, React Aria, MUI, shadcn) already handle much of focus and ARIA. Check that the project uses them correctly (labels passed, `asChild` keeps a button, dialog titles present) instead of re-implementing them.
