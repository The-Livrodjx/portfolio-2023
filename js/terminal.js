// A small fake shell for the home terminal. Output is always built with
// textContent / DOM nodes, never innerHTML, so typed input can't inject markup.

const PROMPT = 'lucas@archlinux:~ $';
const RESUME = '/resume-lucas-alexandre.pdf';

const FILES = {
  'about.md': [
    "Senior Full Stack Developer with 7+ years building, reviewing and maintaining",
    'web applications across global enterprise products, government systems and',
    'highly regulated financial environments.',
    '',
    'Currently reviewing 5-7 pull requests a day and mentoring a cross-functional',
    'development and data team on a global AB InBev product.',
  ].join('\n'),
  'contact.txt': [
    'email     lucasoliverbr@gmail.com',
    'linkedin  linkedin.com/in/lucas-alexandre-0a4162181',
    'github    github.com/The-Livrodjx',
  ].join('\n'),
  'education.txt': "Bachelor's Degree in Systems Analysis and Development\nUNIP (Universidade Paulista), 2019-2021",
};

const NEOFETCH = [
  'lucas@archlinux',
  '---------------',
  'Role:   Senior Full Stack Developer',
  'Focus:  Code Review & Engineering Quality',
  'Host:   Sao Paulo, Brazil (remote)',
  'Uptime: 7+ years',
  'Stack:  Python, Node.js, React, TypeScript',
  'Cloud:  AWS (ECS, EKS, S3, RDS), Azure',
  'AI:     LangChain, LangGraph, RAG',
].join('\n');

export function initTerminal({ goTo, openProject, projectIds, boot, openLauncher, setTheme, themes, workspaces }) {
  const out = document.getElementById('term-out');
  const form = document.getElementById('term-form');
  const input = document.getElementById('term-input');
  const body = document.getElementById('term-body');
  if (!out || !form || !input) return;

  const history = [];
  let cursor = 0;

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const print = (text, cls) => out.append(el('pre', cls, text));

  function printLink(label, href, download = false) {
    const p = el('p');
    const a = el('a', '', label);
    a.href = href;
    if (download) a.download = '';
    else if (/^https?:/.test(href)) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    p.append(a);
    out.append(p);
  }

  const HELP = [
    'help                 show this list',
    'neofetch             system summary',
    'ls                   list files and workspaces',
    'cat <file>           about.md, contact.txt, education.txt',
    'cd <workspace>       ' + workspaces.join(', '),
    'man <project>        ' + projectIds().join(', '),
    'resume               download the resume (PDF)',
    'pacman -Q            list installed skills',
    'theme <name>         ' + themes.join(', '),
    'rofi                 open the launcher (also: /)',
    'reboot               replay the boot sequence',
    'clear                clear the terminal',
  ].join('\n');

  const commands = {
    help: () => print(HELP),
    neofetch: () => print(NEOFETCH),
    whoami: () => print('lucas'),
    pwd: () => print('/home/lucas'),
    hostname: () => print('archlinux'),
    uname: () => print('Linux archlinux x86_64 GNU/Linux'),
    date: () => print(new Date().toString()),
    echo: (args) => print(args.join(' ')),
    clear: () => out.replaceChildren(),
    history: () => print(history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n')),
    ls: () => print([...workspaces.map((w) => `${w}/`), ...Object.keys(FILES), 'resume.pdf'].join('  ')),
    cat: (args) => {
      if (!args.length) return print('cat: missing file operand', 'err');
      args.forEach((name) => {
        const key = name.replace(/^\.\//, '');
        if (key === 'resume.pdf') printLink('resume.pdf (download)', RESUME, true);
        else if (FILES[key]) print(FILES[key]);
        else print(`cat: ${name}: No such file or directory`, 'err');
      });
    },
    cd: (args) => {
      const dest = (args[0] || 'home').replace(/^(~\/|\.\/)/, '').replace(/\/$/, '');
      const id = dest === '~' || dest === '..' ? 'home' : dest;
      if (!goTo(id)) print(`cd: ${args[0]}: No such file or directory`, 'err');
    },
    man: (args) => {
      if (!args.length) return print('What manual page do you want?\nTry: ' + projectIds().join(', '));
      if (!openProject(args[0])) print(`No manual entry for ${args[0]}`, 'err');
    },
    resume: () => {
      const a = el('a');
      a.href = RESUME;
      a.download = '';
      document.body.append(a);
      a.click();
      a.remove();
      print('resume-lucas-alexandre.pdf saved.', 'ok');
    },
    contact: () => goTo('contact'),
    theme: (args) => {
      if (!args.length) return print('usage: theme <name>\navailable: ' + themes.join(', '));
      if (setTheme(args[0])) print(`theme set to ${args[0]}`, 'ok');
      else print(`theme: ${args[0]}: not found. Try: ${themes.join(', ')}`, 'err');
    },
    rofi: () => {
      input.blur();
      openLauncher();
    },
    pacman: (args) => {
      const flag = args[0] || '';
      if (flag.startsWith('-Q')) return void goTo('skills');
      if (flag.startsWith('-S')) return print(':: Synchronizing package databases...\n there is nothing to do');
      print('error: no operation specified (use -h for help)', 'err');
    },
    sudo: () => print('lucas is not in the sudoers file. This incident will be reported.', 'err'),
    rm: () => print("rm: cannot remove: I've reviewed this command and requested changes.", 'err'),
    vim: () => print('You are now stuck in vim. Just kidding. Try: cat about.md'),
    exit: () => print('logout? There is nowhere else to go. Try: cd contact'),
    reboot: () => {
      input.blur();
      boot();
    },
  };
  commands.nvim = commands.vim;
  commands.vi = commands.vim;
  commands.startx = commands.reboot;

  function run(raw) {
    const line = raw.trim();
    const echo = el('p', 'cmd');
    echo.append(el('span', 'ps1', PROMPT), ` ${line}`);
    out.append(echo);
    if (!line) return;

    history.push(line);
    cursor = history.length;

    const [name, ...args] = line.split(/\s+/);
    const cmd = Object.hasOwn(commands, name) ? commands[name] : null;
    if (cmd) cmd(args);
    else if (workspaces.includes(name)) goTo(name);
    else print(`bash: ${name}: command not found. Type 'help'.`, 'err');
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    run(input.value);
    input.value = '';
    body.scrollTop = body.scrollHeight;
    input.scrollIntoView({ block: 'nearest' });
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (!history.length) return;
      e.preventDefault();
      cursor = Math.max(0, Math.min(history.length, cursor + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = history[cursor] ?? '';
    } else if (e.key === 'Tab' && input.value.trim()) {
      const parts = input.value.split(/\s+/);
      const last = parts[parts.length - 1];
      const pool =
        parts.length === 1
          ? Object.keys(commands)
          : [...workspaces, ...Object.keys(FILES), 'resume.pdf', ...projectIds(), ...themes];
      const matches = pool.filter((c) => c.startsWith(last));
      if (matches.length === 1) {
        e.preventDefault();
        parts[parts.length - 1] = matches[0];
        input.value = parts.join(' ') + (parts.length === 1 ? ' ' : '');
      }
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      commands.clear();
    }
  });

  // Clicking anywhere in the terminal focuses the prompt, unless text is being selected.
  body.addEventListener('click', (e) => {
    if (e.target.closest('a, button, input')) return;
    if (String(window.getSelection())) return;
    input.focus({ preventScroll: true });
  });
}
