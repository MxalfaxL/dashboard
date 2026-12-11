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

test('economia dell\'anno: lavoro svolto, fatture, da fatturare, da incassare', () => {
  let s = statoProva();
  // la fattura 12 copre il lavoro di ottobre di Rossi (v1), la 9 quello di novembre di Bianchi
  s = M.metti(s, 'fatture', { id: 'f1', committente: 'alfa', numero: '12', data: '2026-11-02', imponibile: 50, iva: 0, bollo: 0, pagata: true });
  s = M.metti(s, 'voci', { ...s.voci.v1, fattura: 'f1' }, 9);
  s = M.metti(s, 'fatture', { id: 'f2', committente: 'beta', numero: '9', data: '2026-11-30', imponibile: 570, iva: 125.4, bollo: 0, altro: 30, pagata: false });
  for (const id of ['v3', 'v4', 'v6']) s = M.metti(s, 'voci', { ...s.voci[id], fattura: 'f2' }, 9);
  const e = M.economia(s, '2026', '2026-11-28');
  assert.equal(e.committenti.alfa.maturato, 150);
  assert.equal(e.committenti.alfa.imponibile, 50);
  assert.equal(e.committenti.alfa.daFatturare, 100);       // novembre; ottobre è su una fattura
  assert.equal(e.committenti.alfa.daFatturareFissi, 0);    // il lavoro da 4600 ha già le sue due tranche
  assert.equal(e.committenti.beta.daFatturare, 0);
  assert.equal(e.committenti.beta.daIncassare, 725.4);     // 570 + IVA 125,40 + 30 di rimborso
  assert.equal(e.committenti.beta.daIncassareNetto, 570); assert.equal(e.committenti.beta.daIncassareIva, 125.4);
  assert.equal(e.committenti.alfa.incassatoNetto, 50); assert.equal(e.committenti.alfa.incassatoIva, 0);
  assert.equal(e.totale.iva, 125.4);
  assert.equal(e.mesi[9].committenti.alfa.stato, 'fatturato');
  assert.equal(e.mesi[10].committenti.alfa.stato, 'corso');
  assert.equal(e.mesi[10].committenti.beta.stato, 'fatturato');
  assert.deepEqual(M.daFatturare(s, 'alfa').map(v => v.id), ['v2']);   // v5 è su un lavoro a prezzo fisso: non vale ore
  // prima del mese di partenza non si conta
  const dopo = M.metti(s, 'committenti', { ...s.committenti.alfa, contiDal: '2026-12' }, 9);
  assert.equal(M.economia(dopo, '2026', '2026-11-28').committenti.alfa.daFatturare, 0);
  assert.equal(M.economia(dopo, '2026', '2026-11-28').mesi[10].committenti.alfa.stato, 'chiuso');
});

test('righe di fattura pronte da copiare', () => {
  let s = statoProva();
  s = M.metti(s, 'committenti', { ...s.committenti.alfa, rigaFattura: 'Consulenza Salesforce - Cliente {cliente}' }, 9);
  s = M.metti(s, 'voci', { id: 'v11', data: '2026-11-20', progetto: 'a81', ore: 1.5, importo: null, descr: 'Call', note: '' }, 2);
  const righe = M.righeFattura(s, 'alfa', M.daFatturare(s, 'alfa'));
  assert.equal(righe.length, 1);
  assert.deepEqual({ ...righe[0], voci: righe[0].voci.length }, { descrizione: 'Consulenza Salesforce - Cliente Rossi Srl', quantita: 7.5, unita: 'HH', prezzo: 25, importo: 187.5, voci: 3, progetto: 'a81' });
  const beta = M.righeFattura(s, 'beta', M.daFatturare(s, 'beta'));
  assert.deepEqual(beta.map(r => [r.descrizione, r.quantita, r.prezzo, r.importo]), [
    ['Formazione - Cliente Bianchi Spa', 2, 30, 60], ['Consulenza - Cliente Bianchi Spa', 0.5, 20, 10], ['Bianchi Spa - Bonus', 1, 500, 500]]);
  const perMinuti = M.metti(s, 'committenti', { ...s.committenti.beta, rigaFattura: '{cliente}: usufruiti {minuti} minuti di assistenza - {ore} ore' }, 9);
  assert.equal(M.righeFattura(perMinuti, 'beta', M.daFatturare(perMinuti, 'beta'))[1].descrizione, 'Bianchi Spa: usufruiti 30 minuti di assistenza - 0,5 ore');
  // una riga per mese, col periodo scritto per esteso
  let m = M.metti(s, 'committenti', { ...s.committenti.alfa, rigaFattura: 'Cliente {cliente} - {periodo}', righePerMese: true }, 9);
  assert.deepEqual(M.righeFattura(m, 'alfa', M.daFatturare(m, 'alfa')).map(r => [r.descrizione, r.quantita]),
    [['Cliente Rossi Srl - Ottobre 2026', 2], ['Cliente Rossi Srl - Novembre 2026', 5.5]]);
  m = M.metti(m, 'committenti', { ...m.committenti.alfa, righePerMese: false }, 10);
  assert.equal(M.righeFattura(m, 'alfa', M.daFatturare(m, 'alfa'))[0].descrizione, 'Cliente Rossi Srl - Ottobre e Novembre 2026');
});

