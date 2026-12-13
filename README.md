# Tavolo TCG

Simulatore locale in italiano con catalogo esterno. Carica un file JSON con carte e mazzi, poi gioca contro l’IA o alternati con un’altra persona sullo stesso dispositivo. Il tavolo mostra la mano del giocatore che ha la priorità e copre quella dell’altro.

## Avvio

Apri un terminale nella cartella del progetto con Node.js 22 o successivo.

```sh
npm install
npm test
npm run dev
```

Apri [Tavolo TCG](http://127.0.0.1:5173) e usa **Importa carte e mazzi**. Puoi poi importare altre liste, costruirle nella vista **Mazzi** o esportarle in JSON. Il catalogo caricato rimane nella scheda corrente. I mazzi salvati usano lo spazio locale del browser e tornano disponibili importando lo stesso insieme di identificativi.

Il progetto parte con un catalogo vuoto. Le quattro schede astratte in `test/fixture.json` servono alla suite automatica. Il server pubblica solo l’interfaccia e ascolta su localhost.

Se il catalogo locale dei sei precostruiti è stato generato, il server lo rende disponibile all’avvio. Seleziona i due mazzi e premi **Gioca contro il bot**. Il browser ricorda l’ultimo abbinamento per quel catalogo. **Impostazioni partita** contiene importazione, seme, soglia e **Due giocatori locali**. A fine partita, **Rivincita** riusa mazzi e modalità con un nuovo seme, mentre **Cambia mazzi** torna alla selezione.

Durante la partita, passa il puntatore su una carta o portala a fuoco con Tab per aggiornare la scheda a lato. **Ispeziona carta** apre la scheda anche su schermi stretti. Con una carta a fuoco puoi aprirla premendo **I** e chiuderla con **Esc**. La scheda mostra le statistiche correnti delle unità sul tavolo e rispetta la visibilità delle carte coperte.

La plancia separa le postazioni dei giocatori, le tre corsie, la mano e il leggio. Ogni postazione ha pile distinte per mazzo, scarti ed esilio e una zona rune con due file per pronte ed esaurite. Apri **Scarti** o **Esilio** per ispezionare le carte visibili. Durante uno scontro, il campo distingue attacco e difesa e la catena mostra per prima l’azione che si risolve per prima. Carte in mano, unità e anteprima usano la stessa fonte visiva. Il convertitore conserva riferimento immagine, orientamento e rarità disponibili. Le stampe del CDN riconosciuto sono mostrate come illustrazioni ritagliate, con i valori e il testo italiano resi dalla UI. Non vengono incluse nel pacchetto del simulatore. Per una tua immagine, usa un nome semplice come `scout.webp` in `user-import/illustrazioni/` e indica URL`scout.webp` in `artworkUrl`. In assenza di un riferimento ammesso o in caso di mancato caricamento, resta la tavola vettoriale originale generata in locale.

Le illustrazioni vettoriali sono generate nel browser da nome, identificativo, domini, tipo e sottotipi. Non richiedono immagini di terzi o connessione a servizi esterni. I sottotipi sono facoltativi nei dati locali e si possono indicare con una lista di stringhe in `sottotipi` (alias `subtypes`).

Il tavolo segnala danni, barriere, conquiste, pescate, catena, carte coperte e permanenti temporanei a partire dagli esiti del motore. Le notifiche non interrompono la partita. Con la riduzione del movimento attiva, restano leggibili senza spostamenti o ingrandimenti.

Nella schermata iniziale puoi importare direttamente un catalogo o una lista di mazzi in JSON. Se aggiungi una lista a un catalogo già caricato, il primo nuovo mazzo è selezionato per te. Contro il bot, l’apertura entra nello schieramento quando ripristino, canalizzazione e pesca sono automatici. **Inizia turno** applica lo stesso flusso e si ferma quando il motore richiede una scelta o una risposta.

## Formato JSON

| Proprietà del file | Valore |
|---|---|
| `cards` / `carte` | Lista delle carte, obbligatoria all’importazione del catalogo |
| `decks` / `mazzi` | Lista dei mazzi, facoltativa |
| `keywords` / `paroleChiave` | Definizioni di parole chiave aggiuntive, facoltative |
| `set` | Mappa facoltativa da ID espansione a etichetta |
| `formato.copieMassime` | Limite copie per carta principale, da 1 a 60, predefinito 4 |

### Carte

| Campo importato | Alias italiano | Formato |
|---|---|---|
| `id`, `set` | Identici | ID alfanumerici, anche con trattini, punti e underscore |
| `name`, `title` | `nome`, `titolo` | Nome obbligatorio e titolo facoltativo |
| `type` | `tipo` | `Legend`, `Champion`, `Unit`, `Spell`, `Gear`, `Rune`, `Battlefield` |
| `domains` | `domini` | Lista di codici tra `Fury`, `Calm`, `Mind`, `Body`, `Order`, `Chaos`. Lista vuota per carte neutre. Leggende, Campioni e Rune richiedono un dominio |
| `energy` | `costoEnergia` | Intero non negativo, predefinito 0 |
| `power` | `costoPotere` | Mappa come `{"Fury":1}`, oppure un intero. Per un costo numerico non nullo serve un dominio unico o `power_domain` |
| `might`, `health` | `forza`, `salute` | Per unità e campioni. Se è presente solo `might`, lo stesso valore alimenta forza e salute iniziali |
| `keywords`, `effects` | `paroleChiave`, `effetti` | Liste strutturate, facoltative |
| `rules_text` | `testo` | Testo facoltativo visualizzato come fornito |
| `reaction`, `token` | `reazione`, `pedina` | Indicatori booleani facoltativi |

### Mazzi

Ogni mazzo ha `name`, `legend` e `chosen_champion` con i rispettivi ID, più `main_deck` e `rune_deck` come mappe da ID a quantità. Gli alias italiani sono `nome`, `legend`, `champion`, `main` e `rune`. Il simulatore richiede 40–60 carte principali, campione scelto incluso, e 12 rune compatibili con la Leggenda. `main_deck` elenca le altre carte: unità, incantesimi, artefatti e anche copie di Campioni del dominio della Leggenda. Il limite di copie conta anche il campione scelto. Solo il campione schierato dalla zona di comando vi ritorna quando lascia il gioco; le altre copie vanno negli scarti o in mano come le unità ordinarie. Per l’importazione di soli mazzi puoi caricare una lista, un oggetto con `decks` oppure un singolo mazzo.

### Interprete

Un elemento di `effects` dichiara `trigger`, `target`, `actions` e, facoltativamente, `cost`. Gli alias sono `innesco`, `bersaglio`, `azioni` e `costo`. Il bersaglio si scrive come stringa oppure come oggetto con `type` e i filtri `maxCost`, `maxMight` (alias `forzaMax`: forza attuale massima, per esempio «with 3 Might or less»), `domain`, `ready`, `atBattlefield` (alias `inCampo`: solo unità su un campo, escluse quelle alla base), `oneBattlefield` (alias `unCampo`: con `all` e `atBattlefield`, il giocatore sceglie un campo con almeno un bersaglio valido e l’effetto colpisce tutte le unità bersaglio di quel campo; senza campi validi l’incantesimo non si può giocare). L’eventuale costo usa gli stessi campi Energia/Potere di una carta. La fonte paga il costo dell’effetto quando ci sono bersagli validi e risorse sufficienti.

```json
{
  "trigger": "ALLA_GIOCATA",
  "target": {"type": "UNITA_NEMICA", "maxCost": 3},
  "actions": [{"type": "INFLIGGI_DANNI", "value": 2}]
}
```

- **Inneschi:** `ALLA_GIOCATA`, `ALL_ATTACCO`, `ALLA_DIFESA`, `ALLA_CONQUISTA_BATTLEFIELD`, `INIZIO_TURNO_SE_CONTROLLATO`, `ALLA_MORTE_UNITA`, `AL_LANCIO_INCANTESIMO`, `ALLO_SCARTO` («When you discard me»: si attiva dagli scarti dopo lo scarto), `INIZIO_TURNO` (dopo canalizzazione e pesca), `INIZIO_FASE_INIZIALE` («At start of your Beginning Phase»: si risolve subito dopo il ripristino, prima di canalizzare e pescare), `FINE_TURNO`, `AURA_PASSIVA`, `AL_MOVIMENTO` (l’unità si sposta su un campo con una navigazione o con `SPOSTA_UNITA`, anche verso la base; con `soloInCampo: true` vale solo se arriva su un campo), `PRIMA_MORTE_ALLEATA` (la prima volta in ogni turno che muore un’unità alleata, pedine comprese: si innescano solo le fonti ancora in gioco, quindi non la carta che muore per prima; il contatore `mortiNelTurno` si azzera a fine turno per entrambi), `GIOCATA_TURNO_AVVERSARIO` (il giocatore mette in catena una carta nel turno dell’avversario; si risolve prima della carta), `ALLA_CONQUISTA_GIOCATORE` (il giocatore conquista un campo: si innescano Leggenda, artefatti e unità di chi conquista, e «qui» indica il campo conquistato).
- **Bersagli:** `NESSUNO`, `SE_STESSO`, `UNITA_ALLEATA`, `UNITA_NEMICA`, `QUALSIASI_UNITA`, `BATTLEFIELD`, `GIOCATORE`, `CARTA_MANO`, `CARTA_SCARTI` (una carta dei propri scarti, con `cardType` alias `tipoCarta` `UNITA` o `INCANTESIMO`). Le azioni della stessa abilità condividono il bersaglio.
- **Azioni:** `PESCA_CARTE`, `GUADAGNA_ENERGIA`, `GUADAGNA_POTERE`, `INFLIGGI_DANNI`, `CURA`, `POTENZIA_STATISTICHE`, `INDEBOLISCI_STATISTICHE`, `DISTRUGGI_UNITA`, `RIMBALZA_IN_MANO`, `SPOSTA_UNITA`, `RIPRISTINA_CARTA`, `ESAURISCI_CARTA`, `GUADAGNA_PUNTI`, `CREA_PEDINA`, `RIDUCI_COSTO_INCANTESIMI`, `SCARTA_CARTE`, `ENTRANO_PRONTE`, `DUELLO`, `RICHIAMO_INVECE_DELLA_MORTE`, `RIPRISTINA_RUNE`, `RECUPERA_IN_MANO`, `GIOCA_DAGLI_SCARTI`, `BONUS_DANNI`, `VISIONE`, `TEMPORANEO`, `VITTORIA`. Ogni azione ha `type` e un `value` intero da 0 a 60. I modificatori accettano `temporary`, `soloForza`, `soloSalute` e, per una riduzione della forza, `minimum` (alias `minimo`). Le aure applicano modificatori di statistiche oppure `RIDUCI_COSTO_INCANTESIMI` con bersaglio `NESSUNO`: riduce di `value` il costo in Energia degli incantesimi del controllore, senza scendere sotto `minimum`; più riduzioni si applicano in ordine. `GUADAGNA_ENERGIA` accetta `soloIncantesimi: true` (alias `spellsOnly`): l’energia va in una riserva separata, spesa per prima quando giochi un incantesimo e azzerata a inizio turno come l’energia normale. Un effetto con `soloInCampo: true` (alias `atBattlefield`) su un’unità vale solo mentre la fonte è su un campo. Le pedine richiedono `card` con l’ID di un’unità dichiarata con `token: true`. Senza bersaglio vanno nella base; con `here: true` (alias `qui`) sul campo in cui si trova la fonte, altrimenti nella base; con bersaglio `BATTLEFIELD` e `base: true` il giocatore sceglie tra la base e i campi ammessi, una destinazione per tutte le pedine dell’effetto. `ENTRANO_PRONTE` è l’unica azione del proprio effetto: senza bersaglio, le unità che il giocatore schiera fino a fine turno entrano pronte (pedine comprese); come aura su `UNITA_ALLEATA` con `tutti: true`, entrano pronte le unità nuove che rientrano nel bersaglio. I filtri del bersaglio `another: true` (alias `altra`) escludono la fonte, `here: true` (alias `qui`) limita alle unità nel luogo della fonte, base compresa, oppure nel campo conquistato. Nel bersaglio, `inClash: true` (alias `inScontro`) seleziona le unità sul campo dello scontro in corso con qualsiasi innesco, aure e incantesimi compresi; `combatRole` (alias `ruolo`) vale `ATTACCANTE` o `DIFENSORE`; `alone: true` (alias `sola`) richiede che l’unità sia l’unica del suo controllore nel proprio luogo. L’azione con `seSola: true` si applica solo se il bersaglio è l’unica unità del suo controllore nel proprio luogo. `CANALIZZA_RUNE` accetta `esaurite: true` (la runa dà il suo potere ma non energia in quel turno) e `altrimentiPesca` (carte da pescare se non si canalizza alcuna runa). La condizione `{"chi":"ALLEATO","zona":"RUNE","minimo":8}` richiede almeno 8 rune canalizzate. La condizione `{"chi":"NEMICO","zona":"QUI","minimo":1,"pronta":true}` conta le unità di quel giocatore nello stesso luogo, con `minimo` da 1 a 12. `SCARTA_CARTE` richiede il bersaglio `CARTA_MANO` come unica azione dell’effetto: il controllore sceglie esattamente `value` carte dalla propria mano, oppure scarta tutta la mano se ne ha di meno. Una carta giocabile dalla mano (unità, campione, incantesimo, artefatto) accetta `additionalCost` (alias `costoAggiuntivo`) con `type` `ESAURISCI_UNITA` (un’unità alleata pronta), `DISTRUGGI_UNITA` (un’unità alleata) o `SCARTA_CARTE` (1 altra carta dalla mano), `optional` (alias `facoltativo`) e, facoltativa, `reduction` (alias `riduzione`): l’energia da pagare scende di quel valore se si paga il costo. Il costo si sceglie al momento della giocata: ogni modo di pagarlo è una mossa distinta con il campo `costo` (UID dell’unità oppure `m<indice>` della carta in mano); un costo obbligatorio senza unità o carte disponibili rende la carta non giocabile. L’unità distrutta come costo innesca gli effetti alla morte. Su un incantesimo con costo facoltativo, un effetto alla giocata con `ifAdditionalCostPaid` (alias `seCostoPagato`) `true` o `false` si risolve solo se il costo è stato pagato o no. `RIPRISTINA_RUNE`, con bersaglio `NESSUNO` e fuori dalle aure, rende pronte fino a `value` rune esaurite del controllore. `DUELLO` vale solo su un incantesimo, come unica azione di un effetto alla giocata con un solo bersaglio unità, dopo un effetto alla giocata che sceglie un’unità: le due unità si infliggono a vicenda, nello stesso momento, danni pari alla propria forza. Se una delle due non è più in gioco il duello non avviene; il duello non serve per poter giocare la carta, quindi senza unità nemiche si applicano solo gli altri effetti. `RICHIAMO_INVECE_DELLA_MORTE` protegge l’unità bersaglio fino a fine turno: la prossima volta che muore (danni, distruzione o costo aggiuntivo) torna invece nella base del controllore, esaurita e senza danni. Non è uno spostamento né una morte, quindi non scatta alcun innesco; la protezione vale una volta sola.

**Danni bonus e ritiro.** `BONUS_DANNI` vale solo in un’aura con bersaglio `NESSUNO` e `value` ≥ 1: ogni `INFLIGGI_DANNI` di incantesimi e abilità (attivate o a innesco) del controllore infligge `value` danni in più a ogni bersaglio, anche con danno base 0; più fonti si sommano. Non vale per i danni di combattimento né per `DUELLO`. Un effetto con `ifKilled: true` (alias `seUcciso`), subito dopo un effetto con lo stesso innesco che danneggia o distrugge una sola unità, si risolve solo se quell’unità muore davvero: niente se la Barriera assorbe il danno o se il richiamo la salva. `SPOSTA_UNITA` con `isola: -1` e bersaglio `UNITA_ALLEATA` con `upTo` e `atBattlefield` riporta alla base fino a N unità scelte: è uno spostamento (innesca `AL_MOVIMENTO`) e, se una reazione svuota un lato del campo prima dello scontro, lo scontro non avviene e non ci sono danni di combattimento.

**Visione e campo libero.** `VISIONE` (valore 1, bersaglio `NESSUNO`, unica azione dell’effetto, di solito facoltativo alla giocata) mostra al proprietario la prima carta del mazzo principale: «Ricicla in fondo al mazzo» la sposta in fondo, «Lasciala in cima» la lascia dov’è. Solo il proprietario ne legge il nome nella riga guida; la cronaca resta neutra. Con il mazzo vuoto non succede nulla. La parola chiave «Vision» va definita nel dizionario locale con questo effetto. Un’unità con `openBattlefield: true` (alias `campoLibero`) può essere giocata anche su un campo libero, cioè senza unità e quindi senza controllo (regola 170.11.c): ogni campo libero è una mossa distinta con il campo `pos`. Arrivando su un campo vuoto l’unità lo conquista subito; giocare non è uno spostamento e non innesca `AL_MOVIMENTO`. Se alla risoluzione il campo non è più libero, l’unità arriva comunque e parte lo scontro, con chi l’ha giocata come attaccante.

**Campi di battaglia.** Un mazzo può indicare `battlefields` (alias `campi`): da 1 a 3 campi diversi, separati dal mazzo principale. All’inizio della partita ogni giocatore pesca a caso uno dei propri campi, in modo deterministico con il seme della partita (regola 488.5.a): quello del primo giocatore va nella prima posizione, quello del secondo nella seconda, e il terzo campo resta generico o è quello di `formato.campi`. I punti restano 1, 1 e 2 per posizione, salvo `battlefield_points` della carta. Divergenza dal Duello ufficiale (2 campi da 1 punto): il tavolo mantiene 3 campi. Le abilità di un campo usano gli inneschi `CONQUISTA_QUI` («When you conquer here»), `TENUTA_QUI` («When you hold here», insieme al punto di tenuta) e `DIFESA_QUI` («When you defend here», all’apertura dello scontro, per chi difende), che valgono per il giocatore che conquista, tiene o difende, a prescindere da chi ha portato il campo. Le aure di un campo hanno bersaglio `{"type":"QUALSIASI_UNITA","all":true,"here":true}` e valgono per le unità di entrambi i giocatori che si trovano lì: modifiche di statistiche oppure `BONUS_DANNI`, che aumenta di `value` ogni istanza di danno di incantesimi e abilità di qualsiasi giocatore contro quelle unità (non il combattimento) e si somma agli altri bonus. Un effetto con `atEndOfTurn: true` (alias `aFineTurno`) si risolve alla fine del turno in cui scatta. `VITTORIA` fa vincere subito il controllore dell’effetto. Su `POTENZIA_STATISTICHE`, `thisCombat: true` (alias `fineScontro`) fa durare il bonus fino alla chiusura dello scontro. Nell’editor dei mazzi la sezione dei campi accetta al massimo 3 campi diversi; sul tavolo il titolo del campo mostra il testo in italiano e «Campo di Giocatore N».

**Temporaneo, artefatti distrutti e Respingere.** `TEMPORANEO` (unica azione, su una singola unità) rende temporaneo il bersaglio; con `orGear: true` (alias `oArtefatto`) si può scegliere anche un artefatto in gioco di qualsiasi giocatore. All’inizio della fase iniziale del controllore, dopo il ripristino e prima degli altri inneschi della fase e del punteggio, le sue unità e i suoi artefatti temporanei muoiono. Un artefatto distrutto va negli scarti del proprietario e innesca i suoi effetti `ALLA_MORTE_UNITA` («distrutto»). Un effetto con `eachPlayer: true` (alias `ogniGiocatore`), bersaglio `UNITA_ALLEATA` e unica azione `DISTRUGGI_UNITA` fa scegliere prima a chi gioca la carta e poi all’avversario una propria unità; chi non ne ha non perde nulla e la carta si gioca anche senza unità. La parola chiave `RESPINGERE` (nel dizionario locale «Deflect» con `maps_to: RESPINGERE`) obbliga l’avversario a pagare 1 potere di qualsiasi dominio (dalla riserva o riciclando una runa) per scegliere l’unità con un incantesimo o un’abilità: senza potere disponibile non è un bersaglio valido. Gli effetti su tutte le unità o su un campo a scelta non pagano.

**Copia delle abilità con Esaurisci (Heimerdinger - Inventor).** Un’unità con `copyExhaustAbilities: true` (alias `copiaAbilitaEsaurimento`; dal testo «I have all Exhaust abilities of all friendly legends, units, and gear») ha tutte le abilità `ATTIVAZIONE` con `exhaustSource` della propria Leggenda, dei propri artefatti e delle altre proprie unità in gioco: compaiono come pulsanti «Nome: usa l’abilità di X» (mossa `attiva` con `id` della carta originale, `uid` dell’unità che copia e `copia: true`). Si esaurisce l’unità che copia, che paga anche gli altri costi e fa da «me»/«qui» per l’abilità; l’originale non viene toccato e può essere già esaurito. Una copia per abilità distinta (carta e indice), anche con più copie della stessa carta. Esclusi carte avversarie, attivazioni senza Esaurisci, inneschi e altre unità con la stessa capacità; finestra (anche reazione) e costi restano quelli dell’originale. Divergenza: non c’è un sistema di livelli; le copie vengono ricalcolate a ogni generazione delle mosse e spariscono appena l’originale lascia il gioco.

**Carte nascoste (Nascosta).** La parola chiave `NASCOSTA` (nel dizionario locale «Hidden» con `maps_to: NASCOSTA`; ammessa solo sugli incantesimi) permette, nel proprio turno in fase principale o di combattimento senza catena né scelta in corso, di pagare 1 potere di qualsiasi dominio (dalla riserva o riciclando una runa) per coprire la carta dalla mano su un campo che si controlla e che non ha già una carta nascosta (mossa `nascondi` con `indice` e `pos`). Nascondere non è una giocata: non apre la catena e non innesca nulla. Dal turno successivo (anche quello avversario) la carta si gioca come Reazione a costo 0, energia e potere (mossa `gioca` con `nascosta`: indice del campo), apre la catena e si rivela; i bersagli e le pedine create restano su quel campo, e senza bersagli validi la carta resta coperta. Dalla mano resta giocabile normalmente a costo pieno. Se il campo non è più controllato da chi l’ha nascosta (nessuna unità propria o controllo avversario; non durante uno scontro) la carta va negli scarti, rivelata. Massimo 1 carta nascosta per campo. La condizione `{"chi":"ALLEATO","zona":"NASCOSTE","minimo":1}` («if you control a facedown card at a battlefield») conta le proprie carte nascoste. Su `PESCA_CARTE` senza bersaglio, `targetController: true` (alias `alControllore`; «Its controller draws 2») fa pescare chi controllava l’unità dell’effetto precedente della stessa carta, solo se quell’effetto si è applicato: il bersaglio si dichiara prima di aprire la catena. Se alla risoluzione non è più valido, non viene sostituito e nessuno pesca (regola 359.3.e.14). Su `CREA_PEDINA`, `ready: true` (alias `pronta`) e `temporaryToken: true` (alias `temporanea`) creano pedine pronte e temporanee; la parola chiave `TEMPORANEA` («Temporary» con `maps_to: TEMPORANEA`) rende temporanea un’unità quando entra in gioco. Sul tavolo la carta nascosta compare come «Carta nascosta · Giocatore N»: il nome è visibile solo a chi l’ha nascosta. Divergenze: la carta va negli scarti appena cambia il controllo, non alla pulizia successiva; «Azione» giocata dalla mano resta limitata alla fase principale; nella modalità a due giocatori locali la riservatezza vale solo nell’interfaccia (lo stato della partita contiene la carta); Nascosta su unità e artefatti non è supportata.

**Scarti.** Ogni scarto dalla mano (effetti, costo aggiuntivo) passa da un’unica funzione del motore: aumenta il contatore `scartateNelTurno` del giocatore, che si azzera a fine turno per entrambi, scrive «Giocatore 1 scarta …» in cronaca e accoda gli effetti `ALLO_SCARTO` delle carte scartate. Questi si risolvono dopo il resto dell’effetto che ha fatto scartare (regola 423). Un incantesimo che scarta si può giocare anche con la mano vuota: l’istruzione di scarto è annullata (regola 424.1.b).
- `RECUPERA_IN_MANO` con bersaglio `CARTA_SCARTI` riporta in mano una carta degli scarti a scelta, una scelta per ogni carta diversa. Come per gli altri incantesimi, senza carte valide negli scarti l’incantesimo non si può giocare; l’effetto di un’unità («When you play me, return …») va invece a vuoto.
- `GIOCA_DAGLI_SCARTI` vale solo per un’unità, come unica azione di un effetto `ALLO_SCARTO` senza bersaglio. Con `optional: true` e `cost` (per esempio `{"power":{"Fury":1}}`, anche pagabile riciclando una runa) il giocatore sceglie se pagare: la carta, se è ancora negli scarti, entra nella base come una normale giocata (esaurita, inneschi alla giocata compresi).
- `INFLIGGI_DANNI` con `valoreDa: "COSTO_SCARTATA"` infligge danni pari al costo in energia (il potere non conta) dell’ultima carta scartata da un effetto precedente della stessa carta; senza scarto infligge 0 danni.
- Il costo di un’attivazione accetta `recycleFromTrash` (alias `riciclaScarti`, al massimo 1): la carta scelta dagli scarti va in fondo al mazzo (regola 417). La mossa ha il campo `ricicla` (`s<indice>`), una variante per carta diversa; senza carte negli scarti l’abilità non si attiva.
- `reductionPerTrashCard` (alias `riduzionePerScarti`) su una carta giocabile riduce il costo in energia di quel valore per ogni carta nei propri scarti, fino a 0.
- `conditionalKeywords` (alias `paroleCondizionali`) su un’unità: `[{"condizione":{"zona":"SCARTI_TURNO","chi":"ALLEATO","minimo":1},"parole":["MOBILITA","Assault"]}]`. Le parole integrate (o mappate con `maps_to`) diventano dinamiche e il motore le legge in ogni momento (movimento, combattimento, danni); quelle del dizionario con `effects` aggiungono gli stessi effetti con la condizione. Il parser legge «If you've discarded a card this turn, I have [X] and [Y]». Una parola definita da effetti a innesco, come Assault, conta la condizione nel momento dell’innesco (all’attacco).
- Il parser riconosce anche «When this is played, discarded, or killed, …» (tre effetti con lo stesso testo) e l’icona `:rb_rune_fury:` come 1 potere del dominio. Gli artefatti non possono ancora essere distrutti nel simulatore, quindi l’innesco «distrutto» di un artefatto non scatta: è una divergenza nota.
- **Parole chiave integrate:** `ASSALTO`, `BARRIERA`, `RAPIDO`, `DEVIAZIONE`, `MOBILITA`, `POTENZIA_ALLA_CONQUISTA`, `PRIMA_LINEA` (riceve per prima i colpi avversari in combattimento), `ACCELERA` (solo unità e campioni: alla giocata puoi pagare 1 energia e 1 potere del primo dominio della carta in più e l’unità entra pronta; la mossa ha il campo `accelera: true` e l’interfaccia propone le due varianti). Una carta può usare una stringa oppure `{"type":"DEVIAZIONE","value":2}`. La lista delle definizioni a livello di file accetta `id`, `name`, `maps_to` per collegare un comportamento integrato e `effects` per comporre nuovi comportamenti con le azioni disponibili. Un marcatore che non ha effetti nel simulatore si dichiara con `"descrittivo": true`, senza `maps_to`, `effects` o valori: la carta mostra l’etichetta e il parser accetta i suoi promemoria. Con `"innesco": "ALLA_MORTE_UNITA"` (o un altro innesco diverso da `ATTIVAZIONE`) il marcatore introduce la frase che lo segue e non diventa una parola chiave; un marcatore seguito anche da un innesco testuale resta in revisione. Con `"parametrico": true` il numero scritto sulla carta, come in `[Nome 2]`, sostituisce il valore di tutte le azioni della definizione; senza numero vale `value`, poi il valore delle azioni. Più marcatori possono comparire in elenco, separati da virgole. L’etichetta mostrata usa `nome` se presente, altrimenti `name`: `"name": "Tank", "nome": "Prima linea"` mostra l’etichetta italiana, mentre il riconoscimento dei marcatori nel testo usa sempre `id`. Le parole parametriche mostrano il valore della carta, per esempio «Impeto 2». Il campo facoltativo `descrizione` (alias `description`, da 1 a 300 caratteri) spiega l’etichetta nell’interfaccia; senza descrizione la spiegazione è composta dagli effetti della definizione, oppure presa dal comportamento integrato collegato con `maps_to`.

L’importazione usa i campi strutturati per determinare il comportamento. Testi liberi, azioni arbitrarie e codici sconosciuti richiedono una mappatura esplicita. Il validatore indica l’ID della scheda e il problema prima di creare una partita. Il catalogo non esegue script.

## Lingua

L’interfaccia, la cronaca, i pulsanti e i tooltip sono in italiano. Il testo delle carte mostrato in gioco è composto in italiano da `src/testo.js` a partire dagli effetti interpretati, quindi descrive ciò che il simulatore applica davvero; gli effetti derivati da una parola chiave compaiono nella spiegazione dell’etichetta e non nel testo. Il testo originale della scheda resta consultabile nella sezione «Testo originale» dell’ispezione. I nomi delle carte restano quelli della fonte; le pedine mostrano il nome della faccia anteriore senza numero di collezione (`Recruit (271) // Buff` diventa `Recruit`). Il lessico di gioco usa «campo» per i campi di battaglia e «spostarsi» per il movimento delle unità.

## Regole e implementazione

Le regole del simulatore, consultabili anche dall’interfaccia, usano tre campi, soglia predefinita di 8 punti, le rune secondo le Core Rules (regole 163–167, 315.4, 432 e 489.6): ogni turno si canalizzano 2 rune pronte, 3 alla prima canalizzazione del secondo giocatore, e tutte quelle rimaste se il mazzo delle rune ne ha meno. Il pagamento è automatico: usa prima la riserva (l’energia per soli incantesimi per prima), poi esaurisce rune pronte per l’energia, preferendo quelle dei domini da riciclare, e infine ricicla rune del dominio richiesto per il potere, prima quelle già esaurite. Una runa pronta può quindi dare 1 energia e 1 potere; la runa riciclata torna in fondo al mazzo delle rune e la cronaca riporta rune esaurite e riciclate. Le rune tornano pronte al ripristino del proprietario e restano utilizzabili nel turno avversario per le reazioni. La riserva (energia e potere ottenuti da effetti) si svuota all’inizio della fase di schieramento e a fine turno. Il regolamento usa una catena con risoluzione dall’ultima azione inserita. In uno scontro i colpi vanno alla prima unità avversaria rimasta per ogni ondata. I danni si curano al ripristino del proprietario. Il server serve solo file, quindi le partite e i dati importati restano nel browser.

- `src/data/carica.js` normalizza e valida il JSON prima di creare un catalogo utilizzabile.
- `src/engine.js` espone `creaMotore(carte, formato)`. Ogni istanza usa il proprio catalogo. Il risultato di una mossa contiene lo stato aggiornato e gli eventi, oppure un errore con lo stato in ingresso intatto.
- `src/app.js` collega tavolo, collezione ed editor mazzi al motore. `src/bot.js` valuta le sole mosse dichiarate legali dal motore.
- `src/data/schema.d.ts` documenta i tipi normalizzati. Estendi i codici e l’interprete insieme, coprendo i nuovi comportamenti con test.

## Test, audit e catalogo dei precostruiti

Esegui i comandi dalla cartella del simulatore, con Node.js 22 o successivo.

```sh
npm test
node ../../work/audit-precon.mjs --offline --testi --keywords user-import/keywords.json
node tools/genera-precon.mjs
```

L’audit offline del progetto usa la copia delle liste e delle schede in `user-import/precon/fonte.json`, il dizionario locale e le eventuali correzioni in `user-import/correzioni.json`. Scrive i risultati in `user-import/diagnostica/`. Il generatore usa gli stessi dati, valida riferimenti e liste con il caricatore del tavolo e scrive `user-output/precon-completi.json` solo se tutti e sei i mazzi sono validi. In **Partita**, carica quel file con **Importa carte e mazzi**.

## Convertire dati locali

Per una prova già pronta, dalla cartella del simulatore esegui:

```sh
npm run convert:cards -- --root examples/pacchetto-test
npm run convert:decks -- --root examples/pacchetto-test
npm run dev
```

Il pacchetto **Officina del Crinale** contiene un dizionario [keywords.json](examples/pacchetto-test/user-import/keywords.json), otto [schede originali](examples/pacchetto-test/user-import/cards/officina.json) e una [lista testuale](examples/pacchetto-test/user-import/decks/officina.txt). Passo leggero e Rivestimento collegano due comportamenti del motore. Impulso di scorta definisce un innesco con un’azione propria. Il Corriere mostra anche come autorizzare un promemoria per un singolo marcatore.

Nel tavolo importa [cards.json](examples/pacchetto-test/user-output/cards.json) con **Importa carte e mazzi**, poi [decks.json](examples/pacchetto-test/user-output/decks.json) con **Importa solo mazzi**. Puoi scegliere Officina del Crinale per entrambi i lati. Il mazzo ha 40 carte principali e 12 rune. Il suo formato imposta otto copie massime per carta principale per permettere una prova con un catalogo ridotto.

1. Metti file `.json` in `user-import/cards/` e liste `.json`, `.txt` o `.deck` in `user-import/decks/`.
2. Esegui `npm run convert:cards` e poi `npm run convert:decks` dalla cartella del progetto.
3. Apri **Partita** e carica `user-output/cards.json` in **Importa carte e mazzi**, poi `user-output/decks.json` in **Importa solo mazzi**.

| File in `user-output/` | Contenuto |
|---|---|
| `cards.json` | Carte validate e giocabili |
| `cards-review.json` | Schede da correggere, con testo e dati disponibili |
| `unmapped-report.json` | File sorgente, scheda, frase originale e motivo della segnalazione |
| `decks.json` | Elenco dei mazzi validati dallo stesso controllo usato dal tavolo |
| `decks-report.json` | ID mancanti, nomi ambigui e altre cause di esclusione |

Il mapper accetta una scheda, una lista o un contenitore come `cards`, `carte`, `items`, `results` o `data`. Supporta `id/code`, `set/expansion`, `name/nome`, `title/subtitle`, `type/card_type`, `domains/colors/factions`, `energy/cost`, `power`, `might/power_value/strength`, `health/salute`, `keywords`, `rules_text/text` e `image/image_url`. Conserva il testo originale, i valori numerici e il riferimento all’immagine nel JSON. Opera su file locali. Input e output sono ignorati da Git.

Per condividere le definizioni tra più file di carte, copia `user-import/keywords.example.json` in `user-import/keywords.json` e adattalo. `convert:cards` carica automaticamente il file se presente. Le definizioni locali hanno precedenza sulle definizioni incorporate con lo stesso ID. Lo stesso file accetta una lista `sinonimi` di voci `{"testo": "…", "diventa": "…"}`: prima della grammatica il convertitore sostituisce `testo` con `diventa` nella propria copia di lavoro, su parole intere e senza distinguere le maiuscole. `{n}` indica un numero intero e si riporta in `diventa` nello stesso ordine. Le sostituzioni seguono l’ordine della lista e lavorano sul testo con i simboli già decodificati (per esempio `Might`). Il testo originale della scheda resta invariato.

Per completare una scheda che la fonte lascia ambigua, crea `user-import/correzioni.json` con `{"correzioni": [{"id": "id-scheda", "power_domain": "Fury", "nota": "…"}]}`. Oggi è correggibile solo `power_domain`, che deve essere uno dei domini della scheda; serve per esempio a un costo numerico in Potere su una carta con più domini. Il file è locale e ignorato da Git. Il file di esempio usa alias originali del simulatore e rimane nel progetto, mentre il dizionario personale è ignorato da Git.

Per record annidati, il mapper legge anche `set.set_id` e `set.label`, `classification.type` e `classification.domain`, `classification.supertype` (un’unità con sottotipo `Champion` diventa Campione, con `Token` diventa pedina; le altre schede conservano il proprio tipo), i numeri in `attributes` o `stats` e `text.plain`. Un valore esplicito al primo livello ha precedenza sul corrispondente valore annidato, anche quando vale zero. Per il testo si usa la versione semplice, mentre i campi descrittivi e di formattazione restano nel file sorgente.

Il valore singolo `Colorless` o `Incolore` viene importato come dominio neutro. Il parser decodifica le notazioni `:rb_might:`, `:rb_energy_N:` e `:rb_exhaust:` solo nella propria copia di lavoro. Riconosce inoltre la pesca abbreviata `Draw N`, l’ingresso pronto di una singola unità e l’innesco generico al lancio di un incantesimo. Costi minimi, condizioni aggiuntive, promemoria e marcatori privi di definizione rimangono soggetti alla grammatica e alla validazione.

Un mazzo testuale usa sezioni come nell’esempio qui sotto. Il convertitore accetta ID esatti o nomi univoci e controlla tutte le quantità. Il formato JSON accetta anche liste di righe come `[{"id":"id-unità","quantity":4}]`.

```text
Nome: Nome del mazzo
Leggenda: id-leggenda
Campione scelto: id-campione
[Main Deck]
4x id-unita
[Rune Deck]
12 id-runa
```

Le due conversioni rieseguono il lavoro quando cambiano i file e riscrivono i rispettivi output. Un’esecuzione con risultati parziali riporta le esclusioni nel file di segnalazioni. I comandi restituiscono codice 1 per un errore operativo e 2 se l’elaborazione produce soltanto segnalazioni. Per lavorare fuori dal progetto, passa `-- --root "percorso"` a entrambi i comandi.

### Grammatica del convertitore

| Funzione | Frase o parola riconosciuta |
|---|---|
| Ingresso, attacco, difesa, conquista, morte, lancio, inizio/fine turno, aura | `Alla giocata: pesca una carta.` oppure `On attack: deal 2 damage to an enemy unit.` |
| Bersaglio, stato e costo massimo | `Infliggi 2 danni a un’unità nemica pronta di costo fino a 3.` |
| Più azioni nello stesso innesco | `Alla giocata: pesca 1 carta e ottieni 2 energia.` |
| Bonus e riduzioni | `Dai a un’unità alleata +2/-1 fino a fine turno.` oppure `Give an allied unit +2 attack.` |
| Cure, distruzione, ritorno in mano, esilio | `Cura un’unità alleata di 2.`, `Distruggi un’unità nemica.`, `Rimanda un’unità in mano.`, `Esilia un’unità.` |
| Movimento e stato | `Sposta un’unità alleata al campo successivo.`, `Ripristina un’unità alleata.`, `Esaurisci un’unità nemica.` |
| Energia, Potere, punti e Rune | `Ottieni 1 potere di Furia.`, `Ottieni 1 punto.`, `Canalizza 1 runa.` |
| Pedine e schieramento dalla mano | `Crea 1 pedina [id-pedina] in un campo.`, `Evoca 1 [id-unita] dalla mano.` |
| Parole chiave | I sette codici integrati descritti sopra, più gli alias `FIRST_STRIKE`, `BARRIER`, `SWIFT`, `DAMAGE_REDUCTION`, `MOBILITY`, `CONQUEST_BOOST` e la finestra `REACTION` / `REAZIONE` |

Gli esempi nella tabella mostrano il corpo della frase. Per unità, campioni, artefatti e leggende specifica anche un innesco. Gli incantesimi usano `ALLA_GIOCATA` per le frasi senza innesco. Espressioni inglesi equivalenti seguono gli stessi schemi. Gli alias hanno la semantica delle parole chiave del simulatore. Per rimuovere un’ambiguità, puoi fornire direttamente `effects`, che il convertitore conserva e valida. Le definizioni strutturate in `keywords` al livello del catalogo sono utilizzabili anche dal parser.

Prima di leggere le azioni, il parser isola prefissi come `Reaction:` e `[Nome]`. Il primo attiva la finestra di reazione e un nome definito nel JSON usa le azioni o il comportamento dichiarati dall’utente. I marcatori ignoti restano nel rapporto insieme alla frase originale. Le annotazioni interne a una frase non riconosciuta vengono riportate a parte. Gli identificativi di pedine e unità fra parentesi quadre conservano il significato definito dalla rispettiva grammatica.

I gruppi tra parentesi tonde vengono isolati prima di cercare il verbo, anche se contengono punteggiatura, parentesi annidate o sono attaccati al testo successivo. Per autorizzare l’omissione di un promemoria, aggiungilo alla lista `reminders` (o `promemoria`) della definizione JSON del marcatore. Il parser richiede una corrispondenza testuale e la presenza del marcatore nello stesso frammento, tra parentesi quadre o come prefisso (`Nome —`). Un frammento composto solo da un promemoria si riferisce ai marcatori del frammento precedente. Negli altri casi la scheda resta in revisione e il rapporto conserva il frammento originale.

Il controllo del campo può essere una condizione, per esempio `Alla giocata: se controlli un campo, pesca una carta.`, o un filtro del bersaglio, come `Sposta un’unità alleata in un campo che controlli alla sua base.`. La condizione verifica il controllo durante la risoluzione. In JSON usa `condizione: {"chi":"ALLEATO","minimo":1}` e `controlloCampo` nel bersaglio. La destinazione `isola: -1` indica la base del proprietario dell’unità.

`When you play a spell with a printed cost of 3 energy or more, draw 1.` compila un innesco con `costoMinIncantesimo: 3`. La soglia usa il costo stampato di Energia della carta che ha innescato l’effetto. Il danno collettivo, per esempio `Deal 2 damage to all enemy units.`, applica il danno a tutte le unità compatibili e verifica le distruzioni dopo l’intero effetto. Nel JSON strutturato usa `tutti: true` nel bersaglio. `Give a unit -1 Might this turn, to a minimum of 1 Might.` compila `minimo: 1` su `INDEBOLISCI_STATISTICHE`: la riduzione non porta la forza sotto il minimo e non agisce se la forza è già più bassa. I suffissi `at a battlefield`, `from a battlefield` e `su un campo`, e `at battlefields` nel danno collettivo, compilano `inCampo: true`. `Move a unit from a battlefield to its base.` riporta l’unità alla base del proprietario; `Move up to 2 friendly units to base.` compila il ritiro multiplo. `You may play me to an open battlefield.` compila `campoLibero` su unità e campioni. `Give a unit at a battlefield or a gear [Temporary].` compila `TEMPORANEO` con `oArtefatto`, e il suo promemoria è riconosciuto; `Each player kills one of their units.` compila `ogniGiocatore`; `The first time a friendly unit dies each turn, …` e `When you play a card on an opponent's turn, …` compilano i due nuovi inneschi. Sui campi, `When you conquer here, …`, `When you hold here, …` e `When you defend here, …` compilano gli inneschi «qui»; `Units here have +1 Might.` e `Spells and abilities affecting units here each deal 1 Bonus Damage.` compilano le aure (con i loro promemoria); la coda `at the end of this turn` compila `aFineTurno`; `you win the game` compila `VITTORIA`; `choose a unit. It gains [Shield 2] this combat.` dentro un innesco di difesa compila +2 forza fino alla fine dello scontro su un’unità che difende (Scudo non avrebbe effetto su chi non difende). `Deal 3 to all enemy units at a battlefield.` compila `unCampo` (la parola «damage» è facoltativa); `If this kills it, draw 1.` compila `seUcciso`; `Your spells and abilities deal 1 bonus damage.` compila l’aura `BONUS_DANNI` e il suo promemoria sull’aumento di ogni istanza di danno è riconosciuto. `When I move, …` compila `AL_MOVIMENTO`; `When I move to a battlefield, …` aggiunge `soloInCampo`. `Ready another unit.` aggiunge `altra` al bersaglio. Su un’unità, una Leggenda o un artefatto, le frasi permanenti `Other friendly units have +1 Might here.` e `Other friendly units enter ready.` diventano aure; le stesse frasi dentro un innesco restano da rivedere. `While I'm attacking or defending alone, I have +2 Might.`, `While you have 8+ runes, I have +4 Might.` e `While a friendly unit defends alone, it gets +2 Might.` diventano aure con i filtri o la condizione corrispondenti. `Deal 2 to all enemy units in combat.` aggiunge `inScontro`. `Channel 1 rune exhausted.` compila `esaurite`; il frammento successivo `If you can't, draw 1.` aggiunge `altrimentiPesca`. `…, then an additional +1 Might this turn if it is the only unit you control there.` aggiunge allo stesso bersaglio una seconda azione con `seSola`. `Units you play this turn enter ready.` compila `ENTRANO_PRONTE` senza bersaglio. `When you conquer, if you have 4+ units at that battlefield, draw 2.` compila `ALLA_CONQUISTA_GIOCATORE` con la condizione «qui»; la coda `if there is a ready enemy unit here` compila la condizione sul luogo della fonte. `Discard 1, then draw 1.` compila uno scarto a scelta seguito dalla pesca. `Play a 1 Might Recruit unit token here.` cerca tra le schede importate un’unità pedina con quel nome e quella forza (ignorando numero di collezione e faccia posteriore, come in `Recruit (271) // Buff`); se manca, la carta resta da rivedere con il motivo «Pedina non presente nei dati». Le pedine vanno quindi incluse nello stesso file delle carte che le creano. Dopo una creazione di pedine, i promemoria `(It is also at the battlefield.)` e `(They can be played to your base or to battlefields you control.)` sono riconosciuti: il secondo ammette la base o un campo controllato come destinazione. Su un’unità, `While I'm at a battlefield, the Energy costs for spells you play is reduced by 1 energy, to a minimum of 1 energy.` compila un’aura con `soloInCampo` e `RIDUCI_COSTO_INCANTESIMI`. I marcatori scritti dopo il costo di un’attivazione, come `Exhaust: [Reaction] — gain 2 energy.`, valgono per l’abilità. Il frammento `Use only to play spells.` (o `Usala solo per giocare incantesimi.`) aggiunge `soloIncantesimi` all’energia ottenuta dal frammento precedente e non cambia i marcatori a cui si riferisce un promemoria successivo; senza energia da limitare resta da rivedere. `As an additional cost to play me, kill a friendly unit.`, `As an additional cost to play this, you may exhaust a friendly unit.` e `As you play me, you may discard 1 as an additional cost.` compilano il costo aggiuntivo della carta; dopo un costo facoltativo, `If you do, reduce my cost by 2 energy.` compila la riduzione, mentre `If you do, …` e `Otherwise, …` compilano effetti con `seCostoPagato` `true` e `false`. Senza un costo facoltativo da completare, queste frasi restano da rivedere. Su un incantesimo, `Choose an enemy unit.` seguita da `They deal damage equal to their Mights to each other.` compila un `DUELLO` con l’unità scelta dall’effetto precedente; `Choose a friendly unit.` seguita da `The next time it dies this turn, recall it exhausted instead.` compila `RICHIAMO_INVECE_DELLA_MORTE`, e il promemoria `(Send it to base. This isn't a move.)` è riconosciuto. Una scelta non seguita da una di queste frasi resta da rivedere con il motivo «Scelta senza un effetto che la usi». `Ready 2 runes.` (o `Rendi pronte 2 rune.`) compila `RIPRISTINA_RUNE`. Il marcatore `[Accelerate]` va definito nel dizionario locale con `maps_to: ACCELERA` e il suo promemoria tra i `reminders`.

`Deal 2 damage to each of up to two enemy units.` chiede da zero a due bersagli distinti. Puoi cambiare selezione fino alla conferma. In JSON, `finoA` nel bersaglio accetta valori da 1 a 12 per il danno e le modifiche di statistiche alle unità; lo stesso vale per `tutti: true`. Il convertitore riconosce `Give friendly units +2 Might this turn.`, `Dai alle unità nemiche -1 forza fino a fine turno.` e `Give up to two friendly units each +2 Might this turn.`. Un numero esatto di bersagli, come `two friendly units each`, resta fuori grammatica. Nei soli inneschi di attacco o difesa, `inScontro: true` seleziona unità sul campo in cui lo scontro è in corso. `soloInScontro: true` richiede che la fonte sia l’unica unità del suo schieramento su quel campo. Ad esempio, `On attack: If I am the only allied unit in this clash, deal 3 damage to all enemy units in this clash.`

`formato.campi` accetta tre ID distinti di schede `Battlefield` neutre. Il loro ordine determina la disposizione sul tavolo e `battlefield_points` assegna i punti alla conquista. Le schede Campo con abilità proprie rimangono in revisione. Le carte neutre con effetti che generano Potere devono dichiarare il dominio dell’effetto.

Il parser riconosce `Play: If you have at most 2 cards in hand, you may draw a card.` e la forma italiana con `se hai al massimo 2 carte in mano, puoi`. Il JSON compilato usa `condizione: {"zona":"MANO","chi":"ALLEATO","massimo":2}` e `facoltativo: true`. La scelta si presenta alla risoluzione. Il costo di un innesco facoltativo viene addebitato all’accettazione. Il costo di un’abilità attivata rimane quello pagato all’annuncio.

Il parser accetta anche `Play:`, `When you play me,`, `When I attack,`, `When I conquer,`, `When I die,` e `At the start/end of turn,`. Una clausola come `I get +2 Might this turn` aumenta solo la forza, fino a fine turno. Senza la scadenza esplicita il modificatore permane. La grammatica segnala le espressioni ambigue, compresi gli inneschi privi di un momento definito.

Per una carta Unità, Campione, Leggenda o Artefatto (Gear), `Exhaust and pay 1 energy and 1 Fury power: Draw two cards.` dichiara un’abilità attivabile; è accettata anche la forma `:rb_energy_1:, :rb_exhaust:: …`. La fonte paga il costo e si esaurisce all’annuncio. Leggenda e artefatti hanno un proprio stato pronto/esaurito e tornano pronti nella fase di ripristino; la mossa li indica con `fonte: "leggenda"` oppure `fonte: "artefatto"` e l’indice `n`, le unità con `uid`. L’effetto entra in catena e i bersagli si scelgono alla risoluzione. Nel JSON strutturato usa `ATTIVAZIONE` come innesco, `esaurisciFonte` per il costo di esaurimento e `costo` per Energia e Potere. La finestra predefinita è `PRINCIPALE`. L’abilità può rispondere alla catena con `finestra: "REAZIONE"` oppure con il prefisso `[Reaction] Exhaust:` nel testo. In quest’ultimo caso il prefisso riguarda l’abilità, mentre il tempismo della carta resta quello originale.

`CANALIZZA_RUNE` sposta rune in gioco, pronte oppure esaurite con `esaurite: true`; non aggiunge energia né potere alla riserva. `EVOCA_UNITA` schiera dalla mano una scheda indicata per ID senza pagarne il costo, con i suoi inneschi di entrata. `ESILIA_UNITA` usa la zona esilio per le unità ordinarie. Le condizioni fuori grammatica, le scelte arbitrarie e i riferimenti sconosciuti richiedono una mappatura esplicita. Le carte interessate e le relative dipendenze restano in revisione.

### Trascinamento al tavolo

Trascina una carta giocabile dalla mano sulla base, su un campo evidenziato o sulla catena. Se la destinazione ammette più mosse, scegli costi e modalità con i pulsanti. Nel momento della scelta di un bersaglio puoi fare clic oppure trascinare «Trascina sui bersagli» sul bersaglio evidenziato. Con la tastiera restano disponibili tutti i pulsanti di gioco.

L'illustrazione vettoriale locale è deterministica e rimane disponibile se la stampa è assente, rifiutata o non caricabile. La tavola locale di collaudo resta disponibile per le schede di prova. Le animazioni rispettano l'impostazione di sistema per la riduzione del movimento.

### Tutorial giocabile

Da **Nuova partita**, apri **Tutorial**. Le prove usano mazzi didattici e una partita deterministica, anche quando il catalogo locale non è disponibile. Segui i bordi evidenziati e usa la mano, i comandi e i bersagli del tavolo. Puoi osservare il risultato di ogni azione prima di proseguire. **Indietro**, **Avanti** e **Salta passaggio** caricano la posizione prevista per il passaggio scelto. **Esci dal tutorial** riporta alla schermata normale.

### Profilo ed economia locale

Al primo avvio, crea un profilo con il nome giocatore. La sezione **Profilo** mostra saldo, partite concluse, vittorie, sconfitte, percentuale di vittorie, grado e avversari ordinati per frequenza. In **Due giocatori locali**, il profilo corrisponde al primo giocatore. Inserisci il nome dell'ospite nelle impostazioni della partita. Contro l'IA l'avversario è **Bot**.

Ogni vittoria vale **1,00 € virtuale**. La prima vittoria della giornata locale aggiunge **1,00 € virtuale**. Il saldo è memorizzato in centesimi e non è convertibile in denaro. Tutorial e partite interrotte sono esclusi. Il grado passa da Novizio a Esploratore, Veterano e Maestro rispettivamente dopo 3, 10 e 20 vittorie. Nell'app Windows il profilo è nell'archivio utente dell'app e resta disponibile quando si cambia cartella di installazione sullo stesso account Windows. Il profilo del browser è separato.

### Compilazione per Windows

Con Node.js e il catalogo locale a sei mazzi già generato, esegui da PowerShell:

```powershell
npm.cmd ci
node node_modules/electron/install.js
node tools/distribuzione.mjs build 1.1.0
```

Apri **distribuzione/Tavolo-TCG-1.1.0/Tavolo TCG.exe**. Per trasferirlo, conserva l'intera cartella. L'eseguibile avvia una finestra propria e include il catalogo, gli atlanti locali e i disegni procedurali. Le stampe del catalogo servite dal CDN sono facoltative: quando manca Internet si vedono le illustrazioni locali. Eventuali immagini in `user-import/illustrazioni` entrano nella compilazione. La compilazione non registra né invia una versione.

### Aggiornamenti su richiesta

Registra la versione **dopo** aver inviato la cartella agli amici:

```powershell
node tools/distribuzione.mjs registra 1.1.0
```

Quando vuoi preparare un aggiornamento, compila una nuova versione e genera lo ZIP:

```powershell
node tools/distribuzione.mjs build 1.2.0
node tools/distribuzione.mjs update 1.2.0
```

Lo ZIP contiene i file nuovi o modificati e i manifesti SHA-256. Comprende lo script **Applica aggiornamento.ps1**. Dopo aver estratto l'archivio e chiuso il gioco, apri PowerShell nella cartella estratta ed esegui:

```powershell
& '.\Applica aggiornamento.ps1' -Installazione 'C:\Giochi\Tavolo-TCG-1.1.0' -Destinazione 'C:\Giochi\Tavolo-TCG-1.2.0'
```

Lo script controlla l'esatta versione di partenza e costruisce la nuova versione in una cartella separata. Il profilo resta nell'archivio utente. Dopo l'invio, usa `registra 1.2.0` per aggiornare il riferimento. Se un amico parte da una versione diversa da quella indicata nello ZIP, consegnagli la cartella completa compatibile.


### Account, mazzo iniziale e negozio

Crea un account locale con un avatar oppure accedi a uno esistente. Per un nuovo account seguono il benvenuto e la scelta di uno dei sei precostruiti gratuiti, in due schermate separate. Il passaggio raggiunto è salvato e il gioco si apre direttamente quando il mazzo è già stato riscattato. Ogni account può riscattare un solo mazzo iniziale. Il nome identifica il profilo sul dispositivo. In **Profilo** puoi cambiare account o crearne un altro. I profili delle versioni precedenti conservano saldo e risultati e possono riscattare il loro mazzo iniziale al primo accesso.

Il **Negozio** mostra i prezzi in euro virtuali. I precostruiti riscattati o comprati appaiono tra i tuoi mazzi. Il bot può usare tutti i precostruiti presenti nel catalogo. I mazzi personalizzati restano disponibili tramite l’editor e l’importazione.

La build locale con la vetrina si genera con `node tools/distribuzione.mjs build 1.2.0`.


### Copie possedute e Jolly

Ogni precostruito costa **15,00 € virtuali**. Il primo mazzo è gratuito. Entrambi aggiungono Leggenda, Campione scelto, mazzo principale, rune e campi alla Collezione. Le copie oltre il tetto di tre per carta diventano Jolly della stessa rarità. Epica e Mitica condividono un contatore. Le schede senza rarità dichiarata usano Comune.

In **Collezione**, un Jolly forgia una copia della rarità corrispondente fino a tre copie. Il tetto è dell’inventario e non cambia la composizione dei mazzi, incluso il mazzo rune. I precostruiti già posseduti prima di questo aggiornamento sono accreditati una sola volta. Il prezzo futuro di una bustina è configurato a **4,00 € virtuali**.

Compilazione locale aggiornata: `node tools/distribuzione.mjs build 1.3.0`.

Il profilo mostra **50 XP per vittoria** e la progressione tra le soglie del grado già esistenti. Il completamento conta le carte distinte possedute sul catalogo caricato. Lo storico mostra l’ultimo risultato disponibile e il bonus giornaliero, se registrato.

Compilazione locale con il restyling: `node tools/distribuzione.mjs build 1.4.0`.

### Audio

L’audio è spento al primo avvio. Il pulsante nella testata attiva o disattiva musica ed effetti. In **Impostazioni** puoi regolare volume generale, musica ed effetti da 0 a 100. I tre valori e lo stato acceso/spento sono salvati in locale per dispositivo. Al successivo avvio con audio acceso, il primo clic o tasto utile abilita la riproduzione.

La musica usa tre MP3 locali a licenza libera, mescolati a ogni giro senza ripetizioni consecutive. I crediti sono in `src/musica/CREDITI.txt` e nella cartella Windows. Il vecchio arpeggio resta come ripiego se i file musicali non sono disponibili. Impostando a zero la musica lasci attivi gli effetti, e viceversa. Il volume generale agisce su entrambi.

Compilazione locale con l’audio: `node tools/distribuzione.mjs build 1.5.0`.


### Distribuzione completa con la playlist

```powershell
node tools/distribuzione.mjs build 1.6.0
node tools/distribuzione.mjs zip 1.6.0
```

Estrai l’intera cartella dallo ZIP e apri **Tavolo TCG.exe**. Il comando dello ZIP completo non aggiorna il registro delle versioni inviate.


Compilazione con il nuovo accesso: `node tools/distribuzione.mjs build 1.7.0`.
Archivio di distribuzione completo: `node tools/distribuzione.mjs zip 1.7.0`.

### Icona del launcher

L’emblema originale è in `src/grafica/icona-tavolo.png`. Per rigenerare l’ICO multirisoluzione usa `powershell -NoProfile -File tools/icona-windows.ps1`. La compilazione incorpora l’ICO nell’eseguibile Windows e controlla tutte le immagini della risorsa prima di produrre il pacchetto.

Per la versione 1.7.1, usa `node tools/distribuzione.mjs build 1.7.1` e `node tools/distribuzione.mjs zip 1.7.1`.
