import test from 'node:test';
import assert from 'node:assert/strict';
import { creaXlsx } from '../xlsx.js';

test('il file xlsx è uno zip valido con i fogli dentro', async () => {
  const blob = creaXlsx([{ nome: 'Attività', intestazioni: ['Data', 'Cliente', 'Ore', 'Importo €'], tipi: ['data', 'testo', 'ore', 'euro'],
    righe: [['2026-11-27', 'Cliente & <figli>', 0.5, 10], ['2026-11-28', 'Altro', 2, 50]] }]);
  const b = new Uint8Array(await blob.arrayBuffer());
  assert.equal(String.fromCharCode(...b.slice(0, 2)), 'PK');
  const testo = new TextDecoder().decode(b);
  assert.ok(testo.includes('xl/worksheets/sheet1.xml'));
  assert.ok(testo.includes('Cliente &amp; &lt;figli&gt;'));
  assert.ok(testo.includes('<f>SUM(C2:C3)</f><v>2.5</v>'));
  assert.ok(testo.includes('<v>46353</v>'));               // 27/11/2026 come numero seriale di Excel
  if (process.env.DASHBOARD_XLSX) (await import('node:fs')).writeFileSync(process.env.DASHBOARD_XLSX, b);
});
