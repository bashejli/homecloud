// Month headings
const baseRender = render;
render = () => {
  baseRender();
  if (!shown.length) return;
  let month = '';
  [...$('grid').children].forEach((tile, i) => {
    const label = new Date(shown[i].modified)
      .toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    if (label === month) return;
    month = label;
    const heading = document.createElement('h2');
    heading.textContent = label;
    tile.before(heading);
  });
};
$('filter').onchange = render;

// Swipe and arrow keys
let startX = 0;
let startY = 0;
$('stage').addEventListener('touchstart', (e) => {
  startX = e.touches[0].clientX;
  startY = e.touches[0].clientY;
}, { passive: true });
$('stage').addEventListener('touchend', (e) => {
  const x = e.changedTouches[0].clientX - startX;
  const y = e.changedTouches[0].clientY - startY;
  if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 1.5) step(x < 0 ? 1 : -1);
});
document.addEventListener('keydown', (e) => {
  if (!$('viewer').open) return;
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});