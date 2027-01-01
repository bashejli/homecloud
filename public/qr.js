async function load() {
  const res = await fetch('/api/qr');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  document.getElementById('codes').replaceChildren(...data.items.map((item) => {
    const box = document.createElement('div');
    const title = document.createElement('h2');
    title.textContent = item.label;
    const code = document.createElement('div');
    code.style.width = '240px';
    code.innerHTML = item.svg;
    const address = document.createElement('p');
    address.textContent = item.url;
    box.append(title, code, address);
    return box;
  }));
}

load().catch((e) => { document.getElementById('message').textContent = e.message; });