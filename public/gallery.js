const $ = (id) => document.getElementById(id);
let items = [];
let albums = [];
let shown = [];
let index = 0;

const url = (base, item) =>
  `${base}?path=${encodeURIComponent(item.path)}&v=${Math.round(item.modified)}`;

async function api(address, body) {
  const res = await fetch(address, body && {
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

async function load() {
  ({ items, albums } = await api('/api/media'));
  const selected = $('filter').value || 'all';
  $('filter').replaceChildren(
    new Option('All', 'all'),
    new Option('⭐ Favorites', 'fav'),
    ...albums.map((a) => new Option(`📁 ${a.name}`, a.id)),
  );
  $('filter').value = selected;
  if (!$('filter').value) $('filter').value = 'all';
  render();
}

function render() {
  const filter = $('filter').value;
  $('deleteAlbum').hidden = filter === 'all' || filter === 'fav';
  shown = items.filter((i) => filter === 'all'
    || (filter === 'fav' ? i.favorite : i.albums.includes(Number(filter))));

  $('grid').replaceChildren(...shown.map((item, i) => {
    const tile = document.createElement('button');
    tile.className = 'tile';
    tile.title = item.name;
    tile.style.position = 'relative';
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = url('/api/thumb', item);
    img.alt = item.name;
    img.onerror = () => img.replaceWith(item.video ? '🎬' : '🖼');
    tile.append(img);
    if (item.video) {
      const badge = document.createElement('span');
      badge.textContent = '▶';
      badge.style.cssText = 'position:absolute;right:6px;bottom:6px;font-size:14px;' +
        'background:#0009;color:#fff;border-radius:99px;padding:2px 8px';
      tile.append(badge);
    }
    tile.onclick = () => { index = i; show(); $('viewer').showModal(); };
    return tile;
  }));
  if (!shown.length) $('grid').textContent = 'No photos or videos.';
}

function show() {
  const item = shown[index];
  const element = document.createElement(item.video ? 'video' : 'img');
  if (item.video) {
    element.controls = true;
    element.playsInline = true;
    element.preload = 'auto';
    element.poster = url('/api/thumb', item);
  } else {
    element.alt = 'Loading…';
  }
  element.src = url('/api/view', item);
  $('stage').replaceChildren(element);
  $('download').href = url('/api/download', item);
  buttons();

  // Load the next photo in advance
  const next = shown[(index + 1) % shown.length];
  if (next !== item && !next.video) new Image().src = url('/api/view', next);
}

function buttons() {
  const item = shown[index];
  $('favorite').textContent = item.favorite ? '⭐' : '☆';
  $('albumSelect').replaceChildren(
    new Option('Albums…', ''),
    ...albums.map((a) => new Option(`${item.albums.includes(a.id) ? '✓ ' : ''}${a.name}`, a.id)),
  );
}

function step(n) {
  index = (index + n + shown.length) % shown.length;
  show();
}

$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('close').onclick = () => $('viewer').close();
$('viewer').onclose = () => { $('stage').replaceChildren(); render(); };
$('filter').onchange = render;

$('favorite').onclick = () => run(async () => {
  const item = shown[index];
  await api('/api/favorite', { path: item.path, value: !item.favorite });
  item.favorite = !item.favorite;
  buttons();
});

$('albumSelect').onchange = () => run(async () => {
  const item = shown[index];
  const id = Number($('albumSelect').value);
  if (!id) return;
  const value = !item.albums.includes(id);
  await api('/api/album-item', { path: item.path, album: id, value });
  item.albums = value ? [...item.albums, id] : item.albums.filter((a) => a !== id);
  buttons();
});

$('newAlbum').onclick = () => run(async () => {
  const name = prompt('Album name:');
  if (!name) return;
  await api('/api/albums', { name });
  await load();
});

$('deleteAlbum').onclick = () => run(async () => {
  if (!confirm('Delete this album? Photos will not be deleted.')) return;
  await api('/api/albums/delete', { id: $('filter').value });
  $('filter').value = 'all';
  await load();
});

run(load);