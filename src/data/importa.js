import { domini, tipi, parole, inneschiItaliani, effettiItaliani } from '../cards.js';

const bersagli = ['NESSUNO','SE_STESSO','UNITA_ALLEATA','UNITA_NEMICA','QUALSIASI_UNITA','BATTLEFIELD','GIOCATORE','CARTA_MANO','CARTA_SCARTI'];
const quantita = n => Number.isSafeInteger(n) && n>=0;
const testo = v => typeof v==='string' && v.trim().length>0;
const oggetto = v => v!==null&&typeof v==='object'&&!Array.isArray(v);
const potere = v => oggetto(v)&&Object.entries(v).every(([d,n])=>domini.includes(d)&&quantita(n));

const suUnita = new Set(['INFLIGGI_DANNI','CURA','POTENZIA_STATISTICHE','INDEBOLISCI_STATISTICHE',
  'DISTRUGGI_UNITA','RIMBALZA_IN_MANO','SPOSTA_UNITA','RIPRISTINA_CARTA','ESAURISCI_CARTA','ESILIA_UNITA','DUELLO','RICHIAMO_INVECE_DELLA_MORTE']);
const bersagliUnita = new Set(['SE_STESSO','UNITA_ALLEATA','UNITA_NEMICA','QUALSIASI_UNITA']);
// Azioni che il motore applica a ciascuna unità di un bersaglio collettivo o a selezione multipla.
const azioniMultiple = new Set(['INFLIGGI_DANNI','POTENZIA_STATISTICHE','INDEBOLISCI_STATISTICHE','ENTRANO_PRONTE','SPOSTA_UNITA']);

