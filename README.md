# Dashboard

Ore, progetti e conti del lavoro a partita IVA. Una pagina sola, senza server: l'app gira nel browser
(computer, iPad, iPhone) e salva i dati in un repository privato di GitHub.

- **Registra ore** in pochi secondi: data, committente, progetto, ore (`0,5` e `0.5` sono la stessa cosa,
  vanno bene anche `1:30` e `90m`), attività e note.
- **Progetti** attivi o spenti per ogni committente: a ore, a prezzo fisso con le tranche, pacchetti di ore.
- **Economia**: maturato, fatturato, IVA e bollo, incassato, da incassare, da fatturare, mese per mese.
- **Esporta**: tabella da incollare, riepilogo a parole, file Excel.

## Come si usa

1. Apri https://mxalfaxl.github.io/dashboard/
2. Impostazioni → Sincronizzazione: incolla un token GitHub «fine-grained» che veda solo il repository
   privato dei dati, con permesso «Contents: Read and write». Il token resta sul dispositivo.
3. Su iPhone e iPad: Condividi → «Aggiungi alla schermata Home».

`?registra` in fondo all'indirizzo apre solo il modulo per registrare le ore.

## Sviluppo

Nessuna dipendenza e nessuna compilazione. Test: `node --test test/*.test.mjs`.
A ogni modifica: `python3 strumenti/versione.py AAAA.MM.GG`.
