// Maakt de app-iconen (favicon, homescreen, Apple) uit het Rondje-beeldmerk.
// Draai opnieuw na een wijziging aan het logo: `node scripts/maak-app-iconen.mjs`.
// Het beeldmerk zelf staat ook in src/components/nav/Logo.tsx en src/lib/share-card.tsx.
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

// Gelijk houden aan BRAND in src/lib/brand.ts.
const VAN = "#ffe24d"; // brand-300
const NAAR = "#f2c200"; // brand-500

/**
 * @param {number} radius hoekafronding in procenten van de breedte (0 = vierkant, vult alles)
 * @param {number} merk grootte van het rondje-met-route in procenten van de breedte
 */
function svg({ radius, merk }) {
  const s = 512;
  const m = (s * merk) / 100;
  const o = (s - m) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${VAN}"/><stop offset="1" stop-color="${NAAR}"/>
  </linearGradient></defs>
  <rect width="${s}" height="${s}" rx="${(s * radius) / 100}" fill="url(#g)"/>
  <svg x="${o}" y="${o}" width="${m}" height="${m}" viewBox="0 0 24 24" fill="none" stroke="#18181b" stroke-width="2.5" stroke-linecap="round">
    <circle cx="12" cy="12" r="8" stroke-opacity="0.45"/>
    <path d="M6.5 15.5c2-1 2.5-5 5.5-5s3 3 5.5 2"/>
  </svg>
</svg>`;
}

const png = (bron, size) => sharp(Buffer.from(bron)).resize(size, size).png().toBuffer();

/** .ico met PNG's erin (mag sinds Windows Vista; alle browsers snappen het). */
function ico(pngs) {
  const kop = Buffer.alloc(6 + 16 * pngs.length);
  kop.writeUInt16LE(0, 0);
  kop.writeUInt16LE(1, 2);
  kop.writeUInt16LE(pngs.length, 4);
  let offset = kop.length;
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    kop.writeUInt8(size >= 256 ? 0 : size, e);
    kop.writeUInt8(size >= 256 ? 0 : size, e + 1);
    kop.writeUInt16LE(1, e + 4);
    kop.writeUInt16LE(32, e + 6);
    kop.writeUInt32LE(data.length, e + 8);
    kop.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([kop, ...pngs.map((p) => p.data)]);
}

// Gewoon icoon: afgeronde tegel zoals in de app. Maskable/Apple: vult het hele vlak,
// het merk blijft binnen de veilige zone (Android en iOS knippen zelf de vorm uit).
const tegel = svg({ radius: 22, merk: 62 });
const vol = svg({ radius: 0, merk: 58 });

await mkdir("public/icons", { recursive: true });
await writeFile("src/app/icon.svg", tegel);
await writeFile("public/icons/icon-192.png", await png(tegel, 192));
await writeFile("public/icons/icon-512.png", await png(tegel, 512));
await writeFile("public/icons/maskable-192.png", await png(vol, 192));
await writeFile("public/icons/maskable-512.png", await png(vol, 512));
await writeFile("src/app/apple-icon.png", await png(vol, 180));
await writeFile(
  "src/app/favicon.ico",
  ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(tegel, size) })))),
);
console.log("Iconen gemaakt.");
