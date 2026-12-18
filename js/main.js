import '../styles/style.css';
import { initTerminal } from './terminal.js';
import { drawScene } from './wallpaper.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const desktopMq = window.matchMedia('(min-width: 1180px) and (min-height: 600px)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const workspaces = $$('.ws');
const wsLinks = $$('.bar-ws a');
let current = null;

drawScene($('#scene'));

/* ───────── themes ───────── */

const THEMES = ['gruvbox', 'catppuccin', 'tokyonight', 'rosepine'];
const themeButtons = $$('[data-theme-set]');

export function setTheme(name) {
  if (!THEMES.includes(name)) return false;
  document.documentElement.dataset.theme = name;
  try {
    localStorage.setItem('theme', name);
  } catch {
    /* private mode: the theme just won't persist */
  }
  themeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === name)));
  return true;
}

themeButtons.forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.themeSet)));
setTheme(document.documentElement.dataset.theme || THEMES[0]);

/* ───────── window focus (focus follows mouse) ───────── */

function focusWindow(win) {
  if (!win || win.classList.contains('is-focused')) return;
  $$('.win.is-focused').forEach((w) => w.classList.remove('is-focused'));
  win.classList.add('is-focused');
}

$$('.win').forEach((win) => {
  // The title-bar button "shades" the window (rolls it up to its title bar), like a real WM.
  const shade = document.createElement('button');
  shade.className = 'win-close';
  shade.type = 'button';
  shade.setAttribute('aria-expanded', 'true');
  shade.setAttribute('aria-label', `Collapse ${win.dataset.title} window`);
  shade.addEventListener('click', () => {
    const shaded = win.classList.toggle('is-shaded');
    shade.setAttribute('aria-expanded', String(!shaded));
  });
  $('.win-bar', win).append(shade);

  win.addEventListener('pointerenter', () => focusWindow(win));
  win.addEventListener('focusin', () => focusWindow(win));
});

/* ───────── workspaces ───────── */

