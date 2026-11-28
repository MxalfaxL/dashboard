/* Dashboard — scrive un vero file .xlsx senza librerie: qualche XML dentro uno zip non compresso.
   fogli: [{nome, intestazioni, tipi, righe, larghezze}] — tipi: 'data' | 'testo' | 'ore' | 'intero' | 'euro'.
   Sotto ogni foglio va una riga di totale per le colonne numeriche. */

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const colonna = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const seriale = k => { const [a, m, g] = k.split('-').map(Number); return Math.round((Date.UTC(a, m - 1, g) - Date.UTC(1899, 11, 30)) / 864e5); };

/* stili: 0 normale · 1 intestazione · 2 data · 3 euro · 4 totale · 5 totale euro · 6 testo a capo */
const STILI = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF0EFEC"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top style="thin"><color rgb="FF898781"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="165" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function xmlFoglio({ intestazioni, tipi, righe, larghezze }) {
  const cella = (r, c, v, tipo, stile) => {
    const rif = colonna(c) + r;
    if (v === '' || v == null) return stile ? `<c r="${rif}" s="${stile}"/>` : '';
    if (tipo === 'data') return `<c r="${rif}" s="2"><v>${seriale(v)}</v></c>`;
    if (tipo === 'ore' || tipo === 'intero') return `<c r="${rif}"${stile ? ` s="${stile}"` : ''}><v>${v}</v></c>`;
    if (tipo === 'euro') return `<c r="${rif}" s="${stile || 3}"><v>${v}</v></c>`;
    return `<c r="${rif}" s="${stile || (String(v).length > 60 ? 6 : 0)}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  const out = [`<row r="1">${intestazioni.map((t, c) => cella(1, c, t, 'testo', 1)).join('')}</row>`];
  righe.forEach((riga, i) => out.push(`<row r="${i + 2}">${riga.map((v, c) => cella(i + 2, c, v, tipi[c])).join('')}</row>`));
  if (righe.length) {
    const r = righe.length + 2;
    out.push(`<row r="${r}">` + tipi.map((tipo, c) => {
      const rif = colonna(c) + r;
      if (c === 0) return `<c r="${rif}" s="4" t="inlineStr"><is><t>Totale</t></is></c>`;
      if (!['ore', 'intero', 'euro'].includes(tipo)) return `<c r="${rif}" s="4"/>`;
      const somma = Math.round(righe.reduce((s, x) => s + (Number(x[c]) || 0), 0) * 100) / 100;
      return `<c r="${rif}" s="${tipo === 'euro' ? 5 : 4}"><f>SUM(${colonna(c)}2:${colonna(c)}${r - 1})</f><v>${somma}</v></c>`;
    }).join('') + '</row>');
  }
  const larg = larghezze || tipi.map((t, c) => t === 'testo'
    ? Math.min(70, Math.max(12, ...righe.map(x => String(x[c] ?? '').length + 2), intestazioni[c].length + 2)) : 12);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${out.join('')}</sheetData></worksheet>`;
}

/* ---------- zip senza compressione ---------- */
const TABELLA_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABELLA_CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

function zip(file) {
  const cod = new TextEncoder(), parti = [], indice = [];
  let pos = 0;
  const testa = (firma, campi) => { const b = new DataView(new ArrayBuffer(4 + campi.reduce((s, c) => s + c[0], 0))); b.setUint32(0, firma, true); let o = 4; for (const [n, v] of campi) { n === 2 ? b.setUint16(o, v, true) : b.setUint32(o, v, true); o += n; } return new Uint8Array(b.buffer); };
  for (const [nome, testo] of file) {
    const n = cod.encode(nome), dati = cod.encode(testo), crc = crc32(dati);
    const comuni = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc], [4, dati.length], [4, dati.length], [2, n.length], [2, 0]];
    parti.push(testa(0x04034b50, comuni), n, dati);
    indice.push(testa(0x02014b50, [[2, 20], ...comuni, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]), n);
    pos += 30 + n.length + dati.length;
  }
  const lungIndice = indice.reduce((s, x) => s + x.length, 0);
  const coda = testa(0x06054b50, [[2, 0], [2, 0], [2, file.length], [2, file.length], [4, lungIndice], [4, pos], [2, 0]]);
  return new Blob([...parti, ...indice, coda], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function creaXlsx(fogli) {
  const nomeFoglio = s => esc(String(s).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  const file = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${fogli.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${fogli.map((f, i) => `<sheet name="${nomeFoglio(f.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${fogli.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${fogli.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STILI],
    ...fogli.map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, xmlFoglio(f)]),
  ];
  return zip(file);
}

export function scarica(blob, nome) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
