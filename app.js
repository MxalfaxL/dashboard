/* Dashboard — interfaccia e orchestrazione.
   Ogni modifica si salva subito sul dispositivo e, dopo 600 ms, sul repository privato dei dati. */
import * as M from './motore.js?v=2026.12.11';
import { creaSincro, allinea, ErroreGit } from './sincro.js?v=2026.12.11';
import { creaXlsx, scarica } from './xlsx.js?v=2026.12.11';

const VERSIONE_APP = '2026.12.11';
const SOLO = new URLSearchParams(location.search).has('registra');   // la finestrella del collegamento sul desktop
if (SOLO) {
  document.body.classList.add('solo');
  // La finestrella si dà da sola la sua misura: Chrome non sempre rispetta quella chiesta dal collegamento.
  // In una scheda normale del browser la richiesta viene ignorata, ed è giusto così.
  try { if (Math.abs(outerWidth - 420) > 2 || Math.abs(outerHeight - 690) > 2) resizeTo(420, 690); } catch { /* pazienza */ }
}

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const h = M.scriviOre, eur = M.scriviEuro;

const ICONE = {
  casa: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  cartelle: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  euro: '<path d="M18 6.5a7 7 0 1 0 0 11M4 10h9M4 14h9"/>',
  regola: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="18" r="2"/>',
  piu: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  sx: '<path d="M15 5l-7 7 7 7"/>', dx: '<path d="M9 5l7 7-7 7"/>',
  copia: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  giu: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', testo: '<path d="M5 6h14M5 11h14M5 16h9"/>',
  tabella: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 10h17M9.5 4.5v15"/>',
  cestino: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONE[n]}</svg>`;
const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--primario)"/>
  <rect x="7.5" y="16" width="4.5" height="8" rx="2" fill="var(--su-primario)"/><rect x="13.75" y="12" width="4.5" height="12" rx="2" fill="var(--blu)"/>
  <rect x="20" y="8" width="4.5" height="16" rx="2" fill="var(--arancio)"/></svg>`;

/* ---------- memoria del dispositivo ---------- */
const memoria = {};
const archivio = {
  leggi(k) { try { return localStorage.getItem(k); } catch { return memoria[k] ?? null; } },
  scrivi(k, v) { try { localStorage.setItem(k, v); } catch { memoria[k] = v; } },
};
const leggiJson = k => { try { return JSON.parse(archivio.leggi(k)); } catch { return null; } };
/* Fino al 28 novembre 2026 l'app si chiamava Parcella: quello che un dispositivo aveva salvato allora passa qui. */
for (const k of ['stato', 'github', 'modificati', 'preferenze']) {
  const vecchio = archivio.leggi('parcella.' + k);
  if (vecchio == null) continue;
  if (archivio.leggi('dashboard.' + k) == null) archivio.scrivi('dashboard.' + k, vecchio.replace('"parcella-dati"', '"dashboard-dati"'));
  try { localStorage.removeItem('parcella.' + k); } catch { /* memoria non disponibile */ }
}
const K = { stato: 'dashboard.stato', git: 'dashboard.github', mod: 'dashboard.modificati', pref: 'dashboard.preferenze' };

let stato = M.normalizza(leggiJson(K.stato));
let git = { utente: 'MxalfaxL', repo: 'dashboard-dati', token: '', ...(leggiJson(K.git) || {}) };
let pref = { tema: 'auto', animazioni: true, committente: null, conImporti: true, ...(leggiJson(K.pref) || {}) };
pref.conImporti = true;                       // gli importi si vedono sempre (prima c'era un interruttore)
const modificati = new Set(leggiJson(K.mod) || []);
const salvaStato = () => archivio.scrivi(K.stato, JSON.stringify(stato));
const salvaMod = () => archivio.scrivi(K.mod, JSON.stringify([...modificati]));
const salvaPref = () => archivio.scrivi(K.pref, JSON.stringify(pref));
const salvaGit = () => archivio.scrivi(K.git, JSON.stringify(git));

function dopoModifica(chiavi) {
  salvaStato(); [].concat(chiavi).forEach(k => modificati.add(k)); salvaMod(); pianificaSincro();
}
function salva(raccolta, elemento) { stato = M.metti(stato, raccolta, elemento); dopoModifica(`${raccolta}/${elemento.id}`); }
function cancella(raccolta, id) { stato = M.togli(stato, raccolta, id); dopoModifica(`${raccolta}/${id}`); }

const comm = id => stato.committenti[id];
const prog = id => stato.progetti[id];
const classeC = id => 'c-' + (comm(id)?.colore || 'blu');
const pallino = id => `<i class="pallino ${classeC(id)}"></i>`;

/* ---------- stato dell'interfaccia ---------- */
const VISTE = [['home', 'Home', 'casa'], ['attivita', 'Attività', 'lista'], ['progetti', 'Progetti', 'cartelle'],
  ['economia', 'Economia', 'euro'], ['impostazioni', 'Impostazioni', 'regola']];
let vista = 'home', idVista = null;     // idVista: il cliente aperto, quando vista è 'cliente'
const ui = {
  f: { periodo: 'mese', mese: M.meseDi(M.oggi()), anno: M.oggi().slice(0, 4), dal: '', al: '', committente: '', progetto: '', testo: '', senzaOre: false, daInserire: false },
  grafico: 'ore', tabella: false, tabProgetti: null, quali: 'attivi', clienteMese: { id: null, mese: '' }, cercaProgetti: '', meseHome: null, anno: M.oggi().slice(0, 4),
};
let bozza = null;          // la voce aperta nel foglio

