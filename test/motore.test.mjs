import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../motore.js';

function statoProva() {
  let s = M.statoVuoto();
  s = M.metti(s, 'committenti', { id: 'alfa', nome: 'Studio Alfa', colore: 'blu', tariffa: 25, tariffaFormazione: null, iva: 0, bollo: 2, contiDal: '2026-09', ordine: 0 }, 1);
  s = M.metti(s, 'committenti', { id: 'beta', nome: 'Studio Beta', colore: 'arancio', tariffa: 20, tariffaFormazione: 30, iva: 22, bollo: 0, contiDal: null, ordine: 1 }, 1);
  s = M.metti(s, 'progetti', { ...M.nuovoProgetto('alfa', 'Rossi Srl'), id: 'a81' }, 1);
  s = M.metti(s, 'progetti', { ...M.nuovoProgetto('beta', 'Bianchi Spa'), id: 'avg', monteOre: 10, monteDal: '2026-11-01' }, 1);
  s = M.metti(s, 'progetti', { ...M.nuovoProgetto('alfa', 'Verdi Snc', { lavori: [{ id: 'l1', nome: 'Configurazione', importo: 4600, finito: false,
    tranche: [{ id: 't1', importo: 2000, data: '2026-01-01', pagata: true }, { id: 't2', importo: 2600, data: '2026-02-01', pagata: false }] }] }), id: 'tir' }, 1);
  const voce = (id, data, progetto, ore, extra = {}) => { s = M.metti(s, 'voci', { id, data, progetto, ore, formazione: false, importo: null, descr: 'Fix', note: '', ...extra }, 1); };
  voce('v1', '2026-10-05', 'a81', 2);
  voce('v2', '2026-11-03', 'a81', 4, { descr: 'Analisi e fix' });
  voce('v3', '2026-11-04', 'avg', 0.5, { descr: 'Ticket 12' });
  voce('v4', '2026-11-06', 'avg', 2, { formazione: true, descr: 'Corso base' });
  voce('v5', '2026-11-07', 'tir', 6, { descr: 'Configurazione', lavoro: 'l1' });
  voce('v6', '2026-11-10', 'avg', 0, { importo: 500, descr: 'Bonus' });
  return s;
}

test('le ore si leggono con virgola, punto, minuti e orario', () => {
  const casi = { '0,5': 0.5, '0.5': 0.5, ',5': 0.5, '.5': 0.5, '1': 1, '1,25': 1.25, '2h': 2, '1:30': 1.5, '1h30': 1.5,
    '90m': 1.5, '90 min': 1.5, ' 4 ': 4, '1,5 ore': 1.5, '0:15': 0.25, '45\'': 0.75 };
  for (const [testo, atteso] of Object.entries(casi)) assert.equal(M.leggiOre(testo), atteso, testo);
  for (const no of ['', 'abc', '0', '-1', '25', '1:75', '1,2,3']) assert.equal(M.leggiOre(no), null, no);
});

test('ore ed euro si scrivono all\'italiana', () => {
  assert.equal(M.scriviOre(0.5), '0,5');
  assert.equal(M.scriviOre(12), '12');
  assert.equal(M.scriviOre(1240.25), '1.240,25');
  assert.equal(M.scriviEuro(1250), '1.250 €');
  assert.equal(M.scriviEuro(122.5), '122,50 €');
  assert.equal(M.leggiEuro('1.250,50'), 1250.5);
  assert.equal(M.leggiEuro('€ 80'), 80);
  assert.equal(M.leggiEuro('1250.5'), 1250.5);
  assert.equal(M.leggiEuro('3.500'), 3500);
});

test('il valore di una voce segue tariffa, formazione, importo a corpo e prezzo fisso', () => {
  const s = statoProva();
  assert.equal(M.valoreVoce(s, s.voci.v2), 100);          // 4 h × 25
  assert.equal(M.valoreVoce(s, s.voci.v3), 10);           // 0,5 h × 20
  assert.equal(M.valoreVoce(s, s.voci.v4), 60);           // formazione 2 h × 30
  assert.equal(M.valoreVoce(s, s.voci.v5), 0);            // prezzo fisso: le ore non generano importo
  assert.equal(M.valoreVoce(s, s.voci.v6), 500);          // a corpo
  const conTariffa = M.metti(s, 'progetti', { ...s.progetti.a81, tariffa: 40 });
  assert.equal(M.valoreVoce(conTariffa, s.voci.v2), 160);
});