function markActive(id) {
  current = id;
  wsLinks.forEach((a) => {
    const on = a.dataset.ws === id;
    a.classList.toggle('is-active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

export function goTo(id, { updateHash = true } = {}) {
  const target = workspaces.find((ws) => ws.id === id);
  if (!target) return false;

  if (desktopMq.matches) {
    workspaces.forEach((ws) => {
      const on = ws === target;
      ws.classList.toggle('is-active', on);
      ws.inert = !on;
    });
    focusWindow($('.win', target));
  } else {
    const behavior = reducedMotion ? 'auto' : 'smooth';
    // The portrait sits above the first section, so 'home' means the very top.
    if (target === workspaces[0]) window.scrollTo({ top: 0, behavior });
    else target.scrollIntoView({ behavior, block: 'start' });
  }

  markActive(id);
  if (updateHash) history.replaceState(null, '', `#${id}`);
  return true;
}

wsLinks.forEach((a) =>
  a.addEventListener('click', (e) => {
    e.preventDefault();
    goTo(a.dataset.ws);
  })
);

const atBottom = () =>
  window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;

// On small screens the workspaces are stacked sections: track which one is on screen.
const spy = new IntersectionObserver(
  (entries) => {
    if (desktopMq.matches || atBottom()) return;
    entries.forEach((entry) => {
      if (entry.isIntersecting) markActive(entry.target.id);
    });
  },
  { rootMargin: '-45% 0px -50% 0px' }
);
workspaces.forEach((ws) => spy.observe(ws));

// The last section is short, so it never reaches the middle of the screen: catch the page bottom.
window.addEventListener(
  'scroll',
  () => {
    if (!desktopMq.matches && atBottom()) markActive(workspaces.at(-1).id);
  },
  { passive: true }
);

function applyMode() {
  if (desktopMq.matches) {
    goTo(current || 'home', { updateHash: false });
  } else {
    workspaces.forEach((ws) => {
      ws.classList.remove('is-active');
      ws.inert = false;
    });
  }
}
desktopMq.addEventListener('change', applyMode);

/* ───────── tabs (file manager, tmux) ───────── */

const tabGroups = new Map();

$$('[data-tabs]').forEach((group) => {
  const tabs = $$('[role="tab"]', group);
  const panels = $$('[data-panel]', group);

  function select(id, { focus = false } = {}) {
    const tab = tabs.find((t) => t.dataset.tab === id);
    if (!tab) return false;
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    panels.forEach((p) => p.classList.toggle('is-selected', p.dataset.panel === id));
    const scroller = panels[0]?.parentElement;
    if (scroller) scroller.scrollTop = 0;
    if (focus) tab.focus();
    return true;
  }

  $('[role="tablist"]', group).addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let next = null;
    if (['ArrowDown', 'ArrowRight', 'j', 'l'].includes(e.key)) next = (i + 1) % tabs.length;
    if (['ArrowUp', 'ArrowLeft', 'k', 'h'].includes(e.key)) next = (i - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    e.preventDefault();
    select(tabs[next].dataset.tab, { focus: true });
  });

  tabs.forEach((t) => t.addEventListener('click', () => select(t.dataset.tab)));
  select(tabs[0].dataset.tab);
  tabGroups.set(group.closest('.ws').id, {
    select,
    items: tabs.map((t) => ({ id: t.dataset.tab, label: t.textContent.trim() })),
  });
});

function openTab(ws, id) {
  if (!tabGroups.get(ws).select(id)) return false;
  goTo(ws);
  if (!desktopMq.matches) {
    $(`#${ws} [data-panel="${id}"]`)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  }
  return true;
}

export const openProject = (id) => openTab('projects', id);
export const projectIds = () => tabGroups.get('projects').items.map((p) => p.id);

/* ───────── clock ───────── */

const clock = $('#clock');
const clockDate = $('#clock-date');
const tz = { timeZone: 'America/Sao_Paulo' };
const dateFmt = new Intl.DateTimeFormat('en-US', { ...tz, weekday: 'short', month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { ...tz, hour: '2-digit', minute: '2-digit' });
function tick() {
  const now = new Date();
  clockDate.textContent = dateFmt.format(now);
  clock.textContent = timeFmt.format(now);
}
tick();
setInterval(tick, 15000);

/* ───────── boot sequence ───────── */

const BOOT_LINES = [
  ':: running early hook [udev]',
  ':: running hook [keymap]',
  ':: mounting /home/lucas ...',
  '[  OK  ] Started Code Review Daemon.',
  '[  OK  ] Reached target Python, Node.js, React, TypeScript.',
  '[  OK  ] Mounted AWS and Azure volumes.',
  '[  OK  ] Started RAG Pipeline Service.',
  '[  OK  ] Reached target Graphical Interface.',
  '',
  'Arch Linux (tty1)',
  'archlinux login: lucas (automatic login)',
];

export function boot() {
  return new Promise((resolve) => {
    const screen = document.createElement('div');
    screen.className = 'boot';
    screen.setAttribute('aria-hidden', 'true');
    const skip = document.createElement('span');
    skip.className = 'boot-skip';
    skip.textContent = 'press any key to skip';
    screen.append(skip);
    document.body.append(screen);

    let i = 0;
    let timer = null;
    let finished = false;

    function finish() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      document.removeEventListener('keydown', finish);
      screen.classList.add('is-done');
      setTimeout(() => screen.remove(), 300);
      resolve();
    }

    function step() {
      if (i >= BOOT_LINES.length) {
        timer = setTimeout(finish, 350);
        return;
      }
      const line = BOOT_LINES[i++];
      const p = document.createElement('p');
      if (line.startsWith('[  OK  ]')) {
        const ok = document.createElement('span');
        ok.className = 'ok';
        ok.textContent = '  OK  ';
        p.append('[', ok, ']', line.slice(8));
      } else {
        p.textContent = line || '\u00a0';
      }
      screen.insertBefore(p, skip);
      timer = setTimeout(step, 110);
    }

    screen.addEventListener('click', finish);
    document.addEventListener('keydown', finish);
    step();
  });
}

/* ───────── launcher (rofi) ───────── */

const rofi = $('#rofi');
const rofiInput = $('#rofi-input');
const rofiList = $('#rofi-list');
const RESUME = '/resume-lucas-alexandre.pdf';

function download(href) {
  const a = document.createElement('a');
  a.href = href;
  a.download = '';
  document.body.append(a);
  a.click();
  a.remove();
}

const ACTIONS = [
  ...workspaces.map((ws, i) => ({ kind: 'workspace', label: ws.id, hint: String(i + 1), run: () => goTo(ws.id) })),
  ...tabGroups.get('projects').items.map((p) => ({
    kind: 'project',
    label: p.id,
    hint: 'man page',
    run: () => openProject(p.id),
  })),
  ...tabGroups.get('experience').items.map((j) => ({
    kind: 'experience',
    label: j.label.replace(/\/.*$/s, ''),
    hint: j.label.replace(/^.*\/\s*/s, ''),
    run: () => openTab('experience', j.id),
  })),
  { kind: 'action', label: 'download resume', hint: 'pdf', run: () => download(RESUME) },
  { kind: 'action', label: 'send email', hint: 'mailto', run: () => (location.href = 'mailto:lucasoliverbr@gmail.com') },
  { kind: 'action', label: 'open linkedin', hint: 'new tab', run: () => window.open('https://www.linkedin.com/in/lucas-alexandre-0a4162181/', '_blank', 'noopener') },
  { kind: 'action', label: 'open github', hint: 'new tab', run: () => window.open('https://github.com/The-Livrodjx', '_blank', 'noopener') },
  ...THEMES.map((t) => ({ kind: 'theme', label: t, hint: 'colours', run: () => setTheme(t), keepOpen: true })),
  { kind: 'action', label: 'reboot', hint: 'replay boot', run: () => boot() },
];

let rofiMatches = [];
let rofiIndex = 0;

function renderRofi() {
  const q = rofiInput.value.trim().toLowerCase();
  rofiMatches = ACTIONS.filter((a) => !q || `${a.kind} ${a.label}`.includes(q));
  rofiIndex = Math.min(rofiIndex, Math.max(0, rofiMatches.length - 1));
  rofiList.replaceChildren(
    ...rofiMatches.map((a, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === rofiIndex));
      const kind = document.createElement('span');
      kind.className = 'rofi-kind';
      kind.textContent = a.kind;
      const label = document.createElement('span');
      label.className = 'rofi-label';
      label.textContent = a.label;
      const hint = document.createElement('span');
      hint.className = 'rofi-hint';
      hint.textContent = a.hint;
      li.append(kind, label, hint);
      li.addEventListener('click', () => runRofi(i));
      li.addEventListener('pointermove', () => {
        if (rofiIndex === i) return;
        rofiIndex = i;
        $$('li', rofiList).forEach((el, n) => el.setAttribute('aria-selected', String(n === i)));
      });
      return li;
    })
  );
  if (!rofiMatches.length) {
    const li = document.createElement('li');
    li.className = 'rofi-empty';
    li.textContent = 'No matches.';
    rofiList.append(li);
  }
  $('[aria-selected="true"]', rofiList)?.scrollIntoView({ block: 'nearest' });
}

function runRofi(i) {
  const action = rofiMatches[i];
  if (!action) return;
  if (!action.keepOpen) rofi.close();
  action.run();
}

export function openLauncher() {
  if (rofi.open) return;
  rofiInput.value = '';
  rofiIndex = 0;
  renderRofi();
  rofi.showModal();
  rofiInput.focus();
}

rofiInput.addEventListener('input', () => {
  rofiIndex = 0;
  renderRofi();
});

rofiInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!rofiMatches.length) return;
    rofiIndex = (rofiIndex + (e.key === 'ArrowDown' ? 1 : -1) + rofiMatches.length) % rofiMatches.length;
    renderRofi();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    runRofi(rofiIndex);
  }
});

