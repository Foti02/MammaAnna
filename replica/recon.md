# Recon – mammanna.it (dicembre 2026)

**Scopo**: rifare il sito di Mamm'Anna Pizzeria-Birreria (Brindisi) come sito statico,
più veloce e curato, con i panini mostrati in 3D. Fonte: solo pagine pubbliche del sito.

**Core loop**: il cliente apre il sito dal telefono → guarda il menù → chiama per prenotare.

## Fonti

| fonte | URL |
| --- | --- |
| home | https://www.mammanna.it/ |
| contatti | https://www.mammanna.it/?page_id=2747 |
| 14 pagine menù | `?page_id=2778, 2866, 2848, 2900, 2895, 2821, 2908, 2914, 2927, 2939, 2952, 2958`, `/focacce/`, `/contorni/` |
| social | Facebook mammanna.br, Instagram mammanna.brindisi, Tripadvisor d23389100 |

Stack attuale: WordPress + Elementor (tema Royal Elementor Kit), plugin Essential Addons,
Happy Addons, Royal Addons, GTranslate, Complianz, Burst Statistics, Auto Terms. Hosting Aruba.

## Schermate

| ID | schermata | percorso | scopo | componenti |
| --- | --- | --- | --- | --- |
| S01 | Home | `/` | presentazione, specialità, accesso al menù, storia, contatti | hero, card categorie, recensioni, timeline, orari |
| S02 | Contatti | `?page_id=2747` | telefono, indirizzo, orari | blocco contatti |
| S03–S16 | Categoria menù (×14) | `?page_id=…` | lista piatti con prezzo | voce menù, nota allergeni, link alle altre categorie |
| S17 | Privacy / Cookie / Termini | vari | obblighi legali | testo |
| S18 | Banner cookie | overlay | consenso | banner Complianz |

Ogni pagina ripete hero, intestazione e footer (in HTML compaiono due volte: versione desktop e mobile).

## Flussi

```
F01 Consulta il menù       S01 → card categoria → S03..S16 → altra categoria (nuovo caricamento)   ≥ 3 tap
F02 Prenota un tavolo      S01 → "Book a Table" (link a contatti) → S02 → tocca il numero          3 tap
F03 Lascia una recensione  S01 → icona Google/Tripadvisor (link di ricerca Google con parametri)    2 tap
```
Obiettivo nuovo sito: menù su una pagina sola (1 tap), prenotazione con barra fissa "Chiama" (1 tap).

## Dati (inferiti)

```
Categoria  nome, ordine                      evidenza: card menù home      confidenza: alta
Piatto     nome, descrizione, prezzo(i), surgelato (asterisco)
                                              evidenza: pagine S03..S16     confidenza: alta
Panino     = Piatto + strati (ingredienti in ordine)   evidenza: descrizioni   confidenza: media
Locale     telefono 0831 156 4426, Via Colonne 32 72100 Brindisi,
           orari invernale 19:30–23:30, estivo 19:30–00:00, P.IVA 02655470744
```

## Problemi trovati

Quelli segnalati dal titolare (1–22) sono tutti confermati. In più:

- La home in HTML contiene hero, specialità, "about" e footer duplicati (blocchi desktop/mobile di Elementor): pagina da 260 KB solo di HTML.
- Link "Lascia una recensione" = ricerca Google con parametri di tracciamento (`gs_lcrp=…`).
- Prezzi mancanti su molte voci (es. Zio Bruno, Zio Pino, metà delle pizze): sul vecchio sito il prezzo non compare.
- Voci duplicate senza senso nei Panini di Terra ("Zio Michele 41", "Zio Bruno 43", "Papà Dionisio 50" con "Due Hamburger").
- Refusi: "brurrata", "Scotatta", "alla pistra", "DERVIATI", "cl..33", "D.o.p.g", "Kwak\"" con virgolette spaiate.
- "©2024": anno fermo.
- 20 immagini su 25 con `alt=""`.
- Nessuna intestazione HSTS / CSP; `xmlrpc.php` esposto; 4 pacchetti di addon Elementor (superficie d'attacco e peso).
- Nessun dato strutturato `Restaurant` (Schema.org).
- Font e statistiche esterni → serve banner cookie.

## Fuori portata

- Prenotazione online con conferma: richiede un backend o un servizio esterno (TheFork, ecc.) → per ora telefono.
- Foto: non riuso le immagini del vecchio sito; i panini sono modelli 3D generati via codice.
- Pagine privacy/cookie/termini: restano quelle esistenti finché non vengono migrate.

## Dimensione

1 pagina, 3 flussi, 2 entità. Parte difficile: i 16 panini 3D. Taglia **S**.
