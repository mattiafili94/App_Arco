# Mettere l'app sul Connect IQ Store (guida per Mattia)

Tutti gli accessi, i caricamenti e la pubblicazione li fai tu. Testi e icone: [scheda.md](scheda.md).
Si fa **dopo** che questa modifica è stata unita in `main`.

Garmin non mostra il modulo dello store senza accedere: i nomi dei campi non li ho potuti vedere. Se ti chiede
qualcosa che qui non c'è (per esempio se sei un "trader", cioè un venditore, o domande sui dati personali), **non
tirare a indovinare**: fai uno screenshot e chiedi a Claude.

## 1. Aggiorna il progetto

Nel terminale, dalla cartella principale del progetto (`C:\Users\matti\Progetti_Claude\Arco`):

```powershell
git switch main; git pull
```

```powershell
cd apps\garmin
```

## 2. Scatta le schermate (dal simulatore)

```powershell
.\garmin.ps1 prova instinct2x
```

Per salvare una schermata: menu **File** del simulatore (voce per catturare lo schermo) oppure `Win+Maiusc+S`.

Per vedere il segnapunti devi collegare il simulatore al tuo account: la simulazione di prova finisce nei tuoi
dati. **Non fotografare la schermata "Ciao …"** (c'è il tuo nome) e usa punti inventati.

1. Il codice di collegamento (prima di collegare; se è già collegato: File → Reset app data).
2. La scelta del formato (Nuova simulazione).
3. Il segnapunti con qualche freccia segnata.
4. Il riepilogo di fine volée.
5. Il riepilogo dopo "Fine".
6. Il contafrecce con qualche freccia contata.

Se vuoi, ripeti la 3 e la 5 con `.\garmin.ps1 prova venu3` (schermo a colori).

**Poi pulisci**: nella web app, Allenamento → il giorno di oggi → apri la simulazione di prova → "Elimina la
simulazione"; chiudi la sessione del contafrecce sull'orologio ed eliminala (nel giorno, "Frecce libere: … dall'orologio");
in Impostazioni → Orologio scollega il simulatore.

## 3. Prima in beta (la vedi solo tu)

1. Prepara il pacchetto (meno di un minuto; usa la tua chiave in `C:\Users\matti\garmin\developer_key`):

```powershell
.\garmin.ps1 pacchetto -Beta
```

2. Il file è `apps\garmin\bin\arco-1.0.0-beta.iq`.
3. Sull'orologio: apri l'app vicino al telefono (così partono le frecce rimaste), poi **togli la copia messa col
   cavo**: cancella `arco-instinct2x.prg` da `GARMIN\APPS`.
4. Vai su https://apps.garmin.com/developer/upload, accedi, accetta le condizioni sviluppatore se le chiede.
5. Carica il file `.iq` e **spunta "Beta App"**.
6. Compila nome, descrizione, icona e schermate (da `scheda.md`). Prezzo: gratis. Il nome sviluppatore e il
   contatto possono essere visibili a tutti: scegli cosa mostrare.
7. Sul telefono apri la pagina della beta (la trovi tra le tue app caricate, con lo stesso account Garmin) e
   installala sull'orologio.
8. Prova: apri l'app, collega con il codice, segna qualche freccia, "Fine", controlla nella web app. Poi cancella la
   simulazione di prova.

## 4. Poi pubblica

1. Prepara il pacchetto vero (senza `-Beta`):

```powershell
.\garmin.ps1 pacchetto
```

2. Il file è `apps\garmin\bin\arco-1.0.0.iq`.
3. Stessa pagina di caricamento, come **app nuova** (non l'aggiornamento della beta), **senza** spuntare "Beta App".
   Stessi testi e immagini.
4. Garmin la controlla: di solito entro 72 ore. Se la rifiuta, manda a Claude il testo della mail.
5. Quando è approvata, togli la beta dall'orologio (e dal telefono) e installa quella pubblica: va ricollegata con un
   codice nuovo.
6. **Manda a Claude l'indirizzo della pagina nello store**: lo scrive in `apps/web/src/pagine/storeGarmin.ts`, e
   nell'app compare il collegamento al posto di "in arrivo".
7. Fai installare l'app a un secondo atleta seguendo "Come installare" in Impostazioni → Orologio.

## Da non perdere

La chiave `C:\Users\matti\garmin\developer_key`: senza, l'app sullo store non si può più aggiornare. Tienine una
copia al sicuro (chiavetta o cassaforte delle password), mai nella repo.
