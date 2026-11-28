// Prova contro il GitHub vero, su un file a parte (prova-sincro.json) che alla fine viene cancellato.
// Uso:  GH_TOKEN=$(gh auth token --user MxalfaxL) node test/prova-dal-vivo.mjs
import assert from 'node:assert/strict';
import * as M from '../motore.js';
import { creaSincro, allinea, ErroreGit } from '../sincro.js';

const token = process.env.GH_TOKEN;
if (!token) { console.error('Serve GH_TOKEN'); process.exit(1); }
const cfg = { utente: 'MxalfaxL', repo: 'dashboard-dati', token, percorso: 'prova-sincro.json' };
const s = creaSincro(cfg);

const info = await s.verifica();
console.log('repository:', info.nome, info.privato ? '(privato)' : '(PUBBLICO!)');
assert.ok(info.privato, 'il repository dei dati deve essere privato');

let letto = await s.leggi();
assert.equal(letto.dati, null, 'il file di prova non dovrebbe esistere');

let a = M.statoVuoto();
a = M.metti(a, 'committenti', { id: 'c1', nome: 'Prova', colore: 'blu', tariffa: 25 }, 1);
a = M.metti(a, 'progetti', { ...M.nuovoProgetto('c1', 'Progetto di prova'), id: 'p1' }, 1);
a = M.metti(a, 'voci', { id: 'v1', data: '2026-11-28', progetto: 'p1', ore: 0.5, descr: 'Prova è andata', note: '' }, 1);
await allinea(a, s, 'prova: primo salvataggio');
letto = await s.leggi();
assert.equal(letto.dati.voci.v1.ore, 0.5);
assert.equal(letto.dati.voci.v1.descr, 'Prova è andata');
console.log('scrittura e rilettura: ok, sha', letto.sha.slice(0, 7));

try { await s.scrivi(a, 'b'.repeat(40), 'prova: sha vecchio'); assert.fail('doveva rifiutare'); }
catch (e) { assert.ok(e instanceof ErroreGit && [409, 422].includes(e.stato), String(e)); console.log('sha vecchio rifiutato:', e.stato); }

let b = M.metti(M.statoVuoto(), 'voci', { id: 'v2', data: '2026-11-28', progetto: 'p1', ore: 2, descr: 'Dal telefono', note: '' }, 2);
b = M.togli(b, 'voci', 'v1', 3);
const unito = await allinea(b, s, 'prova: secondo dispositivo');
assert.ok(unito.voci.v1.vuoto && unito.voci.v2 && unito.progetti.p1);
assert.equal(M.voci(unito).length, 1);
console.log('unione di due dispositivi e cancellazione: ok');

const sbagliato = creaSincro({ ...cfg, token: 'github_pat_sbagliato' });
try { await sbagliato.leggi(); assert.fail('doveva rifiutare'); }
catch (e) { assert.equal(e.stato, 401); console.log('token sbagliato:', e.message); }

letto = await s.leggi();
await s.cancella(letto.sha, 'prova: pulizia');
console.log('file di prova cancellato');

const veri = await creaSincro({ ...cfg, percorso: 'dati.json' }).leggi();
console.log('dati veri:', M.lista(veri.dati.voci).length, 'attività,', M.lista(veri.dati.progetti).length, 'progetti; riscrittura identica:',
  M.serializza(M.normalizza(veri.dati)) === M.serializza(veri.dati));