function avvisa(testo, azione) {
  const el = $('#avviso');
  el.innerHTML = `<span>${esc(testo)}</span>` + (azione ? `<button type="button">${esc(azione.nome)}</button>` : '');
  if (azione) el.querySelector('button').onclick = () => { el.classList.remove('su'); azione.fai(); };
  el.classList.add('su');
  clearTimeout(avvisa.t); avvisa.t = setTimeout(() => el.classList.remove('su'), azione ? 6000 : 2400);
}
async function copia(testo, cosa) {
  try { await navigator.clipboard.writeText(testo); }
  catch {
    const t = Object.assign(document.createElement('textarea'), { value: testo });
    document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  avvisa(cosa + ' negli appunti');
}

/* ---------- guscio: barra, cima, tab ---------- */
function disegnaGuscio() {
  $('#barra').innerHTML = `<div class="logo">${LOGO}<span>Dashboard</span></div>
    <button class="btn primario" data-az="nuova">${ic('piu')}<span>Registra ore</span></button>
    ${VISTE.map(([id, nome, icona], i) => `<button class="nav-voce" data-vai="${id}">${ic(icona)}<span>${nome}</span>${id === 'attivita' ? '<i class="bollo" data-bollo hidden></i>' : ''}</button>`).join('')}
    <div class="spazio"></div><button class="sync" data-vai="impostazioni" data-sync><i></i><span></span></button>`;
  $('#cima').innerHTML = `<div class="logo">${LOGO}<span>Dashboard</span></div><div class="spazio"></div>
    <button class="sync" data-vai="impostazioni" data-sync aria-label="Sincronizzazione"><i></i><span></span></button>
    <button class="btn tondo" data-vai="impostazioni" aria-label="Impostazioni">${ic('regola')}</button>`;
  const t = VISTE.slice(0, 4).map(([id, nome, icona]) => `<button data-vai="${id}">${ic(icona)}${nome}${id === 'attivita' ? '<i class="bollo" data-bollo hidden></i>' : ''}</button>`);
  t.splice(2, 0, `<button class="piu" data-az="nuova" aria-label="Registra ore">${ic('piu')}</button>`);
  $('#tab').innerHTML = t.join('');
}

function disegna() {
  if (SOLO) { aggiornaFoglioVoce(); return; }
  const inMenu = vista === 'cliente' ? 'progetti' : vista;
  $$('[data-vai]').forEach(b => b.classList.toggle('attiva', b.dataset.vai === inMenu));
  $('#contenuto').innerHTML = ({ home, attivita, progetti, economia, impostazioni, cliente: () => cliente(idVista) })[vista]();
  if (vista === 'home') disegnaGrafico();
  const mancanti = M.senzaOre(stato).length;
  $$('[data-bollo]').forEach(b => { b.hidden = !mancanti; b.textContent = mancanti; b.title = `${mancanti} attività senza ore`; });
  disegnaSync();
}

/* Navigazione. Ogni pagina è un passo nella cronologia del browser, così «Indietro» (del browser, del
   telefono o il tasto nella pagina) riporta dov'eri, alla stessa altezza. Anche una finestra aperta è un
   passo: «Indietro» la chiude. */
const indirizzo = (v, id) => v === 'home' ? location.pathname + location.search : '#' + v + (id ? '-' + id : '');
function leggiIndirizzo() {
  const h = location.hash.slice(1);
  if (h.startsWith('cliente-') && M.esiste(prog(h.slice(8)))) return ['cliente', h.slice(8)];
  return [VISTE.some(x => x[0] === h) ? h : 'home', null];
}
function vai(v, { id = null } = {}) {
  if (v !== 'cliente' && !VISTE.some(x => x[0] === v)) v = 'home';
  const qui = history.state || {};
  if (qui.foglio) history.replaceState({ vista: v, id, da: true }, '', indirizzo(v, id));      // la finestra lascia il posto alla pagina
  else if (qui.vista !== v || (qui.id || null) !== id) {
    history.replaceState({ ...qui, y: scrollY }, '');
    history.pushState({ vista: v, id, da: true }, '', indirizzo(v, id));
  }
  const cambia = () => { vista = v; idVista = id; disegna(); scrollTo(0, 0); };
  if (pref.animazioni !== false && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(cambia);
  else cambia();
}
const indietro = () => history.state?.da ? history.back() : vai('progetti');

/* ---------- home ---------- */
function benvenuto() {
  return `<div class="scheda vuoto" style="padding:56px 24px;max-width:560px;margin:8vh auto">
    <div style="width:56px;margin:0 auto 18px">${LOGO}</div><b style="font-size:22px">Benvenuto in Dashboard</b>
    <p>Collega il repository dei dati per ritrovare ore, progetti e conti su tutti i tuoi dispositivi.</p>
    <div class="azioni" style="justify-content:center;margin-top:22px">
      <button class="btn primario grande" data-vai="impostazioni">Collega GitHub</button>
      <button class="btn grande" data-az="nuovo-committente">Parti da zero</button></div></div>`;
}

function home() {
  const cc = M.committentiAttivi(stato);
  if (!cc.length) return benvenuto();
  const oggi = M.oggi(), meseOra = M.meseDi(oggi), mese = ui.meseHome && ui.meseHome < meseOra ? ui.meseHome : meseOra, scorso = M.spostaMesi(mese, -1);
  const tot = M.totali(stato, M.voci(stato, { dal: mese + '-01', al: M.fineMese(mese) }));
  const totScorso = M.totali(stato, M.voci(stato, { dal: scorso + '-01', al: M.fineMese(scorso) }));

  /* una scheda per committente: le sue ore del mese e i suoi clienti, nient'altro */
  const schedaCommittente = c => {
    const t = tot.committenti[c.id] || { ore: 0, valore: 0 };
    const righe = M.progettiDi(stato, c.id).map(p => ({ p, t: tot.progetti[p.id] })).filter(x => x.t)
      .sort((a, b) => b.t.ore - a.t.ore || b.t.valore - a.t.valore);
    const max = Math.max(1, ...righe.map(x => x.t.ore));
    return `<section class="scheda comm ${classeC(c.id)}">
      <header><h2>${pallino(c.id)} ${esc(c.nome)}</h2><button class="btn piccolo" data-az="nuova" data-c="${c.id}">${ic('piu')}Ore</button></header>
      <div class="cifra-c"><span class="num">${h(t.ore)}</span><small>ore</small><b class="num">${eur(t.valore)}</b></div>
      <div class="piccolo muto">A ${M.nomeMese(scorso, false)} erano ${h(totScorso.committenti[c.id]?.ore || 0)} ore</div>
      <div class="lista" style="margin-top:10px">${righe.slice(0, 6).map(({ p, t }) => `<button class="voce" data-az="apri-cliente" data-id="${p.id}" style="grid-template-columns:minmax(0,1fr) auto">
          <span><span class="titolo">${esc(M.etichettaProgetto(p))}</span><div class="avanza fine" style="margin-top:7px"><i style="width:${(t.ore / max * 100).toFixed(1)}%"></i></div></span>
          <span class="destra"><b class="num">${t.ore ? h(t.ore) + ' h' : eur(t.valore)}</b>${t.valore && t.ore ? `<small class="num">${eur(t.valore)}</small>` : ''}</span></button>`).join('')
        || `<div class="niente">Ancora nessuna ora a ${M.nomeMese(mese, false)}</div>`}</div>
      ${righe.length > 6 ? `<button class="btn piccolo" style="margin-top:8px;justify-self:start" data-az="filtra-committente" data-id="${c.id}" data-mese="${mese}">Altri ${righe.length - 6}</button>` : ''}
    </section>`;
  };

  /* la settimana, da lunedì */
  const lun = M.lunedi(oggi), giorni = Array.from({ length: 7 }, (_, i) => M.spostaGiorni(lun, i));
  const perGiorno = giorni.map(g => M.totali(stato, M.voci(stato, { dal: g, al: g })));
  const maxGiorno = Math.max(8, ...perGiorno.map(t => t.ore));
  const oreSettimana = M.arrotonda(perGiorno.reduce((s, t) => s + t.ore, 0)), oreOggi = perGiorno[giorni.indexOf(oggi)].ore;
  const colonne = giorni.map((g, i) => {
    const t = perGiorno[i];
    const pezzi = cc.filter(c => t.committenti[c.id]?.ore > 0)
      .map(c => `<i class="${classeC(c.id)}" style="height:${(t.committenti[c.id].ore / maxGiorno * 100).toFixed(1)}%"></i>`).join('');
    const etichetta = `${M.dataLunga(g)}: ${t.ore ? h(t.ore) + ' ore' : 'niente'}`;
    return `<button class="col ${g === oggi ? 'oggi' : ''}" data-az="apri-giorno" data-data="${g}" title="${esc(etichetta)}" aria-label="${esc(etichetta)}">
      <span class="tot num">${t.ore ? h(t.ore) : ''}</span><span class="pila-ore">${pezzi}</span><span class="gi">${M.GIORNI[M.daChiave(g).getDay()][0].toUpperCase()}</span></button>`;
  }).join('');

  const ultime = M.voci(stato).slice(0, 6).map(rigaVoce).join('');
  const monti = M.lista(stato.progetti).filter(p => p.attivo && p.monteOre).map(p => ({ p, ...M.contiProgetto(stato, p) }));

  return `<div class="testa"><div><p class="sopra">${M.dataLunga(oggi, true)}</p><h1>${M.nomeMese(mese, mese.slice(0, 4) !== oggi.slice(0, 4))}</h1></div>
      <div class="azioni"><div class="passo"><button data-az="home-mese" data-n="-1" aria-label="Mese precedente" title="Mese precedente">${ic('sx')}</button>
          <button class="etichetta-mese" data-az="scegli-mese" data-per="home" title="Scegli un mese" style="min-width:128px">${M.nomeMese(mese)}</button><button data-az="home-mese" data-n="1" aria-label="Mese successivo" title="Mese successivo" ${mese >= meseOra ? 'disabled' : ''}>${ic('dx')}</button></div>
        ${mese < meseOra ? '<button class="btn" data-az="home-mese" data-n="0">Mese corrente</button>' : ''}
        <div class="in-tutto"><span>${mese === meseOra ? 'In tutto questo mese' : 'In tutto a ' + M.nomeMese(mese, false)}</span><b class="num">${h(tot.ore)} ore · ${eur(tot.valore)}</b></div>
        <button class="btn primario grande nascondi-tel" data-az="nuova">${ic('piu')}Registra ore</button></div></div>
  <div class="pila entra">
    ${promemoria()}
    <div class="griglia g2">${cc.map(schedaCommittente).join('')}</div>
    <div class="griglia g2 sett">
      <section class="scheda settimana"><header style="margin:0"><h2>Questa settimana</h2><b class="num">${h(oreSettimana)} ore</b></header>
        <div class="colonne">${colonne}</div>
        <div class="piccolo muto">${oreOggi ? 'Oggi ' + h(oreOggi) + ' ore.' : 'Oggi ancora niente.'} Tocca un giorno per vedere cosa hai fatto.</div></section>
      <section class="scheda"><header><h2>Ultime attività</h2><button class="btn piccolo" data-vai="attivita">Tutte</button></header>
        <div class="lista">${ultime || '<div class="niente">Registra le prime ore con il tasto +</div>'}</div></section>
    </div>
    <section class="scheda"><header><h2>Ultimi 12 mesi</h2>
        <div class="azioni"><div class="segmenti"><button data-az="grafico" data-v="ore" class="${ui.grafico === 'ore' ? 'su' : ''}">Ore</button><button data-az="grafico" data-v="euro" class="${ui.grafico === 'euro' ? 'su' : ''}">Euro</button></div>
        <button class="btn tondo ${ui.tabella ? 'primario' : ''}" data-az="tabella" aria-label="Mostra come tabella" title="Mostra come tabella">${ic('tabella')}</button></div></header>
      <div class="chiavi" style="margin-bottom:10px">${cc.map(c => `<span class="${classeC(c.id)}"><i></i>${esc(c.nome)}</span>`).join('')}</div>
      <div class="grafico" id="grafico"></div></section>
    ${monti.length ? `<section class="scheda"><header><h2>Pacchetti di ore</h2></header><div class="griglia g2">${monti.map(schedaMonte).join('')}</div></section>` : ''}
  </div>`;
}

const etichetteVoce = v => {
  const l = M.lavoroDellaVoce(prog(v.progetto), v);
  return (l ? `<span class="etichetta-f">${esc(l.nome)}</span>` : '') + (v.formazione ? '<span class="etichetta-f">Formazione</span>' : '') + (v.ticket ? `<span class="etichetta-f">Ticket ${esc(v.ticket)}</span>` : '')
    + (M.vaInserita(stato, v) ? '<span class="etichetta-f inserire">Da inserire</span>' : '') + (v.contatto ? `<b style="font-weight:600">${esc(v.contatto)}</b> · ` : '');
};
/* A colpo d'occhio: già in fattura (non si tocca più a cuor leggero) oppure ancora da fatturare. */
function segnoFattura(v) {
  if (v.fattura) { const f = stato.fatture[v.fattura]; return `<small class="segno fatt">Fatturata${M.esiste(f) && f.numero ? ' · n. ' + esc(f.numero) : ''}</small>`; }
  const p = prog(v.progetto);
  if (M.lavoroDellaVoce(p, v)) return '<small class="segno">Prezzo fisso</small>';
  if (p?.sospeso) return '<small class="segno">In sospeso</small>';
  return M.valoreVoce(stato, v) > 0 ? '<small class="segno da">Da fatturare</small>' : '';
}
const destraVoce = (v, val) => (M.oreMancanti(v) ? '<span class="stato attesa">Ore da inserire</span>'
  : `<b class="num">${v.ore ? h(v.ore) + ' h' : eur(val)}</b>${pref.conImporti && val && v.ore ? `<small class="num">${eur(val)}</small>` : ''}`) + segnoFattura(v);
function rigaVoce(v) {
  const p = prog(v.progetto), val = M.valoreVoce(stato, v);
  return `<button class="voce" data-az="apri-voce" data-id="${v.id}">${pallino(p?.committente)}
    <span><span class="titolo">${esc(M.etichettaProgetto(p))} <span class="muto" style="font-weight:450">· ${M.dataVicina(v.data)}</span></span>
    <span class="testo">${etichetteVoce(v)}${esc(v.descr || '')}</span>${v.note ? `<span class="nota">${esc(v.note)}</span>` : ''}</span>
    <span class="destra">${destraVoce(v, val)}</span></button>`;
}
const STATI_FISSO = { saldato: ['bene', 'Saldato'], parziale: ['attesa', 'Pagato in parte'], aperto: ['serio', 'Da incassare'] };
const contiInParole = x => `${eur(x.incassato)} di ${eur(x.importo)}${x.residuo ? ` · mancano ${eur(x.residuo)}` : ''}${x.resaOraria ? ` · ${h(x.ore)} ore, ${eur(x.resaOraria)}/h` : ''}`;
function schedaFisso(x) {
  const p = x.progetto, l = x.lavoro, [cl, nome] = STATI_FISSO[x.pagamento];
  return `<button class="voce ${classeC(p.committente)}" data-az="apri-lavoro" data-p="${p.id}" data-l="${l.id}" style="grid-template-columns:minmax(0,1fr) auto">
    <span><span class="titolo">${esc(p.nome)}</span><span class="testo">${esc(l.nome)}</span>
      <div class="avanza" style="margin:9px 0 6px"><i style="width:${x.importo ? Math.min(100, x.incassato / x.importo * 100).toFixed(1) : 0}%"></i></div>
      <span class="piccolo muto num">${contiInParole(x)}</span></span>
    <span class="destra"><span class="stato ${cl}">${nome}</span><small>${l.finito ? 'Lavoro finito' : 'In corso'}</small></span></button>`;
}
function schedaMonte(x) {
  const p = x.p, finito = x.monteResiduo <= 0;
  return `<button class="voce ${classeC(p.committente)}" data-az="apri-cliente" data-id="${p.id}" style="grid-template-columns:minmax(0,1fr) auto">
    <span><span class="titolo">${esc(M.etichettaProgetto(p))}</span><span class="testo">Pacchetto di ${h(p.monteOre)} ore${p.monteDal ? ' dal ' + M.dataBreve(p.monteDal) : ''}</span>
      <div class="avanza" style="margin:9px 0 6px"><i style="width:${Math.min(100, x.monteUsato / p.monteOre * 100).toFixed(1)}%"></i></div>
      <span class="piccolo muto num">Usate ${h(x.monteUsato)} ore</span></span>
    <span class="destra"><span class="stato ${finito ? 'serio' : x.monteResiduo <= p.monteOre * .2 ? 'attesa' : 'bene'}">${finito ? 'Esaurito' : 'Restano ' + h(x.monteResiduo) + ' h'}</span></span></button>`;
}

/* Le attività segnate senza ore: restano in cima finché non le completi. */
function promemoria() {
  const mancanti = M.senzaOre(stato), inserire = M.daInserire(stato);
  const senzaOre = !mancanti.length ? '' : `<section class="scheda promemoria"><header><h2>${mancanti.length === 1 ? 'Un\'attività senza ore' : mancanti.length + ' attività senza ore'}</h2>
      ${mancanti.length > 3 ? '<button class="btn piccolo" data-az="vedi-senza-ore">Vedi tutte</button>' : ''}</header>
    <p class="piccolo tenue" style="margin:-10px 0 6px">Le hai registrate senza sapere quanto sarebbero durate. Tocca per aggiungere le ore.</p>
    <div class="lista">${mancanti.slice(0, 3).map(rigaVoce).join('')}</div></section>`;
  const daInserire = !inserire.length ? '' : `<section class="scheda promemoria blu"><header style="margin:0"><h2>${inserire.length === 1 ? 'Un\'attività da inserire' : inserire.length + ' attività da inserire'}</h2>
      <button class="btn piccolo" data-az="vedi-da-inserire">Vedi e segna</button></header></section>`;
  return senzaOre + daInserire;
}

/* ---------- grafico a colonne degli ultimi 12 mesi ---------- */
function passoPulito(grezzo) {
  const p = 10 ** Math.floor(Math.log10(Math.max(grezzo, 1e-9)));
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(x => x >= grezzo) || 10 * p;
}
function disegnaGrafico() {
  const el = $('#grafico'); if (!el) return;
  const cc = M.committentiAttivi(stato), serie = M.serieMesi(stato, M.meseDi(M.oggi()), 12);
  const campo = ui.grafico === 'euro' ? 'valore' : 'ore', scrivi = ui.grafico === 'euro' ? v => eur(v) : v => h(v) + ' h';
  if (ui.tabella) {
    el.innerHTML = `<div class="scorri"><table class="tab-dati"><thead><tr><th>Mese</th>${cc.map(c => `<th>${esc(c.nome)}</th>`).join('')}<th>Totale</th></tr></thead><tbody>
      ${serie.slice().reverse().map(r => `<tr><td style="text-transform:capitalize">${M.nomeMese(r.mese)}</td>${cc.map(c => `<td class="${r[campo][c.id] ? '' : 'zero'}">${scrivi(r[campo][c.id] || 0)}</td>`).join('')}<td><b>${scrivi(r[campo + 'Tot'])}</b></td></tr>`).join('')}
      </tbody></table></div>`;
    return;
  }
  const W = Math.max(280, el.clientWidth), H = W < 480 ? 200 : 250, mg = { s: 24, d: 4, g: 26, si: ui.grafico === 'euro' ? 46 : 34 };
  const max = Math.max(1, ...serie.map(r => r[campo + 'Tot'])), passo = passoPulito(max / 4), cima = Math.ceil(max / passo) * passo;
  const banda = (W - mg.si - mg.d) / serie.length, spess = Math.min(24, Math.max(8, banda * .56));
  const y = v => mg.s + (H - mg.s - mg.g) * (1 - v / cima), base = y(0);
  const tacche = Array.from({ length: Math.round(cima / passo) + 1 }, (_, i) => M.arrotonda(i * passo));
  const iMax = serie.reduce((m, r, i) => r[campo + 'Tot'] > serie[m][campo + 'Tot'] ? i : m, 0);
  const griglia = tacche.map(t => `<line class="${t ? 'griglia-y' : 'base'}" x1="${mg.si}" x2="${W - mg.d}" y1="${y(t)}" y2="${y(t)}"/>
    <text x="${mg.si - 8}" y="${y(t) + 4}" text-anchor="end">${ui.grafico === 'euro' ? M.scriviEuro(t, false) : h(t)}</text>`).join('');
  const colonne = serie.map((r, i) => {
    const x = mg.si + banda * i + (banda - spess) / 2, cx = x + spess / 2;
    let sotto = 0;
    const presenti = cc.filter(c => r[campo][c.id] > 0);
    const pezzi = presenti.map((c, k) => {
      const yb = y(sotto) - (k ? 2 : 0), yt = y(sotto += r[campo][c.id]), ultimo = k === presenti.length - 1, rg = ultimo ? Math.min(4, Math.max(0, (yb - yt) / 2)) : 0;
      if (yb - yt < .5) return '';
      return `<path class="${classeC(c.id)}" fill="var(--c)" d="M${x},${yb}V${yt + rg}Q${x},${yt} ${x + rg},${yt}H${x + spess - rg}Q${x + spess},${yt} ${x + spess},${yt + rg}V${yb}Z"/>`;
    }).join('');
    const etichetta = M.MESI[Number(r.mese.slice(5)) - 1];
    const cap = r[campo + 'Tot'] > 0 && (i === serie.length - 1 || i === iMax)
      ? `<text class="cap" x="${cx}" y="${y(r[campo + 'Tot']) - 7}" text-anchor="middle">${ui.grafico === 'euro' ? M.scriviEuro(r[campo + 'Tot'], false) : h(r[campo + 'Tot'])}</text>` : '';
    return `<g class="colonna" tabindex="0" data-i="${i}" role="img" aria-label="${esc(M.nomeMese(r.mese) + ': ' + scrivi(r[campo + 'Tot']))}">
      <rect class="zona" x="${mg.si + banda * i + 1}" y="${mg.s - 14}" width="${banda - 2}" height="${base - mg.s + 14}" rx="8"/>${pezzi}${cap}
      <text x="${cx}" y="${H - 7}" text-anchor="middle">${banda >= 30 ? etichetta.slice(0, 3) : etichetta[0].toUpperCase()}</text></g>`;
  }).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="group" aria-label="${ui.grafico === 'euro' ? 'Euro maturati' : 'Ore lavorate'} per mese, ultimi 12 mesi">${griglia}${colonne}</svg><div class="fumetto" hidden></div>`;

  const fumetto = $('.fumetto', el);
  const mostra = g => {
    const i = Number(g.dataset.i), r = serie[i];
    fumetto.innerHTML = `<h4>${M.nomeMese(r.mese)}</h4>` + cc.filter(c => r[campo][c.id]).map(c =>
      `<div class="${classeC(c.id)}"><i></i><span>${esc(c.nome)}</span><b>${scrivi(r[campo][c.id])}</b></div>`).join('') +
      `<div class="tot"><span>Totale</span><b>${scrivi(r[campo + 'Tot'])}</b></div>` +
      (ui.grafico === 'euro' ? `<div class="muto"><span>Ore</span><b>${h(r.oreTot)} h</b></div>` : `<div class="muto"><span>Valore</span><b>${eur(r.valoreTot)}</b></div>`);
    fumetto.hidden = false;
    const cx = mg.si + banda * i + banda / 2, mezza = fumetto.offsetWidth / 2;
    fumetto.style.left = Math.min(W - mezza, Math.max(mezza, cx)) + 'px';
    fumetto.style.top = Math.max(fumetto.offsetHeight + 4, y(r[campo + 'Tot']) - 12) + 'px';
    el.classList.add('puntato'); $$('.colonna', el).forEach(x => x.classList.toggle('qui', x === g));
  };
  const nascondi = () => { fumetto.hidden = true; el.classList.remove('puntato'); };
  $$('.colonna', el).forEach(g => {
    g.addEventListener('pointerenter', () => mostra(g)); g.addEventListener('focus', () => mostra(g));
    g.addEventListener('pointerleave', nascondi); g.addEventListener('blur', nascondi);
    g.addEventListener('click', () => { ui.f = { ...ui.f, periodo: 'mese', mese: serie[Number(g.dataset.i)].mese, committente: '', progetto: '', testo: '' }; vai('attivita'); });
  });
}
let larghezzaVista = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === larghezzaVista) return;
  larghezzaVista = innerWidth; clearTimeout(disegnaGrafico.t); disegnaGrafico.t = setTimeout(disegnaGrafico, 120);
});

/* ---------- attività ---------- */
function intervalloFiltro() {
  const f = ui.f;
  if (f.periodo === 'mese') return { dal: f.mese + '-01', al: M.fineMese(f.mese) };
  if (f.periodo === 'anno') return { dal: f.anno + '-01-01', al: f.anno + '-12-31' };
  if (f.periodo === 'date') return { dal: f.dal || undefined, al: f.al || undefined };
  return {};
}
const elencoFiltrato = () => M.voci(stato, { ...(ui.f.senzaOre ? { senzaOre: true } : ui.f.daInserire ? { daInserire: true } : intervalloFiltro()), committente: ui.f.committente, progetto: ui.f.progetto, testo: ui.f.testo });
const dataPerFile = k => `${Number(k.slice(8))} ${M.MESI[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
function titoloFiltro() {
  const f = ui.f, chi = f.progetto ? M.etichettaProgetto(prog(f.progetto)) : f.committente ? comm(f.committente)?.nome : '';
  const quando = f.senzaOre ? 'da completare' : f.daInserire ? 'da inserire' : f.periodo === 'mese' ? M.nomeMese(f.mese) : f.periodo === 'anno' ? f.anno
    : f.periodo === 'date' && (f.dal || f.al) ? [f.dal && 'dal ' + dataPerFile(f.dal), f.al && 'al ' + dataPerFile(f.al)].filter(Boolean).join(' ') : '';
  return ['Ore', chi, quando].filter(Boolean).join(' ');
}

function attivita() {
  const f = ui.f, cc = M.committentiAttivi(stato), mancanti = M.senzaOre(stato).length;
  if (!mancanti) f.senzaOre = false;
  const seg = (gruppo, valore, nome, extra = '') => `<button data-az="filtro" data-campo="${gruppo}" data-v="${valore}" class="${f[gruppo] === valore ? 'su' : ''}">${extra}${nome}</button>`;
  const opzioni = M.progettiDi(stato, f.committente || null).filter(p => p.attivo || p.id === f.progetto)      // solo i clienti che segui
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
  return `<div class="testa"><div><p class="sopra">Tutto quello che hai registrato</p><h1>Attività</h1></div>
      <div class="azioni nascondi-tel"><button class="btn primario grande" data-az="nuova">${ic('piu')}Registra ore</button></div></div>
  <div class="filtri">
    <div class="segmenti" ${f.senzaOre || f.daInserire ? 'style="opacity:.45" title="Con questo filtro il periodo non conta"' : ''}>${seg('periodo', 'mese', 'Mese')}${seg('periodo', 'anno', 'Anno')}${seg('periodo', 'tutto', 'Tutto')}${seg('periodo', 'date', 'Date')}</div>
    ${f.periodo === 'mese' || f.periodo === 'anno' ? `<div class="passo"><button data-az="periodo-passo" data-n="-1" aria-label="Precedente">${ic('sx')}</button>
      ${f.periodo === 'mese' ? `<button class="etichetta-mese" data-az="scegli-mese" data-per="attivita" title="Scegli un mese">${M.nomeMese(f.mese)}</button>` : `<span>${f.anno}</span>`}<button data-az="periodo-passo" data-n="1" aria-label="Successivo">${ic('dx')}</button></div>` : ''}
    ${f.periodo === 'date' ? `<input type="date" class="ingresso" data-filtro="dal" value="${f.dal}" aria-label="Dal"><input type="date" class="ingresso" data-filtro="al" value="${f.al}" aria-label="Al">` : ''}
    <div class="segmenti">${seg('committente', '', 'Tutti')}${cc.map(c => seg('committente', c.id, esc(c.nome), pallino(c.id))).join('')}</div>
    <select class="ingresso" data-filtro="progetto" aria-label="Progetto"><option value="">Tutti i progetti</option>
      ${opzioni.map(p => `<option value="${p.id}" ${f.progetto === p.id ? 'selected' : ''}>${esc(M.etichettaProgetto(p))}</option>`).join('')}</select>
    ${mancanti ? `<button class="chip ${f.senzaOre ? 'su' : ''}" data-az="filtro-senza-ore" style="--c:var(--attenzione)">Senza ore <b class="num">${mancanti}</b></button>` : ''}
    ${M.daInserire(stato).length || f.daInserire ? `<button class="chip ${f.daInserire ? 'su' : ''}" data-az="filtro-da-inserire" style="--c:var(--blu)">Da inserire <b class="num">${M.daInserire(stato).length}</b></button>` : ''}
    <input type="search" class="ingresso cerca" data-filtro="testo" value="${esc(f.testo)}" placeholder="Cerca in attività, ticket e note…" aria-label="Cerca">
  </div>
  <div id="risultati">${risultati()}</div>`;
}

function risultati() {
  const elenco = elencoFiltrato(), tot = M.totali(stato, elenco);
  const perProgetto = Object.entries(tot.progetti).sort((a, b) => b[1].ore - a[1].ore || b[1].valore - a[1].valore);
  const giorni = [];
  for (const v of elenco) { if (giorni.at(-1)?.data !== v.data) giorni.push({ data: v.data, voci: [] }); giorni.at(-1).voci.push(v); }
  // quando si guardano più mesi insieme, ogni mese comincia con la sua fascia
  const meseDi = g => g.data.slice(0, 7), piuMesi = new Set(giorni.map(meseDi)).size > 1;
  const stacco = m => { const t = M.totali(stato, elenco.filter(v => v.data.startsWith(m)));
    return `<div class="stacco-mese"><h3>${M.nomeMese(m)}</h3><b class="num">${h(t.ore)} ore${t.valore ? ' · ' + eur(t.valore) : ''}</b></div>`; };
  const lista = giorni.map((g, i) => `${piuMesi && meseDi(g) !== (i ? meseDi(giorni[i - 1]) : '') ? stacco(meseDi(g)) : ''}<section class="giorno"><header><span>${M.dataLunga(g.data, g.data.slice(0, 4) !== M.oggi().slice(0, 4))}</span>
      <span class="num">${h(M.arrotonda(g.voci.reduce((s, v) => s + (v.ore || 0), 0)))} h</span></header>
      <div class="lista tessere sul-piano">${g.voci.map(rigaVoceGiorno).join('')}</div></section>`).join('');
  const blocco = ui.f.daInserire && elenco.length ? `<div class="scheda promemoria blu" style="margin-bottom:16px;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap">
      <span>Attività ancora da inserire. Aprine una per spegnere «Da inserire», oppure segnale tutte insieme.</span>
      <button class="btn primario" data-az="segna-inserite">Segna tutte come inserite</button></div>` : '';
  return `${blocco}<section class="scheda">
      <div class="somma"><div class="voce-s"><span>Ore</span><div class="grande num">${h(tot.ore)}<small>h</small></div></div>
        ${pref.conImporti ? `<div class="voce-s"><span>Valore</span><b class="num">${eur(tot.valore)}</b></div>` : ''}
        <div class="voce-s"><span>Attività</span><b class="num">${tot.voci}</b></div><div class="voce-s"><span>Giorni</span><b class="num">${tot.giorni}</b></div>
        <div style="flex:1"></div>
        <div class="azioni"><button class="btn" data-az="copia-tabella" ${elenco.length ? '' : 'disabled'} title="Copia la tabella: si incolla in Excel o in una mail">${ic('copia')}Copia tabella</button>
          <button class="btn" data-az="copia-riepilogo" ${elenco.length ? '' : 'disabled'} title="Copia un riepilogo a parole">${ic('testo')}Riepilogo</button>
          <button class="btn primario" data-az="excel" ${elenco.length ? '' : 'disabled'}>${ic('giu')}Excel</button></div></div>
      <div class="riga" style="margin-top:16px;justify-content:space-between;align-items:flex-start;gap:16px">
        <div class="chips">${perProgetto.map(([id, t]) => `<button class="chip ${classeC(prog(id)?.committente)} ${ui.f.progetto === id ? 'su' : ''}" data-az="filtra-progetto-qui" data-id="${id}">${pallino(prog(id)?.committente)}${esc(M.etichettaProgetto(prog(id)))} <b class="num">${t.ore ? h(t.ore) + ' h' : eur(t.valore)}</b></button>`).join('')}</div></div>
    </section>
    ${lista || `<div class="scheda vuoto" style="margin-top:16px"><b>Nessuna attività</b>Cambia periodo o filtri, oppure registra delle ore.</div>`}`;
}
function rigaVoceGiorno(v) {
  const p = prog(v.progetto), val = M.valoreVoce(stato, v);
  return `<button class="voce" data-az="apri-voce" data-id="${v.id}">${pallino(p?.committente)}
    <span><span class="titolo">${esc(M.etichettaProgetto(p))}</span>
    <span class="testo">${etichetteVoce(v)}${esc(v.descr || '')}</span>${v.note ? `<span class="nota">${esc(v.note)}</span>` : ''}</span>
    <span class="destra">${destraVoce(v, val)}</span></button>`;
}

function esporta(come, pid, mese) {
  const elenco = pid ? M.voci(stato, { progetto: pid, ...(mese ? { dal: mese + '-01', al: M.fineMese(mese) } : {}) }) : elencoFiltrato();
  const titolo = pid ? 'Ore ' + M.etichettaProgetto(prog(pid)) + (mese ? ' ' + M.nomeMese(mese) : '') : titoloFiltro();
  const conMinuti = elenco.length > 0 && elenco.every(v => comm(prog(v.progetto)?.committente)?.conMinuti);
  const conTicket = elenco.some(v => v.ticket || comm(prog(v.progetto)?.committente)?.conTicket);
  const tab = M.tabellaAttivita(stato, elenco, { conImporti: pref.conImporti, conMinuti, conTicket });
  if (come === 'tabella') return copia(M.tabellaInTesto(tab), 'Tabella copiata');
  if (come === 'riepilogo') return copia(M.riepilogoInTesto(stato, elenco, titolo, { conImporti: pref.conImporti }), 'Riepilogo copiato');
  const tot = M.totali(stato, elenco);
  const riepilogo = {
    nome: 'Riepilogo', intestazioni: ['Cliente', 'Ore', ...(pref.conImporti ? ['Importo €'] : [])], tipi: ['testo', 'ore', ...(pref.conImporti ? ['euro'] : [])],
    righe: Object.entries(tot.progetti).sort((a, b) => b[1].ore - a[1].ore).map(([id, t]) => [M.etichettaProgetto(prog(id)), t.ore, ...(pref.conImporti ? [t.valore] : [])]),
  };
  scarica(creaXlsx([{ nome: 'Attività', ...tab }, riepilogo]), titolo.replace(/[\\/:*?"<>|]/g, ' ') + '.xlsx');
  avvisa('Excel scaricato: ' + titolo);
}

/* ---------- progetti ---------- */
const senzaAccenti = x => (x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/* Cosa mostra l'elenco dei progetti: senza ricerca segue Attivi / Disattivati / Tutti; scrivendo, cerca tra tutti. */
function progettiVisibili() {
  const c = comm(ui.tabProgetti), tutti = M.progettiDi(stato, c.id), q = senzaAccenti(ui.cercaProgetti);
  const mostrati = q ? tutti.filter(p => senzaAccenti(M.etichettaProgetto(p)).includes(q)) : tutti.filter(p => ui.quali === 'tutti' || (ui.quali === 'spenti') === !p.attivo);
  return { c, tutti, q, mostrati, uguale: q ? tutti.find(p => senzaAccenti(p.nome) === q) : null };
}
function listaProgetti() {
  const { c, q, mostrati, uguale } = progettiVisibili(), scritto = ui.cercaProgetti.trim();
  const riga = p => {
    const k = M.contiProgetto(stato, p), lavori = M.lavoriDi(p);
    const pastiglie = lavori.map(l => { const kl = M.contiLavoro(stato, p, l); return `<span class="stato ${STATI_FISSO[kl.pagamento][0]}">${esc(l.nome)} · ${eur(l.importo || 0)}</span>`; }).join('');
    return `<div class="prog ${p.attivo ? '' : 'spento'} ${classeC(p.committente)}">
      <button type="button" class="interruttore" role="switch" aria-checked="${!!p.attivo}" data-az="attiva" data-id="${p.id}" aria-label="${p.attivo ? 'Disattiva' : 'Attiva'} ${esc(p.nome)}"></button>
      <button type="button" class="corpo" data-az="apri-cliente" data-id="${p.id}"><b>${esc(M.etichettaProgetto(p))}</b>
        <span class="piccolo tenue">Tariffa ${eur(M.tariffaDi(stato, p))}/h${p.monteOre ? ` · pacchetto ${h(p.monteOre)} ore` : ''}${p.sospeso ? ' · in sospeso' : ''}${p.attivo ? '' : ' · disattivato'}</span>
        ${pastiglie ? `<span class="chips" style="gap:6px;margin-top:4px">${pastiglie}</span>` : ''}</button>
      <div class="numeri"><b class="num">${h(k.ore)} h</b> <span class="piccolo muto">${k.ultima ? '· ' + M.dataVicina(k.ultima).toLowerCase() : '· mai usato'}</span></div>
      <button type="button" class="btn piccolo nascondi-tel" data-az="apri-cliente" data-id="${p.id}">Apri</button></div>`;
  };
  const aggiungi = q && !uguale ? `<button type="submit" form="fNuovoProgetto" class="voce" style="grid-template-columns:auto minmax(0,1fr);margin-top:6px">${ic('piu')}
      <span><span class="titolo">Aggiungi «${esc(scritto)}» a ${esc(c.nome)}</span><span class="testo">${mostrati.length ? 'Non è tra questi? ' : 'Nessun cliente con questo nome. '}Premi Invio o tocca qui per crearlo.</span></span></button>` : '';
  if (!mostrati.length && !aggiungi) return `<div class="vuoto"><b>${ui.quali === 'spenti' ? 'Nessun cliente disattivato' : 'Nessun cliente ' + (ui.quali === 'attivi' ? 'attivo' : '')}</b>${ui.quali === 'spenti' ? 'Quelli che spegni con l\'interruttore finiscono qui, pronti da riaccendere.' : 'Scrivi il nome qui sopra e premi Invio.'}</div>`;
  return mostrati.map(riga).join('') + aggiungi;
}
function progetti() {
  const cc = M.committentiAttivi(stato);
  if (!cc.length) return benvenuto();
  if (!comm(ui.tabProgetti) || comm(ui.tabProgetti).vuoto || comm(ui.tabProgetti).soloFatture) ui.tabProgetti = (cc.some(x => x.id === pref.committente) ? pref.committente : cc[0].id);
  const { c, tutti } = progettiVisibili();
  return `<div class="testa"><div><p class="sopra">I clienti che segui: scegli quali compaiono quando registri</p><h1>Progetti</h1></div></div>
  <div class="filtri"><div class="segmenti">${cc.map(x => `<button data-az="tab-progetti" data-id="${x.id}" class="${x.id === c.id ? 'su' : ''}">${pallino(x.id)}${esc(x.nome)}</button>`).join('')}</div>
    <div class="segmenti">${[['attivi', 'Attivi', tutti.filter(p => p.attivo).length], ['spenti', 'Disattivati', tutti.filter(p => !p.attivo).length], ['tutti', 'Tutti', tutti.length]]
      .map(([v, nome, n]) => `<button data-az="quali-progetti" data-v="${v}" class="${ui.quali === v ? 'su' : ''}">${nome} <span class="muto num">${n}</span></button>`).join('')}</div></div>
  <section class="scheda ${classeC(c.id)}">
    <form class="aggiungi" id="fNuovoProgetto"><input type="search" class="ingresso" id="nuovoProgetto" value="${esc(ui.cercaProgetti)}" placeholder="Cerca o aggiungi un cliente…" autocomplete="off" enterkeyhint="done">
      <button class="btn primario" type="submit">${ic('piu')}<span class="nascondi-tel">Aggiungi</span></button></form>
    <div id="listaProgetti">${listaProgetti()}</div>
  </section>
  <p class="piccolo muto" style="padding:14px 6px 0">Scrivi nella barra per cercare un cliente, anche tra i disattivati. Se non esiste, lo aggiungi da lì. Per un lavoro a corpo (una proposta, un'offerta a prezzo fisso) apri il cliente e premi «Aggiungi» in «Lavori a prezzo fisso».</p>`;
}

/* ---------- la pagina di un cliente: tutto quello che lo riguarda in un posto ---------- */
function cliente(id) {
  const p = prog(id);
  if (!M.esiste(p)) return `<div class="scheda vuoto"><b>Cliente non trovato</b><button class="btn" data-vai="progetti" style="margin-top:12px">Vai ai progetti</button></div>`;
  const c = comm(p.committente), k = M.contiProgetto(stato, p), mese = M.meseDi(M.oggi());
  const tutte = M.voci(stato, { progetto: id }), delMese = M.totali(stato, tutte.filter(v => M.meseDi(v.data) === mese));
  const aperte = M.daFatturare(stato, p.committente).filter(v => v.progetto === id);          // le stesse voci (stessi oggetti) di `tutte`
  const lavori = M.lavoriDi(p).map(l => ({ progetto: p, lavoro: l, ...M.contiLavoro(stato, p, l) }));
  const q = M.quadroCliente(stato, p), plurale = (n, uno, tanti) => `${n} ${n === 1 ? uno : tanti}`;
  const monte = p.monteOre ? schedaMonte({ p, ...k }) : '';
  const gruppi = [];
  for (const v of tutte) { const m = M.meseDi(v.data); if (gruppi.at(-1)?.mese !== m) gruppi.push({ mese: m, voci: [] }); gruppi.at(-1).voci.push(v); }
  if (ui.clienteMese.id !== id || !gruppi.some(g => g.mese === ui.clienteMese.mese)) ui.clienteMese = { id, mese: '' };
  const filtro = ui.clienteMese.mese, visibili = filtro ? gruppi.filter(g => g.mese === filtro) : gruppi;
  const riga = v => { const val = M.valoreVoce(stato, v); return `<div class="voce cliccabile ${v.fattura ? 'fatturata' : ''}" data-az="apri-voce" data-id="${v.id}" role="button" tabindex="0" style="grid-template-columns:44px minmax(0,1fr) auto auto">
      <span class="muto piccolo num">${M.dataBreve(v.data).slice(0, 5)}</span>
      <span><span class="testo" style="color:var(--ink)">${etichetteVoce(v)}${esc(v.descr || '')}</span>${v.note ? `<span class="nota">${esc(v.note)}</span>` : ''}</span>
      <span class="destra">${destraVoce(v, val)}</span>
      <button class="btn tondo" data-az="duplica" data-id="${v.id}" title="Duplica: nuova attività uguale, con la data di oggi" aria-label="Duplica">${ic('copia')}</button></div>`; };
  return `<div class="testa"><div><button class="btn piccolo" data-az="indietro" style="margin-bottom:14px">${ic('sx')}Indietro</button>
        <p class="sopra" style="display:flex;align-items:center;gap:8px">${pallino(p.committente)}${esc(c?.nome || '')}${p.attivo ? '' : ' · non attivo'}</p>
        <h1 style="text-transform:none">${esc(M.etichettaProgetto(p))}</h1></div>
      <div class="azioni"><button class="btn grande" data-az="apri-progetto" data-id="${id}">Modifica</button>
        <button class="btn primario grande" data-az="nuova" data-c="${p.committente}" data-p="${id}">${ic('piu')}Ore</button></div></div>
  <div class="pila entra ${classeC(p.committente)}">
    <div class="quadro">
      <h3 class="fascia">In tutto</h3>
      <div class="terna quattro tre">
        <div><span>Lavoro in tutto</span><b class="num">${eur(q.valore)}</b><small class="num">${q.lavori ? `${eur(q.valoreOre)} a ore · ${eur(q.valoreLavori)} a prezzo fisso` : `tutto a ore, a ${eur(M.tariffaDi(stato, p))}/h`}</small></div>
        <div><span>Ore in tutto</span><b class="num">${h(q.ore)}</b><small class="num">${k.ultima ? `ultima: ${M.dataVicina(k.ultima).toLowerCase()} · ${h(delMese.ore)} ore a ${M.nomeMese(mese, false)}` : 'nessuna attività'}</small></div>
        <div><span>Lavori a prezzo fisso</span><b class="num">${q.lavori}</b><small class="num">${q.lavori ? eur(q.valoreLavori) + ' in tutto' : 'nessuno finora'}</small></div>
      </div>
      <h3 class="fascia">Da fatturare</h3>
      <div class="terna quattro tre">
        <div class="${q.daFatturare ? 'manca' : ''}"><span>Da fatturare in tutto</span><b class="num">${eur(q.daFatturare)}</b><small>${q.daFatturareOre && q.daFatturareLavori ? 'ore di assistenza + lavori a prezzo fisso' : q.daFatturareOre ? 'solo ore di assistenza' : q.daFatturareLavori ? 'solo lavori a prezzo fisso' : q.sospeso ? 'le ore sono in sospeso' : 'niente: è tutto fatturato'}</small></div>
        ${p.sospeso ? `<div><span>Ore in sospeso</span><b class="num">${eur(q.sospeso)}</b><small class="num">${h(q.oreSospese)} ore · fuori dal da fatturare</small></div>`
          : `<div><span>Ore di assistenza</span><b class="num">${eur(q.daFatturareOre)}</b><small class="num">${q.attivitaDaFatturare ? `${h(q.oreDaFatturare)} ore · ${plurale(q.attivitaDaFatturare, 'attività', 'attività')}` : 'tutte fatturate'}</small></div>`}
        <div><span>Lavori a prezzo fisso</span><b class="num">${eur(q.daFatturareLavori)}</b><small>${q.lavoriDaFatturare ? 'su ' + plurale(q.lavoriDaFatturare, 'lavoro', 'lavori') : q.lavori ? 'tutti fatturati' : 'nessun lavoro'}</small></div>
      </div>
      <div class="gia"><span>Già fatturato <b class="num">${eur(q.fatturato)}</b>${q.oreFatturate ? ` <small class="num">di cui ${h(q.oreFatturate)} ore</small>` : ''}</span>
        <span>Incassato <b class="num">${eur(q.incassato)}</b></span><span>Da incassare <b class="num">${eur(q.daIncassare)}</b></span></div>
    </div>
    <section class="scheda"><header><h2>Lavori a prezzo fisso</h2><button class="btn piccolo" data-az="nuovo-lavoro" data-p="${id}">${ic('piu')}Aggiungi</button></header>
      ${lavori.length || monte ? `<div class="griglia g2">${lavori.map(schedaFisso).join('')}${monte}</div>`
        : '<div class="niente">Nessuno. Aggiungine uno per una configurazione o un lavoro a corpo: le ore di assistenza restano a parte.</div>'}</section>
    <section class="scheda"><header><h2>${filtro ? 'Attività di ' + M.nomeMese(filtro) : 'Tutte le attività'}</h2><div class="azioni filtri" style="margin:0">
        <select class="ingresso" data-cliente-mese aria-label="Mese" style="text-transform:capitalize"><option value="">Tutti i mesi</option>
          ${gruppi.map(g => `<option value="${g.mese}" ${g.mese === filtro ? 'selected' : ''}>${M.nomeMese(g.mese)}</option>`).join('')}</select>
        <button class="btn piccolo" data-az="copia-tabella" data-p="${id}" data-mese="${filtro}" ${tutte.length ? '' : 'disabled'}>${ic('copia')}Copia tabella</button>
        <button class="btn piccolo" data-az="copia-riepilogo" data-p="${id}" data-mese="${filtro}" ${tutte.length ? '' : 'disabled'}>${ic('testo')}Riepilogo</button>
        <button class="btn piccolo" data-az="excel" data-p="${id}" data-mese="${filtro}" ${tutte.length ? '' : 'disabled'}>${ic('giu')}Excel</button></div></header>
      ${visibili.map(g => { const t = M.totali(stato, g.voci), daF = M.arrotonda(g.voci.filter(v => aperte.includes(v)).reduce((s, v) => s + M.valoreVoce(stato, v), 0));
        return `<div class="sezione mese"><h3>${M.nomeMese(g.mese)} <span class="muto dopo">${daF ? 'da fatturare ' + eur(daF) : p.sospeso ? 'in sospeso' : t.valore ? 'tutto fatturato' : 'niente da fatturare'}</span></h3><b class="num">${h(t.ore)} ore${t.valore ? ' · ' + eur(t.valore) : ''}</b></div>
        <div class="lista tessere">${g.voci.map(riga).join('')}</div>`; }).join('') || '<div class="niente">Ancora nessuna attività. Usa «+ Ore» qui sopra.</div>'}
    </section>
  </div>`;
}

/* ---------- economia ---------- */
const STATI_MESE = { vuoto: ['', '—'], chiuso: ['', 'Chiuso'], corso: ['corso', 'In corso'], daFatturare: ['serio', 'Da fatturare'],
  parziale: ['attesa', 'Fatturato in parte'], fatturato: ['bene', 'Fatturato'], sospeso: ['', 'In sospeso'] };
function economia() {
  if (!M.committentiAttivi(stato).length && !M.committenti(stato).length) return benvenuto();
  const anni = M.anniConDati(stato);
  if (!anni.includes(ui.anno)) ui.anno = anni.at(-1);
  const e = M.economia(stato, ui.anno), t = e.totale, meseOggi = M.meseDi(M.oggi());
  const cc = M.committenti(stato).filter(c => !c.soloFatture || e.committenti[c.id].fatture || e.committenti[c.id].daIncassare);
  const attivi = cc.filter(c => !c.soloFatture);
  const rigaFattura = f => `<div class="voce cliccabile" data-az="apri-fattura" data-id="${f.id}" role="button" tabindex="0">${pallino(f.committente)}
    <span><span class="titolo">${f.numero ? 'N. ' + esc(f.numero) + ' · ' : ''}${M.dataBreve(f.data)} <span class="muto" style="font-weight:450">· ${esc(comm(f.committente)?.nome || '')}</span></span>
      <span class="testo">${esc(f.descr || (f.righe || []).map(r => r.descrizione).join(' · '))}</span>
      <button class="stato ${f.pagata ? 'bene' : 'attesa'}" data-az="paga" data-id="${f.id}" style="margin-top:6px" title="Tocca per cambiare">${f.pagata ? 'Pagata' + (f.dataPagamento ? ' il ' + M.dataBreve(f.dataPagamento) : '') : 'Da incassare · tocca quando ti pagano'}</button></span>
    <span class="destra"><b class="num">${eur(M.totaleFattura(f))}</b><small class="num">netto ${eur(f.imponibile)}</small></span></div>`;

  /* i clienti in sospeso di un committente: lavoro registrato, ma tenuto fuori dal da fatturare */
  const sospesi = c => {
    const righe = M.progettiDi(stato, c.id).filter(p => p.sospeso).map(p => ({ p, t: M.totali(stato, M.voci(stato, { progetto: p.id }).filter(v => !v.fattura)) })).filter(x => x.t.valore > 0);
    if (!righe.length) return '';
    return `<div class="sezione"><h3>In sospeso</h3><b class="num muto">${eur(e.committenti[c.id].sospeso)}</b></div>
      <div class="lista">${righe.map(({ p, t }) => `<button class="voce" data-az="apri-cliente" data-id="${p.id}" style="grid-template-columns:minmax(0,1fr) auto">
        <span><span class="titolo">${esc(p.nome)}</span><span class="testo">${h(t.ore)} ore registrate · fuori dal da fatturare finché non decidi</span></span><b class="num muto">${eur(t.valore)}</b></button>`).join('')}</div>`;
  };

  /* un riquadro per committente: fatturato netto, IVA e bollo, incassato; poi cosa resta da fatturare e da incassare */
  const blocco = c => {
    const k = e.committenti[c.id];
    const mesiAperti = e.mesi.filter(r => r.committenti[c.id].daFatturare > 0).reverse();
    const fissiAperti = M.prezziFissi(stato, c.id).filter(x => x.daFatturare > 0);
    const daIncassare = M.fatture(stato, { committente: c.id }).filter(f => !f.pagata);
    const totFatturare = M.arrotonda(k.daFatturare + k.daFatturareFissi);
    return `<section class="scheda comm ${classeC(c.id)}">
      <header><h2>${pallino(c.id)} ${esc(c.nome)}</h2><span class="muto piccolo">Anno ${ui.anno}</span></header>
      <div class="terna"><div><span>Fatturato netto</span><b class="num">${eur(k.imponibile)}</b><small class="num">incassato ${eur(k.incassatoNetto)}</small></div>
        <div><span>IVA e bollo</span><b class="num">${eur(k.iva + k.bollo)}</b><small class="num">incassato ${eur(k.incassatoIva)}</small></div>
        <div><span>Fatturato totale</span><b class="num">${eur(k.totale)}</b><small class="num">incassato ${eur(k.incassato)}</small></div></div>
      <p class="piccolo muto" style="margin-top:10px">${k.fatture === 1 ? '1 fattura' : k.fatture + ' fatture'} · netto a ore ${eur(k.aOre)} · a corpo ${eur(k.aCorpo)}${k.altro ? ' · rimborsi ' + eur(k.altro) : ''}</p>
      ${c.soloFatture ? '' : `
      <div class="sezione"><h3>Da fatturare</h3><b class="num">${eur(totFatturare)}</b></div>
      <div class="lista">${mesiAperti.map(r => { const x = r.committenti[c.id]; return `<button class="voce" data-az="apri-mese" data-c="${c.id}" data-mese="${r.mese}" style="grid-template-columns:minmax(0,1fr) auto">
          <span><span class="titolo" style="text-transform:capitalize">${M.nomeMese(r.mese, false)}${r.mese === meseOggi ? '<span class="muto" style="font-weight:450;text-transform:none"> · in corso</span>' : ''}</span>
            <span class="testo">Tocca per vedere cosa c'è dentro</span></span><b class="num">${eur(x.daFatturare)}</b></button>`; }).join('')}
        ${fissiAperti.map(x => `<button class="voce" data-az="apri-lavoro" data-p="${x.progetto.id}" data-l="${x.lavoro.id}" style="grid-template-columns:minmax(0,1fr) auto">
          <span><span class="titolo">${esc(x.progetto.nome)}</span><span class="testo">${esc(x.lavoro.nome)} · prezzo fisso</span></span><b class="num">${eur(x.daFatturare)}</b></button>`).join('')}
        ${totFatturare ? '' : '<div class="niente">Niente da fatturare</div>'}</div>
      ${totFatturare ? `<button class="btn primario" style="margin-top:10px;justify-self:start" data-az="prepara" data-c="${c.id}">Prepara la fattura</button>` : ''}`}
      ${sospesi(c)}
      <div class="sezione"><h3>Da incassare</h3><b class="num">${eur(k.daIncassare)}</b></div>
      <div class="lista">${daIncassare.map(rigaFattura).join('') || '<div class="niente">Nessuna fattura in attesa di pagamento</div>'}</div>
    </section>`;
  };

  const mesi = e.mesi.filter(r => r.mese <= meseOggi || attivi.some(c => r.committenti[c.id].stato !== 'vuoto')).reverse();
  const cellaMese = (r, c) => {
    const x = r.committenti[c.id], [cl, nome] = STATI_MESE[x.stato];
    return `<td>${x.maturato || x.ore ? `<button class="link-mese num" data-az="apri-mese" data-c="${c.id}" data-mese="${r.mese}">${eur(x.maturato)}</button>` : '<span class="muto">—</span>'}<div class="piccolo muto">${x.ore ? h(x.ore) + ' ore' : '&nbsp;'}</div></td>
      <td style="text-align:left;padding-left:12px">${x.stato === 'vuoto' ? '' : `<span class="stato nudo ${cl}">${nome}</span>`}</td>`;
  };
  const colonne = [['Fatturato netto', k => eur(k.imponibile)], ['di cui a ore', k => eur(k.aOre)], ['di cui a corpo', k => eur(k.aCorpo)], ['IVA e bollo', k => eur(k.iva + k.bollo)],
    ['Fatturato totale', k => eur(k.totale)], ['Incassato netto', k => eur(k.incassatoNetto)], ['Incassato IVA e bollo', k => eur(k.incassatoIva)], ['Incassato totale', k => eur(k.incassato)],
    ['Da incassare', k => eur(k.daIncassare)], ['Da fatturare', k => eur(k.daFatturare + k.daFatturareFissi)]];
  const rigaConto = (nome, k, cl = '') => `<tr class="${cl}"><td>${nome}</td>${colonne.map(([, f]) => `<td>${f(k)}</td>`).join('')}</tr>`;
  const fissi = M.prezziFissi(stato), elencoFatture = M.fatture(stato, { anno: ui.anno });

  return `<div class="testa"><div><p class="sopra">Cosa hai fatturato, cosa resta da fatturare e da incassare</p><h1>Economia</h1></div>
      <div class="azioni"><div class="passo"><button data-az="anno-passo" data-n="-1" aria-label="Anno precedente" ${ui.anno <= anni[0] ? 'disabled' : ''}>${ic('sx')}</button><span style="min-width:60px">${ui.anno}</span>
        <button data-az="anno-passo" data-n="1" aria-label="Anno successivo" ${ui.anno >= anni.at(-1) ? 'disabled' : ''}>${ic('dx')}</button></div></div></div>
  <div class="pila entra">
    <section class="scheda"><header><h2>Il ${ui.anno} in tutto</h2><span class="muto piccolo">${t.fatture} fatture emesse</span></header>
      <div class="terna incassi">
        ${[['Fatturato netto', 'i tuoi compensi', t.imponibile, t.incassatoNetto, t.daIncassareNetto],
           ['IVA e bollo', `IVA ${eur(t.iva)} · bollo ${eur(t.bollo)}`, t.iva + t.bollo, t.incassatoIva, t.daIncassareIva],
           ['Fatturato totale', t.altro ? 'compresi rimborsi ' + eur(t.altro) : 'netto + IVA e bollo', t.totale, t.incassato, t.daIncassare]]
          .map(([nome, sotto, valore, inc, da]) => `<div><span>${nome}</span><b class="num">${eur(valore)}</b><small class="num">${sotto}</small>
            <div class="avanza fine" style="--c:var(--bene);margin:10px 0 8px"><i style="width:${valore ? Math.min(100, inc / valore * 100).toFixed(1) : 0}%"></i></div>
            <div class="coppia"><span>Incassato</span><b class="num">${eur(inc)}</b></div>
            <div class="coppia"><span>Da incassare</span><b class="num ${da ? '' : 'muto'}">${eur(da)}</b></div></div>`).join('')}
      </div>
      <div class="terna" style="margin-top:10px">
        <div><span>Netto a ore</span><b class="num">${eur(t.aOre)}</b><small>le ore fatturate</small></div>
        <div><span>Netto a corpo</span><b class="num">${eur(t.aCorpo)}</b><small>prezzi fissi, offerte, premi</small></div>
        <div><span>Da fatturare</span><b class="num">${eur(t.daFatturare + t.daFatturareFissi)}</b><small>lavoro non ancora in fattura${t.sospeso ? ' · in sospeso ' + eur(t.sospeso) : ''}</small></div>
      </div>
    </section>
    <div class="griglia ${attivi.length === 3 ? 'g3' : 'g2'}">${attivi.map(blocco).join('')}</div>
    <section class="scheda"><header><h2>Fatture del ${ui.anno}</h2><button class="btn piccolo" data-az="nuova-fattura">${ic('piu')}Aggiungi a mano</button></header>
      <div class="lista">${elencoFatture.map(rigaFattura).join('') || `<div class="niente">Nessuna fattura registrata.</div>`}</div></section>
    <section class="scheda"><header><h2>Ore registrate, mese per mese</h2><span class="muto piccolo">Quanto valgono le ore di ogni mese e se sono già in fattura. Tocca un importo per il dettaglio</span></header><div class="scorri"><table class="tab-dati">
      <thead><tr><th>Mese</th>${attivi.map(c => `<th>${pallino(c.id)} ${esc(c.nome)}</th><th></th>`).join('')}</tr></thead>
      <tbody>${mesi.map(r => `<tr><td style="text-transform:capitalize;vertical-align:top">${M.nomeMese(r.mese, false)}</td>${attivi.map(c => cellaMese(r, c)).join('')}</tr>`).join('') || `<tr><td colspan="9" class="zero">Nessun dato per il ${ui.anno}</td></tr>`}</tbody></table></div></section>
    <section class="scheda"><header><h2>Lavori a prezzo fisso</h2><span class="muto piccolo">Si aggiungono dalla pagina del cliente</span></header>
      <div class="griglia g2">${fissi.map(schedaFisso).join('') || '<div class="niente">Nessun lavoro a prezzo fisso</div>'}</div></section>
    <section class="scheda"><header><h2>Per committente, ${ui.anno}</h2></header><div class="scorri"><table class="tab-dati">
      <thead><tr><th></th>${colonne.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead>
      <tbody>${cc.map(c => rigaConto(pallino(c.id) + esc(c.nome), e.committenti[c.id])).join('')}${rigaConto('Totale', t, 'totale')}</tbody></table></div>
      <p class="piccolo muto" style="margin-top:12px">Fatturato totale = netto + IVA e bollo (+ eventuali rimborsi). L'incassato è diviso allo stesso modo: quello che conta per te è l'incassato netto.</p></section>
  </div>`;
}

/* La scelta del mese: tutti i mesi, anno per anno, con le ore di ognuno. `per` dice chi l'ha chiesta (home o attivita). */
function apriSceltaMese(per) {
  const ora = M.meseDi(M.oggi()), scelto = per === 'home' ? (ui.meseHome && ui.meseHome < ora ? ui.meseHome : ora) : ui.f.mese;
  const ore = {};
  for (const v of M.lista(stato.voci)) ore[M.meseDi(v.data)] = (ore[M.meseDi(v.data)] || 0) + (v.ore || 0);
  const primo = Object.keys(ore).sort()[0] || ora, anni = [];
  for (let a = Number(ora.slice(0, 4)); a >= Number(primo.slice(0, 4)); a--) anni.push(a);
  apriFoglio(`<div class="foglio" id="fMesi">${testaFoglio('Scegli il mese')}
    <div class="corpo-f">${anni.map(a => `<div><div class="sezione"><h3>${a}</h3></div><div class="mesi-griglia">${M.MESI.map((nome, i) => {
        const m = `${a}-${String(i + 1).padStart(2, '0')}`, futuro = per === 'home' && m > ora;
        return `<button type="button" class="chip ${m === scelto ? 'su' : ''}" data-az="mese-scelto" data-per="${per}" data-mese="${m}" ${futuro ? 'disabled' : ''}>
          <span style="text-transform:capitalize">${nome.slice(0, 3)}</span><small class="num">${ore[m] ? h(M.arrotonda(ore[m])) + ' h' : '—'}</small></button>`; }).join('')}</div></div>`).join('')}
    </div></div>`);
}

/* Cosa hai fatto in un giorno: le attività, divise per committente, con le frecce per passare al giorno prima o dopo. */
function apriGiorno(data) {
  const elenco = M.voci(stato, { dal: data, al: data }).reverse(), tot = M.totali(stato, elenco);
  const riga = v => { const p = prog(v.progetto), val = M.valoreVoce(stato, v); return `<button class="voce" data-az="apri-voce" data-id="${v.id}">${pallino(p?.committente)}
      <span><span class="titolo">${esc(M.etichettaProgetto(p))}</span><span class="testo">${etichetteVoce(v)}${esc(v.descr || '')}</span>${v.note ? `<span class="nota">${esc(v.note)}</span>` : ''}</span>
      <span class="destra">${destraVoce(v, val)}</span></button>`; };
  const gruppi = M.committentiAttivi(stato).map(c => ({ c, voci: elenco.filter(v => prog(v.progetto)?.committente === c.id) })).filter(g => g.voci.length);
  apriFoglio(`<div class="foglio" id="fGiorno">${testaFoglio(`<span style="text-transform:capitalize">${M.dataLunga(data, true)}</span>`)}
    <div class="corpo-f">
      <div class="riga" style="justify-content:space-between"><div class="passo"><button type="button" data-az="apri-giorno" data-data="${M.spostaGiorni(data, -1)}" aria-label="Giorno prima">${ic('sx')}</button>
          <span style="min-width:96px">${M.dataVicina(data)}</span><button type="button" data-az="apri-giorno" data-data="${M.spostaGiorni(data, 1)}" aria-label="Giorno dopo">${ic('dx')}</button></div>
        <b class="num" style="font-size:18px">${h(tot.ore)} ore${pref.conImporti && tot.valore ? ' · ' + eur(tot.valore) : ''}</b></div>
      ${gruppi.map(g => { const t = M.totali(stato, g.voci); return `<div><div class="sezione"><h3>${pallino(g.c.id)} ${esc(g.c.nome)}</h3><b class="num">${h(t.ore)} ore</b></div>
        <div class="lista">${g.voci.map(riga).join('')}</div></div>`; }).join('') || '<div class="niente">Niente registrato in questo giorno.</div>'}
    </div>
    <footer><span class="spazio"></span><button type="button" class="btn primario grande" data-az="nuova" data-data="${data}">${ic('piu')}Registra ore per questo giorno</button></footer></div>`);
}

/* Il dettaglio di un mese per un committente: cliente per cliente, attività per attività. */
function apriMese(c, mese) {
  const co = comm(c), elenco = M.voci(stato, { committente: c, dal: mese + '-01', al: M.fineMese(mese) }), tot = M.totali(stato, elenco);
  const x = M.economia(stato, mese.slice(0, 4)).mesi[Number(mese.slice(5)) - 1].committenti[c];
  /* il recap: le attività del mese ancora da fatturare, una riga per cliente come va in fattura */
  const aperte = M.daFatturare(stato, c).filter(v => M.meseDi(v.data) === mese);
  const righe = M.righeFattura(stato, c, aperte.length ? aperte : elenco.filter(v => M.valoreVoce(stato, v) > 0 && !prog(v.progetto)?.sospeso));
  const k = M.calcolaFattura(co, M.arrotonda(righe.reduce((s, r) => s + r.importo, 0)));
  const oreRecap = M.arrotonda(righe.reduce((s, r) => s + (r.unita === 'HH' ? r.quantita : 0), 0));
  const sospese = elenco.filter(v => prog(v.progetto)?.sospeso && !v.fattura), totSospese = M.totali(stato, sospese);
  const gruppi = Object.entries(tot.progetti).sort((a, b) => M.etichettaProgetto(prog(a[0])).localeCompare(M.etichettaProgetto(prog(b[0])), 'it'));
  const riga = v => { const val = M.valoreVoce(stato, v); return `<button type="button" class="voce" data-az="apri-voce" data-id="${v.id}" style="grid-template-columns:44px minmax(0,1fr) auto">
      <span class="muto piccolo num">${M.dataBreve(v.data).slice(0, 5)}</span><span class="testo" style="color:var(--ink)">${etichetteVoce(v)}${esc(v.descr || '')}</span>
      <span class="destra">${destraVoce(v, val)}</span></button>`; };
  const conto = (nome, v, forte = false) => v || forte ? `<div class="${forte ? 'forte' : ''}"><span>${nome}</span><b class="num">${eur(v)}</b></div>` : '';
  apriFoglio(`<div class="foglio ${classeC(c)}" id="fMese" style="--larg:720px">${testaFoglio(`<span style="text-transform:capitalize">${M.nomeMese(mese)}</span> · ${esc(co.nome)}`)}
    <div class="corpo-f">
      <div class="terna"><div><span>Ore del mese</span><b class="num">${h(tot.ore)}</b><small class="num">${M.oreInMinuti(tot.ore)} minuti</small></div>
        <div><span>Già fatturato</span><b class="num">${eur(x.fatturato)}</b></div><div><span>Da fatturare</span><b class="num">${eur(x.daFatturare)}</b></div></div>
      ${righe.length ? `<div><div class="sezione"><h3>${aperte.length ? 'Recap per la fattura' : 'Recap del mese, già fatturato'}</h3>
          <button type="button" class="btn piccolo" data-az="mese-copia" data-c="${c}" data-mese="${mese}">${ic('copia')}Copia tutte</button></div>
        <div class="righe-f"><div class="riga-f senza testa-f"><span style="text-align:left">Descrizione</span><span>Q.tà</span><span>Prezzo</span><span>Importo</span></div>
          ${righe.map(r => `<div class="riga-f senza"><button type="button" class="descr" data-az="pr-copia-una" data-testo="${esc(r.descrizione)}" title="Tocca per copiare">${esc(r.descrizione)}</button>
            <span class="num">${h(r.quantita)}${r.unita ? ' ' + r.unita : ''}</span><span class="num">${eur(r.prezzo)}</span><b class="num">${eur(r.importo)}</b></div>`).join('')}</div>
        <div class="conti-f" style="margin-top:12px">${conto(`Netto${oreRecap ? ' · ' + h(oreRecap) + ' ore, ' + M.oreInMinuti(oreRecap) + ' minuti' : ''}`, k.imponibile, true)}${conto('IVA', k.iva)}${conto('Bollo', k.bollo)}${conto('Totale fattura', k.totale, true)}</div></div>`
        : '<div class="niente">Nessuna attività da mettere in fattura in questo mese.</div>'}
      ${sospese.length ? `<p class="piccolo muto">In sospeso, fuori dalla fattura: ${h(totSospese.ore)} ore (${[...new Set(sospese.map(v => prog(v.progetto).nome))].map(esc).join(', ')}).</p>` : ''}
      <details class="piega"><summary>Il dettaglio, per te · ${elenco.length} attività</summary>
        ${gruppi.map(([id, t]) => `<div class="sezione" style="margin-top:12px"><button type="button" class="link-mese" data-az="apri-cliente" data-id="${id}" style="font-size:15px">${esc(M.etichettaProgetto(prog(id)))}</button><b class="num">${h(t.ore)} ore · ${eur(t.valore)}</b></div>
          <div class="lista">${elenco.filter(v => v.progetto === id).reverse().map(riga).join('')}</div>`).join('') || '<div class="niente">Nessuna attività in questo mese</div>'}
      </details>
    </div>
    <footer><button type="button" class="btn" data-az="vedi-mese" data-c="${c}" data-mese="${mese}">Apri in Attività</button><span class="spazio"></span>
      ${x.daFatturare > 0 ? `<button type="button" class="btn primario grande" data-az="prepara" data-c="${c}">Prepara la fattura</button>` : ''}</footer></div>`);
}

/* ---------- prepara la fattura: le righe pronte da copiare, poi la registri ---------- */
let prepara = null;
function apriPrepara(c) {
  const fineScorso = M.fineMese(M.spostaMesi(M.meseDi(M.oggi()), -1));
  const numeri = M.fatture(stato, { anno: M.oggi().slice(0, 4) }).map(f => parseInt(f.numero, 10)).filter(Number.isFinite);
  prepara = { c, finoA: M.daFatturare(stato, c).some(v => v.data <= fineScorso) ? fineScorso : M.oggi(), fuori: new Set(), lavori: new Set(),
    numero: numeri.length ? String(Math.max(...numeri) + 1) : '', data: M.oggi() };
  disegnaPrepara();
}
const testoLavoro = x => (comm(x.progetto.committente)?.rigaCorpo || '{cliente} - {lavoro}').replaceAll('{cliente}', x.progetto.nome).replaceAll('{lavoro}', x.lavoro.nome);
function contiPrepara() {
  const co = comm(prepara.c), righe = M.righeFattura(stato, prepara.c, M.daFatturare(stato, prepara.c, prepara.finoA));
  const fissi = M.prezziFissi(stato, prepara.c).filter(x => x.daFatturare > 0);
  const scelte = righe.filter(r => !prepara.fuori.has(r.voci[0])), scelteFissi = fissi.filter(x => prepara.lavori.has(x.progetto.id + '|' + x.lavoro.id));
  const netto = M.arrotonda(scelte.reduce((s, r) => s + r.importo, 0) + scelteFissi.reduce((s, x) => s + x.daFatturare, 0));
  return { co, righe, fissi, scelte, scelteFissi, ...M.calcolaFattura(co, netto) };
}
function disegnaPrepara() {
  const k = contiPrepara();
  const riga = (acceso, azione, chiave, descr, q, prezzo, importo) => `<div class="riga-f ${acceso ? '' : 'spenta'}">
      <button type="button" class="interruttore" role="switch" aria-checked="${acceso}" data-az="${azione}" data-k="${chiave}" aria-label="Metti in fattura"></button>
      <button type="button" class="descr" data-az="pr-copia-una" data-testo="${esc(descr)}" title="Tocca per copiare">${esc(descr)}</button>
      <span class="num">${q}</span><span class="num">${eur(prezzo)}</span><b class="num">${eur(importo)}</b></div>`;
  apriFoglio(`<form class="foglio ${classeC(prepara.c)}" id="fPrepara" style="--larg:760px" novalidate>${testaFoglio('Prepara la fattura · ' + esc(k.co.nome))}
    <div class="corpo-f">
      <label class="campo" style="max-width:240px"><span>Lavoro fatto fino al</span><input type="date" id="prFino" value="${prepara.finoA}"></label>
      <div><div class="sezione"><h3>Righe da copiare</h3><button type="button" class="btn piccolo" data-az="pr-copia" ${k.imponibile ? '' : 'disabled'}>${ic('copia')}Copia tutte</button></div>
        <div class="righe-f"><div class="riga-f testa-f"><span></span><span>Descrizione</span><span>Q.tà</span><span>Prezzo</span><span>Importo</span></div>
          ${k.righe.map(r => riga(!prepara.fuori.has(r.voci[0]), 'pr-riga', r.voci[0], r.descrizione, h(r.quantita) + (r.unita ? ' ' + r.unita : ''), r.prezzo, r.importo)).join('')}
          ${k.fissi.map(x => riga(prepara.lavori.has(x.progetto.id + '|' + x.lavoro.id), 'pr-lavoro', x.progetto.id + '|' + x.lavoro.id, testoLavoro(x), '1', x.daFatturare, x.daFatturare)).join('')}
          ${k.bollo ? `<div class="riga-f"><span></span><button type="button" class="descr" data-az="pr-copia-una" data-testo="Costo del bollo">Costo del bollo</button><span class="num">1</span><span class="num">${eur(k.bollo)}</span><b class="num">${eur(k.bollo)}</b></div>` : ''}
        </div>
        ${k.righe.length || k.fissi.length ? '<p class="piccolo muto" style="margin-top:8px">Tocca una descrizione per copiarla. Con l\'interruttore togli una riga da questa fattura: resterà da fatturare.</p>' : '<div class="niente">Fino a questa data non c\'è lavoro da fatturare.</div>'}</div>
      <div class="totale-f"><span class="tenue num">Netto ${eur(k.imponibile)}${k.iva ? ' + IVA ' + eur(k.iva) : ''}${k.bollo ? ' + bollo ' + eur(k.bollo) : ''}</span><b class="num">${eur(k.totale)}</b></div>
      <div><div class="sezione"><h3>Quando l'hai emessa, registrala</h3></div>
        <div class="due">${campo('prNumero', 'Numero', prepara.numero, 'inputmode="numeric"')}<label class="campo"><span>Data</span><input type="date" id="prData" value="${prepara.data}"></label></div>
        <p class="piccolo muto" style="margin-top:8px">Le attività di queste righe risulteranno fatturate e la fattura andrà tra quelle da incassare.</p></div>
    </div>
    <footer><button type="button" class="btn" data-az="chiudi">Chiudi</button><span class="spazio"></span>
      <button class="btn primario grande" type="submit" ${k.imponibile ? '' : 'disabled'}>Registra la fattura</button></footer></form>`);
}
const tieniPrepara = () => { if ($('#prNumero')) { prepara.numero = $('#prNumero').value.trim(); prepara.data = $('#prData').value; } };
function registraPrepara() {
  tieniPrepara();
  const k = contiPrepara(), c = prepara.c, { numero, data } = prepara;
  if (!k.imponibile) return;
  if (!M.dataValida(data)) { $('#prData').focus(); return avvisa('Controlla la data'); }
  const id = M.nuovoId('f');
  const righe = [...k.scelte.map(r => ({ descrizione: r.descrizione, quantita: r.quantita, unita: r.unita, prezzo: r.prezzo, importo: r.importo })),
    ...k.scelteFissi.map(x => ({ descrizione: testoLavoro(x), quantita: 1, unita: '', prezzo: x.daFatturare, importo: x.daFatturare }))];
  salva('fatture', { id, committente: c, numero, data, descr: '', imponibile: k.imponibile, iva: k.iva, bollo: k.bollo, altro: 0, pagata: false, dataPagamento: null, righe, note: '' });
  let quante = 0;
  for (const r of k.scelte) for (const vid of r.voci) { salva('voci', { ...stato.voci[vid], fattura: id }); quante++; }
  for (const x of k.scelteFissi) {
    const p = prog(x.progetto.id);
    scriviLavori(p, M.lavoriDi(p).map(l => l.id !== x.lavoro.id ? l
      : { ...l, tranche: [...(l.tranche || []), { id: M.nuovoId('t'), importo: x.daFatturare, data, pagata: false, nota: numero ? 'Fattura n. ' + numero : '', fattura: id }] }));
  }
  chiudiFoglio(); disegna(); avvisa(`Fattura registrata · ${quante} attività segnate come fatturate`);
}
/* Una fattura pagata (o tornata da incassare) porta con sé le tranche dei lavori a prezzo fisso che contiene. */
function allineaTranche(f) {
  for (const p of M.lista(stato.progetti)) {
    if (!M.lavoriDi(p).some(l => (l.tranche || []).some(t => t.fattura === f.id && !!t.pagata !== !!f.pagata))) continue;
    scriviLavori(p, M.lavoriDi(p).map(l => ({ ...l, tranche: (l.tranche || []).map(t => t.fattura === f.id ? { ...t, pagata: !!f.pagata } : t) })));
  }
}
/* Togliere una fattura rimette «da fatturare» quello che conteneva. */
function sganciaFattura(id) {
  const voci = M.lista(stato.voci).filter(v => v.fattura === id);
  voci.forEach(v => salva('voci', { ...v, fattura: null }));
  for (const p of M.lista(stato.progetti)) {
    if (M.lavoriDi(p).some(l => (l.tranche || []).some(t => t.fattura === id))) scriviLavori(p, M.lavoriDi(p).map(l => ({ ...l, tranche: (l.tranche || []).filter(t => t.fattura !== id) })));
  }
  return voci.map(v => v.id);
}

/* ---------- impostazioni ---------- */
function impostazioni() {
  const tutti = M.committenti(stato), cc = tutti.filter(c => !c.soloFatture), soli = tutti.filter(c => c.soloFatture);
  return `<div class="testa"><div><p class="sopra">Committenti, tariffe e sincronizzazione</p><h1>Impostazioni</h1></div></div>
  <div class="pila" style="max-width:760px">
    <section class="scheda"><header><h2>Committenti</h2><button class="btn piccolo" data-az="nuovo-committente">${ic('piu')}Nuovo</button></header>
      <div class="lista">${cc.map(c => `<button class="voce" data-az="apri-committente" data-id="${c.id}">${pallino(c.id)}
        <span><span class="titolo">${esc(c.nome)}</span><span class="testo">${eur(c.tariffa)}/h${c.tariffaFormazione ? ` · formazione ${eur(c.tariffaFormazione)}/h` : ''} · ${c.iva ? 'IVA ' + h(c.iva) + '%' : 'senza IVA'}${c.bollo ? ` · bollo ${eur(c.bollo)}` : ''}</span></span>
        <span class="destra"><span class="btn piccolo">Modifica</span></span></button>`).join('') || '<div class="vuoto">Nessun committente</div>'}</div>
      ${soli.length ? `<p class="piccolo muto" style="margin-top:12px">Solo nelle fatture, non più seguiti: ${soli.map(c => `<button data-az="apri-committente" data-id="${c.id}" style="text-decoration:underline">${esc(c.nome)}</button>`).join(', ')}</p>` : ''}</section>
    <section class="scheda"><header><h2>Sincronizzazione</h2><span class="stato ${collegato() ? 'bene' : ''}">${collegato() ? 'Collegato' : 'Solo su questo dispositivo'}</span></header>
      <p class="tenue" style="margin-bottom:14px">I dati stanno in un repository privato del tuo GitHub: così li ritrovi uguali su computer, iPad e iPhone. Il token resta solo su questo dispositivo.</p>
      <form id="fGit" class="pila" style="gap:12px"><div class="due"><label class="campo"><span>Utente GitHub</span><input id="gUtente" value="${esc(git.utente)}" autocomplete="off" autocapitalize="off"></label>
        <label class="campo"><span>Repository dei dati</span><input id="gRepo" value="${esc(git.repo)}" autocomplete="off" autocapitalize="off"></label></div>
        <label class="campo"><span>Token</span><input id="gToken" type="password" autocomplete="off" placeholder="${git.token ? '•••••• salvato su questo dispositivo' : 'github_pat_…'}"></label>
        <div class="azioni"><button class="btn primario" type="submit">${collegato() ? 'Aggiorna collegamento' : 'Collega'}</button>
          ${collegato() ? '<button class="btn" type="button" data-az="sincronizza">Sincronizza ora</button><button class="btn pericolo" type="button" data-az="scollega">Scollega</button>' : ''}</div>
        <p class="piccolo" id="esitoGit" role="status"></p>
        <p class="piccolo muto">Il token si crea su <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub ↗</a>: «Fine-grained», solo il repository <b>${esc(git.repo)}</b>, permesso «Contents: Read and write».</p></form></section>
    <section class="scheda"><header><h2>Aspetto</h2></header>
      <div class="segmenti">${[['auto', 'Automatico'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']].map(([v, n]) => `<button data-az="tema" data-v="${v}" class="${pref.tema === v ? 'su' : ''}">${n}</button>`).join('')}</div>
      <label class="spunta" style="display:flex;margin-top:16px"><button type="button" class="interruttore" role="switch" aria-checked="${pref.animazioni !== false}" data-az="animazioni"></button>Animazioni</label></section>
    <section class="scheda"><header><h2>Copia dei dati</h2></header>
      <p class="tenue" style="margin-bottom:14px">Una copia completa in un file, da tenere da parte o da ricaricare su un altro dispositivo.</p>
      <div class="azioni"><button class="btn" data-az="scarica-copia">${ic('giu')}Scarica una copia</button>
        <label class="btn" style="cursor:pointer">Carica una copia<input type="file" id="caricaCopia" accept="application/json,.json" hidden></label></div></section>
    <p class="piccolo muto" style="padding:0 6px">Dashboard ${VERSIONE_APP} · ${M.lista(stato.voci).length} attività, ${M.lista(stato.progetti).length} progetti ·
      <button data-az="aggiorna-app" style="text-decoration:underline">Cerca una versione nuova</button></p>
  </div>`;
}

/* ---------- fogli (finestre) ---------- */
let chiusuraInCorso = false;
function apriFoglio(html) {
  $('#strato').innerHTML = (SOLO ? '' : '<div class="velo" data-az="chiudi"></div>') + html;
  document.documentElement.style.overflow = SOLO ? '' : 'hidden';
  if (!SOLO && !history.state?.foglio && !chiusuraInCorso) history.pushState({ ...history.state, foglio: true }, '');
}
/* Toglie la finestra dallo schermo e basta. */
function togliFoglio() {
  $('#strato').innerHTML = ''; bozza = null; prepara = null; document.documentElement.style.overflow = '';
}
/* Chiude la finestra e torna al passo precedente della cronologia (quello della pagina sotto). */
function chiudiFoglio() {
  if (SOLO) return;
  togliFoglio();
  if (history.state?.foglio) { chiusuraInCorso = true; history.back(); }
}
const foglioAperto = () => !!$('#strato .foglio');
const testaFoglio = titolo => `<header><h2>${titolo}</h2><button type="button" class="btn tondo" data-az="chiudi" aria-label="Chiudi">${ic('x')}</button></header>`;
const campo = (id, nome, valore = '', extra = '') => `<label class="campo"><span>${nome}</span><input id="${id}" value="${esc(valore ?? '')}" autocomplete="off" ${extra}></label>`;
const numero = v => v == null || v === '' ? '' : String(v).replace('.', ',');

/* --- registra ore / modifica attività --- */
function apriVoce(dati = {}) {
  const esistente = dati.id ? stato.voci[dati.id] : null, cc = M.committentiAttivi(stato);
  const pre = esistente || (dati.copiaDi ? stato.voci[dati.copiaDi] : null);          // da dove arrivano i campi già compilati
  if (!cc.length) { avvisa('Prima crea un committente'); return vai('impostazioni'); }
  const p = prog(pre?.progetto || dati.progetto), lavoroPre = pre ? M.lavoroDellaVoce(p, pre) : null;
  if (dati.committente && !comm(dati.committente)) delete dati.committente;
  const preferito = comm(pref.committente) && !comm(pref.committente).vuoto ? pref.committente : cc[0].id;
  bozza = {
    id: esistente?.id || null, data: esistente?.data || dati.data || M.oggi(),
    committente: p?.committente || dati.committente || preferito, progetto: p?.id || null,
    lavoro: esistente ? (lavoroPre?.id || null) : pre ? (lavoroPre && !lavoroPre.finito ? lavoroPre.id : null) : (p ? M.ultimoLavoro(stato, p) : null),
    formazione: !!pre?.formazione, nuovoProgetto: false, inserita: !!esistente?.inserita,
    bloccato: !!p && (!!pre || !!dati.progetto),          // attività già di un cliente: si modifica solo l'attività
  };
  apriFoglio(`<form class="foglio" id="fVoce" novalidate>
    <header><h2>${bozza.id ? 'Modifica attività' : dati.copiaDi ? 'Duplica attività' : 'Registra ore'}</h2>${SOLO ? '<a class="btn piccolo chiaro" href="./" target="_blank" rel="noopener">Apri Dashboard ↗</a>'
      : `<button type="button" class="btn tondo" data-az="chiudi" aria-label="Chiudi">${ic('x')}</button>`}</header>
    <div class="corpo-f">
      ${esistente?.fattura ? (() => { const ft = stato.fatture[esistente.fattura]; return `<div class="avvertenza"><b>Già in fattura${M.esiste(ft) && ft.numero ? ' n. ' + esc(ft.numero) + ' del ' + M.dataBreve(ft.data) : ''}${M.esiste(ft) && ft.pagata ? ', pagata' : ''}.</b>
        Puoi sistemare descrizione, ticket e note. Se cambi ore, importo o cliente la fattura resta com'è.</div>`; })() : ''}
      <div><div class="etichetta" id="vQuando" style="margin-bottom:6px"></div>
        <div class="quando"><button type="button" class="btn tondo" data-az="v-giorno" data-n="-1" aria-label="Giorno prima">${ic('sx')}</button>
          <label class="campo"><input type="date" id="vData" value="${bozza.data}" aria-label="Data"></label>
          <button type="button" class="btn tondo" data-az="v-giorno" data-n="1" aria-label="Giorno dopo">${ic('dx')}</button>
          <button type="button" class="btn" data-az="v-oggi">Oggi</button></div></div>
      <div id="vFisso" class="riga" style="justify-content:space-between;gap:12px" hidden></div>
      <div class="segmenti larghi" id="vComm" role="radiogroup" aria-label="Committente"></div>
      <div id="vProgettiBlocco"><div class="etichetta" style="margin-bottom:8px">Progetto</div><div class="chips" id="vProgetti"></div></div>
      <div id="vLavoriBlocco" hidden><div class="etichetta" style="margin-bottom:8px">Queste ore sono</div><div class="chips" id="vLavori"></div></div>
      <div><div class="etichetta" style="margin-bottom:8px">Ore</div>
        <div class="ore-riga"><button type="button" class="btn tondo" data-az="v-ore" data-n="-0.5" aria-label="Mezz'ora in meno">−</button>
          <input class="ingresso" id="vOre" inputmode="decimal" placeholder="0,5" autocomplete="off" enterkeyhint="next" value="${pre?.ore ? h(pre.ore) : ''}" aria-label="Ore">
          <button type="button" class="btn tondo" data-az="v-ore" data-n="0.5" aria-label="Mezz'ora in più">+</button></div>
        <div class="sotto-ore" style="margin-top:10px"><div class="chips">${[0.5, 1, 2, 4, 8].map(n => `<button type="button" class="chip" data-az="v-ore-fisse" data-n="${n}">${h(n)}</button>`).join('')}</div>
          <span class="anteprima num" id="vAnteprima"></span></div></div>
      <label class="campo" id="vContattoCampo" hidden><span>Contatto</span><input id="vContatto" value="${esc(pre?.contatto || '')}" placeholder="Per chi era: il nome dell'azienda" autocomplete="off" enterkeyhint="next" list="vContattiNoti"><datalist id="vContattiNoti"></datalist></label>
      <div id="vModelliBlocco" hidden><div class="etichetta" style="margin-bottom:8px">Attività standard</div><div class="chips" id="vModelli"></div></div>
      <div class="pila" style="gap:8px"><div class="riga" style="align-items:flex-end"><label class="campo"><span>Attività</span><input id="vDescr" value="${esc(pre?.descr || '')}" placeholder="Cosa hai fatto" autocomplete="off" enterkeyhint="done"></label>
          <label class="campo" id="vTicketCampo" style="flex:0 0 112px" hidden><span>Ticket</span><input id="vTicket" value="${esc(pre?.ticket || '')}" placeholder="N." autocomplete="off" enterkeyhint="done"></label></div></div>
      <label class="campo"><span>Note</span><textarea id="vNote" rows="${SOLO ? 1 : 2}" placeholder="Facoltative">${esc(pre?.note || '')}</textarea></label>
      <div class="riga" style="justify-content:space-between;gap:16px;flex-wrap:wrap">
        <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${bozza.formazione}" data-az="v-formazione" id="vFormazione"></button>Formazione</label>
        <label class="campo" style="max-width:190px"><input id="vImporto" inputmode="decimal" placeholder="Importo a corpo €" value="${numero(pre?.importo)}" autocomplete="off" aria-label="Importo a corpo in euro"></label></div>
      <label class="spunta" id="vInseritaBlocco" hidden><button type="button" class="interruttore" role="switch" aria-checked="${!esistente?.inserita}" data-az="v-inserita" id="vInserita"></button>Da inserire</label>
      ${SOLO ? '<div id="vDelGiorno"></div>' : ''}
    </div>
    <footer>${bozza.id ? `<button type="button" class="btn pericolo" data-az="v-elimina">${ic('cestino')}<span class="nascondi-tel">Elimina</span></button>` : ''}<span class="spazio"></span>
      ${bozza.id ? `<button type="button" class="btn" data-az="v-duplica" title="Apre una nuova attività uguale a questa, con la data di oggi">${ic('copia')}Duplica</button>` : ''}
      ${bozza.id || SOLO ? '' : '<button type="button" class="btn" data-az="v-salva-nuova">Salva e nuova</button>'}
      ${bozza.id && SOLO ? '<button type="button" class="btn" data-az="v-annulla">Annulla</button>' : ''}
      <button class="btn primario grande" type="submit">Salva</button></footer></form>`);
  aggiornaFoglioVoce();
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) (bozza.progetto ? $('#vOre') : null)?.focus();
}

function aggiornaFoglioVoce() {
  if (!bozza || !$('#fVoce')) return;
  const cc = M.committentiAttivi(stato);
  $('#vQuando').textContent = (bozza.data === M.oggi() ? 'Oggi · ' : bozza.data === M.spostaGiorni(M.oggi(), -1) ? 'Ieri · ' : '') + M.dataLunga(bozza.data, true);
  $('#vComm').innerHTML = cc.map(c => `<button type="button" role="radio" aria-checked="${c.id === bozza.committente}" class="${c.id === bozza.committente ? 'su' : ''}" data-az="v-comm" data-id="${c.id}">${pallino(c.id)}${esc(c.nome)}</button>`).join('');
  const lista = M.progettiDi(stato, bozza.committente, { soloAttivi: true });
  const scelto = prog(bozza.progetto);
  if (scelto && !lista.some(p => p.id === scelto.id) && scelto.committente === bozza.committente) lista.unshift(scelto);   // una voce vecchia su un progetto ormai spento
  const fisso = !!bozza.bloccato && !!scelto;
  $('#vFisso').hidden = !fisso; $('#vComm').hidden = fisso; $('#vProgettiBlocco').hidden = fisso;
  if (fisso) $('#vFisso').innerHTML = `<span style="display:flex;align-items:center;gap:9px;font-weight:620;font-size:17px;min-width:0">${pallino(scelto.committente)}${esc(M.etichettaProgetto(scelto))}
      <span class="muto" style="font-weight:450;font-size:14px">· ${esc(comm(scelto.committente)?.nome || '')}</span></span><button type="button" class="btn piccolo chiaro" data-az="v-sblocca">Cambia cliente</button>`;
  $('#vProgetti').className = 'chips ' + classeC(bozza.committente);
  $('#vProgetti').innerHTML = lista.map(p => `<button type="button" class="chip ${p.id === bozza.progetto ? 'su' : ''}" data-az="v-progetto" data-id="${p.id}">${esc(M.etichettaProgetto(p))}</button>`).join('') +
    (bozza.nuovoProgetto ? `<input class="ingresso" id="vNuovoProgetto" placeholder="Cerca un cliente, o scrivine uno nuovo" autocomplete="off" style="flex:1 1 220px;padding:8px 13px;border-radius:999px" enterkeyhint="done">
        <div class="trovati" id="vTrovati"></div>`
      : `<button type="button" class="chip tratto" data-az="v-nuovo-progetto">${ic('piu')}Altro cliente</button>`);
  if (bozza.nuovoProgetto) $('#vNuovoProgetto').focus();
  const aperti = scelto ? M.lavoriDi(scelto).filter(l => !l.finito || l.id === bozza.lavoro) : [];
  if (!aperti.some(l => l.id === bozza.lavoro)) bozza.lavoro = null;
  $('#vLavoriBlocco').hidden = !aperti.length;
  $('#vLavori').className = 'chips ' + classeC(bozza.committente);
  $('#vLavori').innerHTML = aperti.length ? `<button type="button" class="chip ${bozza.lavoro ? '' : 'su'}" data-az="v-lavoro" data-id="">Assistenza a ore</button>` +
    aperti.map(l => `<button type="button" class="chip ${l.id === bozza.lavoro ? 'su' : ''}" data-az="v-lavoro" data-id="${l.id}">${esc(l.nome)} <span class="muto" style="font-weight:450">· prezzo fisso</span></button>`).join('') : '';
  $('#vTicketCampo').hidden = !comm(bozza.committente)?.conTicket && !$('#vTicket').value;
  $('#vInseritaBlocco').hidden = !comm(bozza.committente)?.conInserimento;
  $('#vContattoCampo').hidden = !M.aContatti(scelto) && !$('#vContatto').value;
  // i contatti già usati su questo progetto, così lo stesso lead si scrive sempre uguale
  $('#vContattiNoti').innerHTML = M.aContatti(scelto) ? [...new Set(M.voci(stato, { progetto: scelto.id }).map(v => (v.contatto || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'it')).map(n => `<option value="${esc(n)}">`).join('') : '';
  const modelli = scelto?.attivitaStandard || [];
  $('#vModelliBlocco').hidden = !modelli.length && !M.aContatti(scelto);
  $('#vModelli').innerHTML = modelli.map(m => `<button type="button" class="chip" data-az="v-modello">${esc(m)}</button>`).join('')
    + `<button type="button" class="chip tratto" data-az="v-modello-nuovo" title="Scrivi l'attività qui sotto, poi tocca qui per tenerla nell'elenco">${ic('piu')}Aggiungi all'elenco</button>`;
  aggiornaAnteprima(); aggiornaSuggeriti();
  if (SOLO) {
    const delGiorno = M.voci(stato, { dal: bozza.data, al: bozza.data });
    $('#vDelGiorno').innerHTML = delGiorno.length ? `<div class="etichetta" style="margin:6px 0 4px">Già registrate ${bozza.data === M.oggi() ? 'oggi' : 'il ' + M.dataBreve(bozza.data)} · ${h(M.totali(stato, delGiorno).ore)} h</div>
      <div class="lista">${delGiorno.map(rigaVoce).join('')}</div>` : '';
    const mancanti = M.senzaOre(stato).filter(v => v.data !== bozza.data);
    if (mancanti.length) $('#vDelGiorno').innerHTML += `<div class="etichetta" style="margin:14px 0 4px">Senza ore, da completare · ${mancanti.length}</div><div class="lista">${mancanti.slice(0, 6).map(rigaVoce).join('')}</div>`;
  }
}
function aggiornaAnteprima() {
  const el = $('#vAnteprima'); if (!el) return;
  const testo = $('#vOre').value.trim(), ore = M.leggiOre(testo), p = prog(bozza.progetto), importo = M.leggiEuro($('#vImporto').value);
  $('#vOre').parentElement.classList.toggle('errore', !!testo && ore == null);
  if (testo && ore == null) { el.textContent = 'Non capisco: scrivi ad esempio 0,5 oppure 1:30'; return; }
  const pezzi = [];
  if (ore) pezzi.push(ore < 1 || ore % 1 ? `${M.oreInMinuti(ore)} minuti` : `${h(ore)} ${ore === 1 ? 'ora' : 'ore'}`);
  if (importo != null) pezzi.push(`a corpo ${eur(importo)}`);
  else if (ore && p) pezzi.push(bozza.lavoro ? 'già comprese nel prezzo fisso' : `${eur(M.arrotonda(ore * M.tariffaDi(stato, p, bozza.formazione)))} a ${eur(M.tariffaDi(stato, p, bozza.formazione))}/h`);
  el.textContent = pezzi.join(' · ') || (bozza.id ? '' : SOLO ? 'Puoi lasciarle vuote' : 'Non sai ancora quanto? Lasciale vuote, te lo ricordo io');
}
function aggiornaSuggeriti() {
  const el = $('#vSuggeriti'); if (!el) return;
  const attuale = $('#vDescr').value.trim();
  el.innerHTML = bozza.progetto ? M.descrizioniUsate(stato, bozza.progetto, 5).filter(d => d !== attuale)
    .map(d => `<button type="button" class="chip" data-az="v-suggerito" title="${esc(d)}">${esc(d.length > 42 ? d.slice(0, 40) + '…' : d)}</button>`).join('') : '';
  $$('[data-az="v-suggerito"]', el).forEach((b, i) => { b.dataset.testo = M.descrizioniUsate(stato, bozza.progetto, 5).filter(d => d !== attuale)[i]; });
}

function salvaVoce(ancora = false) {
  const testoOre = $('#vOre').value.trim(), ore = M.leggiOre(testoOre), importo = M.leggiEuro($('#vImporto').value);
  const data = $('#vData').value;
  if (!M.dataValida(data)) return avvisa('Controlla la data');
  if (!prog(bozza.progetto)) { $('#vProgetti').animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 240 }); return avvisa('Scegli il progetto'); }
  if (testoOre && ore == null) { $('#vOre').focus(); return avvisa('Ore non valide: scrivi ad esempio 0,5'); }
  const descr = $('#vDescr').value.trim();
  if (!ore && importo == null && !descr) { $('#vDescr').focus(); return avvisa('Senza ore serve almeno l\'attività: le ore le aggiungi dopo'); }
  const v = { ...(bozza.id ? { fattura: stato.voci[bozza.id]?.fattura || null } : {}), id: bozza.id || M.nuovoId('v'), data, progetto: bozza.progetto, lavoro: bozza.lavoro || null, ore: ore || 0, formazione: bozza.formazione,
    importo, descr, ticket: $('#vTicket').value.trim(), contatto: $('#vContatto').value.trim(), note: $('#vNote').value.trim(), inserita: !!bozza.inserita };
  const prima = bozza.id ? stato.voci[bozza.id] : null;
  if (prima?.fattura && (prima.ore !== v.ore || (prima.importo ?? null) !== (v.importo ?? null) || prima.progetto !== v.progetto || !!prima.formazione !== !!v.formazione || (prima.lavoro || null) !== v.lavoro)
    && !confirm(`Questa attività è già nella fattura n. ${stato.fatture[prima.fattura]?.numero || ''}.\nStai cambiando ore, importo o cliente: la fattura resta com'è e i conti potrebbero non tornare più.\n\nSalvare lo stesso?`)) return;
  salva('voci', v);
  pref.committente = bozza.committente; salvaPref();
  const p = prog(v.progetto);
  avvisa(M.oreMancanti(v) ? `Salvato senza ore · ${p.nome} · te lo ricordo io` : `Salvato · ${p.nome} · ${v.ore ? h(v.ore) + ' h' : eur(importo)}`);
  if (SOLO || ancora) { const lavoro = bozza.lavoro; apriVoce({ data, committente: bozza.committente, progetto: ancora ? v.progetto : null }); if (ancora) { bozza.lavoro = lavoro; aggiornaFoglioVoce(); } }
  else chiudiFoglio();
  if (!SOLO) disegna();
}
function eliminaVoce() {
  const v = stato.voci[bozza.id]; if (!v) return;
  if (v.fattura && !confirm(`Questa attività è già nella fattura n. ${stato.fatture[v.fattura]?.numero || ''}.\nEliminarla non cambia la fattura.\n\nEliminare lo stesso?`)) return;
  cancella('voci', v.id); chiudiFoglio();
  if (SOLO) apriVoce({ data: v.data }); else disegna();
  avvisa('Attività eliminata', { nome: 'Annulla', fai: () => { salva('voci', v); SOLO ? aggiornaFoglioVoce() : disegna(); } });
}

/* --- progetto: un cliente, con l'assistenza a ore e i suoi lavori a prezzo fisso --- */
function apriProgetto(id, nuovo = {}) {
  const p = id ? prog(id) : M.nuovoProgetto(nuovo.committente || ui.tabProgetti || M.committentiAttivi(stato)[0]?.id, '', nuovo);
  if (!p) return;
  const cc = M.committentiAttivi(stato), c = comm(p.committente), lavori = M.lavoriDi(p), k = id ? M.contiProgetto(stato, p) : null;
  const rigaLavoro = l => { const kl = M.contiLavoro(stato, p, l), [cl, nome] = STATI_FISSO[kl.pagamento];
    return `<div class="voce cliccabile" data-az="apri-lavoro" data-p="${p.id}" data-l="${l.id}" role="button" tabindex="0" style="grid-template-columns:minmax(0,1fr) auto">
      <span><span class="titolo">${esc(l.nome)}</span><span class="testo num">${contiInParole(kl)}</span></span>
      <span class="destra"><span class="stato ${cl}">${nome}</span><small>${l.finito ? 'Finito' : 'In corso'}</small></span></div>`; };
  apriFoglio(`<form class="foglio ${classeC(p.committente)}" id="fProgetto" data-id="${id || ''}" novalidate>${testaFoglio(id ? esc(p.nome) : 'Nuovo cliente o progetto')}
    <div class="corpo-f">
      ${campo('pNome', 'Nome del cliente o del progetto', p.nome, 'placeholder="Es. Rossi Srl"')}
      <label class="campo"><span>Committente</span><select id="pCommittente">${cc.map(x => `<option value="${x.id}" ${x.id === p.committente ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
      <div><div class="sezione"><h3>Assistenza a ore</h3>${k ? `<span class="muto piccolo num">${h(k.oreAOre)} ore · ${eur(k.valore)}</span>` : ''}</div>
        <div class="due">${campo('pTariffa', 'Tariffa €/h', numero(p.tariffa), `inputmode="decimal" placeholder="${numero(c?.tariffa ?? '')} (del committente)"`)}
          ${campo('pTariffaF', 'Formazione €/h', numero(p.tariffaFormazione), `inputmode="decimal" placeholder="${numero(c?.tariffaFormazione ?? c?.tariffa ?? '')}"`)}</div></div>
      <div><div class="sezione"><h3>Lavori a prezzo fisso</h3><button type="button" class="btn piccolo" data-az="nuovo-lavoro">${ic('piu')}Aggiungi</button></div>
        <div class="lista">${lavori.map(rigaLavoro).join('') || '<div class="niente">Nessuno. Aggiungine uno per una configurazione o un lavoro a corpo: le ore di assistenza restano a parte.</div>'}</div></div>
      <div><div class="sezione"><h3>Pacchetto di ore</h3><span class="muto piccolo">Facoltativo</span></div>
        <div class="due">${campo('pMonte', 'Ore del pacchetto', numero(p.monteOre), 'inputmode="decimal" placeholder="Es. 20"')}
          <label class="campo"><span>Contate dal</span><input type="date" id="pMonteDal" value="${p.monteDal || ''}"></label></div></div>
      <label class="campo"><span>Note</span><textarea id="pNote" rows="2">${esc(p.note || '')}</textarea></label>
      <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${!!p.attivo}" data-az="commuta" id="pAttivo"></button>Attivo: compare quando registri le ore</label>
      <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${!!p.sospeso}" data-az="commuta" id="pSospeso"></button>In sospeso: segno le ore, ma decido dopo come fatturarle</label>
      <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${M.aContatti(p)}" data-az="commuta" id="pContatti"></button>Demo e lead: ogni attività ha il suo contatto, e in fattura esce una riga per contatto</label>
      <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${!!p.rigaPerAttivita}" data-az="commuta" id="pRigaAtt"></button>In fattura una riga per ogni attività (contatto e descrizione)</label>
      <label class="campo"><span>Attività standard, una per riga (facoltative)</span><textarea id="pStandard" rows="3" placeholder="Es. Demo Zoho CRM">${esc((p.attivitaStandard || []).join('\n'))}</textarea></label>
    </div>
    <footer>${id ? `<button type="button" class="btn pericolo" data-az="p-elimina">${ic('cestino')}<span class="nascondi-tel">Elimina</span></button>` : ''}<span class="spazio"></span>
      <button type="button" class="btn" data-az="chiudi">Annulla</button><button class="btn primario grande" type="submit">Salva</button></footer></form>`);
  if (!id && matchMedia('(hover: hover)').matches) $('#pNome').focus();
}
/* Salva il progetto aperto. In silenzio (senza chiudere) quando si sta passando a un suo lavoro. */
function salvaProgetto(inSilenzio = false) {
  const f = $('#fProgetto'), id = f.dataset.id, nome = $('#pNome').value.trim();
  if (!nome) { $('#pNome').focus(); avvisa('Scrivi il nome'); return null; }
  const base = id ? prog(id) : M.nuovoProgetto($('#pCommittente').value, nome);
  const p = { ...base, nome, committente: $('#pCommittente').value,
    tariffa: M.leggiEuro($('#pTariffa').value), tariffaFormazione: M.leggiEuro($('#pTariffaF').value),
    monteOre: M.leggiEuro($('#pMonte').value), monteDal: $('#pMonteDal').value || null,
    note: $('#pNote').value.trim(), attivo: $('#pAttivo').getAttribute('aria-checked') === 'true', sospeso: $('#pSospeso').getAttribute('aria-checked') === 'true', rigaPerAttivita: $('#pRigaAtt').getAttribute('aria-checked') === 'true',
    contatti: $('#pContatti').getAttribute('aria-checked') === 'true' || $('#pRigaAtt').getAttribute('aria-checked') === 'true',
    attivitaStandard: $('#pStandard').value.split('\n').map(x => x.trim()).filter(Boolean) };
  if (M.canonico({ ...p, t: 0 }) !== M.canonico({ ...base, t: 0 }) || !id) salva('progetti', p);
  ui.tabProgetti = p.committente;
  if (!inSilenzio) { chiudiFoglio(); disegna(); avvisa(id ? 'Salvato' : 'Cliente creato'); }
  return p.id;
}
function eliminaProgetto() {
  const id = $('#fProgetto').dataset.id, p = prog(id), quante = M.voci(stato, { progetto: id }).length;
  if (quante) return avvisa(`Ha ${quante} attività registrate: disattivalo invece di eliminarlo`);
  cancella('progetti', id); chiudiFoglio(); disegna();
  avvisa('Eliminato', { nome: 'Annulla', fai: () => { salva('progetti', p); disegna(); } });
}

/* --- lavoro a prezzo fisso dentro un progetto --- */
let trancheBozza = [], tornaAlProgetto = false;
const htmlTranche = () => trancheBozza.map((t, i) => `<div class="tranche" data-i="${i}">
    <input class="ingresso" data-t="importo" inputmode="decimal" placeholder="Importo €" value="${numero(t.importo)}" aria-label="Importo della tranche">
    <input class="ingresso" data-t="data" type="date" value="${t.data || ''}" aria-label="Data della tranche">
    <button type="button" class="chip ${t.pagata ? 'su c-acqua' : ''}" data-az="tranche-pagata" data-i="${i}">${t.pagata ? 'Pagata' : 'Da pagare'}</button>
    <button type="button" class="btn tondo pericolo" data-az="tranche-via" data-i="${i}" aria-label="Togli la tranche">${ic('x')}</button></div>`).join('')
  || '<div class="niente">Ancora nessun pagamento segnato</div>';
function leggiTranche() {
  $$('#pTranche .tranche').forEach(r => {
    const t = trancheBozza[Number(r.dataset.i)];
    t.importo = M.leggiEuro($('[data-t="importo"]', r).value); t.data = $('[data-t="data"]', r).value || null;
  });
}
function apriLavoro(pid, lid, torna = false) {
  const p = prog(pid); if (!p) return;
  const l = lid ? M.lavoroDi(p, lid) : M.nuovoLavoro('');
  if (!l) return;
  const k = lid ? M.contiLavoro(stato, p, l) : null;
  tornaAlProgetto = torna;
  trancheBozza = (l.tranche || []).map(t => ({ ...t }));
  apriFoglio(`<form class="foglio ${classeC(p.committente)}" id="fLavoro" data-p="${pid}" data-l="${lid || ''}" novalidate>${testaFoglio(lid ? 'Lavoro a prezzo fisso' : 'Nuovo lavoro a prezzo fisso')}
    <div class="corpo-f">
      <div class="tenue" style="margin-top:-8px;display:flex;align-items:center;gap:8px">${pallino(p.committente)}${esc(p.nome)}</div>
      ${campo('lNome', 'Che lavoro è', l.nome, 'placeholder="Es. Configurazione iniziale"')}
      ${campo('lImporto', 'Importo pattuito €', numero(l.importo), 'inputmode="decimal" placeholder="Es. 3.500"')}
      <div><div class="sezione"><h3>Pagamenti</h3><span class="azioni"><button type="button" class="btn piccolo" data-az="tranche-tutto">Incassato tutto</button>
          <button type="button" class="btn piccolo" data-az="tranche-piu">${ic('piu')}Tranche</button></span></div>
        <div class="pila" id="pTranche" style="gap:8px">${htmlTranche()}</div>
        ${k?.importo ? `<p class="piccolo muto num" style="margin-top:8px">Incassati ${contiInParole(k)}</p>` : ''}</div>
      <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${!!l.finito}" data-az="commuta" id="lFinito"></button>Lavoro finito: non compare più quando registri le ore</label>
    </div>
    <footer>${lid ? `<button type="button" class="btn pericolo" data-az="l-elimina">${ic('cestino')}<span class="nascondi-tel">Elimina</span></button>` : ''}<span class="spazio"></span>
      <button type="button" class="btn" data-az="l-annulla">Annulla</button><button class="btn primario grande" type="submit">Salva</button></footer></form>`);
  if (!lid && matchMedia('(hover: hover)').matches) $('#lNome').focus();
}
function scriviLavori(p, lavori) {
  const { tipo, importo, tranche, finito, ...pulito } = p;             // un progetto vecchio stile diventa un cliente coi suoi lavori
  if (p.tipo === 'fisso') M.voci(stato, { progetto: p.id }).filter(v => !v.lavoro).forEach(v => salva('voci', { ...v, lavoro: 'fisso' }));
  salva('progetti', { ...pulito, lavori });
}
function dopoLavoro(pid, messaggio) {
  if (tornaAlProgetto) apriProgetto(pid); else chiudiFoglio();
  disegna(); if (messaggio) avvisa(messaggio);
}
function salvaLavoro() {
  const f = $('#fLavoro'), p = prog(f.dataset.p), lid = f.dataset.l, nome = $('#lNome').value.trim();
  if (!nome) { $('#lNome').focus(); return avvisa('Scrivi che lavoro è'); }
  leggiTranche();
  const l = { ...(lid ? M.lavoroDi(p, lid) : M.nuovoLavoro(nome)), nome, importo: M.leggiEuro($('#lImporto').value),
    tranche: trancheBozza.filter(t => t.importo).map(t => ({ id: t.id || M.nuovoId('t'), importo: t.importo, data: t.data || null, pagata: !!t.pagata, nota: t.nota || '' })),
    finito: $('#lFinito').getAttribute('aria-checked') === 'true' };
  const lavori = M.lavoriDi(p);
  scriviLavori(p, lid ? lavori.map(x => x.id === lid ? l : x) : [...lavori, l]);
  dopoLavoro(p.id, lid ? 'Lavoro aggiornato' : 'Lavoro aggiunto');
}
function eliminaLavoro() {
  const f = $('#fLavoro'), p = prog(f.dataset.p), l = M.lavoroDi(p, f.dataset.l), quante = M.contiLavoro(stato, p, l).voci;
  if (quante) return avvisa(`Ci sono ${quante} attività su questo lavoro: segnalo finito invece di eliminarlo`);
  scriviLavori(p, M.lavoriDi(p).filter(x => x.id !== l.id));
  dopoLavoro(p.id, 'Lavoro eliminato');
}

/* --- fattura: prima il dettaglio (righe, conti, attività comprese), sotto i dati da modificare --- */
function apriFattura(id, nuova = {}) {
  const esistente = id ? stato.fatture[id] : null;
  const cc = M.committenti(stato).filter(c => !c.soloFatture || c.id === esistente?.committente);
  if (!cc.length) return;
  const f = esistente || { committente: nuova.committente || cc[0].id, numero: '', data: M.oggi(), descr: '', imponibile: null, iva: null, bollo: null, altro: null,
    pagata: false, dataPagamento: null, note: '' };
  const comprese = id ? M.lista(stato.voci).filter(v => v.fattura === id).sort((a, b) => a.data.localeCompare(b.data)) : [];
  const perCliente = Object.entries(M.totali(stato, comprese).progetti).sort((a, b) => b[1].ore - a[1].ore);
  const conto = (nome, v, forte = false) => v || forte ? `<div class="${forte ? 'forte' : ''}"><span>${nome}</span><b class="num">${eur(v)}</b></div>` : '';
  const dettaglio = !id ? '' : `
      <div class="riga" style="justify-content:space-between;flex-wrap:wrap"><span class="tenue" style="display:flex;align-items:center;gap:8px">${pallino(f.committente)}${esc(comm(f.committente)?.nome || '')} · ${M.dataLunga(f.data, true)}</span>
        <span class="stato ${f.pagata ? 'bene' : 'attesa'}">${f.pagata ? 'Pagata' + (f.dataPagamento ? ' il ' + M.dataBreve(f.dataPagamento) : '') : 'Da incassare'}</span></div>
      ${(f.righe || []).length ? `<div><div class="sezione"><h3>Cosa c'è in fattura</h3></div>
        <div class="righe-f"><div class="riga-f senza testa-f"><span style="text-align:left">Descrizione</span><span>Q.tà</span><span>Prezzo</span><span>Importo</span></div>
        ${f.righe.map(r => `<div class="riga-f senza"><button type="button" class="descr" data-az="pr-copia-una" data-testo="${esc(r.descrizione)}" title="Tocca per copiare">${esc(r.descrizione)}</button>
          <span class="num">${h(r.quantita)}${r.unita ? ' ' + esc(r.unita) : ''}</span><span class="num">${eur(r.prezzo)}</span><b class="num">${eur(r.importo)}</b></div>`).join('')}</div></div>` : ''}
      <div class="conti-f">${conto('Netto', f.imponibile || 0, true)}${conto('IVA', f.iva)}${conto('Bollo', f.bollo)}${conto('Rimborsi spese, fuori da IVA', f.altro)}${conto('Totale fattura', M.totaleFattura(f), true)}</div>
      ${comprese.length ? `<details class="piega"><summary>Attività comprese · ${comprese.length} · ${h(M.totali(stato, comprese).ore)} ore</summary>
        ${perCliente.map(([pid, t]) => `<div class="sezione" style="margin-top:12px"><button type="button" class="link-mese" data-az="apri-cliente" data-id="${pid}">${esc(M.etichettaProgetto(prog(pid)))}</button><b class="num">${h(t.ore)} ore · ${eur(t.valore)}</b></div>
          <div class="lista">${comprese.filter(v => v.progetto === pid).map(v => `<button type="button" class="voce" data-az="apri-voce" data-id="${v.id}" style="grid-template-columns:44px minmax(0,1fr) auto">
            <span class="muto piccolo num">${M.dataBreve(v.data).slice(0, 5)}</span><span class="testo" style="color:var(--ink)">${etichetteVoce(v)}${esc(v.descr || '')}</span><b class="num">${h(v.ore)} h</b></button>`).join('')}</div>`).join('')}</details>`
        : (f.righe || []).some(r => r.unita === 'HH') ? '<p class="piccolo muto">Le ore di questa fattura non corrispondono ad attività registrate in Dashboard.</p>' : ''}`;
  apriFoglio(`<form class="foglio" id="fFattura" data-id="${id || ''}" data-c="${f.committente}" data-auto="${esistente ? '' : '1'}" style="--larg:680px" novalidate>${testaFoglio(id ? 'Fattura' + (f.numero ? ' n. ' + esc(f.numero) : '') : 'Aggiungi una fattura')}
    <div class="corpo-f">${dettaglio}
      <details class="piega" ${id ? '' : 'open'}><summary>${id ? 'Modifica i dati della fattura' : 'Dati della fattura'}</summary><div class="pila" style="gap:14px;margin-top:14px">
      <div class="segmenti larghi" id="fComm">${cc.map(c => `<button type="button" data-az="f-comm" data-id="${c.id}" class="${c.id === f.committente ? 'su' : ''}">${pallino(c.id)}${esc(c.nome)}</button>`).join('')}</div>
      <div class="due">${campo('fNumero', 'Numero', f.numero, 'placeholder="Es. 35"')}<label class="campo"><span>Data</span><input type="date" id="fData" value="${f.data || ''}"></label></div>
      ${(f.righe || []).length ? '' : campo('fDescr', 'Descrizione', f.descr, 'placeholder="Es. Attività di novembre 2026"')}
      ${campo('fImponibile', 'Compenso netto €', numero(f.imponibile), 'inputmode="decimal" placeholder="0"')}
      <div class="due">${campo('fIva', 'IVA €', numero(f.iva), 'inputmode="decimal" placeholder="0"')}${campo('fBollo', 'Bollo €', numero(f.bollo), 'inputmode="decimal" placeholder="0"')}</div>
      ${campo('fAltro', 'Rimborsi spese, fuori da IVA €', numero(f.altro), 'inputmode="decimal" placeholder="0"')}
      <div class="totale-f"><span class="tenue">Totale fattura</span><b class="num" id="fTotale"></b></div>
      <label class="campo"><span>Note</span><textarea id="fNote" rows="2">${esc(f.note || '')}</textarea></label>
      </div></details>
      <div class="riga" style="justify-content:space-between;gap:16px;flex-wrap:wrap"><label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${!!f.pagata}" data-az="commuta" id="fPagata"></button>Pagata</label>
        <span class="riga" style="gap:10px"><span class="piccolo tenue" style="white-space:nowrap">Data del pagamento</span>
          <label class="campo" style="width:170px;flex:none"><input type="date" id="fDataPag" value="${f.dataPagamento || ''}" aria-label="Data del pagamento"></label></span></div>
    </div>
    <footer>${id ? `<button type="button" class="btn pericolo" data-az="f-elimina">${ic('cestino')}<span class="nascondi-tel">Elimina</span></button>` : ''}<span class="spazio"></span>
      <button type="button" class="btn" data-az="chiudi">Chiudi</button><button class="btn primario grande" type="submit">Salva</button></footer></form>`);
  ricalcolaFattura(false);
}
/* IVA e bollo seguono il compenso finché non li tocchi a mano. */
function ricalcolaFattura(daImponibile = true) {
  const f = $('#fFattura'); if (!f) return;
  if (daImponibile && f.dataset.auto) {
    const k = M.calcolaFattura(comm(f.dataset.c), M.leggiEuro($('#fImponibile').value) || 0);
    $('#fIva').value = k.iva ? numero(k.iva) : ''; $('#fBollo').value = k.bollo ? numero(k.bollo) : '';
  }
  $('#fTotale').textContent = eur(['#fImponibile', '#fIva', '#fBollo', '#fAltro'].reduce((s, q) => s + (M.leggiEuro($(q).value) || 0), 0));
}
function salvaFattura() {
  const f = $('#fFattura'), id = f.dataset.id, imponibile = M.leggiEuro($('#fImponibile').value);
  if (!imponibile) { $('#fImponibile').focus(); return avvisa('Scrivi il compenso'); }
  if (!M.dataValida($('#fData').value)) { $('#fData').focus(); return avvisa('Controlla la data'); }
  const pagata = $('#fPagata').getAttribute('aria-checked') === 'true', base = id ? stato.fatture[id] : {};
  const nuova = { ...base, id: id || M.nuovoId('f'), committente: f.dataset.c, numero: $('#fNumero').value.trim(), data: $('#fData').value,
    descr: $('#fDescr') ? $('#fDescr').value.trim() : (base.descr || ''), imponibile, iva: M.leggiEuro($('#fIva').value) || 0, bollo: M.leggiEuro($('#fBollo').value) || 0,
    altro: M.leggiEuro($('#fAltro').value) || 0, pagata, dataPagamento: pagata ? ($('#fDataPag').value || base.dataPagamento || M.oggi()) : null, note: $('#fNote').value.trim() };
  salva('fatture', nuova); allineaTranche(nuova);
  chiudiFoglio(); disegna(); avvisa(id ? 'Fattura aggiornata' : 'Fattura aggiunta');
}

/* --- committente --- */
function apriCommittente(id) {
  const c = id ? comm(id) : M.nuovoCommittente(stato, '');
  apriFoglio(`<form class="foglio" id="fCommittente" data-id="${id || ''}" data-colore="${c.colore}" novalidate>${testaFoglio(id ? 'Modifica committente' : 'Nuovo committente')}
    <div class="corpo-f">
      ${campo('cNome', 'Nome', c.nome, 'placeholder="Per chi lavori"')}
      <div><div class="etichetta" style="margin-bottom:8px">Colore</div><div class="chips" id="cColori">${M.COLORI.map(x => `<button type="button" class="chip c-${x} ${x === c.colore ? 'su' : ''}" data-az="c-colore" data-v="${x}"><i class="pallino"></i>${x}</button>`).join('')}</div></div>
      <div class="due">${campo('cTariffa', 'Tariffa €/h', numero(c.tariffa), 'inputmode="decimal"')}${campo('cTariffaF', 'Formazione €/h', numero(c.tariffaFormazione), 'inputmode="decimal" placeholder="Come la tariffa"')}</div>
      <div class="due">${campo('cIva', 'IVA %', numero(c.iva), 'inputmode="decimal" placeholder="0"')}${campo('cBollo', 'Bollo per fattura €', numero(c.bollo), 'inputmode="decimal" placeholder="0"')}</div>
      <label class="campo"><span>Conta il «da fatturare» a partire da</span><input type="month" id="cContiDal" value="${c.contiDal || ''}"></label>
      <p class="piccolo muto" style="margin-top:-8px">I mesi precedenti risultano chiusi, senza dover registrare le vecchie fatture.</p>
      <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${!!c.conMinuti}" data-az="commuta" id="cMinuti"></button>Nelle esportazioni aggiungi anche i minuti</label>
      <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${!!c.conTicket}" data-az="commuta" id="cTicket"></button>Chiedi il numero di ticket per ogni attività</label>
      <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${!!c.conInserimento}" data-az="commuta" id="cInserimento"></button>Attività «da inserire»: ricordami quali mancano</label>
      <div><div class="sezione"><h3>Righe di fattura</h3></div>
        <div class="pila" style="gap:10px">${campo('cRiga', 'Testo per le ore', c.rigaFattura || '', 'placeholder="Consulenza - Cliente {cliente}"')}
          ${campo('cRigaF', 'Testo per la formazione', c.rigaFormazione || '', 'placeholder="Formazione - Cliente {cliente}"')}
          ${campo('cRigaC', 'Testo per i lavori a corpo', c.rigaCorpo || '', 'placeholder="{cliente} - {lavoro}"')}
          <p class="piccolo muto" style="margin-top:-4px">Puoi usare {cliente}, {periodo}, {ore}, {minuti} e, per i lavori a corpo, {lavoro}: vengono riempiti quando prepari la fattura.</p>
          <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${!!c.righePerMese}" data-az="commuta" id="cPerMese"></button>Una riga per ogni mese</label></div></div>
      <label class="spunta"><button type="button" class="interruttore" role="switch" aria-checked="${!!c.soloFatture}" data-az="commuta" id="cSolo"></button>Solo fatture: non registro più ore per questo committente</label>
    </div>
    <footer><span class="spazio"></span><button type="button" class="btn" data-az="chiudi">Annulla</button><button class="btn primario grande" type="submit">Salva</button></footer></form>`);
  if (!id && matchMedia('(hover: hover)').matches) $('#cNome').focus();
}
function salvaCommittente() {
  const f = $('#fCommittente'), id = f.dataset.id, nome = $('#cNome').value.trim();
  if (!nome) { $('#cNome').focus(); return avvisa('Scrivi il nome'); }
  const c = { ...(id ? comm(id) : M.nuovoCommittente(stato, nome)), nome, colore: f.dataset.colore, tariffa: M.leggiEuro($('#cTariffa').value) || 0,
    tariffaFormazione: M.leggiEuro($('#cTariffaF').value), iva: M.leggiEuro($('#cIva').value) || 0, bollo: M.leggiEuro($('#cBollo').value) || 0,
    contiDal: $('#cContiDal').value || null, conMinuti: $('#cMinuti').getAttribute('aria-checked') === 'true', conTicket: $('#cTicket').getAttribute('aria-checked') === 'true', conInserimento: $('#cInserimento').getAttribute('aria-checked') === 'true',
    rigaFattura: $('#cRiga').value.trim(), rigaFormazione: $('#cRigaF').value.trim(), rigaCorpo: $('#cRigaC').value.trim(), righePerMese: $('#cPerMese').getAttribute('aria-checked') === 'true',
    soloFatture: $('#cSolo').getAttribute('aria-checked') === 'true' };
  salva('committenti', c); chiudiFoglio(); disegna(); avvisa(id ? 'Committente aggiornato' : 'Committente creato');
}

/* ---------- sincronizzazione con GitHub ---------- */
const SYNC = {
  locale: ['', 'Non collegato'], corso: ['giallo corso', 'Salvo…'], ok: ['verde', 'Salvato'], offline: ['giallo', 'Offline, salvo dopo'],
  token: ['rosso', 'Token non valido'], permessi: ['rosso', 'Repository non raggiungibile'], errore: ['rosso', 'Errore di salvataggio'],
};
let statoSync = 'corso', inCorso = false, ancoraSync = false, timerSync;
const collegato = () => !!(git.utente && git.repo && git.token);
function disegnaSync() {
  const [classe, testo] = SYNC[collegato() ? statoSync : 'locale'];
  $$('[data-sync]').forEach(el => { el.className = 'sync ' + classe; el.querySelector('span').textContent = testo; el.title = testo; });
}
function impostaSync(s) { statoSync = s; disegnaSync(); }
function pianificaSincro(ms = 600) { clearTimeout(timerSync); timerSync = setTimeout(sincronizza, ms); }
function messaggioCommit(chiavi) {
  const nomi = { voci: ['attività', 'attività'], progetti: ['progetto', 'progetti'], fatture: ['fattura', 'fatture'], committenti: ['committente', 'committenti'] };
  if (chiavi.length === 1 && chiavi[0].startsWith('voci/')) {
    const v = stato.voci[chiavi[0].slice(5)];
    if (M.esiste(v)) return `${M.dataBreve(v.data).slice(0, 5)} ${prog(v.progetto)?.nome || ''}: ${h(v.ore)} h`;
  }
  const conta = {};
  for (const k of chiavi) { const r = k.split('/')[0]; conta[r] = (conta[r] || 0) + 1; }
  return Object.entries(conta).map(([r, n]) => `${n} ${nomi[r]?.[n === 1 ? 0 : 1] || r}`).join(', ') || 'allineamento dei dati';
}
async function sincronizza() {
  if (!collegato()) { impostaSync('locale'); return; }
  if (inCorso) { ancoraSync = true; return; }
  inCorso = true; impostaSync('corso');
  const inviati = [...modificati];
  try {
    const unito = await allinea(stato, creaSincro(git), messaggioCommit(inviati));
    const nuovo = M.unisci(stato, unito);            // le modifiche fatte durante l'attesa restano
    if (M.canonico(nuovo) !== M.canonico(stato)) { stato = nuovo; salvaStato(); if (!foglioAperto() || SOLO) disegna(); }
    inviati.forEach(k => modificati.delete(k)); salvaMod();
    impostaSync('ok');
  } catch (e) {
    console.warn('Dashboard, sincronizzazione:', e);
    impostaSync(!(e instanceof ErroreGit) ? 'offline' : e.stato === 401 ? 'token' : (e.stato === 403 || e.stato === 404) ? 'permessi' : 'errore');
  } finally {
    inCorso = false;
    if (ancoraSync) { ancoraSync = false; pianificaSincro(0); }
  }
}
async function collega(prova) {
  const esito = (testo, ok) => { const el = $('#esitoGit'); if (el) { el.textContent = testo; el.style.color = ok === false ? 'var(--critico)' : ok ? 'var(--bene-testo)' : ''; } };
  if (!prova.token) return esito('Incolla prima il token.', false);
  esito('Controllo l\'accesso…');
  try {
    const r = await creaSincro(prova).verifica();
    git = prova; salvaGit();
    await sincronizza(); disegna();
    esito(r.privato ? `✓ Collegato a ${r.nome}` : `✓ Collegato a ${r.nome}, ma attenzione: il repository è pubblico!`, r.privato);
  } catch (e) { esito('✗ ' + (e instanceof ErroreGit ? e.message : 'GitHub non raggiungibile: controlla la rete.'), false); }
}

function applicaTema() {
  const scuro = pref.tema === 'scuro' || (pref.tema === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.tema = scuro ? 'scuro' : 'chiaro';
  $('meta[name="theme-color"]').content = scuro ? '#0d0d0d' : '#f3f2ee';
  document.documentElement.classList.toggle('fermo', pref.animazioni === false);
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applicaTema);

/* ---------- eventi ---------- */
const commuta = b => { const su = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', su); return su; };
const AZIONI = {
  nuova: b => apriVoce({ data: b.dataset.data, committente: b.dataset.c, progetto: b.dataset.p }),
  indietro: () => indietro(),
  'apri-cliente': b => { if (foglioAperto()) togliFoglio(); vai('cliente', { id: b.dataset.id }); },
  chiudi: () => chiudiFoglio(),
  'apri-voce': b => apriVoce({ id: b.dataset.id }),
  'apri-progetto': b => apriProgetto(b.dataset.id),
  'apri-fattura': b => apriFattura(b.dataset.id),
  'apri-committente': b => apriCommittente(b.dataset.id),
  'nuovo-committente': () => apriCommittente(),
  'nuova-fattura': () => apriFattura(),
  'apri-lavoro': b => { const daProgetto = !!$('#fProgetto'); if (daProgetto && !salvaProgetto(true)) return; apriLavoro(b.dataset.p, b.dataset.l, daProgetto); },
  'nuovo-lavoro': b => { if (b.dataset.p) return apriLavoro(b.dataset.p, null, false); const id = salvaProgetto(true); if (id) apriLavoro(id, null, true); },
  'l-annulla': () => dopoLavoro($('#fLavoro').dataset.p),
  'l-elimina': () => eliminaLavoro(),
  'apri-mese': b => apriMese(b.dataset.c, b.dataset.mese),
  'apri-giorno': b => apriGiorno(b.dataset.data),
  'mese-copia': b => { const n = v => String(v).replace('.', ','), c = b.dataset.c, mese = b.dataset.mese;
    const aperte = M.daFatturare(stato, c).filter(v => M.meseDi(v.data) === mese);
    const righe = M.righeFattura(stato, c, aperte.length ? aperte : M.voci(stato, { committente: c, dal: mese + '-01', al: M.fineMese(mese) }).filter(v => M.valoreVoce(stato, v) > 0 && !prog(v.progetto)?.sospeso));
    copia([['Descrizione', 'Quantità', 'Prezzo', 'Importo'], ...righe.map(r => [r.descrizione, n(r.quantita), n(r.prezzo), n(r.importo)])].map(r => r.join('\t')).join('\n'), 'Recap copiato'); },
  'vedi-mese': b => { ui.f = { ...ui.f, periodo: 'mese', mese: b.dataset.mese, committente: b.dataset.c, progetto: '', testo: '', senzaOre: false }; togliFoglio(); vai('attivita'); },
  'scegli-mese': b => apriSceltaMese(b.dataset.per),
  'mese-scelto': b => { if (b.dataset.per === 'home') ui.meseHome = b.dataset.mese; else ui.f.mese = b.dataset.mese; chiudiFoglio(); disegna(); },
  'home-mese': b => { const n = Number(b.dataset.n); ui.meseHome = n ? M.spostaMesi(ui.meseHome || M.meseDi(M.oggi()), n) : null; disegna(); },
  'filtra-committente': b => { ui.f = { ...ui.f, periodo: 'mese', mese: b.dataset.mese || M.meseDi(M.oggi()), committente: b.dataset.id, progetto: '', testo: '', senzaOre: false }; vai('attivita'); },
  grafico: b => { ui.grafico = b.dataset.v; disegna(); },
  tabella: () => { ui.tabella = !ui.tabella; disegna(); },
  'filtra-progetto': b => { ui.f = { ...ui.f, periodo: 'mese', mese: M.meseDi(M.oggi()), committente: prog(b.dataset.id).committente, progetto: b.dataset.id, testo: '' }; vai('attivita'); },
  'filtra-progetto-qui': b => { ui.f.progetto = ui.f.progetto === b.dataset.id ? '' : b.dataset.id; disegna(); },
  filtro: b => { ui.f[b.dataset.campo] = b.dataset.v; if (b.dataset.campo === 'committente') ui.f.progetto = ''; if (b.dataset.campo === 'periodo') { ui.f.senzaOre = false; ui.f.daInserire = false; } disegna(); },
  'filtro-senza-ore': () => { ui.f.senzaOre = !ui.f.senzaOre; ui.f.daInserire = false; disegna(); },
  'filtro-da-inserire': () => { ui.f.daInserire = !ui.f.daInserire; ui.f.senzaOre = false; disegna(); },
  'vedi-da-inserire': () => { ui.f = { ...ui.f, daInserire: true, senzaOre: false, committente: '', progetto: '', testo: '' }; vai('attivita'); },
  'segna-inserite': () => { const elenco = elencoFiltrato().filter(v => M.vaInserita(stato, v)); elenco.forEach(v => salva('voci', { ...v, inserita: true }));
    ui.f.daInserire = M.daInserire(stato).length > 0; disegna();
    avvisa(`${elenco.length} attività segnate come inserite`, { nome: 'Annulla', fai: () => { elenco.forEach(v => salva('voci', { ...stato.voci[v.id], inserita: false })); disegna(); } }); },
  'v-inserita': b => { bozza.inserita = !commuta(b); },
  'v-modello-nuovo': () => {
    const testo = $('#vDescr').value.trim(), p = prog(bozza.progetto), elenco = p?.attivitaStandard || [];
    if (!p) return;
    if (!testo) { $('#vDescr').focus(); return avvisa('Scrivi prima l\'attività nel campo qui sotto'); }
    if (elenco.some(x => x.toLowerCase() === testo.toLowerCase())) return avvisa('È già nell\'elenco');
    salva('progetti', { ...p, attivitaStandard: [...elenco, testo] }); aggiornaFoglioVoce(); avvisa(`«${testo}» aggiunta alle attività standard`);
  },
  'v-modello': b => { $('#vDescr').value = b.textContent; $('#vOre').value || $('#vOre').focus(); },
  'vedi-senza-ore': () => { ui.f = { ...ui.f, senzaOre: true, committente: '', progetto: '', testo: '' }; vai('attivita'); },
  'periodo-passo': b => { const n = Number(b.dataset.n); if (ui.f.periodo === 'mese') ui.f.mese = M.spostaMesi(ui.f.mese, n); else ui.f.anno = String(Number(ui.f.anno) + n); disegna(); },
  'anno-passo': b => { const anni = M.anniConDati(stato), nuovo = String(Number(ui.anno) + Number(b.dataset.n)); if (anni.includes(nuovo)) ui.anno = nuovo; disegna(); },
  'copia-tabella': b => esporta('tabella', b.dataset.p, b.dataset.mese), 'copia-riepilogo': b => esporta('riepilogo', b.dataset.p, b.dataset.mese), excel: b => esporta('excel', b.dataset.p, b.dataset.mese),
  'tab-progetti': b => { ui.tabProgetti = b.dataset.id; ui.cercaProgetti = ''; disegna(); },
  'quali-progetti': b => { ui.quali = b.dataset.v; disegna(); },
  attiva: b => { const p = prog(b.dataset.id); salva('progetti', { ...p, attivo: !p.attivo }); disegna(); avvisa(p.attivo ? `${p.nome} disattivato` : `${p.nome} attivato`); },
  prepara: b => apriPrepara(b.dataset.c),
  'pr-riga': b => { tieniPrepara(); prepara.fuori.has(b.dataset.k) ? prepara.fuori.delete(b.dataset.k) : prepara.fuori.add(b.dataset.k); disegnaPrepara(); },
  'pr-lavoro': b => { tieniPrepara(); prepara.lavori.has(b.dataset.k) ? prepara.lavori.delete(b.dataset.k) : prepara.lavori.add(b.dataset.k); disegnaPrepara(); },
  'pr-copia-una': b => copia(b.dataset.testo, 'Descrizione copiata'),
  'pr-copia': () => { const k = contiPrepara(), n = v => String(v).replace('.', ',');
    copia([['Descrizione', 'Quantità', 'Prezzo', 'Importo'], ...k.scelte.map(r => [r.descrizione, n(r.quantita), n(r.prezzo), n(r.importo)]),
      ...k.scelteFissi.map(x => [testoLavoro(x), '1', n(x.daFatturare), n(x.daFatturare)]), ...(k.bollo ? [['Costo del bollo', '1', n(k.bollo), n(k.bollo)]] : [])].map(r => r.join('\t')).join('\n'), 'Righe copiate'); },
  paga: b => { const f = stato.fatture[b.dataset.id], nuova = { ...f, pagata: !f.pagata, dataPagamento: f.pagata ? null : M.oggi() }; salva('fatture', nuova); allineaTranche(nuova); disegna(); avvisa(f.pagata ? 'Segnata da incassare' : 'Segnata come pagata'); },
  tema: b => { pref.tema = b.dataset.v; salvaPref(); applicaTema(); disegna(); },
  animazioni: () => { pref.animazioni = pref.animazioni === false; salvaPref(); applicaTema(); disegna(); },
  sincronizza: async () => { await sincronizza(); avvisa(SYNC[statoSync][1]); },
  scollega: () => { if (!confirm('Scollegare questo dispositivo? I dati restano qui e su GitHub, ma smettono di sincronizzarsi.')) return; git = { ...git, token: '' }; salvaGit(); disegna(); },
  'scarica-copia': () => scarica(new Blob([M.serializza(stato)], { type: 'application/json' }), `Copia di Dashboard ${dataPerFile(M.oggi())}.json`),
  'aggiorna-app': async () => {
    avvisa('Cerco una versione nuova…');
    try { const reg = await navigator.serviceWorker?.getRegistration?.(); await reg?.update(); } catch { /* offline */ }
    setTimeout(() => location.reload(), 900);
  },
  commuta: b => commuta(b),
  /* foglio voce */
  'v-giorno': b => { bozza.data = M.spostaGiorni($('#vData').value || bozza.data, Number(b.dataset.n)); $('#vData').value = bozza.data; aggiornaFoglioVoce(); },
  'v-oggi': () => { bozza.data = M.oggi(); $('#vData').value = bozza.data; aggiornaFoglioVoce(); },
  'v-comm': b => { if (bozza.committente !== b.dataset.id) { bozza.committente = b.dataset.id; bozza.progetto = null; bozza.lavoro = null; bozza.nuovoProgetto = false; } aggiornaFoglioVoce(); },
  'v-progetto': b => { bozza.progetto = b.dataset.id; bozza.lavoro = M.ultimoLavoro(stato, prog(b.dataset.id)); bozza.nuovoProgetto = false; aggiornaFoglioVoce(); if (!$('#vOre').value) $('#vOre').focus(); },
  'v-lavoro': b => { bozza.lavoro = b.dataset.id || null; aggiornaFoglioVoce(); },
  'v-sblocca': () => { bozza.bloccato = false; aggiornaFoglioVoce(); },
  'v-duplica': () => apriVoce({ copiaDi: bozza.id }),
  duplica: b => apriVoce({ copiaDi: b.dataset.id }),
  'v-nuovo-progetto': () => { bozza.nuovoProgetto = true; aggiornaFoglioVoce(); },
  'v-ore': b => { const n = Math.max(0, (M.leggiOre($('#vOre').value) || 0) + Number(b.dataset.n)); $('#vOre').value = n ? h(n) : ''; aggiornaAnteprima(); },
  'v-ore-fisse': b => { $('#vOre').value = h(Number(b.dataset.n)); aggiornaAnteprima(); if (!$('#vDescr').value && matchMedia('(hover: hover)').matches) $('#vDescr').focus(); },
  'v-formazione': b => { bozza.formazione = commuta(b); aggiornaAnteprima(); },
  'v-suggerito': b => { $('#vDescr').value = b.dataset.testo; aggiornaSuggeriti(); },
  'v-salva-nuova': () => salvaVoce(true),
  'v-elimina': () => eliminaVoce(),
  'v-annulla': () => apriVoce({ data: bozza.data, committente: bozza.committente }),
  /* foglio progetto */
  'p-elimina': () => eliminaProgetto(),
  'tranche-piu': () => { leggiTranche(); const resto = Math.max(0, (M.leggiEuro($('#lImporto').value) || 0) - trancheBozza.reduce((s, t) => s + (t.importo || 0), 0)); trancheBozza.push({ importo: resto || null, data: null, pagata: false }); $('#pTranche').innerHTML = htmlTranche(); },
  'tranche-tutto': () => {
    leggiTranche(); trancheBozza.forEach(t => { t.pagata = true; t.data ||= M.oggi(); });
    const resto = M.arrotonda((M.leggiEuro($('#lImporto').value) || 0) - trancheBozza.reduce((s, t) => s + (t.importo || 0), 0));
    if (resto > 0) trancheBozza.push({ importo: resto, data: M.oggi(), pagata: true });
    $('#pTranche').innerHTML = htmlTranche();
  },
  'tranche-via': b => { leggiTranche(); trancheBozza.splice(Number(b.dataset.i), 1); $('#pTranche').innerHTML = htmlTranche(); },
  'tranche-pagata': b => { leggiTranche(); const t = trancheBozza[Number(b.dataset.i)]; t.pagata = !t.pagata; if (t.pagata && !t.data) t.data = M.oggi(); $('#pTranche').innerHTML = htmlTranche(); },
  /* foglio fattura e committente */
  'f-comm': b => { const f = $('#fFattura'); f.dataset.c = b.dataset.id; $$('#fComm button').forEach(x => x.classList.toggle('su', x === b)); ricalcolaFattura(); },
  'f-elimina': () => { const id = $('#fFattura').dataset.id, f = stato.fatture[id], voci = sganciaFattura(id); cancella('fatture', id); chiudiFoglio(); disegna();
    avvisa('Fattura eliminata: il suo lavoro torna da fatturare', { nome: 'Annulla', fai: () => { salva('fatture', f); voci.forEach(v => salva('voci', { ...stato.voci[v], fattura: id })); disegna(); } }); },
  'c-colore': b => { $('#fCommittente').dataset.colore = b.dataset.v; $$('#cColori .chip').forEach(x => x.classList.toggle('su', x === b)); },
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-az],[data-vai]');
  if (!b || b.disabled) return;
  if (b.dataset.az) { if (b.tagName !== 'LABEL') e.preventDefault(); return void AZIONI[b.dataset.az]?.(b); }
  if (foglioAperto()) togliFoglio();
  vai(b.dataset.vai);
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const id = e.target.id;
  if (id === 'fVoce') {
    if (bozza?.nuovoProgetto && document.activeElement?.id === 'vNuovoProgetto') return creaProgettoAlVolo();
    return salvaVoce();
  }
  if (id === 'fProgetto') return void salvaProgetto();
  if (id === 'fLavoro') return salvaLavoro();
  if (id === 'fPrepara') return registraPrepara();
  if (id === 'fFattura') return salvaFattura();
  if (id === 'fCommittente') return salvaCommittente();
  if (id === 'fGit') return collega({ utente: $('#gUtente').value.trim(), repo: $('#gRepo').value.trim(), token: $('#gToken').value.trim() || git.token });
  if (id === 'fNuovoProgetto') {
    const nome = $('#nuovoProgetto').value.trim();
    if (!nome) { $('#nuovoProgetto').focus(); return avvisa('Scrivi prima il nome del cliente nella barra'); }
    ui.cercaProgetti = nome;
    const { uguale } = progettiVisibili();
    if (uguale) return avvisa(uguale.attivo ? `${uguale.nome} esiste già` : `${uguale.nome} esiste già, è disattivato`,
      uguale.attivo ? { nome: 'Apri', fai: () => vai('cliente', { id: uguale.id }) } : { nome: 'Riattiva', fai: () => { salva('progetti', { ...prog(uguale.id), attivo: true }); disegna(); } });
    const p = M.nuovoProgetto(ui.tabProgetti, nome); salva('progetti', p); ui.cercaProgetti = ''; disegna(); $('#nuovoProgetto')?.focus();
    avvisa(`${nome} aggiunto`, { nome: 'Apri', fai: () => vai('cliente', { id: p.id }) });
  }
});
const stessoNome = (p, q) => senzaAccenti(p.nome) === q || senzaAccenti(M.etichettaProgetto(p)) === q;
function creaProgettoAlVolo() {
  const nome = $('#vNuovoProgetto').value.trim();
  if (!nome) { bozza.nuovoProgetto = false; return aggiornaFoglioVoce(); }
  const gia = M.progettiDi(stato, bozza.committente).find(x => stessoNome(x, senzaAccenti(nome)));        // niente doppioni
  const p = gia ? prog(gia.id) : M.nuovoProgetto(bozza.committente, nome);          // se esiste ma è disattivato resta com'è
  if (!gia) salva('progetti', p);
  bozza.progetto = p.id; bozza.lavoro = gia ? M.ultimoLavoro(stato, p) : null; bozza.nuovoProgetto = false; aggiornaFoglioVoce(); $('#vOre').focus();
}
/* Mentre si scrive: i clienti del committente che contengono quel testo, attivi o no. */
function cercaProgettiAlVolo() {
  const dove = $('#vTrovati'); if (!dove) return;
  const scritto = $('#vNuovoProgetto').value.trim(), q = senzaAccenti(scritto);
  const trovati = q ? M.progettiDi(stato, bozza.committente).filter(p => senzaAccenti(p.nome).includes(q) || senzaAccenti(M.etichettaProgetto(p)).includes(q)) : [];
  dove.innerHTML = !q ? '' : trovati.slice(0, 8).map(p => `<button type="button" class="chip ${p.attivo ? '' : 'spento'}" data-az="v-progetto" data-id="${p.id}">${esc(M.etichettaProgetto(p))}${p.attivo ? '' : '<small>disattivato</small>'}</button>`).join('')
    + (trovati.some(p => stessoNome(p, q)) ? '' : `<span class="piccolo muto">${trovati.length ? 'Oppure premi' : 'Nessun cliente con questo nome: premi'} Invio per aggiungere «${esc(scritto)}»</span>`);
}

document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.filtro === 'testo') { ui.f.testo = t.value; $('#risultati').innerHTML = risultati(); return; }
  if (t.id === 'vNuovoProgetto') return cercaProgettiAlVolo();
  if (t.id === 'nuovoProgetto') { ui.cercaProgetti = t.value; $('#listaProgetti').innerHTML = listaProgetti(); return; }
  if (t.id === 'vOre' || t.id === 'vImporto') return aggiornaAnteprima();
  if (t.id === 'fImponibile') return ricalcolaFattura(true);
  if (t.id === 'fIva' || t.id === 'fBollo') { $('#fFattura').dataset.auto = ''; return ricalcolaFattura(false); }
  if (t.id === 'fAltro') return ricalcolaFattura(false);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.filtro && t.dataset.filtro !== 'testo') { ui.f[t.dataset.filtro] = t.value; return disegna(); }
  if (t.dataset.clienteMese !== undefined) { ui.clienteMese.mese = t.value; return disegna(); }
  if (t.id === 'vData' && M.dataValida(t.value)) { bozza.data = t.value; return aggiornaFoglioVoce(); }
  if (t.id === 'vDescr') return aggiornaSuggeriti();
  if (t.id === 'prFino' && M.dataValida(t.value)) { tieniPrepara(); prepara.finoA = t.value; prepara.fuori.clear(); return disegnaPrepara(); }
  if (t.id === 'vOre') { const ore = M.leggiOre(t.value); if (ore) t.value = h(ore); return; }
  if (t.id === 'caricaCopia' && t.files[0]) {
    t.files[0].text().then(testo => {
      const letto = M.normalizza(JSON.parse(testo));
      const quante = M.lista(letto.voci).length;
      if (!confirm(`Il file contiene ${quante} attività. Le unisco a quelle che hai già?`)) return;
      stato = M.unisci(stato, letto);
      dopoModifica(M.RACCOLTE.flatMap(r => Object.keys(letto[r]).map(k => `${r}/${k}`)));
      disegna(); avvisa('Copia caricata');
    }).catch(() => avvisa('Il file non è una copia di Dashboard'));
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && foglioAperto()) { e.preventDefault(); return bozza?.nuovoProgetto ? (bozza.nuovoProgetto = false, aggiornaFoglioVoce()) : chiudiFoglio(); }
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && foglioAperto()) { e.preventDefault(); return $('#strato form').requestSubmit(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('div[data-az]')) { e.preventDefault(); return e.target.click(); }
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input, textarea, select') || foglioAperto() || SOLO) return;
  if (e.key.toLowerCase() === 'n') { e.preventDefault(); return apriVoce(); }
  if (e.key === '/') { e.preventDefault(); if (vista !== 'attivita') vai('attivita'); return $('.cerca')?.focus(); }
  const n = Number(e.key);
  if (n >= 1 && n <= VISTE.length) vai(VISTE[n - 1][0]);
});

addEventListener('popstate', e => {
  if (chiusuraInCorso) { chiusuraInCorso = false; return; }           // era solo la chiusura di una finestra
  if (foglioAperto()) togliFoglio();
  const prima = vista + '|' + idVista;
  [vista, idVista] = e.state?.vista ? [e.state.vista, e.state.id || null] : leggiIndirizzo();
  if (vista === 'cliente' && !M.esiste(prog(idVista))) [vista, idVista] = ['progetti', null];
  disegna();
  if (prima !== vista + '|' + idVista) scrollTo(0, e.state?.y || 0);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) pianificaSincro(0); });
addEventListener('online', () => pianificaSincro(0));

/* ---------- avvio ---------- */
applicaTema();
if (SOLO) {
  document.title = 'Registra ore · Dashboard';
  if (M.committentiAttivi(stato).length) apriVoce();
  else $('#contenuto').innerHTML = benvenuto().replace('data-vai="impostazioni"', 'data-az="apri-app"');
  AZIONI['apri-app'] = () => { location.href = './#impostazioni'; };
} else {
  disegnaGuscio();
  [vista, idVista] = leggiIndirizzo();
  history.replaceState({ vista, id: idVista }, '');
  disegna();
}
sincronizza().then(() => { if (SOLO && !bozza && M.committentiAttivi(stato).length) { $('#contenuto').innerHTML = ''; apriVoce(); } });
/* Quando arriva una versione nuova dell'app la pagina si ricarica da sola (non mentre stai scrivendo in una finestra). */
const avevaSw = !!navigator.serviceWorker?.controller;
let ricaricata = false;
navigator.serviceWorker?.addEventListener('controllerchange', () => {
  if (!avevaSw || ricaricata) return;
  if (foglioAperto() && !SOLO) return avvisa('Nuova versione pronta: si carica alla prossima apertura');
  ricaricata = true; location.reload();
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
