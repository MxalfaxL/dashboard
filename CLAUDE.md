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
  `leggiOre()` accetta `0,5` `0.5` `1:30` `90m`; `valoreVoce()` = importo a corpo, oppure ore × tariffa
  (del progetto, altrimenti del committente; la formazione ha la sua), zero sui progetti a prezzo fisso.
  `economia(stato, anno)` = maturato, fatture, da fatturare (dai mesi `contiDal` del committente in poi).
- `sincro.js`: API Contents di GitHub (GET + PUT con sha; su 409 si rilegge e si riprova).
- `xlsx.js`: scrive un vero `.xlsx` senza librerie (XML + zip non compresso).
- `app.js` + `stile.css` + `index.html`: interfaccia. Viste: home, attività, progetti, economia,
  impostazioni (`#attivita` ecc. nell'indirizzo). I fogli (finestre) vivono in `#strato`.
  `?registra` apre solo il modulo per registrare le ore: è la finestrella del collegamento sul desktop.
- `sw.js`: cache-first del guscio. **A ogni modifica dell'app lancia
  `python3 strumenti/versione.py AAAA.MM.GG[-n]`**: alza insieme la cache e tutti i `?v=`.
- Icone: `strumenti/disegna_icone.py`. Test: `node --test test/*.test.mjs`.

## Da sapere

- Tariffe, IVA e bollo stanno nei dati (Impostazioni → Committenti), non nel codice.
- Colori dei committenti: sei tinte della palette dataviz, validate in chiaro e scuro
  (blu, arancio, acqua, giallo, magenta, viola). Il grafico è SVG fatto a mano in `disegnaGrafico()`.
- Tema e «Animazioni» sono preferenze del dispositivo (`dashboard.preferenze`), non dei dati.
- I nomi dei file esportati sono in italiano leggibile («Ore … novembre 2026.xlsx»).
- L'anteprima locale non può servire da `Documents`: si copia la cartella nello scratchpad e si serve da lì.