// A click on the dimmed backdrop (the dialog element itself) closes it.
rofi.addEventListener('click', (e) => {
  if (e.target === rofi) rofi.close();
});

$('#launch').addEventListener('click', openLauncher);

/* ───────── global keys ───────── */

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openLauncher();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('input, textarea, [contenteditable]') || rofi.open) return;
  if (e.key === '/') {
    e.preventDefault();
    openLauncher();
    return;
  }
  const n = Number(e.key);
  if (n >= 1 && n <= workspaces.length) goTo(workspaces[n - 1].id);
});

/* ───────── notification (dunst) ───────── */

function notify(title, body, ms = 9000) {
  const toast = document.createElement('button');
  toast.type = 'button';
  toast.className = 'toast';
  const t = document.createElement('strong');
  t.textContent = title;
  const b = document.createElement('span');
  b.textContent = body;
  toast.append(t, b);
  toast.setAttribute('aria-label', `${title}. ${body} Dismiss.`);
  const close = () => {
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 250);
  };
  toast.addEventListener('click', close);
  document.body.append(toast);
  setTimeout(close, ms);
}

/* ───────── start ───────── */

initTerminal({
  goTo,
  openProject,
  projectIds,
  boot,
  openLauncher,
  setTheme,
  themes: THEMES,
  workspaces: workspaces.map((ws) => ws.id),
});

const initial = location.hash.slice(1);
const hasTarget = workspaces.some((ws) => ws.id === initial);

if (desktopMq.matches) goTo(hasTarget ? initial : 'home', { updateHash: false });
else markActive(hasTarget ? initial : 'home');

let firstVisit = false;
try {
  firstVisit = !sessionStorage.getItem('booted');
  sessionStorage.setItem('booted', '1');
} catch {
  /* storage blocked: skip the intro */
}

if (firstVisit) {
  const ready = reducedMotion ? Promise.resolve() : boot();
  ready.then(() => {
    if (desktopMq.matches) {
      notify('Welcome', 'Press 1–5 to switch workspaces, / to open the launcher. The dots up top change the theme.');
    }
  });
}
