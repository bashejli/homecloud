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

function button(text, action) {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = () => run(action);
  return b;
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

  actions.append(
    button('New password', async () => {
      const password = prompt(`New password for "${user.username}" (8+ characters):`);
      if (!password) return;
      await api('/api/users/password', { id: user.id, password });
      alert('Password changed.');
    }),
    button('Remove', async () => {
      if (!confirm(`Remove "${user.username}"? Files stay on the disk.`)) return;
      await api('/api/users/delete', { id: user.id });
      await load();
    }),
  );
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