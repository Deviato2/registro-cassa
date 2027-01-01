# Registro Cassa – app Android

Registro di cassa personale per telefono: patrimonio, categorie, movimenti,
ricorrenti, obiettivi, analisi e backup. Funziona senza internet e i dati
restano sul telefono, dentro l'app. **In questo repository non c'è nessun
dato personale**: solo il codice.

## Installazione e aggiornamenti

- L'APK si scarica dalla release
  [`apk-latest`](https://github.com/Deviato2/registro-cassa/releases/tag/apk-latest)
  (`Registro-Cassa.apk`) e si installa sopra la versione già presente:
  i dati restano, perché la firma è sempre la stessa.
- Dalla build con gli aggiornamenti in-app, le nuove versioni arrivano con
  un avviso dentro l'app (banner con le novità, download e conferma di
  installazione di Android). Il controllo manuale è in
  Impostazioni → Controlla aggiornamenti.
- Il repository è pubblico perché l'app, senza login, deve poter leggere
  la release per accorgersi degli aggiornamenti. Il codice è pubblico,
  i dati no: vivono solo sul telefono.

## Cosa fa

- **Home**: patrimonio totale, entrate/spese/risparmio del mese, confronto col
  mese scorso, patrimonio previsto a fine mese (mediana del risparmio
  netto degli ultimi 6 mesi completi, con spiegazione del calcolo),
  modelli rapidi da un tocco, prossime scadenze, ultimi movimenti.
- **Categorie, Movimenti, Patrimonio, Analisi**: donut per categoria,
  ricerca e filtri, andamento del patrimonio, calendario-heatmap delle spese,
  giorni della settimana, categorie in crescita/calo, anno su anno,
  confronto tra periodi, andamento del patrimonio, riepilogo per la
  dichiarazione.
- **Strumenti**: movimenti ricorrenti (anche con importo variabile da
  controllare), obiettivi di risparmio, modelli rapidi, duplica movimento,
  tag nelle note, esportazione CSV/PDF.
- **Privacy**: occhio per nascondere gli importi, blocco all'apertura con
  PIN e/o impronta (opzionale, spento di default), schermata oscurata
  nelle app recenti (opzione separata: blocca anche gli screenshot),
  importi nascosti nel widget.
- **Patrimonio e investimenti**: posizioni ETF/bond con quote, PMC,
  guadagno e allocazione; acquisti/vendite che aggiornano la liquidità senza
  contare come spesa/entrata; prezzi giornalieri automatici da
  `prices.json`: ETF da Yahoo Finance (chiusure Milano/Xetra) e bond
  (BTP28, BUND29, FRA29, ROM27) dalle pagine pubbliche Teleborsa,
  aggiornati da un job GitHub Actions nei giorni feriali alle 18:30 UTC
  (19:30 italiane) sulla branch `prezzi`, senza commit su `main`.
  Se una fonte non risponde o il prezzo è sospetto (fuori 40–160 o
  scostamento oltre ±10% dal precedente) si conserva l'ultimo prezzo
  noto; il prezzo manuale in posizione è un fallback e vale solo se
  impostato dopo l'ultimo prezzo automatico. PAC con obiettivi per
  gruppo e suggerimento di
  divisione senza vendere; cedole/dividendi e scadenze bond; fondi
  pensione, crediti e debiti manuali; patrimonio totale con snapshot
  mensili e composizione in Home. Import posizioni da CSV e export CSV.
  Le quantità restano solo sul telefono e nei backup: nel repository
  ci sono solo ticker e prezzi pubblici.
- **Widget Home**: patrimonio totale, spese del mese, variazione del
  mese (opzionale) e pulsanti per nuova entrata / apri
  app / nuova spesa. Si aggiorna a ogni salvataggio.
- **Backup**: automatici nella memoria dell'app e, se l'utente sceglie
  una cartella col selettore di sistema Android (una volta sola, permesso
  persistente), copia automatica aggiornata + copia datata ogni 30 giorni
  in quella cartella; export CSV (formato 1Money) e JSON completo,
  **backup cifrato con password** (AES-GCM, chiave derivata con PBKDF2).
  Import da CSV 1Money, JSON e backup cifrato, con copia di sicurezza
  automatica prima di ogni operazione distruttiva.

## Dati e sicurezza

- Dati in **IndexedDB** (con copia secondaria in localStorage e migrazione
  verificata dalle versioni vecchie). Se un salvataggio fallisce, l'app lo
  segnala subito.
- La chiave di firma **non sta nel repository**: arriva dai GitHub Secrets
  (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
  `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) ed è la stessa chiave
  storica, così gli aggiornamenti si installano sopra senza perdere dati.
  Se un Secret manca, la build si ferma invece di firmare con altro.
- I Secrets non si possono rileggere: conviene tenere una copia privata di
  chiave e password in un password manager. Se si perdessero repository e
  Secrets insieme, non si potrebbero più pubblicare aggiornamenti
  installabili sopra l'app attuale.

## Sviluppo

- Capacitor 8, app in un unico file `src/app.html`, ponte nativo in
  `src/native.js`, plugin Android in
  `android/app/src/main/java/it/registrocassa/app/`
  (aggiornamenti, privacy/biometria, widget).
- `npm ci`, `npm test` (test delle funzioni critiche), `node build.mjs`
  prepara `www/`, `npx cap sync android` sincronizza il progetto Android.
- Id app `it.registrocassa.app`. Non cambiare `server.androidScheme` in
  `capacitor.config.json`: i dati salvati sono legati a quell'indirizzo.
- Build su GitHub Actions (`.github/workflows/build-apk.yml`): push su
  `main` compila, testa e pubblica nella release rolling `apk-latest`
  con build `100 + run_number` (offset necessario dopo la ricreazione
  pulita del repository del 31/12/2026); i branch `migliorie-*` producono
  solo un artifact di prova.
- Le novità mostrate nel banner di aggiornamento stanno nelle note della
  release, generate dal workflow: aggiornarle lì a ogni release.
