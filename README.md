# Mamm'Anna – sito

Sito statico di Mamm'Anna Pizzeria Birreria (Brindisi): una pagina con panini 3D che si aprono al tocco, menù completo con ricerca, storia, contatti.

- Nessuna build: carica la cartella così com'è su qualsiasi hosting statico (anche Aruba).
- Prova in locale: `npx http-server .` e apri http://localhost:8080
- Menù e prezzi: `js/menu.js`. Per un panino nuovo aggiungi `layers` con gli ingredienti dal basso; gli ingredienti disponibili sono in `INGR` dentro `js/burger.js`.
- Foto: `assets/foto/` (dal vecchio sito, convertite in WebP); collegamento piatto → foto in `js/photos.js`.
- three.js (MIT) e i font Fraunces e DM Sans (OFL) sono in locale: nessuna chiamata a servizi esterni, quindi niente banner cookie.

Prima di andare online:
- migrare le pagine privacy, cookie e termini, oggi linkate al vecchio WordPress.

Analisi del vecchio sito: `replica/recon.md`.
