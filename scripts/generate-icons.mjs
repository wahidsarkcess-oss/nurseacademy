// Draws the app icons used by the install manifest. Run with: node scripts/generate-icons.mjs
import sharp from "sharp";

// The heart-pulse mark from the app header (lucide "heart-pulse", ISC licence), white on teal.
const mark = `<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>`;
function svg(size, { padding, rounded }) {
  const inner = size * (1 - padding * 2);
  const scale = inner / 24;
  const offset = size * padding;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${rounded ? size * 0.22 : 0}" fill="#14b8a6"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${mark}</g>
</svg>`;
}
const icons = [
  ["icon-192.png", 192, { padding: 0.2, rounded: true }],
  ["icon-512.png", 512, { padding: 0.2, rounded: true }],
  ["icon-maskable-512.png", 512, { padding: 0.28, rounded: false }],
  ["apple-touch-icon.png", 180, { padding: 0.2, rounded: false }],
];
for (const [name, size, opts] of icons) {
  await sharp(Buffer.from(svg(size, opts))).png().toFile(`public/icons/${name}`);
  console.log(`public/icons/${name}`);
}
