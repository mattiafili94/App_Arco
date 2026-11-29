# Versione 1.2 — Il contafrecce conta da solo (dopo la 1.0)

Idea: al rilascio l'arco dà un colpo secco al polso, che l'accelerometro sente. Codice normale sull'orologio
(soglia + almeno qualche secondo tra due tiri), **niente AI**. Ogni **tipo d'arco** ha la sua regola: olimpico
(clicker, stabilizzatori) e compound (sgancio meccanico) danno colpi diversi; si usa solo quella dell'arco scelto
nella sessione (già salvato dalla PR 10). Modello: **Opus 5.5 alto** per tutte e due le PR.

## PR 11 — Modalità prova (solo per Mattia e chi fa le prove)

- Nel contafrecce, voce nascosta "Prova sensori": registra l'accelerometro mentre si tira e il momento di ogni +
  premuto (la verità da confrontare).
- Prima di tutto controllare sull'Instinct 2X quanto spesso si leggono i sensori e quanta memoria/batteria serve;
  scriverlo in `apps/garmin/CLAUDE.md`. Se non basta a sentire il colpo, ci si ferma qui.
- Come escono i dati dall'orologio: decidere (pezzi piccoli verso una tabella temporanea del server visibile solo
  all'amministratore, oppure dal simulatore/cavo). Mai nomi: le prove si chiamano per arco e data.
- Prove: 3–4 sessioni vere con l'**olimpico** (Mattia) e 3–4 con un **compound** (un'atleta della Compagnia),
  orologio sul polso del braccio dell'arco; annotare anche gesti che possono ingannare (appoggiare l'arco,
  togliere le frecce dal bersaglio, camminare).

## PR 12 — "Conta da solo"

- Regola per ogni arco scelta sui dati delle prove; nella repo solo **esempi anonimi e brevi** per i test (come gli
  esempi Fitarco).
- Interruttore "Conta da solo" nel contafrecce: l'orologio propone il numero, + e − correggono. Le sessioni
  segnano se il numero è automatico o corretto a mano (per migliorare la regola dopo).
- Si attiva per un arco solo se nelle prove sbaglia di poco (da decidere con Mattia guardando i numeri, es. meno di
  2 frecce su 100). Gli altri archi restano manuali finché non ci sono prove.
- Test: la regola sugli esempi registrati dà il numero giusto (con la tolleranza scelta); misura della batteria in
  una sessione di 2–3 ore.
