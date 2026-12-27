import fs from 'node:fs';
import sharp from 'sharp';

const svg = fs.readFileSync('public/logo.svg');
const png = (size) => sharp(svg).resize(size, size).png().toBuffer();

async function entry(size) {
  if (size === 256) return png(size);
  const pixels = await sharp(svg).resize(size, size).ensureAlpha().raw().toBuffer();
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  const bitmap = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      const to = ((size - 1 - y) * size + x) * 4;
      bitmap[to] = pixels[from + 2];
      bitmap[to + 1] = pixels[from + 1];
      bitmap[to + 2] = pixels[from];
      bitmap[to + 3] = pixels[from + 3];
    }
  }
  const mask = Buffer.alloc(Math.ceil(size / 32) * 4 * size);
  return Buffer.concat([header, bitmap, mask]);
}

async function icon(sizes) {
  const images = await Promise.all(sizes.map(entry));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  images.forEach((image, i) => {
    const at = 6 + 16 * i;
    head[at] = sizes[i] % 256;
    head[at + 1] = sizes[i] % 256;
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(image.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += image.length;
  });
  return Buffer.concat([head, ...images]);
}

function patch(file, find, replace, marker) {
  const text = fs.readFileSync(file, 'utf8');
  if (text.includes(marker)) return;
  const next = text.replace(find, () => replace);
  if (next === text) console.log(`Not found in ${file}`);
  fs.writeFileSync(file, next);
}

const ico = await icon([16, 24, 32, 48, 64, 256]);
fs.writeFileSync('installer/logo.ico', ico);
fs.writeFileSync('public/favicon.ico', ico);
fs.writeFileSync('website/favicon.ico', ico);
fs.writeFileSync('public/apple-touch-icon.png', await png(180));
fs.copyFileSync('public/logo.svg', 'website/logo.svg');

const heading = /<h1>\u2601\uFE0F? HomeCloud<\/h1>/;
const image = (src) =>
  `<h1><img src="${src}" alt="" width="36" height="36" style="vertical-align:middle"> HomeCloud</h1>`;

patch('public/index.html', heading, image('/logo.svg'), 'logo.svg');
patch('src/shares.js', heading, image('/logo.svg'), 'logo.svg');
patch('website/index.html', heading, image('logo.svg'), 'logo.svg');
patch('README.md', /# \u2601\uFE0F? HomeCloud/,
  '<img src="public/logo.svg" width="96" alt="HomeCloud logo">\n\n# HomeCloud', 'logo.svg');
patch('installer/tray.cs', 'Icon = SystemIcons.Application,',
  'Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath),', 'ExtractAssociatedIcon');
patch('installer/build.ps1', '/target:winexe ',
  '/target:winexe /win32icon:installer\\logo.ico ', 'win32icon');
patch('installer/homecloud.iss', 'SolidCompression=yes',
  'SolidCompression=yes\nSetupIconFile=logo.ico\nUninstallDisplayIcon={app}\\HomeCloud.exe', 'SetupIconFile');
console.log('Logo added.');