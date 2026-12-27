const $ = (id) => document.getElementById(id);
const CHUNK = 4 * 1024 * 1024;
let current = '';
let setup = false;
let queue = Promise.resolve();

const join = (a, b) => (a ? `${a}/${b}` : b);
const say = (text = '') => { $('message').textContent = text; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Gabim'), { status: res.status });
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

async function start() {
  const s = await api('/api/status');
  setup = s.needsSetup;
  $('auth').hidden = !!s.user;
  $('manager').hidden = !s.user;
  if (s.user) return load();
  $('authTitle').textContent = setup ? 'Krijo llogarinë' : 'Hyr';
  $('authButton').textContent = setup ? 'Krijo' : 'Hyr';
  if (setup && !s.local) say('Krijo llogarinë së pari nga PC-ja (http://localhost:3000)');
}

function button(text, action) {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = () => run(action);
  return b;
}

async function load() {
  const { items } = await api(`/api/files?path=${encodeURIComponent(current)}`);
  $('location').textContent = '/' + current;
  $('list').replaceChildren(...items.map(row));
  if (!items.length) $('list').textContent = 'Folderi është bosh.';
}

async function share(path) {
  const days = prompt('Sa ditë vlen linku? (0 = pa afat)', '7');
  if (days === null) return;
  const password = prompt('Fjalëkalimi (bosh = pa fjalëkalim):', '');
  if (password === null) return;
  const { url } = await api('/api/shares', { path, days, password });
  prompt('Kopjo linkun:', location.origin + url);
}

function row(item) {
  const path = join(current, item.name);
  const li = document.createElement('li');
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = `${item.folder ? '📁' : '📄'} ${item.name}` +
    (item.folder ? '' : ` (${(item.size / 1048576).toFixed(2)} MB)`);
  name.onclick = () => run(async () => {
    if (item.folder) { current = path; await load(); }
    else location.href = `/api/download?path=${encodeURIComponent(path)}`;
  });

  const transfer = (copy) => async () => {
    const to = prompt('Folderi i destinacionit (bosh = kryesori):', current);
    if (to === null) return;
    await api('/api/transfer', { from: path, to, copy });
    await load();
  };

  const actions = document.createElement('div');
  actions.className = 'actions';
  if (!item.folder) actions.append(button('Ndaj', () => share(path)));
  actions.append(
    button('Riemërto', async () => {
      const newName = prompt('Emri i ri:', item.name);
      if (!newName) return;
      await api('/api/rename', { path, name: newName });
      await load();
    }),
    button('Kopjo', transfer(true)),
    button('Zhvendos', transfer(false)),
    button('Fshi', async () => {
      if (!confirm(`Të fshihet përgjithmonë "${item.name}"?`)) return;
      await api('/api/delete', { path });
      await load();
    }),
  );
  li.append(name, actions);
  return li;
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
      say(`${file.name}: lidhja u ndërpre, po provoj sërish...`);
      await wait(Math.min(failures * 2, 15) * 1000);
    }
  }
}

$('authButton').onclick = () => run(async () => {
  await api(setup ? '/api/setup' : '/api/login', {
    username: $('username').value,
    password: $('password').value,
  });
  $('password').value = '';
  await start();
});

$('upload').onchange = (e) => {
  const files = [...e.target.files];
  const folder = current;
  e.target.value = '';
  queue = queue.then(() => run(async () => {
    for (const file of files) await send(file, folder);
    say();
    await load();
  }));
};

$('newFolder').onclick = () => run(async () => {
  const name = prompt('Emri i folderit:');
  if (!name) return;
  await api('/api/folder', { path: current, name });
  await load();
});

$('up').onclick = () => run(async () => {
  current = current.split('/').slice(0, -1).join('/');
  await load();
});

$('logout').onclick = () => run(async () => {
  await api('/api/logout', {});
  current = '';
  await start();
});

run(start);