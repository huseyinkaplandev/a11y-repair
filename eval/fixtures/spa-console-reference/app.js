const view = document.getElementById('view');
const main = document.getElementById('main');
const toastEl = document.getElementById('toast');
const announcer = document.getElementById('announcer');
const dialog = document.getElementById('handoff');

const customers = ['Retail Group', 'Red Fern Studio', 'Redline Couriers', 'Northwind', 'Riverbank Clinic', 'Blue Harbor'];
const tickets = [
  { id: 101, title: 'Invoice export fails', status: 'open' },
  { id: 102, title: 'Webhook retries stuck', status: 'open' },
  { id: 103, title: 'Password reset email late', status: 'closed' },
];
const settings = { volume: 40, brightness: 70, email: '' };
const weekdays = [['Monday', 30], ['Tuesday', 55], ['Wednesday', 80], ['Thursday', 45], ['Friday', 95]];

function announce(text) {
  announcer.textContent = '';
  setTimeout(() => { announcer.textContent = text; }, 50);
}

function toggleNav(button) {
  const nav = document.getElementById('nav');
  const open = nav.classList.toggle('closed') === false;
  button.setAttribute('aria-expanded', String(open));
}

let toastTimer;
function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 6000);
}

function overview() {
  view.innerHTML = `
    <h1 class="page-title">Overview</h1>
    <p>Queue health <span class="badge">Live</span>
      <span class="tipwrap"><button type="button" class="help" aria-label="Help: queue health" aria-describedby="tip-health">?</button>
      <span class="tip" id="tip-health" role="tooltip">Queue health counts tickets answered within 4 hours.</span></span></p>
    <figure>
      <div class="chart" id="chart" aria-hidden="true">
        ${weekdays.map(([, v]) => `<div style="width:36px;height:${v}px;background:#2f6fed"></div>`).join('')}
      </div>
      <figcaption>Tickets per weekday</figcaption>
      <table class="visually-hidden"><caption>Tickets per weekday</caption>
        <tr><th scope="col">Day</th><th scope="col">Tickets</th></tr>
        ${weekdays.map(([d, v]) => `<tr><td>${d}</td><td>${v}</td></tr>`).join('')}
      </table>
    </figure>`;
}

function search() {
  view.innerHTML = `
    <h1 class="page-title">Search customers</h1>
    <div class="combo">
      <label for="q">Search customers</label>
      <input id="q" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="results" autocomplete="off">
      <ul class="results" id="results" role="listbox" aria-label="Customers"></ul>
    </div>
    <p id="picked" role="status"></p>`;
  const q = document.getElementById('q');
  const results = document.getElementById('results');
  let active = -1;
  let items = [];
  let countTimer;
  function render() {
    results.innerHTML = items.map((c, i) => `<li id="opt-${i}" role="option" aria-selected="${i === active}" class="${i === active ? 'active' : ''}" data-i="${i}">${c}</li>`).join('');
    q.setAttribute('aria-expanded', String(items.length > 0));
    if (active >= 0) q.setAttribute('aria-activedescendant', `opt-${active}`); else q.removeAttribute('aria-activedescendant');
  }
  q.addEventListener('input', () => {
    const term = q.value.trim().toLowerCase();
    items = term ? customers.filter((c) => c.toLowerCase().includes(term)) : [];
    active = -1;
    render();
    clearTimeout(countTimer);
    countTimer = setTimeout(() => announce(`${items.length} ${items.length === 1 ? 'result' : 'results'}`), 400);
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { active = Math.min(active + 1, items.length - 1); render(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { active = Math.max(active - 1, 0); render(); e.preventDefault(); }
    if (e.key === 'Escape') { items = []; active = -1; render(); }
    if (e.key === 'Enter' && active >= 0) { pick(items[active]); }
  });
  results.addEventListener('click', (e) => { if (e.target.dataset.i) pick(items[+e.target.dataset.i]); });
  function pick(name) {
    q.value = name; items = []; active = -1; render();
    document.getElementById('picked').textContent = `Selected ${name}`;
  }
}

function sliderMarkup(key, label) {
  return `<div class="slider"><label for="${key}">${label}</label>
    <input type="range" id="${key}" min="0" max="100" value="${settings[key]}" oninput="settings['${key}'] = +this.value"></div>`;
}

function settingsView() {
  view.innerHTML = `
    <h1 class="page-title">Settings</h1>
    ${sliderMarkup('volume', 'Alert volume')}
    ${sliderMarkup('brightness', 'Screen brightness')}
    <form id="prefs" novalidate>
      <label for="report-email">Email for weekly report</label>
      <input id="report-email" type="email" autocomplete="email" aria-describedby="email-msg" value="${settings.email}">
      <p id="email-msg" class="field-error"></p>
      <button type="submit" class="save" id="save">Save</button>
    </form>`;
  document.getElementById('prefs').addEventListener('submit', (e) => { e.preventDefault(); savePrefs(); });
}

function savePrefs() {
  const input = document.getElementById('report-email');
  const msg = document.getElementById('email-msg');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.value)) {
    input.setAttribute('aria-invalid', 'true');
    msg.textContent = 'Error: enter a full email address, for example name@example.com.';
    input.focus();
    return;
  }
  input.removeAttribute('aria-invalid');
  msg.textContent = '';
  settings.email = input.value;
  toast('Settings saved');
}