test('filtri e totali', () => {
  const s = statoProva();
  assert.equal(M.voci(s, { committente: 'beta' }).length, 3);
  assert.equal(M.voci(s, { dal: '2026-11-01', al: '2026-11-30' }).length, 5);
  assert.equal(M.voci(s, { testo: 'ticket' }).length, 1);
  assert.deepEqual(M.voci(s).map(v => v.id), ['v6', 'v5', 'v4', 'v3', 'v2', 'v1']);
  const t = M.totali(s, M.voci(s, { dal: '2026-11-01', al: '2026-11-30' }));
  assert.equal(t.ore, 12.5);
  assert.equal(t.valore, 670);
  assert.equal(t.committenti.alfa.ore, 10);
  assert.equal(t.progetti.avg.valore, 570);
});

test('serie dei mesi per il grafico', () => {
  const s = statoProva();
  const serie = M.serieMesi(s, '2026-11', 3);
  assert.deepEqual(serie.map(r => r.mese), ['2026-09', '2026-10', '2026-11']);
  assert.equal(serie[1].ore.alfa, 2);
  assert.equal(serie[2].oreTot, 12.5);
  assert.equal(serie[2].valore.beta, 570);
});

test('prezzo fisso: incassato, residuo e resa oraria; monte ore', () => {
  const s = statoProva();
  const c = M.contiLavoro(s, s.progetti.tir, s.progetti.tir.lavori[0]);
  assert.equal(c.incassato, 2000); assert.equal(c.residuo, 2600); assert.equal(c.pagamento, 'parziale');
  assert.equal(c.resaOraria, 766.67); assert.equal(c.ore, 6);
  const m = M.contiProgetto(s, s.progetti.avg);
  assert.equal(m.monteUsato, 2.5); assert.equal(m.monteResiduo, 7.5);
});

test('fatture: IVA per uno, bollo per l\'altro', () => {
  const s = statoProva();
  assert.deepEqual(M.calcolaFattura(s.committenti.beta, 1000), { imponibile: 1000, iva: 220, bollo: 0, totale: 1220 });
  assert.deepEqual(M.calcolaFattura(s.committenti.alfa, 1000), { imponibile: 1000, iva: 0, bollo: 2, totale: 1002 });
  assert.equal(M.calcolaFattura(s.committenti.alfa, 50).bollo, 0);   // sotto 77,47 € niente bollo
});

test('economia dell\'anno: maturato, fatturato, da fatturare, da incassare', () => {
  let s = statoProva();
  s = M.metti(s, 'fatture', { id: 'f1', committente: 'alfa', numero: '12', data: '2026-11-02', imponibile: 50, iva: 0, bollo: 0, mese: '2026-10', pagata: true });
  s = M.metti(s, 'fatture', { id: 'f2', committente: 'beta', numero: '9', data: '2026-11-30', imponibile: 570, iva: 125.4, bollo: 0, mese: '2026-11', pagata: false });
  const e = M.economia(s, '2026', '2026-11-28');
  assert.equal(e.committenti.alfa.maturato, 150);
  assert.equal(e.committenti.alfa.imponibile, 50);
  assert.equal(e.committenti.alfa.daFatturare, 100);        // novembre, ottobre è fatturato
  assert.equal(e.committenti.beta.daFatturare, 0);
  assert.equal(e.committenti.beta.daIncassare, 695.4);
  assert.equal(e.totale.iva, 125.4);
  assert.equal(e.mesi[9].committenti.alfa.stato, 'pagato');
  assert.equal(e.mesi[10].committenti.alfa.stato, 'corso');
  assert.equal(e.mesi[10].committenti.beta.stato, 'fatturato');
});

test('unione tra dispositivi: vince il più recente, le cancellazioni viaggiano', () => {
  const a = statoProva();
  let b = M.metti(a, 'voci', { ...a.voci.v1, ore: 3 }, 50);
  b = M.togli(b, 'voci', 'v2', 60);
  const c = M.metti(a, 'voci', { ...a.voci.v1, ore: 8 }, 40);
  const u = M.unisci(c, b);
  assert.equal(u.voci.v1.ore, 3);
  assert.ok(u.voci.v2.vuoto);
  assert.equal(M.voci(u).length, 5);
  assert.equal(M.canonico(M.unisci(b, c)), M.canonico(u));
  assert.deepEqual(JSON.parse(M.serializza(u)), JSON.parse(JSON.stringify(u)));
});

test('esportazione in testo con totale', () => {
  const s = statoProva();
  const t = M.tabellaAttivita(s, M.voci(s, { committente: 'beta' }), { conMinuti: true });
  assert.deepEqual(t.intestazioni, ['Data', 'Cliente', 'Attività', 'Ore', 'Minuti', 'Importo €', 'Note']);
  const testo = M.tabellaInTesto(t).split('\n');
  assert.equal(testo[1], '04/11/2026\tBianchi Spa\tTicket 12\t0,5\t30\t10\t');
  assert.equal(testo.at(-1), 'Totale\t\t\t2,5\t150\t570\t');
  assert.match(M.riepilogoInTesto(s, M.voci(s, { committente: 'alfa' }), 'Ore Studio Alfa'), /Totale: 12 h · 150 €/);
});