test('committenti solo per le fatture: restano nei conti, non dove si registrano le ore', () => {
  let s = statoProva();
  s = M.metti(s, 'committenti', { ...M.nuovoCommittente(s, 'Terzo'), id: 'terzo', soloFatture: true }, 2);
  assert.deepEqual(M.committenti(s).map(c => c.id), ['alfa', 'beta', 'terzo']);
  assert.deepEqual(M.committentiAttivi(s).map(c => c.id), ['alfa', 'beta']);
  s = M.metti(s, 'fatture', { id: 'f9', committente: 'terzo', numero: '15', data: '2026-04-01', imponibile: 280, iva: 61.6, bollo: 0, pagata: true });
  assert.equal(M.economia(s, '2026').committenti.terzo.totale, 341.6);
  // il netto si divide tra righe a ore e righe a corpo
  s = M.metti(s, 'fatture', { id: 'f10', committente: 'alfa', numero: '16', data: '2026-05-01', imponibile: 1250, iva: 0, bollo: 2, pagata: true,
    righe: [{ descrizione: 'Ore', quantita: 10, unita: 'HH', prezzo: 25, importo: 250 }, { descrizione: 'Configurazione', quantita: 1, unita: '', prezzo: 1000, importo: 1000 }] });
  const k = M.economia(s, '2026').committenti.alfa;
  assert.equal(k.aOre, 250); assert.equal(k.aCorpo, 1000); assert.equal(k.totale, 1252);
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

test('cliente in sospeso: le ore si registrano ma non entrano nel da fatturare', () => {
  let s = statoProva();
  assert.equal(M.economia(s, '2026', '2026-11-28').committenti.alfa.daFatturare, 150);
  s = M.metti(s, 'progetti', { ...s.progetti.a81, sospeso: true }, 9);
  const e = M.economia(s, '2026', '2026-11-28');
  assert.equal(e.committenti.alfa.daFatturare, 0);
  assert.equal(e.committenti.alfa.sospeso, 150);
  assert.equal(e.committenti.alfa.maturato, 150);          // il lavoro resta registrato
  assert.equal(e.mesi[10].committenti.alfa.stato, 'sospeso');
  assert.deepEqual(M.daFatturare(s, 'alfa'), []);
});

test('cliente con una riga di fattura per ogni attività (demo e lead)', () => {
  let s = statoProva();
  s = M.metti(s, 'progetti', { ...M.nuovoProgetto('beta', 'Demo e lead'), id: 'demo', rigaPerAttivita: true }, 2);
  s = M.metti(s, 'voci', { id: 'd1', data: '2026-11-04', progetto: 'demo', ore: 1, importo: null, contatto: 'Rossi', descr: 'Demo CRM', note: '' }, 2);
  s = M.metti(s, 'voci', { id: 'd2', data: '2026-11-06', progetto: 'demo', ore: 1, importo: null, contatto: 'Bianchi', descr: 'Demo Books', note: '' }, 2);
  s = M.metti(s, 'voci', { id: 'd3', data: '2026-11-17', progetto: 'demo', ore: 0.5, importo: null, contatto: 'Rossi', descr: 'Demo CRM', note: '' }, 2);   // stesso contatto, stessa attività: si sommano
  const righe = M.righeFattura(s, 'beta', M.daFatturare(s, 'beta').filter(v => v.progetto === 'demo'));
  assert.deepEqual(righe.map(r => [r.descrizione, r.quantita, r.unita, r.prezzo, r.importo]), [['Rossi - Demo CRM', 1.5, 'HH', 20, 30], ['Bianchi - Demo Books', 1, 'HH', 20, 20]]);
});

test('demo e lead con una riga per contatto, col modello del committente', () => {
  let s = statoProva();
  s = M.metti(s, 'progetti', { ...M.nuovoProgetto('beta', 'Demo e lead'), id: 'lead', contatti: true }, 2);
  s = M.metti(s, 'voci', { id: 'l1', data: '2026-11-04', progetto: 'lead', ore: 1, importo: null, contatto: 'Rossi', descr: 'Demo', note: '' }, 2);
  s = M.metti(s, 'voci', { id: 'l2', data: '2026-11-06', progetto: 'lead', ore: 2, importo: null, contatto: 'Bianchi', descr: 'Call', note: '' }, 2);
  s = M.metti(s, 'voci', { id: 'l3', data: '2026-11-17', progetto: 'lead', ore: 0.5, importo: null, contatto: 'rossi', descr: 'Call', note: '' }, 2);   // stesso contatto: si sommano
  const righe = M.righeFattura(s, 'beta', M.daFatturare(s, 'beta').filter(v => v.progetto === 'lead'));
  assert.deepEqual(righe.map(r => [r.quantita, r.importo, r.voci.length]), [[2, 40, 1], [1.5, 30, 2]]);
  assert.ok(righe[0].descrizione.includes('Bianchi') && righe[1].descrizione.includes('Rossi') && !righe[0].descrizione.includes('Demo e lead'));
  assert.equal(M.aContatti(s.progetti.lead), true); assert.equal(M.aContatti(s.progetti.demo), false);
});

test('il quadro di un cliente: ore e lavori a prezzo fisso separati, fatturato e incassato', () => {
  let s = statoProva();
  let q = M.quadroCliente(s, s.progetti.a81);
  assert.deepEqual([q.ore, q.valoreOre, q.valore, q.daFatturareOre, q.oreDaFatturare, q.attivitaDaFatturare, q.daFatturareLavori, q.daFatturare, q.fatturato], [6, 150, 150, 150, 6, 2, 0, 150, 0]);
  s = M.metti(s, 'fatture', { id: 'f1', committente: 'alfa', numero: '1', data: '2026-11-01', imponibile: 50, pagata: true }, 2);
  s = M.metti(s, 'voci', { ...s.voci.v1, fattura: 'f1' }, 2);
  q = M.quadroCliente(s, s.progetti.a81);
  assert.deepEqual([q.daFatturareOre, q.oreDaFatturare, q.fatturatoOre, q.oreFatturate, q.incassato, q.daIncassare], [100, 4, 50, 2, 50, 0]);
  q = M.quadroCliente(s, s.progetti.tir);            // lavoro da 4.600: due tranche fatturate, una pagata
  assert.deepEqual([q.ore, q.valoreOre, q.lavori, q.valoreLavori, q.valore, q.daFatturareLavori, q.daFatturare, q.fatturato, q.incassato, q.daIncassare], [6, 0, 1, 4600, 4600, 0, 0, 4600, 2000, 2600]);
  s = M.metti(s, 'progetti', { ...s.progetti.tir, lavori: [...s.progetti.tir.lavori, { id: 'l2', nome: 'Extra', importo: 900, finito: false, tranche: [{ id: 't3', importo: 300, pagata: false }] }] }, 3);
  q = M.quadroCliente(s, s.progetti.tir);
  assert.deepEqual([q.lavori, q.valoreLavori, q.daFatturareLavori, q.lavoriDaFatturare, q.daFatturare, q.fatturato], [2, 5500, 600, 1, 600, 4900]);
  s = M.metti(s, 'progetti', { ...s.progetti.a81, sospeso: true }, 3);
  q = M.quadroCliente(s, s.progetti.a81);
  assert.deepEqual([q.daFatturareOre, q.sospeso, q.oreSospese], [0, 100, 4]);
});

test('da inserire nel file del committente: solo per chi lo chiede, finché non la segni', () => {
  let s = statoProva();
  assert.deepEqual(M.daInserire(s), []);
  s = M.metti(s, 'committenti', { ...s.committenti.beta, conInserimento: true }, 9);
  assert.deepEqual(M.daInserire(s).map(v => v.id), ['v3', 'v4', 'v6']);       // solo le attività di Beta
  s = M.metti(s, 'voci', { ...s.voci.v3, inserita: true }, 9);
  assert.deepEqual(M.voci(s, { daInserire: true }).map(v => v.id), ['v6', 'v4']);
});

test('economia di un anno passato: solo quello che è di quell\'anno; gli anni con dati', () => {
  const s = statoProva();
  const e25 = M.economia(s, '2025', '2026-11-28');
  assert.equal(e25.totale.daFatturare, 0); assert.equal(e25.totale.daIncassare, 0); assert.equal(e25.totale.sospeso, 0);
  assert.deepEqual(M.anniConDati(s, '2026-11-28'), ['2026']);
  assert.deepEqual(M.anniConDati(s, '2028-01-10'), ['2026', '2027', '2028']);
});
