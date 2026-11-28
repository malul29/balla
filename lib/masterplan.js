// Site plan (assets/masterplan.webp, 896×753 px) and where each numbered lot sits on it.
// Used by the Stok Unit map in the browser and by the "Denah Lokasi Unit" printed on SKU/SPU.
const path = require('path');

const IMAGE = path.join(__dirname, '..', 'assets', 'masterplan.webp');
const SIZE = { w: 896, h: 753 };
// Part of the image worth showing (drops empty margins), and the printed title + land-size legend we hide.
const VIEW = { x: 44, y: 160, w: 812, h: 548 };
const LEGEND = { x: 0, y: 0, w: 240, h: 262 };

// Lot rectangles in image pixels, measured from the lot lines on the plan.
const LOTS = (() => {
  // Lot ids are strings so "23B" and "23" stay apart.
  const top = ['39B', '39', '38', '37', '36', '35', '33B', '33', '32', '31', '30', '29', '28', '27', '26'];
  const xs = [376, 406, 436, 466, 495, 525, 555, 585, 615, 644, 674, 704, 734, 763, 793, 823];
  const mid = [458, 496, 526, 555, 585, 615, 644, 674, 704, 739]; // 10..20 row
  const low = [520, 555, 585, 615, 644, 674, 704, 739]; // 2..9 row (lot 1 is the club house, not on the plan)
  const L = top.map((n, i) => ({ n, x: xs[i], y: 307, w: xs[i + 1] - xs[i], h: 48 }));
  ['20', '19', '18', '17', '16', '15', '12', '11', '10'].forEach((n, i) => L.push({ n, x: mid[i], y: 388, w: mid[i + 1] - mid[i], h: 47 }));
  ['2', '3', '5', '6', '7', '8', '9'].forEach((n, i) => L.push({ n, x: low[i], y: 435, w: low[i + 1] - low[i], h: 49 }));
  [['22', 388, 28], ['21', 416, 29]].forEach(([n, y, h]) => L.push({ n, x: 370, y, w: 51, h }));
  [['25', 388, 36], ['23B', 424, 32], ['23', 456, 32]].forEach(([n, y, h]) => L.push({ n, x: 774, y, w: 49, h }));
  return L;
})();

// "D-02" / "E-26" / "26" / "P-23b" -> lot "2" / "26" / "26" / "23B"
const lotNumber = (noUnit) => { const m = /(\d+B?)\s*$/i.exec(String(noUnit || '')); return m ? m[1].toUpperCase().replace(/^0+(?=\d)/, '') : null; };
const lotFor = (noUnit) => LOTS.find((l) => l.n === lotNumber(noUnit)) || null;

const RED = '#d0302f';
const xmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// JPEG of the plan (white background) with the chosen unit marked (no mark when the unit is not on the plan).
// Rendered at 2× so it stays sharp on paper.
async function mapImage(noUnit) {
  const sharp = require('sharp');
  const lot = lotFor(noUnit);
  let mark = '';
  if (lot) {
    const cx = lot.x + lot.w / 2, label = `UNIT ${String(noUnit).trim().toUpperCase()}`;
    const tw = label.length * 8.6 + 22, ty = lot.y < 200 ? lot.y + lot.h + 8 : lot.y - 30; // callout below top-row lots, above the rest
    mark =
      `<rect x="${lot.x}" y="${lot.y}" width="${lot.w}" height="${lot.h}" fill="${RED}" fill-opacity=".35" stroke="${RED}" stroke-width="4"/>` +
      `<rect x="${cx - tw / 2}" y="${ty}" width="${tw}" height="22" rx="11" fill="${RED}"/>` +
      `<text x="${cx}" y="${ty + 15.5}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="700" fill="#fff">${xmlEsc(label)}</text>`;
  }
  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE.w}" height="${SIZE.h}">` +
    `<rect x="${LEGEND.x}" y="${LEGEND.y}" width="${LEGEND.w}" height="${LEGEND.h}" fill="#fff"/>${mark}</svg>`);
  const flat = await sharp(IMAGE).flatten({ background: '#ffffff' }).composite([{ input: overlay, top: 0, left: 0 }]).png().toBuffer();
  return sharp(flat)
    .extract({ left: VIEW.x, top: VIEW.y, width: VIEW.w, height: VIEW.h })
    .resize(VIEW.w * 2, VIEW.h * 2, { kernel: 'lanczos3' })
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
}

module.exports = { LOTS, VIEW, LEGEND, SIZE, lotFor, lotNumber, mapImage };
