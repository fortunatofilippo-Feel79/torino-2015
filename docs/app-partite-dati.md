# App partite: chi vede cosa

Da dicembre 2026 ogni telefono riceve dal server solo i dati che gli servono.

| | Dirigente (password) | Aiutante (codice gara) | Genitori | Quadro società |
|---|---|---|---|---|
| Gare, risultati, tornei | sì | sì | sì | sì |
| Nomi dei convocati e rosa | sì | sì | sì | no, solo il numero |
| Chi è in campo ora | sì | sì | solo se «mostra campo» è acceso | no |
| Minuti, cambi, marcatori, Statistiche | sì | sì, durante la gara | no | no |
| Relazioni di fine gara, compleanni | sì | no | no | no |

Le immagini che il dirigente crea ed esporta (card del risultato, bacheca del torneo)
contengono ancora i marcatori: decide lui se mandarle. La nota di fine torneo è un testo
libero e la leggono anche i genitori.

## Messa in funzione, in quest'ordine

1. Supabase › SQL Editor: incolla `sql/supabase-partite.sql` e premi Run. Deve rispondere
   «Passo 1 completato». L'app attuale continua a funzionare come prima.
2. Approva la pull request. Apri l'app da un telefono senza password e il quadro società.
3. Supabase › SQL Editor: incolla `sql/supabase-partite-chiusura.sql` e premi Run. Deve
   rispondere «Passo 2 completato». Non farlo a partita in corso: chi ha aperta la versione
   vecchia deve chiudere e riaprire la pagina.
4. Manda una notifica di prova dall'app, per controllare che le notifiche leggano ancora.

Se uno script risponde «Mi fermo: …» non ha cambiato nulla: copia il messaggio a Claude.
Per tornare indietro dal passo 3: `grant select on public.stato to anon, authenticated;`

## Per chi modifica il codice

- Le pagine chiamano `partite_leggi`, `partite_salva`, `partite_annate`, `partite_societa`.
  `partite_salva` passa sempre da `salva_stato`, che controlla la chiave.
- Le copie ridotte hanno il campo `vista` (`pubblica` o `aiutante`). Con `vista` presente
  l'app non attiva le modifiche del dirigente e il server rifiuta di sostituire l'archivio.
- Un campo nuovo di una gara o di un torneo **resta nascosto ai genitori** finché non lo si
  aggiunge sia in `partite_gara_pubblica` / `partite_torneo_pubblico` sia in `CAMPI_GARA` /
  `CAMPI_TORNEO` di `index.html`.
- Se il server non ha le funzioni nuove, l'app usa la lettura di prima e riduce i dati sul
  telefono: serve solo durante il passaggio.
- Collaudo: `cd test && npm install && node test-partite.mjs && node e2e-partite.mjs`.
  `salva_stato` nel collaudo è una ricostruzione: quella vera è solo su Supabase.
