// Renders the app icons and favicons into public/. Run: `npm run icons`.
// The mark: one sun on the horizon, split down the middle: sunrise on the left, sunset on the right.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

const DAWN = { top: '#7fa6cc', mid: '#e9b7b4', low: '#ffd59a', glow: '#fff1c4', sun: '#fffaf0', ridge: '#3d4a6b' };
const DUSK = { top: '#3b4670', mid: '#a5698d', low: '#f19a6b', glow: '#ffc79a', sun: '#fff0d8', ridge: '#2b2f4d' };
const out = new URL('../public/icons/', import.meta.url);
await mkdir(out, { recursive: true });

// pad > 0 is the maskable icon: square, with the art inside the safe zone. Otherwise rounded corners.
const mark = (s, pad = 0, round = !pad) => {
  const inner = s - pad * 2, cx = s / 2, u = inner / 512;
  const y = (v) => pad + v * u, x = (v) => pad + v * u;
  const ridge = `M0 ${y(372)}C${x(92)} ${y(331)} ${x(154)} ${y(336)} ${x(230)} ${y(364)}S${x(384)} ${y(326)} ${s} ${y(357)}V${s}H0z`;
  const half = (id, c) => `
    <linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.top}"/><stop offset="0.4" stop-color="${c.mid}"/><stop offset="0.66" stop-color="${c.low}"/></linearGradient>
    <radialGradient id="glow-${id}" cx="${cx}" cy="${y(350)}" r="${215 * u}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${c.glow}" stop-opacity="0.75"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient>`;
  const scene = (id, c) => `
    <g clip-path="url(#${id})">
      <rect width="${s}" height="${s}" fill="url(#sky-${id})"/>
      <rect width="${s}" height="${s}" fill="url(#glow-${id})"/>
      <circle cx="${cx}" cy="${y(350)}" r="${102.4 * u}" fill="${c.sun}"/>
      <path d="${ridge}" fill="${c.ridge}"/>
    </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}">
  <defs>${half('dawn', DAWN)}${half('dusk', DUSK)}
    <clipPath id="dawn"><rect width="${cx}" height="${s}"/></clipPath>
    <clipPath id="dusk"><rect x="${cx}" width="${cx}" height="${s}"/></clipPath>
    ${round ? `<clipPath id="c"><rect width="${s}" height="${s}" rx="${s * 0.22}"/></clipPath>` : ''}
  </defs>
  <g${round ? ' clip-path="url(#c)"' : ''}>${scene('dawn', DAWN)}${scene('dusk', DUSK)}
  </g>
</svg>`;
};

const toPath = (url) => url.pathname.replace(/^\/(\w:)/, '$1');
await writeFile(new URL('icon.svg', out), mark(512));
// PNGs are square; the OS rounds them
for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['apple-touch-icon.png', 180, 0], ['icon-maskable-512.png', 512, 80]]) {
  await sharp(Buffer.from(mark(size, pad, false))).png().toFile(toPath(new URL(name, out)));
}

// Favicons at the site root, plus favicon.ico for browsers that ask for it by name.
const root = new URL('../public/', import.meta.url);
await writeFile(new URL('favicon.svg', root), mark(512));
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map((z) => sharp(Buffer.from(mark(512))).resize(z, z).png().toBuffer()));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4); // ICO header: type 1 (icon), image count
let offset = head.length;
sizes.forEach((z, i) => { // one directory entry per PNG: size, colour planes, bits per pixel, byte length, offset
  const e = 6 + 16 * i;
  head.writeUInt8(z, e); head.writeUInt8(z, e + 1); head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(pngs[i].length, e + 8); head.writeUInt32LE(offset, e + 12);
  offset += pngs[i].length;
});
await writeFile(new URL('favicon.ico', root), Buffer.concat([head, ...pngs]));