export function controllaCarta(c) {
  const campi=[];
  const regole=[];
  if(!oggetto(c))return {campi:['Scheda mancante'],regole};
  for(const k of ['id','set','nome','tipo'])if(!testo(c[k]))campi.push(k);
  if(typeof c.testo!=='string')campi.push('testo');
  if(c.sottotipi!==undefined&&(!Array.isArray(c.sottotipi)||c.sottotipi.some(v=>!testo(v))))campi.push('Sottotipi non validi');
  if(!Object.hasOwn(tipi,c.tipo))campi.push('Tipo sconosciuto');
  if(!Array.isArray(c.domini)||(!c.domini.length&&['Legend','Champion','Rune'].includes(c.tipo))||
    c.domini.some(d=>!domini.includes(d)))campi.push('domini');
  if(c.tipo==='Battlefield'){
    if(c.domini?.length||c.costoEnergia||Object.keys(c.costoPotere??{}).length)campi.push('Un campo è neutro e senza costi');
    if(c.puntiCampo!==undefined&&(!quantita(c.puntiCampo)||c.puntiCampo<1||c.puntiCampo>9))campi.push('Punti del campo non validi');
    if(c.paroleChiave?.length)regole.push('Un campo non ha parole chiave');
    // Abilità di un campo: inneschi di conquista, tenuta e difesa «qui», oppure aure sulle unità che si trovano lì.
    for(const e of Array.isArray(c.effetti)?c.effetti:[]){
      if(!['CONQUISTA_QUI','TENUTA_QUI','DIFESA_QUI','AURA_PASSIVA'].includes(e?.innesco))regole.push('Innesco non ammesso su un campo: '+e?.innesco);
      else if(e.innesco==='AURA_PASSIVA'&&(!e.bersaglio?.tutti||!e.bersaglio.qui||!bersagliUnita.has(e.bersaglio.tipo)||
        e.azioni?.some(a=>!['POTENZIA_STATISTICHE','INDEBOLISCI_STATISTICHE','BONUS_DANNI'].includes(a?.tipo))))
        regole.push('L’aura di un campo vale per tutte le unità «qui» e modifica statistiche o danni bonus');
    }
  }
  if(!quantita(c.costoEnergia))campi.push('costoEnergia');
  if(!potere(c.costoPotere))campi.push('costoPotere');
  if(c.tipo==='Unit'||c.tipo==='Champion'){
    if(!quantita(c.forza))campi.push('forza');
    if(!quantita(c.salute)||c.salute===0)campi.push('salute');
  }
  if(!Array.isArray(c.paroleChiave))campi.push('paroleChiave');
  else if(c.paroleChiave.some(k=>k?.tipo==='ACCELERA')&&!['Unit','Champion'].includes(c.tipo))regole.push('Accelera vale solo per unità e campioni');
  else for(const k of c.paroleChiave){
    if(!Object.hasOwn(parole,k?.tipo)||k.valore!==undefined&&!quantita(k.valore))regole.push('Parola chiave: '+(k?.tipo??'senza tipo'));
  }
  if(c.costoAggiuntivo!==undefined){
    const k=c.costoAggiuntivo;
    if(!oggetto(k)||!['ESAURISCI_UNITA','DISTRUGGI_UNITA','SCARTA_CARTE'].includes(k.tipo)||typeof k.facoltativo!=='boolean'||
      Object.keys(k).some(x=>!['tipo','facoltativo','riduzione'].includes(x)))
      regole.push('Costo aggiuntivo non valido: tipo ESAURISCI_UNITA, DISTRUGGI_UNITA o SCARTA_CARTE e facoltativo sì/no');
    else if(k.riduzione!==undefined&&(!quantita(k.riduzione)||k.riduzione<1||k.riduzione>60))
      regole.push('Riduzione del costo aggiuntivo non valida');
    if(!['Unit','Champion','Spell','Gear'].includes(c.tipo))regole.push('Il costo aggiuntivo vale solo per carte giocabili dalla mano');
  }
  if(!Array.isArray(c.effetti))campi.push('effetti');
  else for(const e of c.effetti){
    if(!Object.hasOwn(inneschiItaliani,e?.innesco))regole.push('Innesco: '+(e?.innesco??'senza tipo'));
    if(!bersagli.includes(e?.bersaglio?.tipo))regole.push('Bersaglio: '+(e?.bersaglio?.tipo??'senza tipo'));
    if(e?.bersaglio?.tipo==='SE_STESSO'&&!['Unit','Champion'].includes(c.tipo))regole.push('SE_STESSO richiede una carta unità');
    if(e?.bersaglio?.pronto!==undefined&&typeof e.bersaglio.pronto!=='boolean')regole.push('Filtro pronto non valido');
    if(e?.bersaglio?.costoMax!==undefined&&!quantita(e.bersaglio.costoMax))regole.push('Filtro costo non valido');
    if(e?.bersaglio?.forzaMax!==undefined&&!quantita(e.bersaglio.forzaMax))regole.push('Filtro forza non valido');
    if(e?.bersaglio?.dominio!==undefined&&!domini.includes(e.bersaglio.dominio))regole.push('Filtro dominio non valido');
    if(e?.bersaglio?.controlloCampo!==undefined&&
      (!['ALLEATO','NEMICO','LIBERO'].includes(e.bersaglio.controlloCampo)||
      !bersagliUnita.has(e.bersaglio.tipo)&&e.bersaglio.tipo!=='BATTLEFIELD'))regole.push('Filtro controllo campo non valido');
    if(e?.condizione!==undefined){
      const q=e.condizione;
      if(!oggetto(q)||!['ALLEATO','NEMICO'].includes(q.chi)||
        (q.zona==='MANO'?!quantita(q.massimo):q.zona==='SCARTI_TURNO'?q.chi!=='ALLEATO'||!quantita(q.minimo)||q.minimo<1||q.minimo>60:q.zona==='RUNE'?!quantita(q.minimo)||q.minimo<1||q.minimo>12:q.zona==='NASCOSTE'?q.chi!=='ALLEATO'||!quantita(q.minimo)||q.minimo<1||q.minimo>3:q.zona==='QUI'?!quantita(q.minimo)||q.minimo<1||q.minimo>12||
          (q.pronta!==undefined&&typeof q.pronta!=='boolean'):q.zona!==undefined||!quantita(q.minimo)||q.minimo<1||q.minimo>3))
        regole.push('Condizione non valida');
      // «Qui» richiede un luogo: quello dell'unità fonte o il campo conquistato.
      else if(q.zona==='QUI'&&!['Unit','Champion','Battlefield'].includes(c.tipo)&&e.innesco!=='ALLA_CONQUISTA_GIOCATORE')
        regole.push('La condizione «qui» richiede un’unità o l’innesco di conquista del giocatore');
    }
    if(e?.facoltativo!==undefined&&(typeof e.facoltativo!=='boolean'||(e.facoltativo&&e.innesco==='AURA_PASSIVA')))
      regole.push('Scelta facoltativa non valida');
    if(e?.seCostoPagato!==undefined&&(typeof e.seCostoPagato!=='boolean'||e.innesco!=='ALLA_GIOCATA'||c.tipo!=='Spell'||
      c.costoAggiuntivo?.facoltativo!==true))
      regole.push('La condizione sul costo aggiuntivo richiede un incantesimo con costo aggiuntivo facoltativo e l’innesco alla giocata');
    if(e?.costoMinIncantesimo!==undefined&&(e.innesco!=='AL_LANCIO_INCANTESIMO'||!quantita(e.costoMinIncantesimo)))
      regole.push('Soglia di Energia valida solo al lancio di un incantesimo');
    if(e?.bersaglio?.tutti!==undefined&&
      (typeof e.bersaglio.tutti!=='boolean'||(e.bersaglio.tutti&&(!['UNITA_ALLEATA','UNITA_NEMICA','QUALSIASI_UNITA'].includes(e.bersaglio.tipo)||
      !Array.isArray(e.azioni)||e.azioni.some(a=>!azioniMultiple.has(a?.tipo)&&!(c.tipo==='Battlefield'&&a?.tipo==='BONUS_DANNI'))))))
      regole.push('Bersagli collettivi ammessi per danni e modifiche di statistiche alle unità');
    if(e?.bersaglio?.finoA!==undefined&&(!quantita(e.bersaglio.finoA)||e.bersaglio.finoA<1||e.bersaglio.finoA>12||
      e.bersaglio.tutti||!['UNITA_ALLEATA','UNITA_NEMICA','QUALSIASI_UNITA'].includes(e.bersaglio.tipo)||
      !Array.isArray(e.azioni)||e.azioni.some(a=>!azioniMultiple.has(a?.tipo))))
      regole.push('La selezione multipla da 1 a 12 è disponibile per danni e modifiche di statistiche alle unità');
    const innescoScontro=['ALL_ATTACCO','ALLA_DIFESA'].includes(e?.innesco);
    if(e?.bersaglio?.unCampo!==undefined&&(typeof e.bersaglio.unCampo!=='boolean'||e.bersaglio.unCampo&&
      (!e.bersaglio.tutti||!e.bersaglio.inCampo||!bersagliUnita.has(e.bersaglio.tipo)||e.innesco==='AURA_PASSIVA')))
      regole.push('Il campo a scelta richiede un bersaglio collettivo di unità sui campi, fuori dalle aure');
    if(e?.bersaglio?.oArtefatto!==undefined&&(e.bersaglio.oArtefatto!==true||!['UNITA_ALLEATA','UNITA_NEMICA','QUALSIASI_UNITA'].includes(e.bersaglio.tipo)||
      e.bersaglio.tutti||e.bersaglio.finoA||e.innesco==='AURA_PASSIVA'||e.azioni?.some(a=>a?.tipo!=='TEMPORANEO')))
      regole.push('«O un artefatto» vale solo per Temporaneo su una singola unità, fuori dalle aure');
    if(Array.isArray(e?.azioni)&&e.azioni.some(a=>a?.tipo==='TEMPORANEO')&&(!bersagliUnita.has(e.bersaglio?.tipo)||
      e.bersaglio.tutti||e.bersaglio.finoA||e.innesco==='AURA_PASSIVA'||e.azioni.length!==1))
      regole.push('TEMPORANEO richiede una singola unità (o un artefatto) come bersaglio, unica azione fuori dalle aure');
    if(e?.ogniGiocatore!==undefined&&(e.ogniGiocatore!==true||e.bersaglio?.tipo!=='UNITA_ALLEATA'||e.bersaglio.tutti||e.bersaglio.finoA||
      e.innesco==='AURA_PASSIVA'||e.facoltativo||e.costo||e.azioni?.length!==1||e.azioni[0]?.tipo!=='DISTRUGGI_UNITA'))
      regole.push('«Ogni giocatore» richiede la distruzione di una singola unità alleata, unica azione, senza costo, fuori dalle aure');
    if(['CONQUISTA_QUI','TENUTA_QUI','DIFESA_QUI'].includes(e?.innesco)&&c.tipo!=='Battlefield')
      regole.push('Gli inneschi «qui» di conquista, tenuta e difesa valgono solo sui campi di battaglia');
    if(e?.aFineTurno!==undefined&&(e.aFineTurno!==true||['AURA_PASSIVA','ATTIVAZIONE'].includes(e.innesco)))
      regole.push('«A fine turno» vale solo per effetti a innesco');
    if(Array.isArray(e?.azioni)&&e.azioni.some(a=>a?.tipo==='VITTORIA')&&(e.bersaglio?.tipo!=='NESSUNO'||e.innesco==='AURA_PASSIVA'||e.azioni.length!==1))
      regole.push('VITTORIA richiede il bersaglio NESSUNO, nessun’altra azione e un innesco diverso dall’aura');
    if(Array.isArray(e?.azioni)&&e.azioni.some(a=>a?.fineScontro!==undefined&&(a.fineScontro!==true||a.tipo!=='POTENZIA_STATISTICHE')))
      regole.push('«Fino alla fine dello scontro» vale solo per un aumento di statistiche');
    if(e?.seUcciso!==undefined){
      const prima=c.effetti[c.effetti.indexOf(e)-1];
      if(typeof e.seUcciso!=='boolean'||e.seUcciso&&(!prima||prima.innesco!==e.innesco||!bersagliUnita.has(prima.bersaglio?.tipo)||
        prima.bersaglio.tutti||prima.bersaglio.finoA||!prima.azioni?.some(a=>['INFLIGGI_DANNI','DISTRUGGI_UNITA'].includes(a?.tipo))))
        regole.push('«Se la uccide» richiede subito prima un effetto con lo stesso innesco che danneggia o distrugge una sola unità');
    }
    if(e?.bersaglio?.inScontro!==undefined&&(typeof e.bersaglio.inScontro!=='boolean'||
      e.bersaglio.inScontro&&!bersagliUnita.has(e.bersaglio.tipo)))
      regole.push('Il filtro scontro richiede un bersaglio unità');
    if(e?.bersaglio?.ruolo!==undefined&&(!['ATTACCANTE','DIFENSORE'].includes(e.bersaglio.ruolo)||!bersagliUnita.has(e.bersaglio.tipo)))
      regole.push('Il ruolo nello scontro richiede ATTACCANTE o DIFENSORE e un bersaglio unità');
    if(e?.bersaglio?.sola!==undefined&&(typeof e.bersaglio.sola!=='boolean'||e.bersaglio.sola&&!bersagliUnita.has(e.bersaglio.tipo)))
      regole.push('Il filtro «da sola» richiede un bersaglio unità');
    if(e?.bersaglio?.inCampo!==undefined&&(typeof e.bersaglio.inCampo!=='boolean'||
      e.bersaglio.inCampo&&!bersagliUnita.has(e.bersaglio.tipo)))
      regole.push('Il filtro campo richiede un bersaglio unità');
    if(e?.soloInScontro!==undefined&&(typeof e.soloInScontro!=='boolean'||(e.soloInScontro&&
      (!innescoScontro||!['Unit','Champion'].includes(c.tipo)))))regole.push('La condizione in solitaria richiede un’unità in attacco o difesa');
    if(e?.soloInCampo!==undefined&&(typeof e.soloInCampo!=='boolean'||e.soloInCampo&&!['Unit','Champion'].includes(c.tipo)))
      regole.push('La condizione di presenza su un campo richiede un’unità');
    if(e?.costo!==undefined&&(!oggetto(e.costo)||(e.costo.costoEnergia!==undefined&&!quantita(e.costo.costoEnergia))||
      (e.costo.costoPotere!==undefined&&!potere(e.costo.costoPotere))||
      (e.costo.riciclaScarti!==undefined&&(!quantita(e.costo.riciclaScarti)||e.costo.riciclaScarti>1||e.innesco!=='ATTIVAZIONE'))))
      regole.push('Costo dell’effetto non valido (riciclare dagli scarti: al massimo 1 carta, solo nelle attivazioni)');
    if(e?.innesco==='ATTIVAZIONE'){
      if(!['Unit','Champion','Legend','Gear'].includes(c.tipo))regole.push('Le attivazioni richiedono un’unità, la Leggenda o un artefatto in gioco');
      if(e.esaurisciFonte!==undefined&&typeof e.esaurisciFonte!=='boolean')regole.push('Costo di esaurimento non valido');
      if(e.finestra!==undefined&&!['PRINCIPALE','REAZIONE'].includes(e.finestra))regole.push('Finestra di attivazione sconosciuta');
      if(e.esaurisciFonte!==true&&!(e.costo?.costoEnergia>0)&&!(e.costo?.riciclaScarti>0)&&
        !Object.values(e.costo?.costoPotere??{}).some(n=>n>0))regole.push('L’attivazione richiede un costo positivo o l’esaurimento');
    } else if(e?.esaurisciFonte!==undefined||e?.finestra!==undefined)regole.push('Esaurimento e finestra richiedono ATTIVAZIONE');
    if(e?.bersaglio?.altra!==undefined&&(typeof e.bersaglio.altra!=='boolean'||e.bersaglio.altra&&!bersagliUnita.has(e.bersaglio.tipo)))
      regole.push('Il filtro «un’altra unità» richiede un bersaglio unità');
    if(e?.bersaglio?.qui!==undefined&&(typeof e.bersaglio.qui!=='boolean'||e.bersaglio.qui&&(!bersagliUnita.has(e.bersaglio.tipo)||
      !['Unit','Champion','Battlefield'].includes(c.tipo)&&e.innesco!=='ALLA_CONQUISTA_GIOCATORE')))
      regole.push('Il filtro «qui» richiede un bersaglio unità e un’unità o un campo come fonte, oppure l’innesco di conquista del giocatore');
    if(Array.isArray(e?.azioni)&&e.azioni.some(a=>a?.tipo==='ENTRANO_PRONTE')&&(e.azioni.length!==1||
      (e.innesco==='AURA_PASSIVA'?e.bersaglio?.tipo!=='UNITA_ALLEATA'||!e.bersaglio.tutti:e.bersaglio?.tipo!=='NESSUNO')))
      regole.push('ENTRANO_PRONTE è l’unica azione: senza bersaglio fino a fine turno, oppure come aura su tutte le unità alleate');
    if(e?.bersaglio?.base!==undefined&&(typeof e.bersaglio.base!=='boolean'||e.bersaglio.base&&(e.bersaglio.tipo!=='BATTLEFIELD'||
      !Array.isArray(e.azioni)||e.azioni.some(a=>a?.tipo!=='CREA_PEDINA'))))regole.push('La base come destinazione vale solo per creare pedine su un campo');
    if(e?.bersaglio?.tipo==='CARTA_MANO'&&(!Array.isArray(e.azioni)||e.azioni.length!==1||e.azioni[0]?.tipo!=='SCARTA_CARTE'||
      e.facoltativo||e.bersaglio.tutti||e.bersaglio.finoA||e.innesco==='AURA_PASSIVA'))regole.push('CARTA_MANO richiede una sola azione SCARTA_CARTE obbligatoria');
    if(e?.bersaglio?.tipo==='CARTA_SCARTI'&&(!['UNITA','INCANTESIMO'].includes(e.bersaglio.tipoCarta)||!Array.isArray(e.azioni)||
      e.azioni.length!==1||e.azioni[0]?.tipo!=='RECUPERA_IN_MANO'||e.bersaglio.tutti||e.bersaglio.finoA||e.innesco==='AURA_PASSIVA'))
      regole.push('CARTA_SCARTI richiede il tipo UNITA o INCANTESIMO e una sola azione RECUPERA_IN_MANO');
    if(e?.bersaglio?.tipoCarta!==undefined&&e.bersaglio.tipo!=='CARTA_SCARTI')regole.push('Il tipo di carta vale solo per CARTA_SCARTI');
    if(Array.isArray(e?.azioni)&&e.azioni.some(a=>a?.tipo==='RECUPERA_IN_MANO')&&e.bersaglio?.tipo!=='CARTA_SCARTI')
      regole.push('RECUPERA_IN_MANO richiede il bersaglio CARTA_SCARTI');
    // Giocare dagli scarti: solo una carta unità dal proprio innesco allo scarto, con un costo sostitutivo facoltativo.
    if(Array.isArray(e?.azioni)&&e.azioni.some(a=>a?.tipo==='GIOCA_DAGLI_SCARTI')&&(e.innesco!=='ALLO_SCARTO'||e.azioni.length!==1||
      e.bersaglio?.tipo!=='NESSUNO'||!['Unit','Champion'].includes(c.tipo)))
      regole.push('GIOCA_DAGLI_SCARTI richiede un’unità, l’innesco allo scarto, nessun bersaglio e un’azione sola');
    if(Array.isArray(e?.azioni)&&e.azioni.some(a=>a?.tipo==='SCARTA_CARTE')&&e.bersaglio?.tipo!=='CARTA_MANO')
      regole.push('SCARTA_CARTE richiede il bersaglio CARTA_MANO');
    // Il duello usa l'unità scelta da un effetto precedente della stessa carta.
    if(Array.isArray(e?.azioni)&&e.azioni.some(a=>a?.tipo==='DUELLO')){
      const prima=c.effetti.slice(0,c.effetti.indexOf(e)).some(x=>x?.innesco==='ALLA_GIOCATA'&&bersagliUnita.has(x.bersaglio?.tipo)&&
        x.bersaglio.tipo!=='SE_STESSO'&&!x.bersaglio.tutti&&!x.bersaglio.finoA);
      if(c.tipo!=='Spell'||e.innesco!=='ALLA_GIOCATA'||e.azioni.length!==1||e.bersaglio?.tutti||e.bersaglio?.finoA||e.facoltativo||!prima)
        regole.push('DUELLO richiede un incantesimo, un solo bersaglio unità e un effetto precedente alla giocata che scelga un’unità');
    }
    if(Array.isArray(e?.azioni)&&e.azioni.some(a=>a?.tipo==='VISIONE')&&(e.bersaglio?.tipo!=='NESSUNO'||e.innesco==='AURA_PASSIVA'||
      e.azioni.length!==1||e.azioni[0].valore!==1))
      regole.push('VISIONE richiede il bersaglio NESSUNO, valore 1, nessun’altra azione e un innesco diverso dall’aura');
    if(Array.isArray(e?.azioni)&&e.azioni.some(a=>a?.tipo==='RIPRISTINA_RUNE')&&(e.bersaglio?.tipo!=='NESSUNO'||e.innesco==='AURA_PASSIVA'))
      regole.push('RIPRISTINA_RUNE richiede il bersaglio NESSUNO e un innesco diverso dall’aura');
    if(!Array.isArray(e?.azioni)||!e.azioni.length)regole.push('Azioni mancanti');
    else for(const a of e.azioni){
      if(!Object.hasOwn(effettiItaliani,a?.tipo)||!quantita(a.valore))regole.push('Azione: '+(a?.tipo??'senza tipo o valore'));
      if(suUnita.has(a?.tipo)&&!bersagliUnita.has(e.bersaglio?.tipo))regole.push(a.tipo+' richiede un bersaglio unità');
      if(a?.tipo==='CREA_PEDINA'&&!['NESSUNO','BATTLEFIELD'].includes(e.bersaglio?.tipo))regole.push('CREA_PEDINA richiede NESSUNO o BATTLEFIELD');
      if(a?.tipo==='EVOCA_UNITA'&&!['NESSUNO','BATTLEFIELD'].includes(e.bersaglio?.tipo))regole.push('EVOCA_UNITA richiede NESSUNO o BATTLEFIELD');
      if(a?.valore>60)regole.push('Valore dell’azione superiore a 60');
      if(a?.dominio!==undefined&&!domini.includes(a.dominio))regole.push('Dominio dell’azione non valido');
      if(a?.tipo==='GUADAGNA_POTERE'&&a.dominio===undefined&&!c.domini?.length)regole.push('Indica il dominio del potere per una carta neutra');
      if(a?.minimo!==undefined&&(!quantita(a.minimo)||a.minimo>60||
        !(a.tipo==='INDEBOLISCI_STATISTICHE'&&!a.soloSalute||a.tipo==='RIDUCI_COSTO_INCANTESIMI')))
        regole.push('Il minimo vale solo per una riduzione della forza o del costo degli incantesimi');
      if(a?.qui!==undefined&&(typeof a.qui!=='boolean'||a.qui&&(a.tipo!=='CREA_PEDINA'||e.bersaglio?.tipo!=='NESSUNO')))
        regole.push('La creazione «qui» richiede CREA_PEDINA senza bersaglio');
      if(a?.esaurite!==undefined&&(typeof a.esaurite!=='boolean'||a.tipo!=='CANALIZZA_RUNE'))
        regole.push('Le rune esaurite valgono solo per CANALIZZA_RUNE');
      if(a?.altrimentiPesca!==undefined&&(!quantita(a.altrimentiPesca)||a.altrimentiPesca<1||a.altrimentiPesca>60||a.tipo!=='CANALIZZA_RUNE'))
        regole.push('La pesca alternativa vale solo per CANALIZZA_RUNE, da 1 a 60 carte');
      if(a?.seSola!==undefined&&(typeof a.seSola!=='boolean'||a.seSola&&(!bersagliUnita.has(e.bersaglio?.tipo)||e.bersaglio.tutti||e.bersaglio.finoA)))
        regole.push('La condizione «unica unità lì» richiede un bersaglio unità singolo');
      if(a?.valoreDa!==undefined&&(a.valoreDa!=='COSTO_SCARTATA'||a.tipo!=='INFLIGGI_DANNI'||
        !c.effetti.slice(0,c.effetti.indexOf(e)).some(x=>x?.azioni?.some(y=>y?.tipo==='SCARTA_CARTE'))))
        regole.push('Il danno pari al costo della carta scartata richiede INFLIGGI_DANNI dopo uno scarto della stessa carta');
      if(a?.tipo==='SCARTA_CARTE'&&a.valore<1)regole.push('SCARTA_CARTE richiede almeno una carta');
      if(a?.pronta!==undefined&&(a.pronta!==true||a.tipo!=='CREA_PEDINA')||a?.temporanea!==undefined&&(a.temporanea!==true||a.tipo!=='CREA_PEDINA'))
        regole.push('Pedina pronta o temporanea ammessa solo con CREA_PEDINA');
      if(a?.alControllore!==undefined&&(a.alControllore!==true||a.tipo!=='PESCA_CARTE'||e.bersaglio?.tipo!=='NESSUNO'||
        !['UNITA_ALLEATA','UNITA_NEMICA','QUALSIASI_UNITA'].includes(c.effetti[c.effetti.indexOf(e)-1]?.bersaglio?.tipo)))
        regole.push('«Il suo controllore pesca» richiede PESCA_CARTE senza bersaglio dopo un effetto su una sola unità');
      if(a?.soloIncantesimi!==undefined&&(typeof a.soloIncantesimi!=='boolean'||a.soloIncantesimi&&a.tipo!=='GUADAGNA_ENERGIA'))
        regole.push('L’energia per soli incantesimi richiede GUADAGNA_ENERGIA');
      if(a?.tipo==='RIDUCI_COSTO_INCANTESIMI'&&(e.innesco!=='AURA_PASSIVA'||e.bersaglio?.tipo!=='NESSUNO'))
        regole.push('La riduzione del costo degli incantesimi richiede un’aura senza bersaglio');
      if(a?.isola!==undefined&&(!Number.isInteger(a.isola)||a.isola< -1||a.isola>2))regole.push('Campo di destinazione non valido');
      if(a?.tipo==='BONUS_DANNI'&&(e.innesco!=='AURA_PASSIVA'||a.valore<1||
        e.bersaglio?.tipo!=='NESSUNO'&&!(c.tipo==='Battlefield'&&e.bersaglio?.tutti&&e.bersaglio.qui)))
        regole.push('I danni bonus richiedono un’aura senza bersaglio e un valore di almeno 1');
      if(a?.tipo&&e.innesco==='AURA_PASSIVA'&&!['POTENZIA_STATISTICHE','INDEBOLISCI_STATISTICHE','RIDUCI_COSTO_INCANTESIMI','ENTRANO_PRONTE','BONUS_DANNI'].includes(a.tipo))
        regole.push('Azione non supportata come aura: '+a.tipo);
    }
  }
  if(c.paroleChiave?.some(k=>k?.tipo==='NASCOSTA')&&c.tipo!=='Spell')regole.push('Nascosta ammessa solo sugli incantesimi');
  if(c.paroleChiave?.some(k=>k?.tipo==='TEMPORANEA')&&!['Unit','Champion'].includes(c.tipo))regole.push('Temporanea ammessa solo sulle unità');
  if(c.copiaAbilitaEsaurimento!==undefined&&(c.copiaAbilitaEsaurimento!==true||!['Unit','Champion'].includes(c.tipo)))regole.push('Copia delle abilità con Esaurisci ammessa solo per unità');
  if(c.campoLibero!==undefined&&(c.campoLibero!==true||!['Unit','Champion'].includes(c.tipo)))regole.push('Giocata su campo libero ammessa solo per unità');
  if(c.riduzionePerScarti!==undefined&&(!quantita(c.riduzionePerScarti)||c.riduzionePerScarti<1||c.riduzionePerScarti>60||
    !['Unit','Champion','Spell','Gear'].includes(c.tipo)))regole.push('Riduzione per carta negli scarti non valida');
  if(c.paroleDinamiche!==undefined&&(!Array.isArray(c.paroleDinamiche)||c.paroleDinamiche.some(k=>!Object.hasOwn(parole,k?.tipo)||
    k.valore!==undefined&&!quantita(k.valore)||k.condizione?.zona!=='SCARTI_TURNO'||k.condizione.chi!=='ALLEATO'||
    !quantita(k.condizione.minimo)||k.condizione.minimo<1)||c.paroleDinamiche.length&&!['Unit','Champion'].includes(c.tipo)))
    regole.push('Parole chiave condizionate non valide: solo per unità e con la condizione sulle carte scartate nel turno');
  if(c.daCompletare)campi.push('Segnalata da completare dalla fonte');
  if(c.nonAncoraImplementata)regole.push('Segnalata come non implementata dalla fonte');
  return {campi,regole};
}
