/* Dashboard — logica pura, senza DOM.
   Date come stringhe AAAA-MM-GG in ora locale, mesi come AAAA-MM.

   Stato:
     committenti { id: {id, nome, colore, tariffa, tariffaFormazione, iva, bollo, contiDal, conMinuti, conTicket, conInserimento,
                        rigaFattura, rigaFormazione, rigaCorpo, righePerMese, soloFatture, ordine, t} }
     progetti    { id: {id, committente, nome, dettaglio, tariffa, tariffaFormazione, monteOre, monteDal, attivo, sospeso, contatti, rigaPerAttivita, attivitaStandard,
                        lavori: [{id, nome, importo, finito, tranche: [{id, importo, data, pagata, nota}]}], note, t} }
                 Un progetto è un cliente: ha sempre l'assistenza a ore e, se servono, uno o più lavori a
                 prezzo fisso (`lavori`). Una voce con `lavoro` va su quel lavoro, senza va a ore.
     voci        { id: {id, data, progetto, lavoro, ore, formazione, importo, descr, ticket, contatto, note, fattura, inserita, t} }
                 (ore 0 senza importo = attività registrata ma con le ore ancora da inserire)
     fatture     { id: {id, committente, numero, data, descr, imponibile, iva, bollo, altro, pagata, dataPagamento,
                        righe: [{descrizione, quantita, unita, prezzo, importo}], note, t} }
                 Un'attività finita in una fattura porta il suo id in `fattura`: così «da fatturare» è
                 semplicemente il lavoro che non sta ancora su nessuna fattura.
   Un elemento cancellato resta come lapide {vuoto: true, t}, così la cancellazione arriva
   anche agli altri dispositivi. Tra due copie dello stesso elemento vince quella con t più recente. */

export const RACCOLTE = ['committenti', 'progetti', 'voci', 'fatture'];
export const COLORI = ['blu', 'arancio', 'acqua', 'giallo', 'magenta', 'viola'];
export const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto',
  'settembre', 'ottobre', 'novembre', 'dicembre'];
export const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

/* ---------- date ---------- */
const due = n => String(n).padStart(2, '0');
export const aChiave = d => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
export const daChiave = k => { const [a, m, g] = k.split('-').map(Number); return new Date(a, m - 1, g || 1); };
export const oggi = () => aChiave(new Date());
export const spostaGiorni = (k, n) => { const d = daChiave(k); d.setDate(d.getDate() + n); return aChiave(d); };
export const meseDi = k => k.slice(0, 7);
export const spostaMesi = (m, n) => { const d = daChiave(m + '-01'); d.setMonth(d.getMonth() + n); return aChiave(d).slice(0, 7); };
export const fineMese = m => { const d = daChiave(m + '-01'); d.setMonth(d.getMonth() + 1); d.setDate(0); return aChiave(d); };
export const nomeMese = (m, conAnno = true) => MESI[Number(m.slice(5, 7)) - 1] + (conAnno ? ' ' + m.slice(0, 4) : '');
export const lunedi = k => { const d = daChiave(k); return spostaGiorni(k, -((d.getDay() + 6) % 7)); };
export const dataValida = k => /^\d{4}-\d{2}-\d{2}$/.test(k || '') && aChiave(daChiave(k)) === k;
/* 28/11/2026 */
export const dataBreve = k => k ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : '';
/* sabato 28 novembre */
export const dataLunga = (k, conAnno = false) => {
  const d = daChiave(k);
  return `${GIORNI[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}${conAnno ? ' ' + d.getFullYear() : ''}`;
};
/* Oggi / Ieri / sab 28 nov */
export const dataVicina = (k, rif = oggi()) => {
  if (k === rif) return 'Oggi';
  if (k === spostaGiorni(rif, -1)) return 'Ieri';
  const d = daChiave(k);
  return `${GIORNI[d.getDay()].slice(0, 3)} ${d.getDate()} ${MESI[d.getMonth()].slice(0, 3)}` +
    (k.slice(0, 4) !== rif.slice(0, 4) ? ' ' + k.slice(0, 4) : '');
};

/* ---------- numeri ---------- */
const arrotonda = (n, c = 2) => Math.round((n + Number.EPSILON) * 10 ** c) / 10 ** c;
export { arrotonda };

/* Legge le ore come le scrive una persona: 0,5 · 0.5 · ,5 · 1:30 · 1h30 · 90m · 90 min · 2h.
   Restituisce le ore in decimale, o null se il testo non è una durata. */
