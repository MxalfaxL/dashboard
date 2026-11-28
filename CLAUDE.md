# Dashboard — note per Claude

App personale di Marco: registra le ore di lavoro a partita IVA per i suoi committenti, tiene i progetti
(a ore, a prezzo fisso, pacchetti di ore), e dà il quadro economico (maturato, fatture, IVA e bollo, incassi).
Tutto in italiano: interfaccia, codice, commenti, messaggi di commit.

## Dove sta

- Codice: `MxalfaxL/dashboard` (pubblico, **senza dati né nomi di clienti**), pubblicato su
  https://mxalfaxl.github.io/dashboard/ da `main`, cartella `/`.
- Dati: `MxalfaxL/dashboard-dati` (privato), file `dati.json`, scritto solo dall'app.
- Account GitHub: **MxalfaxL** (personale), non MarcoRenais. Per non cambiare l'account attivo di `gh`:
  `GH_TOKEN=$(gh auth token --user MxalfaxL) gh ...`. Autore dei commit:
  `MxalfaxL <102927637+MxalfaxL@users.noreply.github.com>` (già nella config locale del repo).
- Stessa origine di Timbro (`mxalfaxl.github.io`): le chiavi di `localStorage` cominciano tutte con `dashboard.`.

## Struttura

- `motore.js`: logica pura, senza DOM. Date `AAAA-MM-GG`, mesi `AAAA-MM`. Quattro raccolte
  (`committenti`, `progetti`, `voci`, `fatture`), ogni elemento con `id` e `t`; cancellato = lapide
  `{vuoto: true, t}`. Unione tra dispositivi: per ogni elemento vince il `t` più recente.
  - Un **progetto è un cliente**: ha sempre l'assistenza a ore e, dentro, i `lavori` a prezzo fisso
    (`{id, nome, importo, finito, tranche}`; una tranche = una fattura emessa su quel lavoro, pagata o no).
    Una voce con `lavoro` va su quel lavoro e vale 0 (è compresa nel prezzo); senza, vale ore × tariffa.
  - Una voce con ore 0 e senza importo è «da completare» (`senzaOre()`): è il promemoria.
  - Una voce finita in fattura porta `fattura: id`. **Da fatturare = voci con valore e senza fattura**
    (`daFatturare()`, dal mese `contiDal` del committente se c'è) più il residuo dei lavori a prezzo fisso.
  - `righeFattura()` prepara le righe da copiare col modello del committente (`rigaFattura`,
    `rigaFormazione`, segnaposto `{cliente} {periodo} {ore} {minuti}`, `righePerMese`).
  - `committentiAttivi()` esclude quelli `soloFatture` (restano solo in Economia).
  - `economia(stato, anno)`: lavoro registrato, fatture (netto, IVA, bollo, `altro` = rimborsi fuori IVA),
    da incassare (tutte le non pagate), da fatturare, stato mese per mese.
- `sincro.js`: API Contents di GitHub (GET + PUT con sha; su 409 si rilegge e si riprova).
- `xlsx.js`: scrive un vero `.xlsx` senza librerie (XML + zip non compresso).
- `app.js` + `stile.css` + `index.html`: interfaccia. Viste: home, attività, progetti, economia,
  impostazioni, più `cliente` (`#cliente-<id>`, la pagina di un cliente). I fogli (finestre) vivono in
  `#strato`. Navigazione in `vai()`: ogni pagina e ogni foglio aperto è un passo nella cronologia, così
  Indietro riporta dov'eri (`togliFoglio()` toglie solo dal DOM, `chiudiFoglio()` torna anche indietro).
  Home = solo ore, una scheda per committente; i soldi stanno solo in Economia.
  `?registra` apre solo il modulo per registrare le ore: è la finestrella del collegamento sul desktop.
- `sw.js`: cache-first del guscio. **A ogni modifica dell'app lancia
  `python3 strumenti/versione.py AAAA.MM.GG[-n]`**: alza insieme la cache e tutti i `?v=`.
- Icone: `strumenti/disegna_icone.py`. Test: `node --test test/*.test.mjs`.

## Da sapere

- Tariffe, IVA e bollo stanno nei dati (Impostazioni → Committenti), non nel codice.
- Colori dei committenti: sei tinte della palette dataviz, validate in chiaro e scuro
  (blu, arancio, acqua, giallo, magenta, viola). Il grafico è SVG fatto a mano in `disegnaGrafico()`.
- Tema e «Animazioni» sono preferenze del dispositivo (`dashboard.preferenze`), non dei dati.
- Le fatture 2026 (n. 11–34) sono state lette dal portale Aruba e agganciate alle attività; le nuove si
  registrano da «Prepara la fattura». Le note di credito e le fatture 1–10 del 2026 non contano.
- I nomi dei file esportati sono in italiano leggibile («Ore … novembre 2026.xlsx»).
- L'anteprima locale non può servire da `Documents`: si copia la cartella nello scratchpad e si serve da lì.
