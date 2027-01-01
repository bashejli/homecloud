const $ = (id) => document.getElementById(id);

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

function button(text, action) {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = () => run(action);
  return b;
}

async function load() {
  const { items } = await api('/api/trash');
  $('list').replaceChildren(...items.map((item) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = `${item.name} (${new Date(item.deleted).toLocaleDateString('en-GB')})`;
    const actions = document.createElement('div');
    actions.className = 'actions';
    actions.append(
      button('Restore', async () => {
        await api('/api/trash/restore', { id: item.id });
        await load();
      }),
      button('Delete forever', async () => {
        if (!confirm(`Delete "${item.name}" forever?`)) return;
        await api('/api/trash/delete', { id: item.id });
        await load();
      }),
    );
    li.append(name, actions);
    return li;
  }));
  if (!items.length) $('list').textContent = 'The bin is empty.';
}

$('empty').onclick = () => run(async () => {
  if (!confirm('Delete everything in the bin forever?')) return;
  await api('/api/trash/delete', { all: true });
  await load();
});

run(load);