test('attività senza ore: restano da completare finché non arrivano ore o importo', () => {
  let s = statoProva();
  assert.deepEqual(M.senzaOre(s), []);                     // v6 è a corpo: non manca niente
  s = M.metti(s, 'voci', { id: 'v7', data: '2026-11-12', progetto: 'avg', ore: 0, importo: null, descr: 'Call da quantificare', ticket: '1400', note: '' }, 2);
  s = M.metti(s, 'voci', { id: 'v8', data: '2026-11-11', progetto: 'a81', ore: 0, importo: null, descr: 'Analisi', note: '' }, 2);
  assert.deepEqual(M.senzaOre(s).map(v => v.id), ['v8', 'v7']);
  assert.deepEqual(M.voci(s, { senzaOre: true }).map(v => v.id), ['v7', 'v8']);
  assert.equal(M.valoreVoce(s, s.voci.v7), 0);
  s = M.metti(s, 'voci', { ...s.voci.v7, ore: 1.5 }, 3);
  assert.deepEqual(M.senzaOre(s).map(v => v.id), ['v8']);
});

test('ticket: si cerca e si esporta in una colonna sua', () => {
  let s = statoProva();
  s = M.metti(s, 'voci', { ...s.voci.v3, ticket: '1361' }, 5);
  assert.deepEqual(M.voci(s, { testo: '1361' }).map(v => v.id), ['v3']);
  const t = M.tabellaAttivita(s, M.voci(s, { progetto: 'avg' }), { conTicket: true, conImporti: false });
  assert.deepEqual(t.intestazioni, ['Data', 'Cliente', 'Attività', 'Ticket', 'Ore', 'Note']);
  assert.equal(M.tabellaInTesto(t).split('\n')[1], '04/11/2026\tBianchi Spa\tTicket 12\t1361\t0,5\t');
  assert.match(M.riepilogoInTesto(s, M.voci(s, { progetto: 'avg' }), 'Ore'), /\(ticket 1361\)/);
});

test('lo stesso cliente ha ore di assistenza e un lavoro a prezzo fisso', () => {
  let s = statoProva();
  s = M.metti(s, 'voci', { id: 'v9', data: '2026-11-15', progetto: 'tir', ore: 2, descr: 'Assistenza dopo il rilascio', importo: null, note: '' }, 2);
  assert.equal(M.valoreVoce(s, s.voci.v5), 0);             // sul lavoro a prezzo fisso
  assert.equal(M.valoreVoce(s, s.voci.v9), 50);            // a ore, 2 h × 25
  const k = M.contiProgetto(s, s.progetti.tir);
  assert.equal(k.ore, 8); assert.equal(k.oreAOre, 2); assert.equal(k.valore, 50);
  assert.equal(M.contiLavoro(s, s.progetti.tir, s.progetti.tir.lavori[0]).ore, 6);
  assert.equal(M.ultimoLavoro(s, s.progetti.tir), null);   // l'ultima voce era a ore
  assert.equal(M.prezziFissi(s).length, 1);
  assert.equal(M.prezziFissi(s)[0].lavoro.nome, 'Configurazione');
  const t = M.tabellaAttivita(s, M.voci(s, { progetto: 'tir' }));
  assert.equal(t.righe[0][2], 'Configurazione · Configurazione');
  // tolto il lavoro, le sue ore tornano a ore invece di sparire
  const senza = M.metti(s, 'progetti', { ...s.progetti.tir, lavori: [] }, 3);
  assert.equal(M.valoreVoce(senza, s.voci.v5), 150);
});

test('un progetto vecchio stile, tutto a prezzo fisso, vale come un lavoro solo', () => {
  let s = statoProva();
  s = M.metti(s, 'progetti', { id: 'vec', committente: 'alfa', nome: 'Neri', dettaglio: 'Portale', tipo: 'fisso', importo: 1000, finito: true,
    tranche: [{ id: 't1', importo: 1000, data: null, pagata: true }], attivo: false }, 1);
  s = M.metti(s, 'voci', { id: 'v10', data: '2026-10-01', progetto: 'vec', ore: 4, importo: null, descr: 'Sviluppo', note: '' }, 1);
  assert.equal(M.valoreVoce(s, s.voci.v10), 0);
  const x = M.prezziFissi(s).find(r => r.progetto.id === 'vec');
  assert.equal(x.lavoro.nome, 'Portale'); assert.equal(x.pagamento, 'saldato'); assert.equal(x.ore, 4);
});
