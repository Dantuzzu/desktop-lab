// Testo delle regole in italiano, composto dagli effetti già interpretati di una carta.
// Non traduce il testo originale: descrive ciò che il motore applica davvero.
import { nomiDomini } from './cards.js';

const plurale=(n,uno,molti)=>n+' '+(n===1?uno:molti);
const campo=n=>'il campo '+(n+1);

function unita(b) {
  const [tipo,tipi]={SE_STESSO:[null],UNITA_ALLEATA:['alleata','alleate'],UNITA_NEMICA:['nemica','nemiche'],QUALSIASI_UNITA:['','']}[b.tipo];
  const stato=[b.ruolo==='ATTACCANTE'?['che attacca','che attaccano']:b.ruolo==='DIFENSORE'?['che difende','che difendono']:
    b.inScontro&&b.sola?['nello scontro','nello scontro']:null,b.sola?['da sola','da sole']:null].filter(Boolean);
  if(tipo===null)return 'questa unità'+(stato.length?', quando '+(b.ruolo==='ATTACCANTE'?'attacca':b.ruolo==='DIFENSORE'?'difende':'è nello scontro')+(b.sola?' da sola':'')+',':'');
  const filtri=[
    b.pronto===true?'pronta':b.pronto===false?'esaurita':'',
    b.dominio?'di '+nomiDomini[b.dominio]:'',
    b.costoMax!==undefined?'con costo '+b.costoMax+' o meno':'',
    b.forzaMax!==undefined?'con forza '+b.forzaMax+' o meno':'',
    b.inCampo?'su un campo':'',
    b.inScontro&&!b.sola?'nello scontro':'',
    b.controlloCampo?{ALLEATO:'in un campo che controlli',NEMICO:'in un campo del rivale',LIBERO:'in un campo libero'}[b.controlloCampo]:'',
    b.qui?'qui':''
  ].filter(Boolean);
  const singolare=stato.map(x=>x[0]), plurale=stato.map(x=>x[1]);
  if(singolare.length){filtri.push(...singolare);}
  const coda=filtri.length?' '+filtri.join(' '):'';
  const plur=(filtri.length?' '+filtri.filter(x=>!singolare.includes(x)).concat(plurale).join(' '):'').replace(/pronta/,'pronte').replace(/esaurita/,'esaurite').replace(/su un campo/,'sui campi');
  if(b.tutti&&b.unCampo)return 'tutte le unità'+(tipi?' '+tipi:'')+' di un campo a scelta';
  if(b.tutti)return (b.altra?'le altre unità':'tutte le unità')+(tipi?' '+tipi:'')+plur;
  if(b.finoA)return 'un massimo di '+b.finoA+(b.altra?' altre':'')+' unità'+(tipi?' '+tipi:'')+plur;
  return (b.altra?'un’altra unità':'un’unità')+(tipo?' '+tipo:'')+coda;
}
// «a» con l’articolo: «alle altre unità», «a un’unità».
const a=testo=>testo.startsWith('le ')?'al'+testo:'a '+testo;
function bersaglio(b) {
  if(b.tipo==='BATTLEFIELD')return 'un campo'+(b.controlloCampo?{ALLEATO:' che controlli',NEMICO:' del rivale',LIBERO:' libero'}[b.controlloCampo]:'');
  if(b.tipo==='GIOCATORE')return 'un giocatore';
  if(b.tipo==='CARTA_SCARTI')return (b.tipoCarta==='INCANTESIMO'?'un incantesimo':'un’unità')+' dai tuoi scarti';
  return unita(b)+(b.oArtefatto?' o un artefatto':'');
}
function modifica(e,b,segno,innesco) {
  const parti=[...(e.soloSalute?[]:[segno+e.valore+' forza']),...(e.soloForza?[]:[segno+e.valore+' salute'])];
  // Un’aura descrive uno stato permanente: «Le altre unità alleate qui hanno +1 forza».
  if(innesco==='AURA_PASSIVA')return bersaglio(b)+(b.tutti||b.finoA?' hanno ':' ha ')+parti.join(' e ')+
    (e.minimo!==undefined?' (minimo '+e.minimo+' forza)':'');
  // Seconda azione condizionata sullo stesso bersaglio: «poi altri +1 forza se è l’unica unità che controlli lì».
  if(e.seSola)return 'altri '+parti.join(' e ')+(e.temporaneo?' fino a fine turno':'')+' se è l’unica unità del suo controllore lì';
  return 'dai '+parti.join(' e ')+' '+a(bersaglio(b))+(e.temporaneo?' fino a fine turno':'')+
    (e.minimo!==undefined?' (minimo '+e.minimo+' forza)':'');
}
function pedine(e,b,carte) {
  const c=carte[e.carta];
  const nome=c?c.nome+' ('+c.forza+' forza)':'pedina';
  const dove=b.tipo==='BATTLEFIELD'?(b.base?' nella tua base o in un campo che controlli':' in '+bersaglio(b)):
    e.qui?' dove si trova questa unità':' nella tua base';
  const stato=[...(e.pronta?['pronta']:[]),...(e.temporanea?['temporanea']:[])];
  return 'crea '+(e.valore===1?'1 pedina ':e.valore+' pedine ')+nome+(stato.length?' '+stato.join(' e '):'')+dove;
}
// Costo di un effetto in parole: «1 energia, 1 potere di Furia, ricicla 1 carta dai tuoi scarti».
const costoTesto=k=>[...(k.costoEnergia?[k.costoEnergia+' energia']:[]),
  ...Object.entries(k.costoPotere??{}).map(([d,n])=>n+' potere di '+nomiDomini[d]),
  ...(k.riciclaScarti?['ricicla '+plurale(k.riciclaScarti,'carta','carte')+' dai tuoi scarti']:[])].join(', ');
