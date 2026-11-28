// The unit stock every installation starts with: 36 units, matching the masterplan.
// Used by the automatic first-start seeding (src/store.js) and by `npm run seed-units`.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// Numbers and types follow "Luasan Kavling Sultana.xlsx" (lot 1 is the club house, not a unit). 23B / 33B / 39B are real lot names.
const PLAN = {
  Deluxe: { prefix: 'D', nums: ['3', '5', '6', '7', '8', '11', '12', '15', '16', '17', '18', '19', '21', '22'] },
  Executive: { prefix: 'E', nums: [...range(26, 33).map(String), '33B', ...range(35, 39).map(String), '39B'] },
  Premiere: { prefix: 'P', nums: ['2', '9', '10', '20', '23', '23B', '25'] },
};
const pad = (n) => String(n).padStart(2, '0');
const key = (n) => (/^\d+$/.test(n) ? pad(n) : n); // '3' -> '03', '23B' stays
// [{ no_unit: 'D-01', type: 'Deluxe' }, …] in type, then number order
const UNITS = Object.entries(PLAN).flatMap(([type, { prefix, nums }]) => [...nums].sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b)).map((n) => ({ no_unit: `${prefix}-${key(n)}`, type })));
const unmapped = () => { const used = new Set(Object.values(PLAN).flatMap((p) => p.nums.map((x) => parseInt(x, 10)))); return range(1, 41).filter((n) => !used.has(n)); };

// Land area (m²) per lot, from the same spreadsheet. Club house (lot 1, 121,16 m²) is left out.
const LUAS = { 2: '69,03', 3: '69,05', 5: '71,5', 6: '71,5', 7: '71,5', 8: '71,5', 9: '91,56', 10: '87,31', 20: '87,31', 21: '76,68', 22: '75,05', 23: '91,56', '23B': '77', 25: '86,09' };
for (const n of [11, 12, 15, 16, 17, 18, 19, ...range(26, 33), '33B', ...range(35, 39), '39B']) LUAS[n] = '68,25';
const lotOf = (noUnit) => require('./masterplan').lotNumber(noUnit);

module.exports = { UNITS, unmapped, LUAS, lotOf };
