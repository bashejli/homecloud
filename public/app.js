const $ = (id) => document.getElementById(id);
const CHUNK = 4 * 1024 * 1024;
const ICONS = {
  folder: '<path d="M1 3.5C1 2.7 1.7 2 2.5 2H6l1.5 2h6c.8 0 1.500.7 1.500 1.500v7c0 .8-.7 1.500-1.500 1.500h-11C1.700 14 1 13.300 1 12.500z"/>',
  file: '<path d="M3 1.500C3 1.200 3.200 1 3.500 1H9l4 4v9.500c0 .3-.2.5-.5.5h-9c-.3 0-.5-.2-.5-.5zM8.500 2v3.500H12z"/>',
  people: '<circle cx="5.500" cy="5" r="2.800"/><circle cx="11.500" cy="6" r="2.200"/><path d="M0 14c0-3 2.500-5 5.500-5s5.500 2 5.500 5zM12 14c0-1.800-.6-3.300-1.600-4.300C13.500 8.800 16 11 16 14z"/>',
};
let current = '';
let setup = false;
let queue = Promise.resolve();
let items = [];
const selected = new Set();
const expanded = new Set();

const join = (a, b) => (a ? `${a}/${b}` : b);
const pretty = (name) => name.replace(/ ~\d+$/, '');
const say = (text = '') => { $('message').textContent = text; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const listUrl = (path) => `/api/files?path=${encodeURIComponent(path)}`;
const download = (path) => { location.href = `/api/download?path=${encodeURIComponent(path)}`; };

async function request(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Error'), { status: res.status });
  return data;
}

const api = (url, body) => request(url, body && {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

async function run(action) {
  try { say(); await action(); } catch (e) { say(e.message); }
}

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function icon(path, folder) {
  const type = path === 'Everyone' ? 'people' : folder ? 'folder' : 'file';
  const span = el('span');
  span.innerHTML = `<svg class="icon ${folder ? 'folder' : ''}" viewBox="0 0 16 16">${ICONS[type]}</svg>`;
  return span.firstChild;
}

function button(text, action, title = '') {
  const b = el('button', '', text);
  b.type = 'button';
  b.title = title;
  b.onclick = () => run(action);
  return b;
}

// Returns the field values, or null when cancelled
function ask(title, fields = [], ok = 'OK') {
  return new Promise((resolve) => {
    const modal = $('modal');
    const inputs = fields.map((f) => {
      const input = el(f.options ? 'select' : 'input');
      for (const [value, text] of f.options || []) input.add(new Option(text, value));
      if (!f.options) input.type = f.type || 'text';
      input.value = f.value ?? f.options?.[0][0] ?? '';
      input.autocomplete = f.type === 'password' ? 'new-password' : 'off';
      return input;
    });
    $('modalTitle').textContent = title;
    $('modalOk').textContent = ok;
    $('modalFields').replaceChildren(...fields.map((f, i) => {
      const label = el('label', '', f.label);
      label.append(inputs[i]);
      return label;
    }));
    modal.returnValue = '';
    modal.onclose = () => resolve(modal.returnValue === 'ok' ? inputs.map((i) => i.value) : null);
    modal.showModal();
    inputs[0]?.select?.();
  });
}

function go(path) {
  $('sidebar').classList.remove('open');
  const hash = `#${encodeURIComponent(path)}`;
  if (location.hash === hash) run(load);
  else location.hash = hash;
}

async function start() {
  const s = await api('/api/status');
  setup = s.needsSetup;
  $('auth').hidden = !!s.user;
  $('manager').hidden = !s.user;
  if (s.user) return load();
  $('authTitle').textContent = setup ? 'Create account' : 'Sign in to HomeCloud';
  $('authButton').textContent = setup ? 'Create' : 'Sign in';
  if (setup && !s.local) say('First create the account on the PC (http://localhost:3000)');
}

async function load() {
  current = decodeURIComponent(location.hash.slice(1));
  ({ items } = await api(listUrl(current)));
  selected.clear();
  const parts = current.split('/').filter(Boolean);
  parts.forEach((_, i) => expanded.add(parts.slice(0, i + 1).join('/')));

  const crumbs = ['HomeCloud', ...parts].flatMap((name, i) => {
    const link = el('a', '', pretty(name));
    link.href = `#${encodeURIComponent(parts.slice(0, i).join('/'))}`;
    return i ? [' / ', link] : [link];
  });
  $('location').replaceChildren(...crumbs);
  $('files').replaceChildren(...items.map(row));
  if (!items.length) $('files').append(el('div', 'empty', 'This folder is empty. Drop files here to upload.'));
  drawSelection();
  $('tree').replaceChildren(await branch(''));
}

async function branch(path) {
  const list = el('ul');
  const data = await api(listUrl(path));
  if (!path) list.append(await node('', 'My files', false));
  for (const item of data.items.filter((i) => i.folder)) {
    list.append(await node(join(path, item.name), item.name, true));
  }
  return list;
}

async function node(path, name, canOpen) {
  const li = el('li');
  const line = el('div', `node ${path === current ? 'active' : ''}`);
  const open = canOpen && expanded.has(path);
  const toggle = button(canOpen ? (open ? '▾' : '▸') : '', async () => {
    if (!canOpen) return;
    if (open) expanded.delete(path);
    else expanded.add(path);
    $('tree').replaceChildren(await branch(''));
  });
  toggle.className = 'toggle';
  const label = button('', async () => go(path));
  label.className = 'label';
  label.append(icon(path, true), pretty(name));
  line.append(toggle, label);
  li.append(line);
  if (open) li.append(await branch(path));
  return li;
}

function row(item) {
  const path = join(current, item.name);
  const fixed = path === 'Everyone' || item.mounted;
  const line = el('div', 'row');
  const box = el('input');
  box.type = 'checkbox';
  box.dataset.path = path;
  box.style.visibility = fixed ? 'hidden' : 'visible';
  box.onchange = () => {
    if (box.checked) selected.add(path);
    else selected.delete(path);
    drawSelection();
  };
  const name = el('span', 'name', pretty(item.name));
  name.onclick = () => (item.folder ? go(path) : download(path));
  const size = item.folder ? '' : item.size < 1048576
    ? `${Math.ceil(item.size / 1024)} KB` : `${(item.size / 1048576).toFixed(1)} MB`;
  const date = item.modified ? new Date(item.modified).toLocaleDateString('en-GB') : '';

  const actions = el('div', 'actions');
  if (!fixed) {
    if (!item.folder) actions.append(button('⬇', async () => download(path), 'Download'));
    actions.append(
      ...(path.includes(' (from ') ? [] : [button('🔗', () => share(path), 'Share link')]),
      ...(item.folder && !path.includes(' (from ') && !/^Everyone(\/|$)/.test(path)
        ? [button('👥', () => access(path), 'Share with a person')] : []),
      button('✏️', async () => {
        const answer = await ask(`Rename "${item.name}"`, [{ label: 'New name', value: item.name }], 'Rename');
        if (!answer?.[0]) return;
        await api('/api/rename', { path, name: answer[0] });
        await load();
      }, 'Rename'),
      button('🗑', () => remove([path]), 'Delete'),
    );
  }
  line.append(box, icon(path, item.folder), name,
    el('span', 'meta', size), el('span', 'meta', date), actions);
  return line;
}

const selectable = () => items.filter((i) => !i.mounted).map((i) => join(current, i.name)).filter((p) => p !== 'Everyone');

async function each(paths, action) {
  try {
    for (const path of paths) await action(path);
  } finally {
    await load();
  }
}

async function remove(paths) {
  const title = paths.length === 1 ? `Delete "${paths[0].split('/').pop()}"?` : `Delete ${paths.length} items?`;
  if (!(await ask(title, [], 'Delete'))) return;
  await each(paths, (path) => api('/api/delete', { path }));
}

function downloadZip(paths) {
  const form = el('form');
  form.method = 'post';
  form.action = '/api/zip';
  const input = el('input');
  input.type = 'hidden';
  input.name = 'paths';
  input.value = JSON.stringify(paths);
  form.append(input);
  document.body.append(form);
  form.submit();
  form.remove();
}

function drawSelection() {
  const all = selectable();
  $('selectAll').checked = all.length > 0 && selected.size === all.length;
  $('count').textContent = selected.size ? `${selected.size} selected` : `${items.length} items`;
  $('selection').replaceChildren();
  if (!selected.size) return;

  const transfer = (copy) => async () => {
    const answer = await ask(copy ? 'Copy to' : 'Move to',
      [{ label: 'Destination folder (empty = main folder)', value: current }], copy ? 'Copy' : 'Move');
    if (!answer || (!copy && answer[0] === current)) return;
    await each([...selected], (from) => api('/api/transfer', { from, to: answer[0], copy }));
  };

  $('selection').append(
    button('Download', async () => {
      const paths = [...selected];
      const only = items.find((i) => join(current, i.name) === paths[0]);
      if (paths.length === 1 && !only.folder) download(paths[0]);
      else downloadZip(paths);
    }),
    button('Move', transfer(false)),
    button('Copy', transfer(true)),
    button('Delete', () => remove([...selected])),
  );
}

async function share(path) {
  const answer = await ask('Create share link', [
    { label: 'Valid for how many days? (0 = forever)', value: '7', type: 'number' },
    { label: 'Password (optional)', type: 'password' },
  ], 'Create link');
  if (!answer) return;
  const { url } = await api('/api/shares', { path, days: answer[0], password: answer[1] });
  await ask('Your link is ready', [{ label: 'Copy the link', value: location.origin + url }], 'Done');
}

async function access(path) {
  const { people } = await api('/api/folder-access?path=' + encodeURIComponent(path));
  if (!people.length) throw new Error('There are no other users yet. The admin can add them.');
  const state = (p) => (p.can_edit === null ? '' : p.can_edit ? ' (can edit)' : ' (can view)');
  const answer = await ask('Share "' + path.split('/').pop() + '" with a person', [
    { label: 'Person', options: people.map((p) => [p.id, p.username + state(p)]) },
    { label: 'Access', options: [['view', 'Can view'], ['edit', 'Can edit'], ['none', 'Remove access']] },
  ], 'Save');
  if (!answer) return;
  await api('/api/folder-access', { path, userId: answer[0], access: answer[1] });
  say('Saved.');
}

async function newFolder() {
  const answer = await ask('New folder', [{ label: 'Folder name' }], 'Create');
  if (!answer?.[0]) return;
  await api('/api/folder', { path: current, name: answer[0] });
  expanded.add(current);
  await load();
}

async function send(file, folder) {
  const meta = { path: folder, name: file.name, size: file.size, modified: file.lastModified };
  let failures = 0;

  while (true) {
    try {
      let { offset, done } = await api('/api/uploads', meta);
      while (!done) {
        say(`${file.name}: ${Math.floor((offset / file.size) * 100)}%`);
        const query = new URLSearchParams({ ...meta, offset });
        ({ offset, done } = await request(`/api/uploads?${query}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file.slice(offset, offset + CHUNK),
        }));
        failures = 0;
      }
      return;
    } catch (e) {
      const retry = !e.status || e.status === 409 || e.status >= 500;
      if (!retry || ++failures > 60) throw e;
      say(`${file.name}: connection lost, retrying...`);
      await wait(Math.min(failures * 2, 15) * 1000);
    }
  }
}

function upload(files) {
  const folder = current;
  queue = queue.then(() => run(async () => {
    for (const file of files) await send(file, folder);
    say();
    await load();
  }));
}

async function signIn() {
  await api(setup ? '/api/setup' : '/api/login', {
    username: $('username').value,
    password: $('password').value,
  });
  $('password').value = '';
  say();
  await start();
}

$('authButton').onclick = () => run(signIn);
$('password').onkeydown = (e) => { if (e.key === 'Enter') run(signIn); };
$('upload').onchange = (e) => {
  upload([...e.target.files]);
  e.target.value = '';
};
$('newFolder').onclick = () => run(newFolder);
$('treeAdd').onclick = () => run(newFolder);
$('menu').onclick = () => $('sidebar').classList.toggle('open');

$('selectAll').onchange = (e) => {
  selected.clear();
  if (e.target.checked) for (const path of selectable()) selected.add(path);
  for (const box of $('files').querySelectorAll('input')) box.checked = selected.has(box.dataset.path);
  drawSelection();
};

const drop = document.querySelector('.box');
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('drag'); };
drop.ondragleave = (e) => { if (!drop.contains(e.relatedTarget)) drop.classList.remove('drag'); };
drop.ondrop = (e) => {
  e.preventDefault();
  drop.classList.remove('drag');
  upload([...e.dataTransfer.files]);
};

window.onhashchange = () => { if (!$('manager').hidden) run(load); };

$('logout').onclick = () => run(async () => {
  await api('/api/logout', {});
  expanded.clear();
  history.replaceState(null, '', '/');
  await start();
});

run(start);