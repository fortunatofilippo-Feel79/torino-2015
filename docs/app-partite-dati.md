# App partite: chi vede cosa

Da dicembre 2026 ogni telefono riceve dal server solo i dati che gli servono.

La struttura è: **società** → **annate** → per ogni annata **mister e dirigente**, **famiglie**
e **aiutante**.

| | Società | Mister e dirigente | Aiutante | Famiglie | Senza password | Quadro società |
|---|---|---|---|---|---|---|
| Annate | tutte | la propria | la propria | la propria | la propria | tutte |
| Gare, tornei, risultati | sì | sì | sì | sì | solo i risultati finali | sì |
| Orari, luoghi, ritrovo | sì | sì | sì | sì | no | no |
| Convocati e rosa | sì | sì | sì | sì | no | solo il numero |
| Allenamenti e calendario | sì | sì | sì | sì | no | no |
| Chi è in campo ora | sì | sì | sì | se «mostra campo» è acceso | no | no |
| Minuti, cambi, marcatori, Statistiche | sì | sì | durante la gara | no | no | no |
| Calendario di tutte le annate insieme | sì | no | no | no | no | no |
| Presenze, relazioni, compleanni | sì | sì | no | no | no | no |
| Modificare gare, rosa, piano, codici | sì | sì | segna la gara | no | no | no |
| Rinnovare la password del dirigente | sì | no | no | no | no | no |

Finché un'annata non ha il **password delle famiglie**, chi apre il link vede quello che vedeva
prima (convocati e luoghi compresi) e gli allenamenti restano nascosti.

Le immagini che il dirigente crea ed esporta (card del risultato, bacheca del torneo)
contengono ancora i marcatori: decide lui se mandarle. La nota di fine torneo è un testo
libero e la leggono anche i genitori.

## Allenamenti e accessi (gennaio 2027), in quest'ordine

1. Supabase › SQL Editor: incolla `sql/supabase-allenamenti.sql` e premi Run. Va fatto dopo i
   due passi di dicembre e **prima** di approvare la pull request.
2. In una query nuova: `select public.partite_societa_password();`. Mostra **una volta sola** la
   password della società: salvala nel gestore di password. Rilanciandola ne nasce un'altra e
   la vecchia smette di valere, quindi si usa anche se è persa o finita in mani sbagliate.
3. Approva la pull request, non durante una gara.
4. Apri il link dell'app, scrivi la password della società e apri l'annata. In Calendario ›
   «Piano e password»: prima il piano, poi la password del mister, poi quella delle famiglie,
   ognuna con il suo messaggio già pronto. Se la password del dirigente è corta o l'hanno
   avuta in molti, rinnovala da lì.

**Un solo link per tutti**, quello dell'app. La schermata iniziale chiede la password e da quella
capisce annata e ruolo (`partite_entra`). La password non sta mai nel link. Il telefono la
ricorda; chi segue due annate le aggiunge da Squadra › Impostazioni › «Cambia o aggiungi».
I vecchi link `?squadra=…` e quelli dell'aiutante con il codice continuano a funzionare.

Da sapere:

- **La password della società apre i dati di tutti i ragazzi**: non va data a nessuno. Senza
  «Ricorda su questo telefono» scade chiudendo l'app; alla riapertura spariscono anche le copie
  dei dati, tranne quelle di un'annata con modifiche non ancora inviate.
- **Tentativi a caso.** Dopo 20 password diverse sbagliate in 15 minuti dalla stessa rete (500 in
  tutto) la schermata iniziale si ferma per un quarto d'ora; chi è già entrato continua. Il
  blocco vale solo lì: le altre funzioni, che ricevono già annata e password, si difendono con la
  lunghezza delle password. Quelle create dall'app hanno 8 caratteri casuali (famiglie e
  aiutante), 12 (mister e dirigente), 24 (società).
- Una password identifica il ruolo, non la persona. Se quella delle famiglie esce dal gruppo si
  cambia da «Password nuova»: chi ha la vecchia resta fuori subito.
- «Calendario di tutte le annate» (`CalendarioSocieta`) si apre dopo l'accesso società o dal
  Calendario di un'annata. Rilegge i dati ogni volta, quindi serve la rete, e non lascia copie
  sul telefono. Le gare di un torneo sono raccolte nella voce del torneo.
- Su iPhone l'app aggiunta alla schermata Home può richiedere la password una volta.
- Le presenze non hanno il motivo dell'assenza e non sono nel backup delle gare: «Scarica per
  Excel» ne fa una copia. A fine stagione si cancellano da Supabase con
  `delete from public.partite_presenze where data < '2027-07-01';` (data da adattare).
- Non partono notifiche per gli allenamenti: gli avvisi restano nel gruppo.
- Creare un'annata nuova richiede ancora la password amministratore di prima.

## Lettura per ruoli (dicembre 2026), in quest'ordine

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
- Le copie ridotte hanno il campo `vista` (`pubblica`, `aiutante` o `ospite`). Con `vista` presente
  l'app non attiva le modifiche del dirigente e il server rifiuta di sostituire l'archivio.
- Un campo nuovo di una gara o di un torneo **resta nascosto ai genitori** finché non lo si
  aggiunge sia in `partite_gara_pubblica` / `partite_torneo_pubblico` sia in `CAMPI_GARA` /
  `CAMPI_TORNEO` di `index.html`.
- Se il server non ha le funzioni nuove, l'app usa la lettura di prima e riduce i dati sul
  telefono: serve solo durante il passaggio.
- Allenamenti, presenze e accessi stanno in tabelle a parte (`partite_piano`, `partite_pause`,
  `partite_date`, `partite_presenze`, `partite_accessi`, `partite_amministra`) e passano da
  `partite_allenamenti` e `partite_allenamenti_salva`, che controllano il ruolo a ogni chiamata.
- Dopo `supabase-allenamenti.sql` non rilanciare `supabase-partite.sql`: si ferma da solo.
- Collaudo: `cd test && npm install && node test-partite.mjs && node test-allenamenti.mjs &&
  node e2e-partite.mjs && node e2e-allenamenti.mjs`.
  `salva_stato` nel collaudo è una ricostruzione: quella vera è solo su Supabase.
