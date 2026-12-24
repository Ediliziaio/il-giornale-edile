# Istruzioni per chi modifica questo sito

## Ritmo di pubblicazione: in pausa dal 24 dicembre 2026

Su questo sito non si pubblicano articoli nuovi. Vale per le persone e per le attività automatiche: chi arriva qui con un articolo nuovo si ferma, non apre la richiesta di modifica e lo scrive nel proprio esito.

Motivo: dal 25 novembre al 22 dicembre 2026 Google ha mostrato solo la home, su 100 pagine. Altri articoli allungano la coda delle pagine scartate.

Resta utile, una pagina alla volta: correggere errori, aggiornare gli articoli già pubblicati, aggiungere dati e fonti verificati, unire quelli troppo simili con un reindirizzamento. Indirizzo e data di prima pubblicazione non cambiano.

La pausa finisce quando il titolare toglie questa sezione.

## Impaginazione

Testata, menu, piè di pagina, home, pagine di sezione e `guide.html` li compone `scripts/impagina.mjs`, primo passo di `npm run build`. Legge gli articoli dall'HTML del repository e non ne tocca il testo. Rilanciato senza novità non cambia niente (`node scripts/impagina.mjs --prova` elenca le pagine che cambierebbe).

- L'apertura della home è sempre l'articolo più recente su fotovoltaico, accumulo o comunità energetiche: non si sceglie a mano.
- In `scripts/impagina.json` stanno le copertine con il titolo stampato nella foto (negli elenchi non si mostrano), i temi, le guide in evidenza e i comparatori.
- Un articolo compare negli elenchi con «Contenuto sponsorizzato» se la sua pagina lo dichiara.
- La curva gialla è un disegno: niente numeri, scale o scritte che la facciano sembrare un dato.
- I file in `/assets` restano un anno nella memoria del browser: un file cambiato prende un nome nuovo.
