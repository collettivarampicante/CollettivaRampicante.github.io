# TALEE · mappa online

Sito statico di sola visualizzazione, servito da GitHub Pages dalla radice del ramo `main`. Nessuna compilazione.

- `dati/`, `intro/foto/` e `intro/elenco_foto.js` li aggiorna il pulsante **PUBBLICA** dello Studio, che vive sul computer di chi gestisce la mappa. Non modificarli a mano: la pubblicazione successiva cancellerebbe le modifiche.
- Fai `git pull` prima di lavorare. Niente force push e niente obbligo di pull request su `main`: bloccherebbero PUBBLICA.
- Non spostare o rinominare `index.html`, `dati/`, `intro/`, `codice/` e `.nojekyll`.
- `codice/` è condiviso con lo Studio: ogni modifica fatta qui va copiata anche in `TALEE/ONLINE/codice/` sul computer del gestore.
- JavaScript classico (non moduli ES), commenti e testi in italiano. Librerie a versione fissa da unpkg.
- Non inserire mai chiavi o token nel repository.