function ticketsView() {
  view.innerHTML = `
    <h1 class="page-title">Tickets</h1>
    <div class="tabs" role="tablist" aria-label="Ticket status">
      <button type="button" class="tab" role="tab" id="tab-open" aria-controls="ticket-list" data-status="open">Open</button>
      <button type="button" class="tab" role="tab" id="tab-closed" aria-controls="ticket-list" data-status="closed">Closed</button>
    </div>
    <div id="ticket-list" role="tabpanel"></div>`;
  const tabs = [...document.querySelectorAll('[role=tab]')];
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => showTickets(tab.dataset.status));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      showTickets(next.dataset.status);
      next.focus();
    });
  });
  showTickets('open');
}

function showTickets(status) {
  document.querySelectorAll('[role=tab]').forEach((t) => {
    const on = t.dataset.status === status;
    t.classList.toggle('on', on);
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
  });
  const list = document.getElementById('ticket-list');
  list.setAttribute('aria-labelledby', `tab-${status}`);
  list.innerHTML = tickets.filter((t) => t.status === status).map((t) => `
    <div class="row" id="row-${t.id}">
      <span>#${t.id} ${t.title}</span>
      <span class="actions">
        <button type="button" onclick="retry(${t.id}, this)">Retry</button>
        <button type="button" onclick="openHandoff(${t.id}, this)">Hand off</button>
      </span>
    </div>`).join('');
}

function retry(id, button) {
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = 'Retrying…';
  announce(`Retrying ticket ${id}`);
  setTimeout(() => {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = 'Retry';
    button.focus();
    if (window.__retryFail) announce(`Ticket ${id} retry failed. Try again.`);
    else announce(`Ticket ${id} retry done`);
  }, 800);
}

function openHandoff(id, opener) {
  dialog.innerHTML = `
    <h2 id="handoff-title">Hand off ticket #${id}</h2>
    <label for="assignee">Assign to</label>
    <select id="assignee"><option>Ayla</option><option>Deniz</option></select>
    <div style="margin-top:12px">
      <button type="button" data-action="cancel">Cancel</button>
      <button type="button" data-action="confirm">Confirm</button>
    </div>`;
  dialog.querySelector('[data-action=cancel]').onclick = () => dialog.close();
  dialog.querySelector('[data-action=confirm]').onclick = () => { dialog.close(); toast('Ticket handed off'); };
  dialog.addEventListener('close', () => opener.focus(), { once: true });
  dialog.showModal();
}

function demo() {
  view.innerHTML = '<h1 class="page-title">Request a demo</h1><p>We will call you back.</p>';
}

const routes = {
  '': [overview, 'Overview'], search: [search, 'Search customers'], settings: [settingsView, 'Settings'],
  tickets: [ticketsView, 'Tickets'], demo: [demo, 'Request a demo'],
};
let first = true;
function route() {
  if (location.hash && !location.hash.startsWith('#/')) return;
  const name = location.hash.replace(/^#\/?/, '');
  const [render, title] = routes[name] || routes[''];
  render();
  document.title = `${title} – Relay console`;
  if (!first) { main.focus(); announce(`${title} page`); }
  first = false;
}
window.addEventListener('hashchange', route);
route();
