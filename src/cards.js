export const nomiDomini = {Fury:'Furia', Calm:'Calma', Mind:'Mente', Body:'Corpo', Order:'Ordine', Chaos:'Caos'};
export const domini = Object.keys(nomiDomini);
export const tipi = {Legend:'Leggenda', Champion:'Campione', Unit:'Unità', Spell:'Incantesimo', Gear:'Artefatto', Rune:'Runa', Battlefield:'Campo'};
export const parole = {
  ASSALTO:'Colpisce prima delle unità senza Assalto.',
  BARRIERA:'Ignora la prima fonte di danno dopo ogni ripristino.',
  RAPIDO:'Entra pronto e può spostarsi subito.',
  DEVIAZIONE:'Subisce un danno in meno da ogni fonte.',
  MOBILITA:'Può spostarsi anche da un campo a un altro.',
  POTENZIA_ALLA_CONQUISTA:'Ottiene +1 forza alla conquista.',
  PRIMA_LINEA:'Riceve per prima i colpi degli avversari in combattimento.',
  ACCELERA:'Puoi pagare 1 energia e 1 potere del dominio della carta come costo aggiuntivo: l’unità entra pronta.',
  RESPINGERE:'Gli avversari devono pagare 1 potere di qualsiasi dominio per sceglierla come bersaglio con incantesimi o abilità.',
  NASCOSTA:'Nel tuo turno puoi pagare 1 potere di qualsiasi dominio per nasconderla coperta su un campo che controlli; da un turno successivo puoi giocarla come Reazione a costo 0, con bersagli solo su quel campo.',
  TEMPORANEA:'Muore all’inizio della fase iniziale del suo controllore, prima del punteggio.'
};
export const nomiParole = {
  ASSALTO:'Assalto', BARRIERA:'Barriera', RAPIDO:'Rapido', DEVIAZIONE:'Deviazione', MOBILITA:'Mobilità',
  POTENZIA_ALLA_CONQUISTA:'Potenziamento alla conquista', PRIMA_LINEA:'Prima linea', ACCELERA:'Accelera', RESPINGERE:'Respingere',
  NASCOSTA:'Nascosta', TEMPORANEA:'Temporanea'
};
export const effettiItaliani = {
  PESCA_CARTE:'Pesca', GUADAGNA_ENERGIA:'Ottieni energia', GUADAGNA_POTERE:'Ottieni potere',
  INFLIGGI_DANNI:'Infliggi danni', CURA:'Cura', POTENZIA_STATISTICHE:'Aumenta forza e salute',
  INDEBOLISCI_STATISTICHE:'Riduci forza e salute', DISTRUGGI_UNITA:'Distruggi', RIMBALZA_IN_MANO:'Rimanda in mano',
  SPOSTA_UNITA:'Sposta verso il campo successivo', RIPRISTINA_CARTA:'Ripristina', RIPRISTINA_RUNE:'Rendi pronte delle rune', VISIONE:'Guarda la prima carta del mazzo e puoi riciclarla', ESAURISCI_CARTA:'Esaurisci',
  GUADAGNA_PUNTI:'Ottieni punti', CREA_PEDINA:'Crea pedine', CANALIZZA_RUNE:'Canalizza rune',
  EVOCA_UNITA:'Schiera un’unità dalla mano', ESILIA_UNITA:'Esilia',
  RIDUCI_COSTO_INCANTESIMI:'Riduci il costo in energia dei tuoi incantesimi', SCARTA_CARTE:'Scarta', DUELLO:'Duello', RICHIAMO_INVECE_DELLA_MORTE:'Protezione: torna nella base invece di morire', ENTRANO_PRONTE:'Le unità entrano pronte',
  RECUPERA_IN_MANO:'Riprendi in mano dagli scarti', GIOCA_DAGLI_SCARTI:'Gioca dagli scarti', BONUS_DANNI:'Danni bonus di incantesimi e abilità', TEMPORANEO:'Rendi temporanea', VITTORIA:'Vinci la partita'
};
export const inneschiItaliani = {
  ATTIVAZIONE:'Abilità attivabile', ALLA_GIOCATA:'Alla giocata', ALL_ATTACCO:'All’attacco', ALLA_DIFESA:'Alla difesa',
  ALLA_CONQUISTA_BATTLEFIELD:'Alla conquista', INIZIO_TURNO_SE_CONTROLLATO:'All’inizio, se presidia un campo controllato',
  ALLA_MORTE_UNITA:'Alla propria distruzione', AL_LANCIO_INCANTESIMO:'Quando lanci un incantesimo', ALLO_SCARTO:'Quando viene scartata',
  INIZIO_TURNO:'A inizio turno', INIZIO_FASE_INIZIALE:'A inizio della fase iniziale', FINE_TURNO:'A fine turno', AURA_PASSIVA:'Aura permanente', AL_MOVIMENTO:'Quando si sposta', ALLA_CONQUISTA_GIOCATORE:'Quando conquisti un campo',
  PRIMA_MORTE_ALLEATA:'Prima morte alleata del turno', CONQUISTA_QUI:'Quando conquisti questo campo', TENUTA_QUI:'Quando tieni questo campo', DIFESA_QUI:'Quando difendi su questo campo', GIOCATA_TURNO_AVVERSARIO:'Quando giochi una carta nel turno avversario'
};
export function validaMazzo(mazzo,carte,{copieMassime=4}={}) {
  const errori=[];
  const legend=carte[mazzo?.legend], champion=carte[mazzo?.champion];
  if (legend?.tipo!=='Legend') errori.push('Scegli una Leggenda.');
  if (champion?.tipo!=='Champion' || !champion.domini.every(d=>legend?.domini.includes(d))) errori.push('Scegli un Campione del dominio della Leggenda.');
  // Il campione scelto fa parte del mazzo principale: conta nel totale e nel limite di copie della propria carta.
  // Altre copie di campioni del dominio della Leggenda possono stare nel mazzo principale.
  const scelto=champion?.tipo==='Champion'?mazzo.champion:undefined;
  for (const [zona,tipiValidi,min,max,copie] of [['main',['Unit','Champion','Spell','Gear'],40,60,copieMassime],['rune',['Rune'],12,12,12]]) {
    let n=zona==='main'&&scelto?1:0;
    const lista=mazzo?.[zona];
    if (!lista || typeof lista!=='object' || Array.isArray(lista)) { errori.push('Lista mancante o illeggibile.'); continue; }
    for (const [id,q] of Object.entries(lista)) {
      const c=Object.hasOwn(carte,id)?carte[id]:undefined;
      const totale=q+(zona==='main'&&id===scelto?1:0);
      if (!Number.isInteger(q)||q<1||totale>copie||!tipiValidi.includes(c?.tipo)||c.pedina||!c.domini.every(d=>legend?.domini.includes(d))) {
        errori.push('Voce non valida: '+(c?.nome??id)); continue;
      }
      n+=q;
    }
    if (n<min||n>max) errori.push(zona==='main'?'Il mazzo principale richiede da 40 a 60 carte, campione scelto incluso.':'Il mazzo delle rune richiede 12 carte.');
  }
  // Campi di battaglia del mazzo: da 1 a 3 campi diversi, separati dal mazzo principale.
  if (mazzo?.campi!==undefined&&(!Array.isArray(mazzo.campi)||!mazzo.campi.length||mazzo.campi.length>3||new Set(mazzo.campi).size!==mazzo.campi.length||
    mazzo.campi.some(id=>!Object.hasOwn(carte,id)||carte[id].tipo!=='Battlefield')))
    errori.push('I campi di battaglia del mazzo devono essere da 1 a 3 campi diversi.');
  return errori;
}
