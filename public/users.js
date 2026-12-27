const $ = (id) => document.getElementById(id);

async function api(url, body) {
  const res = await fetch(url, body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

async function run(action) {
  try { $('message').textContent = ''; await action(); }
  catch (e) { $('message').textContent = e.message; }
}

function row(user) {
  const li = document.createElement('li');
  const name = document.createElement('span');
  name.textContent = user.role === 'admin' ? `${user.username} (admin)` : user.username;
  li.append(name);
  if (user.role === 'admin') return li;

  const actions = document.createElement('div');
  actions.className = 'actions';
  for (const [key, text] of [['can_write', 'Can edit'], ['can_delete', 'Can delete']]) {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = !!user[key];
    box.onchange = () => run(async () => {
      user[key] = box.checked;
      await api('/api/users/permissions', user);
    });
    label.append(box, ` ${text}`);
    actions.append(label);
  }

  const remove = document.createElement('button');
  remove.textContent = 'Remove';
  remove.onclick = () => run(async () => {
    if (!confirm(`Remove "${user.username}"? Files stay on the disk.`)) return;
    await api('/api/users/delete', { id: user.id });
    await load();
  });
  actions.append(remove);
  li.append(actions);
  return li;
}

async function load() {
  const { users } = await api('/api/users');
  $('list').replaceChildren(...users.map(row));
}

$('create').onclick = () => run(async () => {
  await api('/api/users', { username: $('username').value, password: $('password').value });
  $('username').value = '';
  $('password').value = '';
  await load();
});

run(load);