const azioni = {
  PESCA_CARTE:e=>(e.alControllore?'il suo controllore pesca ':'pesca ')+plurale(e.valore,'carta','carte'),
  GUADAGNA_ENERGIA:e=>'ottieni '+e.valore+' energia'+(e.soloIncantesimi?' spendibile solo per giocare incantesimi':''),
  GUADAGNA_POTERE:(e,b,c,carta)=>'ottieni '+e.valore+' potere di '+nomiDomini[e.dominio??carta.domini[0]],
  INFLIGGI_DANNI:(e,b)=>(e.valoreDa==='COSTO_SCARTATA'?'infliggi danni pari al costo in energia della carta scartata (il potere non conta)':
    'infliggi '+plurale(e.valore,'danno','danni'))+' '+a(bersaglio(b)),
  CURA:(e,b)=>'cura '+plurale(e.valore,'danno','danni')+' '+a(bersaglio(b)),
  POTENZIA_STATISTICHE:(e,b,c,carta,innesco)=>e.fineScontro?modifica({...e,temporaneo:false},b,'+',innesco)+' fino alla fine dello scontro':modifica(e,b,'+',innesco),
  VITTORIA:()=>'vinci la partita',
  INDEBOLISCI_STATISTICHE:(e,b,c,carta,innesco)=>modifica(e,b,'-',innesco),
  DISTRUGGI_UNITA:(e,b,c,carta,innesco,a)=>a?.ogniGiocatore?'ogni giocatore distrugge una propria unità a scelta (prima chi la gioca, poi l’avversario)':'distruggi '+bersaglio(b),
  TEMPORANEO:(e,b)=>'rendi temporanea '+bersaglio(b)+' (muore all’inizio della fase iniziale del suo controllore, prima del punteggio)',
  RIMBALZA_IN_MANO:(e,b)=>'riporta '+bersaglio(b)+' in mano al proprietario',
  ESILIA_UNITA:(e,b)=>'esilia '+bersaglio(b),
  SPOSTA_UNITA:(e,b)=>e.isola===-1?'riporta '+bersaglio(b)+' alla base del proprietario':
    'sposta '+bersaglio(b)+(e.isola===undefined?' sul campo successivo':' su '+campo(e.isola)),
  RIPRISTINA_CARTA:(e,b)=>'rendi pronta '+bersaglio(b),
  VISIONE:()=>'guarda la prima carta del tuo mazzo: puoi riciclarla in fondo al mazzo',
  RIPRISTINA_RUNE:e=>'rendi '+(e.valore===1?'pronta 1 runa esaurita':'pronte '+e.valore+' rune esaurite'),
  ESAURISCI_CARTA:(e,b)=>'esaurisci '+bersaglio(b),
  GUADAGNA_PUNTI:e=>'ottieni '+plurale(e.valore,'punto','punti'),
  CREA_PEDINA:(e,b,carte)=>pedine(e,b,carte),
  CANALIZZA_RUNE:e=>'canalizza '+plurale(e.valore,'runa','rune')+(e.esaurite?(e.valore===1?' esaurita':' esaurite')+' (senza energia in questo turno)':'')+
    (e.altrimentiPesca?'; se non puoi, pesca '+plurale(e.altrimentiPesca,'carta','carte'):''),
  EVOCA_UNITA:(e,b)=>'schiera '+plurale(e.valore,'unità','unità')+' dalla mano'+(b.tipo==='BATTLEFIELD'?' in '+bersaglio(b):''),
  RIDUCI_COSTO_INCANTESIMI:e=>'gli incantesimi che giochi costano '+e.valore+' energia in meno'+
    (e.minimo!==undefined?' (minimo '+e.minimo+' energia)':''),
  ENTRANO_PRONTE:(e,b)=>b.tipo==='NESSUNO'?'le unità che schieri in questo turno entrano pronte':unita(b)+' entrano pronte',
  SCARTA_CARTE:e=>'scarta '+plurale(e.valore,'carta','carte')+' a scelta dalla mano',
  BONUS_DANNI:(e,b)=>b.qui?'incantesimi e abilità di qualsiasi giocatore infliggono '+plurale(e.valore,'danno bonus','danni bonus')+' a ogni unità qui (non in combattimento)':'i tuoi incantesimi e le tue abilità infliggono '+plurale(e.valore,'danno bonus','danni bonus')+' a ogni bersaglio (non in combattimento)',
  RECUPERA_IN_MANO:(e,b)=>'riprendi in mano '+bersaglio(b),
  GIOCA_DAGLI_SCARTI:(e,b,c,carta,innesco,ab)=>(ab?.costo?'pagare '+costoTesto(ab.costo)+' per ':'')+
    'giocarla dagli scarti nella tua base (entra esaurita)',
  DUELLO:(e,b)=>'scegli '+bersaglio(b)+': lei e l’unità scelta prima si infliggono a vicenda danni pari alla propria forza',
  RICHIAMO_INVECE_DELLA_MORTE:(e,b)=>'scegli '+bersaglio(b)+': la prossima volta che muore in questo turno, torna invece nella base esaurita (non è uno spostamento)'
};
function prefisso(a,carta) {
  const unitaCarta=['Unit','Champion'].includes(carta.tipo);
  switch(a.innesco){
    case 'ALLA_GIOCATA':return carta.tipo==='Spell'?'':unitaCarta?'Quando entra in gioco':'Quando la giochi';
    case 'ALL_ATTACCO':return 'Quando attacca';
    case 'ALLA_DIFESA':return 'Quando difende';
    case 'ALLA_CONQUISTA_BATTLEFIELD':return 'Quando conquista un campo';
    case 'INIZIO_TURNO_SE_CONTROLLATO':return 'A inizio turno, se presidia un campo che controlli';
    case 'ALLA_MORTE_UNITA':return 'Quando viene distrutta';
    case 'ALLO_SCARTO':return 'Quando la scarti';
    case 'PRIMA_MORTE_ALLEATA':return 'La prima volta in ogni turno che muore un’unità alleata, mentre questa carta è in gioco';
    case 'GIOCATA_TURNO_AVVERSARIO':return 'Quando giochi una carta nel turno avversario';
    case 'CONQUISTA_QUI':return 'Quando conquisti questo campo';
    case 'TENUTA_QUI':return 'Quando tieni questo campo all’inizio del tuo turno';
    case 'DIFESA_QUI':return 'Quando difendi su questo campo';
    case 'AL_LANCIO_INCANTESIMO':return 'Quando giochi un incantesimo'+
      (a.costoMinIncantesimo!==undefined?' con costo stampato di '+a.costoMinIncantesimo+' energia o più':'');
    case 'INIZIO_TURNO':return 'A inizio turno';
    case 'INIZIO_FASE_INIZIALE':return 'A inizio della tua fase iniziale, prima di canalizzare e pescare';
    case 'FINE_TURNO':return 'A fine turno';
    case 'AURA_PASSIVA':return a.soloInCampo?'Finché è su un campo':'';
    case 'ALLA_CONQUISTA_GIOCATORE':return 'Quando conquisti un campo';
    case 'AL_MOVIMENTO':return a.soloInCampo?'Quando si sposta su un campo':'Quando si sposta';
    case 'ATTIVAZIONE':{
      const testo=[...(a.esaurisciFonte?['esaurisci']:[]),...(a.costo?[costoTesto(a.costo)]:[])].filter(Boolean).join(', ');
      return testo[0].toUpperCase()+testo.slice(1)+(a.finestra==='REAZIONE'?' (anche come reazione)':'');
    }
  }
  return '';
}
function condizioni(a) {
  const q=a.condizione;
  return [
    a.seCostoPagato===true?'se hai pagato il costo aggiuntivo':a.seCostoPagato===false?'se non hai pagato il costo aggiuntivo':'',
    a.seUcciso?'se così l’unità muore':'',
    a.soloInScontro?'se è l’unica unità alleata nello scontro':'',
    a.soloInCampo&&a.innesco!=='AURA_PASSIVA'&&a.innesco!=='AL_MOVIMENTO'?'se è su un campo':'',
    q?.zona==='RUNE'?(q.chi==='ALLEATO'?'se hai':'se il rivale ha')+' almeno '+plurale(q.minimo,'runa','rune'):
    q?.zona==='QUI'?(q.chi==='ALLEATO'?(a.innesco==='ALLA_CONQUISTA_GIOCATORE'?'se hai almeno '+plurale(q.minimo,'unità','unità')+' su quel campo':
      'se qui hai almeno '+plurale(q.minimo,'unità','unità')):
      'se qui c’è '+(q.minimo===1?'un’unità nemica':'almeno '+q.minimo+' unità nemiche')+(q.pronta===true?(q.minimo===1?' pronta':' pronte'):q.pronta===false?(q.minimo===1?' esaurita':' esaurite'):'')):
    q?.zona==='NASCOSTE'?(q.minimo===1?'se hai una carta nascosta su un campo':'se hai almeno '+q.minimo+' carte nascoste sui campi'):
    q?.zona==='SCARTI_TURNO'?(q.minimo===1?'se hai scartato almeno una carta in questo turno':'se hai scartato almeno '+q.minimo+' carte in questo turno'):
    q?.zona==='MANO'?(q.chi==='ALLEATO'?'se hai':'se il rivale ha')+' al massimo '+plurale(q.massimo,'carta','carte')+' in mano':
      q?(q.chi==='ALLEATO'?'se controlli':'se il rivale controlla')+' almeno '+plurale(q.minimo,'campo','campi'):''
  ].filter(Boolean);
}
// Le abilità consecutive con lo stesso innesco e le stesse condizioni diventano una sola frase.
// Con «parola» descrive solo gli effetti derivati da quella parola chiave.
const costiAggiuntivi={ESAURISCI_UNITA:'esaurisci un’unità alleata pronta',DISTRUGGI_UNITA:'distruggi un’unità alleata',SCARTA_CARTE:'scarta 1 carta dalla mano'};
// Frase iniziale per il costo aggiuntivo, pagato al momento della giocata.
export function testoCostoAggiuntivo(k) {
  if(!k)return '';
  return 'Costo aggiuntivo'+(k.facoltativo?' facoltativo':'')+': '+costiAggiuntivi[k.tipo]+
    (k.riduzione?'; se lo paghi, la carta costa '+k.riduzione+' energia in meno':'')+'.';
}
export function testoItaliano(carta,carte,parola) {
  const frasi=[];
  let ultima;
  for(const a of carta.effetti.filter(a=>a.daParola===parola)){
    const testa=prefisso(a,carta), cond=condizioni(a);
    const corpo=(a.facoltativo&&a.azioni[0].tipo!=='VISIONE'?'puoi ':'')+a.azioni.map((e,i)=>(i?(e.seSola?', poi ':' e '):'')+(azioni[e.tipo]?.(e,a.bersaglio,carte,carta,a.innesco,a)??e.tipo)).join('')+(a.aFineTurno?' alla fine di questo turno':'');
    const chiave=testa+'|'+cond.join('|')+'|'+(a.innesco==='ATTIVAZIONE'?frasi.length:'');
    if(ultima?.chiave===chiave){ultima.corpi.push(corpo);continue;}
    ultima={chiave,testa,cond,corpi:[corpo]};
    frasi.push(ultima);
  }
  const testi=frasi.map(({testa,cond,corpi})=>{
    const corpo=[...cond,corpi.join(', poi ')].join(', ');
    const frase=testa?testa+': '+corpo:corpo[0].toUpperCase()+corpo.slice(1);
    return frase+'.';
  });
  if(parola!==undefined)return testi;
  const condizionate=(carta.paroleCondizionate??[]).map(({condizione,nomi})=>
    condizioni({condizione})[0].replace(/^s/,'S')+', ha '+nomi.join(' e ')+'.');
  return [...(carta.costoAggiuntivo?[testoCostoAggiuntivo(carta.costoAggiuntivo)]:[]),
    ...(carta.campoLibero?['Puoi giocarla su un campo libero (senza unità né controllo) invece che nella base.']:[]),
    ...(carta.paroleChiave?.some(k=>k.tipo==='NASCOSTA')?['Giocata dalla zona coperta, bersagli e pedine restano sul campo dov’era nascosta.']:[]),
    ...(carta.copiaAbilitaEsaurimento?['Ho tutte le abilità con Esaurisci di leggende, unità e artefatti alleati.']:[]),
    ...(carta.riduzionePerScarti?['Costa '+carta.riduzionePerScarti+' energia in meno per ogni carta nei tuoi scarti.']:[]),
    ...condizionate,...testi];
}

// Spiegazione di un'etichetta: descrizione locale, altrimenti gli effetti che la parola chiave aggiunge.
export function spiegazioneParola(nota,carta,carte) {
  return nota.descrizione??testoItaliano(carta,carte,nota.nome).join(' ');
}
