// One-tap open, duplicate protection, folder picker and search
const viewer = document.createElement('dialog');
const stage = document.createElement('div');
const close = button('✕ Close', async () => viewer.close());
viewer.append(close, stage);
viewer.style.maxWidth = '95vw';
viewer.onclose = () => stage.replaceChildren();
document.body.append(viewer);

function openMedia(path, tag) {
  const media = document.createElement(tag);
  media.style.cssText = 'display:block;max-width:100%;max-height:75vh;margin:10px auto 0';
  if (tag === 'video') {
    media.controls = true;
    media.playsInline = true;
  }
  media.src = `/api/view?path=${encodeURIComponent(path)}`;
  stage.replaceChildren(media);
  viewer.showModal();
}

function openFile(path) {
  if (/\.(jpe?g|png|gif|webp|heic|heif)$/i.test(path)) openMedia(path, 'img');
  else if (/\.(mp4|m4v|mov|webm)$/i.test(path)) openMedia(path, 'video');
  else if (/\.pdf$/i.test(path)) window.open(`/api/pdf?path=${encodeURIComponent(path)}`, '_blank');
  else download(path);
}

const baseRow = row;
row = (item) => {
  const line = baseRow(item);
  if (!item.folder) line.querySelector('.name').onclick = () => openFile(join(current, item.name));
  return line;
};

const baseUpload = upload;
upload = async (files) => {
  let fresh = files;
  try {
    const data = await api(listUrl(current));
    fresh = files.filter((f) => !data.items.some(
      (i) => !i.folder && i.name === f.name && i.size === f.size));
  } catch { /* upload everything */ }
  const skipped = files.length - fresh.length;
  if (skipped && !fresh.length) return say(`Already uploaded: ${skipped} file(s) skipped.`);
  return baseUpload(fresh);
};

// Folder picker for Move and Copy
const picker = document.createElement('dialog');
picker.style.width = 'min(420px, 92vw)';
document.body.append(picker);

function pickFolder(action, excluded) {
  return new Promise((resolve) => {
    let folder = '';
    picker.returnValue = '';
    picker.onclose = () => resolve(picker.returnValue === 'ok' ? folder : null);

    const draw = async () => {
      const data = await api(listUrl(folder));
      const title = document.createElement('h3');
      title.textContent = `${action} to: ${folder ? folder.split('/').map(pretty).join(' / ') : 'My files'}`;
      const list = document.createElement('div');
      list.style.cssText = 'display:grid;gap:6px;max-height:50vh;overflow:auto;margin-bottom:12px';
      const entry = (text, path) => {
        const b = button(text, async () => { folder = path; await draw(); });
        b.style.textAlign = 'left';
        list.append(b);
      };
      if (folder) entry('⬅ Back', folder.split('/').slice(0, -1).join('/'));
      for (const item of data.items) {
        const path = join(folder, item.name);
        if (item.folder && !excluded.has(path)) entry(`📁 ${pretty(item.name)}`, path);
      }
      const footer = document.createElement('div');
      footer.className = 'tools';
      const ok = button(`${action} here`, async () => picker.close('ok'));
      ok.className = 'primary';
      footer.append(ok, button('Cancel', async () => picker.close()));
      picker.replaceChildren(title, list, footer);
    };

    run(async () => {
      await draw();
      picker.showModal();
    });
  });
}

async function moveTo(copy) {
  const paths = [...selected];
  const to = await pickFolder(copy ? 'Copy' : 'Move', new Set(paths));
  if (to === null || (!copy && to === current)) return;
  await each(paths, (from) => api('/api/transfer', { from, to, copy }));
}

const baseSelection = drawSelection;
drawSelection = () => {
  $('selectAll').hidden = false;
  baseSelection();
  for (const b of $('selection').children) {
    if (b.textContent === 'Move') b.onclick = () => run(() => moveTo(false));
    if (b.textContent === 'Copy') b.onclick = () => run(() => moveTo(true));
  }
};

// Search
const searchBox = document.createElement('input');
searchBox.type = 'search';
searchBox.placeholder = '🔍 Search files';
document.querySelector('.toolbar .tools').prepend(searchBox);
let timer;

function resultRow(item) {
  const line = document.createElement('div');
  line.className = 'row';
  line.style.gridTemplateColumns = '20px minmax(0, 1fr)';
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = item.path;
  name.onclick = () => {
    if (!item.folder) return openFile(item.path);
    searchBox.value = '';
    go(item.path);
  };
  line.append(icon(item.path, item.folder), name);
  return line;
}

searchBox.oninput = () => {
  clearTimeout(timer);
  timer = setTimeout(() => run(async () => {
    const query = searchBox.value.trim();
    if (!query) return load();
    const { results } = await api(`/api/search?q=${encodeURIComponent(query)}`);
    if (searchBox.value.trim() !== query) return;
    selected.clear();
    $('selectAll').hidden = true;
    $('selection').replaceChildren();
    $('count').textContent = `${results.length} results`;
    $('files').replaceChildren(...results.map(resultRow));
  }), 300);
};

window.addEventListener('hashchange', () => { searchBox.value = ''; });

if (!$('manager').hidden) run(load);