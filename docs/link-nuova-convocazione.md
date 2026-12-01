# Link «nuova convocazione» già compilata

Serve a Jarvis per preparare una partita senza scrivere nel database: il link apre
l'app sul telefono del dirigente con la scheda **Nuova convocazione** già compilata.
I convocati restano vuoti; il dirigente li sceglie e tocca **Salva la convocazione**.
Finché non salva, nell'app non cambia niente e i genitori non vedono nulla.

## Indirizzo

```
https://fortunatofilippo-feel79.github.io/torino-2015/?squadra=2015&nuova=1&avv=…&data=…&ora=…&tipo=…&casa=…&ind=…
```

| Parametro | Cosa | Esempio |
|---|---|---|
| `squadra` | id della squadra | `2015` |
| `nuova` | deve valere `1` | `1` |
| `avv` | avversario | `Soccer%20Boys` |
| `data` | giorno, AAAA-MM-GG | `2026-12-05` |
| `ora` | inizio gara, HH:MM | `16:00` |
| `ritrovo` | ora del ritrovo, HH:MM (facoltativo) | `15:15` |
| `tipo` | `campionato`, `amichevole` o `torneo` | `amichevole` |
| `torneo` | nome del torneo, solo se `tipo=torneo` | |
| `casa` | `1` in casa, `0` in trasferta | `0` |
| `ind` | indirizzo del campo | `Varese%2C%20via%20Majano` |
| `note` | cosa portare (facoltativo) | |

I testi vanno codificati per URL (spazio = `%20`, virgola = `%2C`).

## Comportamento

- Funziona solo sul telefono che ha la chiave di scrittura. Un genitore che apre il link
  vede l'app normale.
- Se esiste già una gara nello stesso giorno con lo stesso avversario, apre quella: niente
  doppioni.
- Se c'è una partita in corso, l'app apre quella e il link viene ignorato.
- Dopo l'apertura i parametri spariscono dall'indirizzo: ricaricando la pagina la scheda non
  si riapre.
- Valori non validi (data o orari scritti male, tipo sconosciuto) restano vuoti o tornano al
  valore predefinito.
