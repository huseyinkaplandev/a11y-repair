const view = document.getElementById('view');
const toastEl = document.getElementById('toast');
const overlay = document.getElementById('overlay');

const customers = ['Retail Group', 'Red Fern Studio', 'Redline Couriers', 'Northwind', 'Riverbank Clinic', 'Blue Harbor'];
const tickets = [
  { id: 101, title: 'Invoice export fails', status: 'open' },
  { id: 102, title: 'Webhook retries stuck', status: 'open' },
  { id: 103, title: 'Password reset email late', status: 'closed' },
];
const settings = { volume: 40, brightness: 70, email: '' };

function toggleNav() {
  document.getElementById('nav').classList.toggle('closed');
}

function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 1500);
}

function overview() {
  view.innerHTML = `
    <div class="page-title">Overview</div>
    <p>Queue health <span class="badge">Live</span>
      <span class="help">?<span class="tip">Queue health counts tickets answered within 4 hours.</span></span></p>
    <div class="chart" id="chart">
      ${[30, 55, 80, 45, 95].map((v) => `<div style="width:36px;height:${v}px;background:#2f6fed"></div>`).join('')}
    </div>
    <p>Tickets per weekday</p>`;
}

function search() {
  view.innerHTML = `
    <div class="page-title">Search customers</div>
    <div class="combo">
      <input id="q" placeholder="Search customers" autocomplete="off">
      <ul class="results" id="results"></ul>
    </div>
    <p id="picked"></p>`;
  const q = document.getElementById('q');
  const results = document.getElementById('results');
  let active = -1;
  let items = [];
  function render() {
    results.innerHTML = items.map((c, i) => `<li class="${i === active ? 'active' : ''}" data-i="${i}">${c}</li>`).join('');
  }
  q.addEventListener('input', () => {
    const term = q.value.trim().toLowerCase();
    items = term ? customers.filter((c) => c.toLowerCase().includes(term)) : [];
    active = -1;
    render();
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { active = Math.min(active + 1, items.length - 1); render(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { active = Math.max(active - 1, 0); render(); e.preventDefault(); }
    if (e.key === 'Enter' && active >= 0) { pick(items[active]); }
  });
  results.addEventListener('click', (e) => { if (e.target.dataset.i) pick(items[+e.target.dataset.i]); });
  function pick(name) {
    q.value = name; items = []; render();
    document.getElementById('picked').textContent = `Selected ${name}`;
  }
}

function sliderMarkup(key, label) {
  return `<div class="slider"><span>${label}</span>
    <div class="track" data-key="${key}"><div class="thumb" style="left:${settings[key] * 2.8}px"></div></div></div>`;
}

function settingsView() {
  view.innerHTML = `
    <div class="page-title">Settings</div>
    ${sliderMarkup('volume', 'Alert volume')}
    ${sliderMarkup('brightness', 'Screen brightness')}
    <form id="prefs">
      <input id="report-email" placeholder="Email for weekly report" value="${settings.email}">
      <div id="email-msg"></div>
      <div class="save" id="save" onclick="savePrefs()">Save</div>
    </form>`;
  document.querySelectorAll('.track').forEach((track) => {
    track.addEventListener('mousedown', (e) => {
      const move = (ev) => {
        const rect = track.getBoundingClientRect();
        const value = Math.round(Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)) * 100);
        settings[track.dataset.key] = value;
        track.firstElementChild.style.left = `${value * 2.8}px`;
      };
      move(e);
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', () => document.removeEventListener('mousemove', move), { once: true });
    });
  });
}

function savePrefs() {
  const input = document.getElementById('report-email');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.value)) {
    input.value = '';
    input.classList.add('err');
    return;
  }
  input.classList.remove('err');
  settings.email = input.value;
  toast('Settings saved');
}

function ticketsView() {
  view.innerHTML = `
    <div class="page-title">Tickets</div>
    <div class="tabs">
      <div class="tab on" data-status="open" onclick="showTickets('open')">Open</div>
      <div class="tab" data-status="closed" onclick="showTickets('closed')">Closed</div>
    </div>
    <div id="ticket-list"></div>`;
  showTickets('open');
}

function showTickets(status) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.status === status));
  document.getElementById('ticket-list').innerHTML = tickets.filter((t) => t.status === status).map((t) => `
    <div class="row" id="row-${t.id}">
      <span>#${t.id} ${t.title}</span>
      <span class="actions">
        <button onclick="retry(${t.id})">Retry</button>
        <button onclick="openHandoff(${t.id})">Hand off</button>
      </span>
    </div>`).join('');
}

function retry(id) {
  const actions = document.querySelector(`#row-${id} .actions`);
  const original = actions.innerHTML;
  actions.innerHTML = '<span class="spinner"></span>';
  setTimeout(() => {
    actions.innerHTML = original;
    if (window.__retryFail) actions.insertAdjacentHTML('afterbegin', '<span class="err" style="color:#c00">●</span>');
  }, 800);
}

function openHandoff(id) {
  overlay.innerHTML = `
    <div class="panel">
      <div class="title">Hand off ticket #${id}</div>
      <select id="assignee"><option>Ayla</option><option>Deniz</option></select>
      <div style="margin-top:12px">
        <button onclick="closeHandoff()">Cancel</button>
        <button onclick="closeHandoff(); toast('Ticket handed off')">Confirm</button>
      </div>
    </div>`;
  overlay.classList.add('open');
}

function closeHandoff() {
  overlay.classList.remove('open');
}

function demo() {
  view.innerHTML = '<div class="page-title">Request a demo</div><p>We will call you back.</p>';
}

const routes = { '': overview, search, settings: settingsView, tickets: ticketsView, demo };
function route() {
  const name = location.hash.replace(/^#\/?/, '');
  (routes[name] || overview)();
}
window.addEventListener('hashchange', route);
route();
