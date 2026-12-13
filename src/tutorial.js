import {creaMotore} from './engine.js';
import {preparaDati} from './data/carica.js';
import {iniziaTurno} from './flusso-partita.js';

const scheda=(id,name,type,altro={})=>({id,name,type,set:'tutorial',domains:['Fury'],energy:0,power:0,...altro});
const mazzo=(name,main_deck)=>({name,legend:'maestra',chosen_champion:'capitana',main_deck,rune_deck:{runa:12}});

export function creaTutorial(){
  const dati=preparaDati({
    set:{tutorial:'Tutorial'},
    formato:{copieMassime:40},
    cards:[
      scheda('maestra','Maestra della frontiera','Legend'),
      scheda('capitana','Capitana della frontiera','Champion',{energy:3,might:3,health:5}),
      scheda('guardia','Guardia del ponte','Unit',{energy:1,might:2,health:4}),
      scheda('esploratrice','Esploratrice rapida','Unit',{energy:1,might:3,health:6,keywords:['RAPIDO']}),
      scheda('sentinella','Sentinella rivale','Unit',{energy:1,might:2,health:3,keywords:['RAPIDO']}),
      scheda('scorta','Scorta rivale','Unit',{energy:1,might:1,health:2}),
      scheda('saetta','Saetta di guardia','Spell',{reaction:true,effects:[
        {trigger:'ALLA_GIOCATA',target:'UNITA_NEMICA',actions:[{type:'INFLIGGI_DANNI',value:2}]}
      ]}),
      scheda('runa','Runa di Furia','Rune')
    ],
    decks:[mazzo('Custodi della frontiera',{guardia:13,esploratrice:13,saetta:13}),
      mazzo('Pattuglia rivale',{sentinella:20,scorta:19})]
  });
  const motore=creaMotore(dati.carte,dati.formato);
  const passi=[];
  let stato=motore.nuovaPartita(dati.mazzi,{seme:1});
  // Disponi le carte didattiche nella mano iniziale mantenendo le quantità del mazzo.
  for(const [p,apertura] of [['guardia','esploratrice','saetta'],['sentinella','scorta']].entries()){
    const g=stato.giocatori[p];
    const carte=[...g.mano,...g.mazzo];
    const mano=apertura.map(id=>carte.splice(carte.indexOf(id),1)[0]);
    g.mano=[...mano,...carte.splice(0,5-mano.length)];
    g.mazzo=carte;
  }

  const mossa=(tipo,filtra=()=>true)=>{
    const a=motore.mosseLegali(stato).find(m=>m.tipo===tipo&&filtra(m));
    if(!a)throw Error('Mossa del tutorial non disponibile: '+tipo);
    return a;
  };
  const passa=()=>mossa('passa');
  const gioca=id=>mossa('gioca',m=>m.id===id);
  const campo=(id,pos)=>mossa('salpa',m=>m.pos===pos&&stato.giocatori[stato.attivo].base.some(u=>u.id===id&&u.uid===m.uid));
  function esegui(a,inizio=false){
    const p=motore.giocatoreDiTurno(stato);
    const esito=inizio?iniziaTurno(stato,p,motore):motore.applicaAzione(stato,a,p);
    if(esito.errore)throw Error(esito.errore);
    stato=esito.stato;
    return esito;
  }
  function passo(titolo,testo,zona,azione,{inizio=false,risposta=false}={}){
    const tappa={titolo,testo,zona,stato:structuredClone(stato),azione,inizio,risposta};
    passi.push(tappa);
    if(azione){
      const esito=giocaPassoTutorial(stato,tappa,azione,motore);
      if(esito.errore)throw Error(esito.errore);
      stato=esito.stato;
    }
  }
  function risolvi(){
    esegui(passa());
    esegui(passa());
  }

  passo('Esplora il tavolo','In basso trovi la mano e la tua base. Le unità in base sono fuori dai campi. I tre campi centrali hanno una corsia per lato e indicano controllo e punti.', '.mano,.flotta-propria .porti,.arena');
  passo('Pile e ispezione','Il mazzo contiene le carte da pescare, gli scarti raccolgono le carte usate o distrutte e l’esilio è una zona separata. Passa sulla Guardia del ponte o mettila a fuoco con Tab per leggerla nell’ispezione.', '.flotta-propria [data-mazzo],#ispezione');
  passo('Inizia il turno','Premi Inizia turno. Il motore rende pronte le carte e le rune, canalizza le rune e pesca. Per pagare energia si esauriscono rune pronte. Una runa può anche essere riciclata per ottenere potere del suo dominio.', '.avanza-turno,.flotta-propria .campo-rune',mossa('avanza'),{inizio:true});
  passo('Schiera la Guardia del ponte','Trascina la Guardia dalla mano alla base, oppure fai clic sulla carta. Paghi un’energia esaurendo una runa. La giocata entra in catena.', '.mano [data-carta="guardia"],.flotta-propria .porti',gioca('guardia'),{risposta:true});
  passo('Risolvi la giocata','Premi Passa priorità dopo il passaggio del bot. Quando entrambi passano, si risolve l’ultima voce della catena. La Guardia entra esaurita: lo vedi dall’inclinazione e dal simbolo di stato.', '.zona-catena,.priorita',passa());
  passo('Prova un’unità Rapida','Gioca l’Esploratrice rapida. L’ultima runa pronta paga la giocata. Rapido fa entrare l’unità pronta e le permette di spostarsi già in questo turno.', '.mano [data-carta="esploratrice"],.flotta-propria .porti,.flotta-propria .campo-rune',gioca('esploratrice'),{risposta:true});
  passo('Passa priorità','Risolvi l’Esploratrice premendo Passa priorità. Confronta le due unità in base e le rune ora esaurite.', '.zona-catena,.priorita',passa());
  passo('Vai al combattimento','Premi Vai al combattimento. In questa fase puoi spostare un’unità pronta verso un campo.', '.avanza-turno',mossa('avanza'));
  passo('Raggiungi il Campo 1','Seleziona l’Esploratrice pronta nella base, poi premi Sposta qui sul Campo 1. Spostarla la esaurisce e apre una finestra di reazione.', '.flotta-propria .porti,[data-campo="0"]',campo('esploratrice',0),{risposta:true});
  passo('Conquista un campo','Passa priorità per risolvere lo spostamento. Il Campo 1 è libero: l’Esploratrice lo conquista e ottieni un punto. Un campo difeso aprirebbe uno scontro.', '.zona-catena,[data-campo="0"]',passa());
  passo('Chiudi la fase di combattimento','Il Campo 1 è sotto il tuo controllo. Se lo mantieni fino al tuo prossimo turno, puoi fare punti per la tenuta. Premi Vai a fine turno.', '[data-campo="0"],.avanza-turno',mossa('avanza'));
  passo('Passa il turno','Premi Passa turno. Nel prossimo esercizio il bot prepara due unità e manda la Sentinella contro la tua Esploratrice.', '.avanza-turno',mossa('avanza'));

  esegui(mossa('avanza'),true);
  esegui(gioca('sentinella'));risolvi();
  esegui(gioca('scorta'));risolvi();
  esegui(mossa('avanza'));
  esegui(campo('sentinella',0));
  passo('Gioca una Reazione','La Sentinella rivale sta per raggiungere il Campo 1. Trascina Saetta di guardia sulla catena o fai clic sulla carta. È una Reazione: puoi giocarla anche nel turno avversario quando hai priorità.', '.mano [data-carta="saetta"],.zona-catena',gioca('saetta'),{risposta:true});
  passo('Risolvi la Reazione','La Saetta è sopra lo spostamento. Premi Passa priorità per risolverla per prima e scegliere cosa colpire.', '.zona-catena,.priorita',passa());
  const bersaglio=stato.giocatori[1].base.find(u=>u.id==='scorta').uid;
  passo('Scegli il bersaglio','Scegli la Scorta rivale con un clic o trascinando il comando sul bersaglio. Due danni bastano per distruggerla. La Saetta e la Scorta finiscono negli scarti dei rispettivi giocatori.', '.flotta-rivale .porti,.priorita',mossa('scegli',a=>a.bersaglio===bersaglio),{risposta:true});
  passo('Risolvi l’attacco','Premi ancora Passa priorità. Ora la Sentinella arriva nello stesso campo dell’Esploratrice e le due unità combattono.', '[data-campo="0"],.priorita',passa());
  passo('Fine della prova','Controlla il Campo 1, gli scarti e la cronaca per vedere l’esito. Nella partita normale, conquista e tieni i campi per raggiungere la soglia di punti indicata accanto alla Leggenda. Puoi ripetere una prova con Indietro o tornare a Nuova partita.', '[data-campo="0"],.cronaca');
  return {...dati,motore,passi};
}

export function partitaTutorial(tutorial,indice){
  const passo=tutorial.passi[indice];
  return {passo,stato:structuredClone(passo.stato)};
}

export function mosseTutorial(legali,passo,completato){
  if(completato||!passo.azione)return [];
  const attesa=passo.azione;
  return legali.filter(mossa=>Object.keys(mossa).length===Object.keys(attesa).length&&
    Object.entries(attesa).every(([chiave,valore])=>mossa[chiave]===valore));
}

export function giocaPassoTutorial(stato,passo,azione,motore){
  if(!mosseTutorial([azione],passo,false).length)throw Error('Segui la mossa indicata dal tutorial.');
  const p=motore.giocatoreDiTurno(stato);
  const prima=passo.inizio?iniziaTurno(stato,p,motore):motore.applicaAzione(stato,azione,p);
  if(prima.errore||!passo.risposta)return prima;
  const seconda=motore.applicaAzione(prima.stato,{tipo:'passa'},1);
  return {...seconda,eventi:[...prima.eventi,...seconda.eventi],
    effettiVisivi:[...prima.effettiVisivi??[],...seconda.effettiVisivi??[]]};
}
