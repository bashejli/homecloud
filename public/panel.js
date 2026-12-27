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
  let expiry = 'no expiry';
  if (share.expires) {
    expiry = share.expires < Date.now()
      ? 'expired'
      : `until ${new Date(share.expires).toLocaleDateString('en-GB')}`;
  }
  name.textContent = `${share.locked ? '🔒' : '🔗'} ${share.name} (${expiry})`;

  const actions = document.createElement('div');
  actions.className = 'actions';
  const copy = document.createElement('button');
  copy.textContent = 'Link';
  copy.onclick = () => prompt('Copy the link:', `${location.origin}/s/${share.id}`);
  const revoke = document.createElement('button');
  revoke.textContent = 'Revoke';
  revoke.onclick = () => run(async () => {
    if (!confirm('Revoke this link?')) return;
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
  if (!shares.length) $('list').textContent = 'You have no links.';
  $('server').hidden = !server;
  if (!server) return;
  $('status').textContent = [
    '🟢 Server is running',
    `HomeCloud uses: ${gb(server.used)}`,
    `Disk: ${gb(server.free)} free of ${gb(server.total)}`,
    `Users: ${server.users}`,
    `Active (last 5 minutes): ${server.active.join(', ')}`,
    `Uptime: ${Math.floor(server.uptime / 3600)} h ${Math.floor((server.uptime % 3600) / 60)} min`,
  ].join('\n');
}

run(load);