// Renders the app icons and favicons into public/. Run: `npm run icons`.
// The mark: a candle flame over a ridge, in the colours of the dawn photo at the top of the page.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

const TOP = '#4d6f8f', MID = '#9b8aa8', LOW = '#eea58f', GLOW = '#ffd9b0', FLAME = '#fff0d8', RIDGE = '#33465f';
const out = new URL('../public/icons/', import.meta.url);
await mkdir(out, { recursive: true });

// pad > 0 is the maskable icon: square, with the art inside the safe zone. Otherwise rounded corners.
const mark = (s, pad = 0, round = !pad) => {
  const inner = s - pad * 2, cx = s / 2, u = inner / 512, top = pad;
  const y = (v) => top + v * u, x = (v) => pad + v * u;
  const flame = `M${cx} ${y(150)}c${42 * u} ${52 * u} ${52 * u} ${92 * u} ${38 * u} ${124 * u}c${-9 * u} ${20 * u} ${-24 * u} ${30 * u} ${-38 * u} ${30 * u}s${-29 * u} ${-10 * u} ${-38 * u} ${-30 * u}c${-14 * u} ${-32 * u} ${-4 * u} ${-72 * u} ${38 * u} ${-124 * u}z`;
  const ridge = `M0 ${y(360)}C${x(92)} ${y(319)} ${x(154)} ${y(324)} ${x(230)} ${y(352)}S${x(384)} ${y(314)} ${s} ${y(345)}V${s}H0z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TOP}"/><stop offset="0.4" stop-color="${MID}"/><stop offset="0.66" stop-color="${LOW}"/></linearGradient>
    <radialGradient id="glow" cx="${cx}" cy="${y(300)}" r="${200 * u}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${GLOW}" stop-opacity="0.75"/><stop offset="1" stop-color="${GLOW}" stop-opacity="0"/></radialGradient>
    ${round ? `<clipPath id="c"><rect width="${s}" height="${s}" rx="${s * 0.22}"/></clipPath>` : ''}
  </defs>
  <g${round ? ' clip-path="url(#c)"' : ''}>
    <rect width="${s}" height="${s}" fill="url(#sky)"/>
    <rect width="${s}" height="${s}" fill="url(#glow)"/>
    <path d="${flame}" fill="${FLAME}"/>
    <rect x="${cx - 20 * u}" y="${y(304)}" width="${40 * u}" height="${80 * u}" rx="${6 * u}" fill="${FLAME}" opacity="0.9"/>
    <path d="${ridge}" fill="${RIDGE}"/>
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