export function leggiOre(testo) {
  if (typeof testo === 'number') return Number.isFinite(testo) && testo > 0 ? arrotonda(testo) : null;
  const s = String(testo ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  let m;
  if ((m = s.match(/^(\d{1,2}):(\d{2})$/)) || (m = s.match(/^(\d{1,2})h(\d{1,2})(?:m|min)?$/))) {
    const minuti = Number(m[2]);
    if (minuti > 59) return null;
    const ore = Number(m[1]) + minuti / 60;
    return ore > 0 ? arrotonda(ore) : null;
  }
  if ((m = s.match(/^(\d+)(?:m|min|minuti|')$/))) return Number(m[1]) > 0 ? arrotonda(Number(m[1]) / 60) : null;
  if ((m = s.match(/^(\d*[.,]?\d+|\d+[.,])(?:h|ore|ora)?$/))) {
    const n = Number(m[1].replace(',', '.'));
    return Number.isFinite(n) && n > 0 && n <= 24 ? arrotonda(n) : null;
  }
  return null;
}
/* Importi: 1.250,50 · 1250.5 · 1250,5 · € 80 */
export function leggiEuro(testo) {
  if (typeof testo === 'number') return Number.isFinite(testo) ? arrotonda(testo) : null;
  let s = String(testo ?? '').trim().replace(/[€\s]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? arrotonda(n) : null;
}
const migliaia = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/* 0,5 · 1 · 1,25 · 1.240,5 */
export function scriviOre(n) {
  const [i, d] = String(arrotonda(n || 0)).split('.');
  return migliaia(i) + (d ? ',' + d : '');
}
/* 1.250 € · 122,50 € (i centesimi solo se servono) */
export function scriviEuro(n, conSimbolo = true) {
  const v = arrotonda(n || 0), neg = v < 0;
  const [i, d] = Math.abs(v).toFixed(2).split('.');
  return (neg ? '−' : '') + migliaia(i) + (d === '00' ? '' : ',' + d) + (conSimbolo ? ' €' : '');
}
export const oreInMinuti = ore => Math.round((ore || 0) * 60);

/* ---------- stato ---------- */
export const statoVuoto = () => ({ v: 1, committenti: {}, progetti: {}, voci: {}, fatture: {} });
export const esiste = x => !!x && !x.vuoto;
export const lista = raccolta => Object.values(raccolta || {}).filter(esiste);

export function nuovoId(prefisso = '') {
  const caso = Math.random().toString(36).slice(2, 8);
  return prefisso + Date.now().toString(36) + caso;
}

export function unisci(a, b) {
  const out = statoVuoto();
  for (const r of RACCOLTE) {
    const ra = a?.[r] || {}, rb = b?.[r] || {};
    for (const k of new Set([...Object.keys(ra), ...Object.keys(rb)])) {
      const x = ra[k], y = rb[k];
      out[r][k] = !x ? y : !y ? x : ((y.t || 0) > (x.t || 0) ? y : x);
    }
  }
  return out;
}
export const normalizza = s => unisci(s, null);

/* JSON con le chiavi in ordine: serve a confrontare due stati. */
export function canonico(v) {
  if (Array.isArray(v)) return '[' + v.map(canonico).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined)
      .map(k => JSON.stringify(k) + ':' + canonico(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}

/* Il file su GitHub: un elemento per riga, così lo storico dei commit si legge bene. */
export function serializza(s) {
  const blocco = r => {
    const righe = Object.keys(s[r] || {}).sort().map(k => `    ${JSON.stringify(k)}: ${canonico(s[r][k])}`).join(',\n');
    return `  ${JSON.stringify(r)}: {${righe ? '\n' + righe + '\n  ' : ''}}`;
  };
  return `{\n  "v": ${s.v || 1},\n${RACCOLTE.map(blocco).join(',\n')}\n}\n`;
}

/* Scrive (o cancella) un elemento e restituisce il nuovo stato. */
export function metti(stato, raccolta, elemento, t = Date.now()) {
  return { ...stato, [raccolta]: { ...stato[raccolta], [elemento.id]: { ...elemento, t } } };
}
export function togli(stato, raccolta, id, t = Date.now()) {
  return { ...stato, [raccolta]: { ...stato[raccolta], [id]: { vuoto: true, t } } };
}

/* ---------- committenti e progetti ---------- */
export const committenti = stato => lista(stato.committenti)
  .sort((a, b) => (a.ordine ?? 99) - (b.ordine ?? 99) || a.nome.localeCompare(b.nome, 'it'));
/* Quelli per cui si registrano ancora ore (gli altri restano solo nei conti, per le loro fatture). */
export const committentiAttivi = stato => committenti(stato).filter(c => !c.soloFatture);

export function nuovoCommittente(stato, nome, extra = {}) {
  const usati = new Set(committenti(stato).map(c => c.colore));
  return {
    id: nuovoId('c'), nome: nome.trim(), colore: COLORI.find(c => !usati.has(c)) || COLORI[0],
    tariffa: 25, tariffaFormazione: null, iva: 0, bollo: 0, contiDal: null, conMinuti: false, conTicket: false,
    rigaFattura: '', rigaFormazione: '', rigaCorpo: '', righePerMese: false, soloFatture: false,
    ordine: committenti(stato).length, ...extra,
  };
}
export const nuovoProgetto = (committente, nome, extra = {}) => ({
  id: nuovoId('p'), committente, nome: nome.trim(), dettaglio: '', tariffa: null, tariffaFormazione: null,
  monteOre: null, monteDal: null, attivo: true, lavori: [], note: '', ...extra,
});
export const nuovoLavoro = (nome = '', extra = {}) => ({ id: nuovoId('l'), nome: nome.trim(), importo: null, finito: false, tranche: [], ...extra });

/* I lavori a prezzo fisso di un progetto. (Un progetto vecchio stile, tutto a prezzo fisso, vale come un lavoro solo.) */
export const lavoriDi = p => p?.lavori?.length ? p.lavori
  : p?.tipo === 'fisso' ? [{ id: 'fisso', nome: p.dettaglio || 'Prezzo fisso', importo: p.importo, finito: !!p.finito, tranche: p.tranche || [] }] : [];
export const lavoroDi = (p, id) => lavoriDi(p).find(l => l.id === id) || null;
/* Su quale lavoro va una voce: quello indicato, se esiste ancora; null = assistenza a ore. */
export const lavoroDellaVoce = (p, v) => (v.lavoro ? lavoroDi(p, v.lavoro) : null) || (p?.tipo === 'fisso' ? lavoriDi(p)[0] : null);

export const etichettaProgetto = p => p ? (p.dettaglio ? `${p.nome} · ${p.dettaglio}` : p.nome) : '—';

/* Tariffa oraria di una voce: quella del progetto se c'è, altrimenti quella del committente.
   La formazione ha la sua tariffa; se manca vale quella normale. */
export function tariffaDi(stato, progetto, formazione = false) {
  const c = stato.committenti[progetto?.committente] || {};
  const base = progetto?.tariffa ?? c.tariffa ?? 0;
  if (!formazione) return base;
  return progetto?.tariffaFormazione ?? (progetto?.tariffa != null ? progetto.tariffa : (c.tariffaFormazione ?? base));
}

/* Quanto vale una voce: l'importo a corpo se indicato; zero se è su un lavoro a prezzo fisso
   (lì si incassa l'importo pattuito, non le ore); altrimenti ore per tariffa. */
export function valoreVoce(stato, v) {
  if (v.importo != null) return v.importo;
  const p = stato.progetti[v.progetto];
  if (!esiste(p) || lavoroDellaVoce(p, v)) return 0;
  return arrotonda((v.ore || 0) * tariffaDi(stato, p, v.formazione));
}

/* ---------- voci ---------- */
/* Un'attività segnata senza sapere ancora quanto è durata: niente ore e niente importo a corpo. */
export const oreMancanti = v => !(v.ore > 0) && v.importo == null;
/* Quelle da completare, dalla più vecchia: sono il promemoria. */
export const senzaOre = stato => lista(stato.voci).filter(oreMancanti).sort((a, b) => a.data.localeCompare(b.data) || (a.t || 0) - (b.t || 0));

/* Per i committenti con `conInserimento` (hanno un loro file dove riportare le attività):
   l'attività è ancora da inserire finché non la segni come inserita. */
export const vaInserita = (stato, v) => !v.inserita && !!stato.committenti[stato.progetti[v.progetto]?.committente]?.conInserimento;
export const daInserire = stato => lista(stato.voci).filter(v => vaInserita(stato, v)).sort((a, b) => a.data.localeCompare(b.data) || (a.t || 0) - (b.t || 0));

/* Le voci dalla più recente; filtro: {committente, progetto, dal, al, testo, senzaOre, daInserire}. */
export function voci(stato, f = {}) {
  const cerca = (f.testo || '').trim().toLowerCase();
  return lista(stato.voci).filter(v => {
    const p = stato.progetti[v.progetto];
    if (f.committente && p?.committente !== f.committente) return false;
    if (f.progetto && v.progetto !== f.progetto) return false;
    if (f.dal && v.data < f.dal) return false;
    if (f.al && v.data > f.al) return false;
    if (f.senzaOre && !oreMancanti(v)) return false;
    if (f.daInserire && !vaInserita(stato, v)) return false;
    if (cerca && !`${v.contatto || ''} ${v.descr || ''} ${v.note || ''} ${v.ticket || ''} ${p?.nome || ''} ${p?.dettaglio || ''}`.toLowerCase().includes(cerca)) return false;
    return true;
  }).sort((a, b) => b.data.localeCompare(a.data) || (b.t || 0) - (a.t || 0));
}

/* Totali di un elenco di voci: complessivi, per committente e per progetto. */
export function totali(stato, elenco) {
  const out = { ore: 0, valore: 0, voci: elenco.length, giorni: new Set(), committenti: {}, progetti: {} };
  for (const v of elenco) {
    const p = stato.progetti[v.progetto], val = valoreVoce(stato, v), c = p?.committente || '?';
    out.ore += v.ore || 0; out.valore += val; out.giorni.add(v.data);
    const tc = out.committenti[c] ||= { ore: 0, valore: 0, voci: 0 };
    tc.ore += v.ore || 0; tc.valore += val; tc.voci++;
    const tp = out.progetti[v.progetto] ||= { ore: 0, valore: 0, voci: 0, ultima: '' };
    tp.ore += v.ore || 0; tp.valore += val; tp.voci++;
    if (v.data > tp.ultima) tp.ultima = v.data;
  }
  const pulisci = o => { o.ore = arrotonda(o.ore); o.valore = arrotonda(o.valore); };
  pulisci(out); Object.values(out.committenti).forEach(pulisci); Object.values(out.progetti).forEach(pulisci);
  out.giorni = out.giorni.size;
  return out;
}

/* Per il grafico: n mesi fino a `fino`, con ore e valore per committente. */
export function serieMesi(stato, fino = meseDi(oggi()), n = 12) {
  const mesi = Array.from({ length: n }, (_, i) => spostaMesi(fino, i - n + 1));
  const idx = Object.fromEntries(mesi.map((m, i) => [m, i]));
  const righe = mesi.map(m => ({ mese: m, ore: {}, valore: {}, oreTot: 0, valoreTot: 0 }));
  for (const v of lista(stato.voci)) {
    const r = righe[idx[meseDi(v.data)]];
    if (!r) continue;
    const c = stato.progetti[v.progetto]?.committente || '?', val = valoreVoce(stato, v);
    r.ore[c] = arrotonda((r.ore[c] || 0) + (v.ore || 0)); r.valore[c] = arrotonda((r.valore[c] || 0) + val);
    r.oreTot = arrotonda(r.oreTot + (v.ore || 0)); r.valoreTot = arrotonda(r.valoreTot + val);
  }
  return righe;
}

/* Gli anni in cui c'è qualcosa (attività o fatture), dal primo all'anno di oggi. */
export function anniConDati(stato, rif = oggi()) {
  const anni = [...lista(stato.voci).map(v => v.data), ...lista(stato.fatture).map(f => f.data || '')].filter(Boolean).map(d => Number(d.slice(0, 4)));
  const ora = Number(rif.slice(0, 4)), primo = Math.min(ora, ...anni);
  return Array.from({ length: ora - primo + 1 }, (_, i) => String(primo + i));
}

/* I progetti di un committente, in ordine alfabetico (con `ultima` = data dell'ultima attività). */
export function progettiDi(stato, committente, { soloAttivi = false } = {}) {
  const ultima = {};
  for (const v of lista(stato.voci)) if (!(ultima[v.progetto] >= v.data)) ultima[v.progetto] = v.data;
  return lista(stato.progetti)
    .filter(p => (!committente || p.committente === committente) && (!soloAttivi || p.attivo))
    .map(p => ({ ...p, ultima: ultima[p.id] || '' }))
    .sort((a, b) => etichettaProgetto(a).localeCompare(etichettaProgetto(b), 'it', { sensitivity: 'base', numeric: true }));
}

/* Le descrizioni già usate su un progetto, dalla più frequente negli ultimi tempi. */
export function descrizioniUsate(stato, progetto, quante = 6) {
  const conta = new Map();
  for (const v of voci(stato, { progetto }).slice(0, 60)) {
    const d = (v.descr || '').trim();
    if (d) conta.set(d, (conta.get(d) || 0) + 1);
  }
  return [...conta.entries()].sort((a, b) => b[1] - a[1]).slice(0, quante).map(x => x[0]);
}

/* ---------- lavori a prezzo fisso, pacchetti di ore ---------- */
/* I conti di un lavoro a prezzo fisso: ore lavorate, incassato, quanto manca, resa all'ora. */
export function contiLavoro(stato, p, l) {
  const sue = lista(stato.voci).filter(v => v.progetto === p.id && lavoroDellaVoce(p, v)?.id === l.id);
  const ore = arrotonda(sue.reduce((s, v) => s + (v.ore || 0), 0)), tr = l.tranche || [], importo = l.importo || 0;
  const incassato = arrotonda(tr.filter(t => t.pagata).reduce((s, t) => s + (t.importo || 0), 0));
  const residuo = arrotonda(Math.max(0, importo - incassato));
  return {
    ore, voci: sue.length, importo, incassato, residuo,
    inAttesa: arrotonda(tr.filter(t => !t.pagata).reduce((s, t) => s + (t.importo || 0), 0)),          // fatturato, non ancora pagato
    daFatturare: arrotonda(Math.max(0, importo - tr.reduce((s, t) => s + (t.importo || 0), 0))),      // non ancora su una tranche
    pagamento: importo > 0 && residuo === 0 ? 'saldato' : incassato > 0 ? 'parziale' : 'aperto',
    resaOraria: ore > 0 && importo > 0 ? arrotonda(importo / ore) : null,
  };
}

/* I conti di un progetto: tutte le ore, quelle a ore col loro valore, il pacchetto se c'è. */
export function contiProgetto(stato, p) {
  const sue = lista(stato.voci).filter(v => v.progetto === p.id), aOre = sue.filter(v => !lavoroDellaVoce(p, v));
  const out = {
    ore: arrotonda(sue.reduce((s, v) => s + (v.ore || 0), 0)), voci: sue.length,
    oreAOre: arrotonda(aOre.reduce((s, v) => s + (v.ore || 0), 0)),
    valore: arrotonda(sue.reduce((s, v) => s + valoreVoce(stato, v), 0)),
    ultima: sue.reduce((m, v) => v.data > m ? v.data : m, ''),
  };
  if (p.monteOre) {       // il pacchetto riguarda l'assistenza: le ore dei lavori a prezzo fisso non lo consumano
    out.monteUsato = arrotonda(aOre.filter(v => !p.monteDal || v.data >= p.monteDal).reduce((s, v) => s + (v.ore || 0), 0));
    out.monteResiduo = arrotonda(p.monteOre - out.monteUsato);
  }
  return out;
}

/* Il quadro di un cliente: quanto lavoro in tutto, quanto resta da fatturare (ore di assistenza e lavori a prezzo fisso,
   tenuti separati), quanto è già finito in fattura e quanto è stato incassato. */
export function quadroCliente(stato, p) {
  const sue = lista(stato.voci).filter(v => v.progetto === p.id), val = v => valoreVoce(stato, v), ore = v => v.ore || 0;
  const somma = (elenco, f) => arrotonda(elenco.reduce((s, v) => s + f(v), 0));
  const idAperte = new Set(daFatturare(stato, p.committente).filter(v => v.progetto === p.id).map(v => v.id));
  const aperte = sue.filter(v => idAperte.has(v.id)), fatturate = sue.filter(v => v.fattura);
  const pagate = fatturate.filter(v => stato.fatture[v.fattura]?.pagata);
  const sospese = p.sospeso ? sue.filter(v => !v.fattura && val(v) > 0) : [];
  const lavori = lavoriDi(p).map(l => contiLavoro(stato, p, l)), deiLavori = campo => arrotonda(lavori.reduce((s, l) => s + l[campo], 0));
  const q = {
    ore: somma(sue, ore), valoreOre: somma(sue, val), lavori: lavori.length, valoreLavori: deiLavori('importo'),
    daFatturareOre: somma(aperte, val), oreDaFatturare: somma(aperte, ore), attivitaDaFatturare: aperte.length,
    daFatturareLavori: deiLavori('daFatturare'), lavoriDaFatturare: lavori.filter(l => l.daFatturare > 0).length,
    sospeso: somma(sospese, val), oreSospese: somma(sospese, ore),
    fatturatoOre: somma(fatturate, val), oreFatturate: somma(fatturate, ore), fatturatoLavori: arrotonda(deiLavori('incassato') + deiLavori('inAttesa')),
    incassato: arrotonda(somma(pagate, val) + deiLavori('incassato')),
  };
  q.valore = arrotonda(q.valoreOre + q.valoreLavori);
  q.daFatturare = arrotonda(q.daFatturareOre + q.daFatturareLavori);
  q.fatturato = arrotonda(q.fatturatoOre + q.fatturatoLavori);
  q.daIncassare = arrotonda(q.fatturato - q.incassato);
  return q;
}

/* Su cosa andavano le ultime ore di un progetto: l'id del lavoro (se è ancora aperto) oppure null = a ore. */
export function ultimoLavoro(stato, p) {
  const ultima = voci(stato, { progetto: p.id })[0];
  const l = ultima ? lavoroDellaVoce(p, ultima) : null;
  return l && !l.finito ? l.id : null;
}

/* ---------- fatture ed economia ---------- */
/* IVA e bollo di una fattura nuova, dalle regole del committente. */
export function calcolaFattura(committente, imponibile) {
  const imp = arrotonda(imponibile || 0);
  const iva = arrotonda(imp * (committente?.iva || 0) / 100);
  const bollo = imp > 77.47 ? (committente?.bollo || 0) : 0;
  return { imponibile: imp, iva, bollo, totale: arrotonda(imp + iva + bollo) };
}
export const totaleFattura = f => arrotonda((f.imponibile || 0) + (f.iva || 0) + (f.bollo || 0) + (f.altro || 0));

export function fatture(stato, f = {}) {
  return lista(stato.fatture).filter(x =>
    (!f.committente || x.committente === f.committente) && (!f.anno || (x.data || '').startsWith(f.anno)))
    .sort((a, b) => (b.data || '').localeCompare(a.data || '') || (b.t || 0) - (a.t || 0));
}

/* Le attività ancora da fatturare di un committente, dalla più vecchia: valgono qualcosa,
   non stanno su una fattura, e sono dal mese `contiDal` in poi. */
export function daFatturare(stato, committente, finoA) {
  const dal = stato.committenti[committente]?.contiDal;
  return lista(stato.voci).filter(v => stato.progetti[v.progetto]?.committente === committente && !v.fattura
    && !stato.progetti[v.progetto]?.sospeso                    // cliente in sospeso: si decide dopo come fatturarlo
    && (!dal || meseDi(v.data) >= dal) && (!finoA || v.data <= finoA) && valoreVoce(stato, v) > 0)
    .sort((a, b) => a.data.localeCompare(b.data) || (a.t || 0) - (b.t || 0));
}

/* Le righe da copiare in fattura: una per cliente e tariffa (ore × prezzo), più una per ogni importo a corpo.
   Il testo segue il modello del committente: {cliente} {ore} {minuti}. */
/* Un progetto «a contatti» (es. «Demo e lead») raccoglie le attività fatte per aziende che non sono clienti:
   ogni attività dice per chi era (`contatto`). In fattura: una riga per contatto col modello del committente,
   oppure, con `rigaPerAttivita`, una riga per contatto e attività. */
export const aContatti = p => !!(p?.contatti || p?.rigaPerAttivita);

export function righeFattura(stato, committente, elenco) {
  const c = stato.committenti[committente] || {}, gruppi = new Map(), aCorpo = [], singole = [];
  const maiuscola = x => x[0].toUpperCase() + x.slice(1);
  const periodo = mesi => {                                  // «Novembre 2026», «Settembre e Ottobre 2026»
    const nomi = mesi.map(m => maiuscola(nomeMese(m, false))), anni = [...new Set(mesi.map(m => m.slice(0, 4)))];
    return (nomi.length > 1 ? nomi.slice(0, -1).join(', ') + ' e ' + nomi.at(-1) : nomi[0] || '') + ' ' + anni.join('/');
  };
  const testo = (modello, p, g) => modello.replaceAll('{cliente}', p?.nome || '').replaceAll('{ore}', scriviOre(g.ore))
    .replaceAll('{minuti}', String(oreInMinuti(g.ore))).replaceAll('{periodo}', periodo([...g.mesi].sort()));
  for (const v of elenco) {
    const p = stato.progetti[v.progetto];
    if (v.importo != null) {
      aCorpo.push({ descrizione: (aContatti(p) ? [v.contatto || p?.nome, v.descr] : [p?.nome, v.descr]).filter(Boolean).join(' - ') || p?.nome || '', quantita: 1, unita: '', prezzo: v.importo, importo: v.importo, voci: [v.id], progetto: v.progetto });
      continue;
    }
    const tariffa = tariffaDi(stato, p, v.formazione);
    if (p?.rigaPerAttivita) {                 // es. «Demo e lead»: una riga per contatto e attività («Rossi - Demo CRM»), ore sommate
      const testoRiga = [v.contatto, v.descr].filter(Boolean).join(' - ') || p.nome;
      let r = singole.find(x => x.progetto === v.progetto && x.prezzo === tariffa && x.descrizione.toLowerCase() === testoRiga.toLowerCase());
      if (!r) singole.push(r = { descrizione: testoRiga, quantita: 0, unita: 'HH', prezzo: tariffa, importo: 0, voci: [], progetto: v.progetto });
      r.quantita = arrotonda(r.quantita + (v.ore || 0)); r.importo = arrotonda(r.quantita * tariffa); r.voci.push(v.id);
      continue;
    }
    const chi = aContatti(p) ? (v.contatto || '').trim() : '';            // progetto a contatti: una riga per contatto
    const k = `${v.progetto}|${chi.toLowerCase()}|${tariffa}|${v.formazione ? 'f' : ''}|${c.righePerMese ? meseDi(v.data) : ''}`;
    const g = gruppi.get(k) || { progetto: v.progetto, chi, tariffa, formazione: !!v.formazione, ore: 0, voci: [], mesi: new Set(), primo: v.data };
    g.ore += v.ore || 0; g.voci.push(v.id); g.mesi.add(meseDi(v.data)); gruppi.set(k, g);
  }
  const orarie = [...gruppi.values()].map(g => {
    const p = stato.progetti[g.progetto]; g.ore = arrotonda(g.ore);
    const modello = g.formazione ? (c.rigaFormazione || 'Formazione - Cliente {cliente}') : (c.rigaFattura || 'Consulenza - Cliente {cliente}');
    return { descrizione: testo(modello, g.chi ? { nome: g.chi } : p, g), quantita: g.ore, unita: 'HH', prezzo: g.tariffa, importo: arrotonda(g.ore * g.tariffa), voci: g.voci, progetto: g.progetto, primo: g.primo };
  }).sort((a, b) => c.righePerMese ? a.primo.slice(0, 7).localeCompare(b.primo.slice(0, 7)) || b.importo - a.importo : b.importo - a.importo || a.descrizione.localeCompare(b.descrizione, 'it'));
  return [...orarie.map(({ primo, ...r }) => r), ...singole, ...aCorpo];
}

const contoVuoto = () => ({ ore: 0, maturato: 0, imponibile: 0, iva: 0, bollo: 0, altro: 0, totale: 0, incassato: 0,
  daIncassare: 0, daFatturare: 0, daFatturareFissi: 0, sospeso: 0, fatture: 0, aOre: 0, aCorpo: 0,
  incassatoNetto: 0, incassatoIva: 0, daIncassareNetto: 0, daIncassareIva: 0 });

/* Il quadro economico di un anno: totali e per committente, mese per mese.
   - maturato: quanto vale il lavoro a ore (e gli importi a corpo) registrato nell'anno
   - imponibile / iva / bollo / altro / totale / incassato: dalle fatture emesse nell'anno;
     aOre + aCorpo = imponibile: le righe a ore (unità HH) e tutto il resto
   - daIncassare: tutte le fatture non pagate, di qualsiasi anno
   - incassato e daIncassare sono divisi anche in «Netto» (i compensi) e «Iva» (IVA più bollo)
   - daFatturare: tutte le attività non ancora su una fattura (da `contiDal`), di qualsiasi anno;
     daFatturareFissi: quanto resta da fatturare dei lavori a prezzo fisso
   - sospeso: il lavoro non fatturato dei clienti «in sospeso», che resta fuori dal da fatturare */
export function economia(stato, anno, rif = oggi()) {
  const out = { anno, totale: contoVuoto(), committenti: {}, mesi: [] };
  const conto = id => out.committenti[id] ||= contoVuoto();
  for (const c of committenti(stato)) conto(c.id);
  const mesi = Array.from({ length: 12 }, (_, i) => `${anno}-${due(i + 1)}`);
  const perMese = Object.fromEntries(mesi.map(m => [m, {}]));
  const cella = (m, c) => perMese[m][c] ||= { ore: 0, maturato: 0, fatturato: 0, daFatturare: 0, sospeso: 0 };
  const attuale = anno === rif.slice(0, 4);          // l'anno in corso mostra tutto quello che è ancora aperto, anche degli anni prima

  for (const v of lista(stato.voci)) {
    const c = stato.progetti[v.progetto]?.committente;
    if (!c || !esiste(stato.committenti[c])) continue;
    const val = valoreVoce(stato, v), dal = stato.committenti[c].contiDal;
    const nonFatturata = !v.fattura && val > 0 && (!dal || meseDi(v.data) >= dal) && v.data <= rif;
    const sospesa = nonFatturata && !!stato.progetti[v.progetto].sospeso, aperta = nonFatturata && !sospesa;
    if (aperta && (attuale || v.data.startsWith(anno))) conto(c).daFatturare += val;
    if (sospesa && (attuale || v.data.startsWith(anno))) conto(c).sospeso += val;
    if (!v.data.startsWith(anno)) continue;
    const x = cella(meseDi(v.data), c);
    x.ore += v.ore || 0; x.maturato += val;
    if (v.fattura) x.fatturato += val; else if (aperta) x.daFatturare += val; else if (sospesa) x.sospeso += val;
    conto(c).ore += v.ore || 0; conto(c).maturato += val;
  }
  for (const p of lista(stato.progetti)) {
    if (!esiste(stato.committenti[p.committente])) continue;
    if (attuale) for (const l of lavoriDi(p)) conto(p.committente).daFatturareFissi += contiLavoro(stato, p, l).daFatturare;
  }
  for (const f of lista(stato.fatture)) {
    if (!esiste(stato.committenti[f.committente])) continue;
    const tot = totaleFattura(f), k = conto(f.committente);
    if (!f.pagata && (attuale || (f.data || '').startsWith(anno))) { k.daIncassare += tot; k.daIncassareNetto += f.imponibile || 0; k.daIncassareIva += (f.iva || 0) + (f.bollo || 0); }
    if (!(f.data || '').startsWith(anno)) continue;
    k.imponibile += f.imponibile || 0; k.iva += f.iva || 0; k.bollo += f.bollo || 0; k.altro += f.altro || 0; k.totale += tot; k.fatture++;
    const orarie = Math.min(f.imponibile || 0, (f.righe || []).filter(r => r.unita === 'HH').reduce((s, r) => s + (r.importo || 0), 0));
    k.aOre += orarie; k.aCorpo += (f.imponibile || 0) - orarie;
    if (f.pagata) { k.incassato += tot; k.incassatoNetto += f.imponibile || 0; k.incassatoIva += (f.iva || 0) + (f.bollo || 0); }
  }
  const meseOggi = meseDi(rif);
  for (const m of mesi) {
    const riga = { mese: m, committenti: {} };
    for (const c of committenti(stato)) {
      const x = cella(m, c.id);
      for (const k of Object.keys(x)) x[k] = arrotonda(x[k]);
      x.stato = x.maturato === 0 ? 'vuoto'
        : x.daFatturare === 0 ? (x.fatturato > 0 ? 'fatturato' : x.sospeso > 0 ? 'sospeso' : 'chiuso')
        : m === meseOggi ? 'corso' : x.fatturato > 0 ? 'parziale' : 'daFatturare';
      riga.committenti[c.id] = x;
    }
    out.mesi.push(riga);
  }
  for (const k of Object.values(out.committenti)) {
    for (const campo of Object.keys(k)) { k[campo] = arrotonda(k[campo]); out.totale[campo] = arrotonda(out.totale[campo] + k[campo]); }
  }
  return out;
}

/* Tutti i lavori a prezzo fisso con i loro conti; prima quelli ancora da incassare. */
export function prezziFissi(stato, committente) {
  return lista(stato.progetti).filter(p => !committente || p.committente === committente)
    .flatMap(p => lavoriDi(p).map(l => ({ progetto: p, lavoro: l, ...contiLavoro(stato, p, l) })))
    .sort((a, b) => (a.pagamento === 'saldato') - (b.pagamento === 'saldato') || b.residuo - a.residuo ||
      a.progetto.nome.localeCompare(b.progetto.nome, 'it'));
}

/* ---------- esportazione ---------- */
/* La tabella delle attività come la vuole chi la riceve: una riga per voce, dalla più vecchia.
   Restituisce {intestazioni, righe, tipi} — tipi: 'data' | 'testo' | 'ore' | 'intero' | 'euro'. */
export function tabellaAttivita(stato, elenco, { conImporti = true, conMinuti = false, conTicket = false } = {}) {
  const colonne = [['Data', 'data'], ['Cliente', 'testo'], ['Attività', 'testo'], ...(conTicket ? [['Ticket', 'testo']] : []), ['Ore', 'ore']];
  if (conMinuti) colonne.push(['Minuti', 'intero']);
  if (conImporti) colonne.push(['Importo €', 'euro']);
  colonne.push(['Note', 'testo']);
  const piuCommittenti = new Set(elenco.map(v => stato.progetti[v.progetto]?.committente)).size > 1;
  if (piuCommittenti) colonne.splice(1, 0, ['Committente', 'testo']);
  const righe = [...elenco].sort((a, b) => a.data.localeCompare(b.data) || (a.t || 0) - (b.t || 0)).map(v => {
    const p = stato.progetti[v.progetto];
    const r = [v.data];
    if (piuCommittenti) r.push(stato.committenti[p?.committente]?.nome || '');
    const l = lavoroDellaVoce(p, v);
    r.push(etichettaProgetto(p), (l ? l.nome + ' · ' : '') + (v.formazione ? 'Formazione · ' : '') + [v.contatto, v.descr].filter(Boolean).join(' - '));
    if (conTicket) r.push(v.ticket || '');
    r.push(v.ore || 0);
    if (conMinuti) r.push(oreInMinuti(v.ore));
    if (conImporti) r.push(valoreVoce(stato, v));
    r.push(v.note || '');
    return r;
  });
  return { intestazioni: colonne.map(c => c[0]), tipi: colonne.map(c => c[1]), righe };
}

const cellaTesto = (v, tipo) => tipo === 'data' ? dataBreve(v) : tipo === 'ore' ? scriviOre(v)
  : tipo === 'euro' ? scriviEuro(v, false) : String(v ?? '');
/* Tabulazioni: si incolla dritta in Excel, Fogli Google o in una mail. */
export function tabellaInTesto(t, conTotale = true) {
  const pulisci = s => String(s).replace(/[\t\r\n]+/g, ' ');
  const righe = [t.intestazioni, ...t.righe.map(r => r.map((v, i) => cellaTesto(v, t.tipi[i])))];
  if (conTotale && t.righe.length) {
    righe.push(t.tipi.map((tipo, i) => i === 0 ? 'Totale'
      : ['ore', 'euro', 'intero'].includes(tipo) ? cellaTesto(arrotonda(t.righe.reduce((s, r) => s + (r[i] || 0), 0)), tipo) : ''));
  }
  return righe.map(r => r.map(pulisci).join('\t')).join('\n');
}

/* Un riepilogo a parole, da incollare in una mail o in chat. */
export function riepilogoInTesto(stato, elenco, titolo, { conImporti = true } = {}) {
  const tot = totali(stato, elenco);
  const righe = [titolo, ''];
  const perProgetto = Object.entries(tot.progetti).sort((a, b) => b[1].ore - a[1].ore);
  for (const [id, t] of perProgetto) {
    righe.push(`${etichettaProgetto(stato.progetti[id])}: ${scriviOre(t.ore)} h` + (conImporti && t.valore ? ` · ${scriviEuro(t.valore)}` : ''));
    const sue = elenco.filter(v => v.progetto === id).sort((a, b) => a.data.localeCompare(b.data));
    for (const v of sue) {
      righe.push(`  ${dataBreve(v.data).slice(0, 5)}  ${scriviOre(v.ore)} h  ${(v.formazione ? 'Formazione · ' : '') + [v.contatto, v.descr].filter(Boolean).join(' - ')}${v.ticket ? ` (ticket ${v.ticket})` : ''}`.trimEnd());
    }
    righe.push('');
  }
  righe.push(`Totale: ${scriviOre(tot.ore)} h` + (conImporti ? ` · ${scriviEuro(tot.valore)}` : ''));
  return righe.join('\n');
}
