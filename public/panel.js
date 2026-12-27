const $ = (id) => document.getElementById(id);
const gb = (bytes) => `${(bytes / 1024 ** 3).toFixed(2)} GB`;

async function api(url, body) {
  const res = await fetch(url, body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 401) return location.assign('/');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

async function run(action) {
  try { $('message').textContent = ''; await action(); }
  catch (e) { $('message').textContent = e.message; }
}

function row(share) {
  const li = document.createElement('li');
  const name = document.createElement('span');
  name.className = 'name';
  let expiry = 'pa afat';
  if (share.expires) {
    expiry = share.expires < Date.now()
      ? 'ka skaduar'
      : `deri më ${new Date(share.expires).toLocaleDateString('sq-AL')}`;
  }
  name.textContent = `${share.locked ? '🔒' : '🔗'} ${share.name} (${expiry})`;

  const actions = document.createElement('div');
  actions.className = 'actions';
  const copy = document.createElement('button');
  copy.textContent = 'Linku';
  copy.onclick = () => prompt('Kopjo linkun:', `${location.origin}/s/${share.id}`);
  const revoke = document.createElement('button');
  revoke.textContent = 'Anulo';
  revoke.onclick = () => run(async () => {
    if (!confirm('Të anulohet linku?')) return;
    await api('/api/shares/delete', { id: share.id });
    await load();
  });
  actions.append(copy, revoke);
  li.append(name, actions);
  return li;
}

async function load() {
  const { shares, server } = await api('/api/panel');
  $('list').replaceChildren(...shares.map(row));
  if (!shares.length) $('list').textContent = 'Nuk ke linqe.';
  $('server').hidden = !server;
  if (!server) return;
  $('status').textContent = [
    '🟢 Serveri po punon',
    `HomeCloud përdor: ${gb(server.used)}`,
    `Disku: ${gb(server.free)} të lira nga ${gb(server.total)}`,
    `Përdorues: ${server.users}`,
    `Aktivë (5 minutat e fundit): ${server.active.join(', ')}`,
    `Ndezur prej: ${Math.floor(server.uptime / 3600)} orë ${Math.floor((server.uptime % 3600) / 60)} min`,
  ].join('\n');
}

run(load);