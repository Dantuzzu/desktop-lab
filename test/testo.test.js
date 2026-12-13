import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {preparaDati} from '../src/data/carica.js';
import {testoItaliano, spiegazioneParola} from '../src/testo.js';
import {convertiRecordCarte} from '../tools/conversione.mjs';

const fixture=JSON.parse(await readFile(new URL('./fixture.json',import.meta.url),'utf8'));
const unita=(id,effects,extra={})=>({id,set:'test',name:'Unità '+id,type:'Unit',domains:['Fury'],energy:1,power:0,might:2,health:2,effects,...extra});
const incantesimo=(id,effects)=>({id,set:'test',name:'Incantesimo '+id,type:'Spell',domains:['Fury'],energy:2,power:0,effects});
function carica(carte,keywords=[]){
  const sorgente=structuredClone(fixture);
  sorgente.cards.push(...carte);
  sorgente.keywords.push(...keywords);
  return preparaDati(sorgente).carte;
}
const testo=(carte,id)=>testoItaliano(carte[id],carte).join(' ');

test('descrive in italiano inneschi, bersagli e azioni degli effetti interpretati',()=>{
  const carte=carica([
    unita('rc',[],{name:'Recluta',token:true,domains:[],energy:0,might:1,health:1}),
    unita('tm',[{trigger:'AL_MOVIMENTO',target:'NESSUNO',soloInCampo:true,actions:[{type:'CREA_PEDINA',value:1,card:'rc',here:true}]}]),
    unita('me',[{trigger:'AL_MOVIMENTO',target:'CARTA_MANO',actions:[{type:'SCARTA_CARTE',value:1}]},
      {trigger:'AL_MOVIMENTO',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}]),
    unita('cu',[{trigger:'ATTIVAZIONE',target:'NESSUNO',exhaustSource:true,window:'REAZIONE',
      actions:[{type:'GUADAGNA_ENERGIA',value:2,spellsOnly:true}]}]),
    unita('ap',[{trigger:'AURA_PASSIVA',target:'NESSUNO',soloInCampo:true,actions:[{type:'RIDUCI_COSTO_INCANTESIMI',value:1,minimum:1}]}]),
    incantesimo('fs',[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_NEMICA',upTo:2},actions:[{type:'INFLIGGI_DANNI',value:3}]}]),
    incantesimo('ti',[{trigger:'ALLA_GIOCATA',target:{type:'QUALSIASI_UNITA',all:true,atBattlefield:true},actions:[{type:'INFLIGGI_DANNI',value:3}]}]),
    incantesimo('st',[{trigger:'ALLA_GIOCATA',target:'QUALSIASI_UNITA',
      actions:[{type:'INDEBOLISCI_STATISTICHE',value:4,soloForza:true,temporary:true,minimum:1}]}]),
    incantesimo('av',[{trigger:'ALLA_GIOCATA',target:{type:'BATTLEFIELD',battlefieldControl:'ALLEATO',base:true},
      actions:[{type:'CREA_PEDINA',value:4,card:'rc'}]}])
  ]);
  assert.equal(testo(carte,'tm'),'Quando si sposta su un campo: crea 1 pedina Recluta (1 forza) dove si trova questa unità.');
  assert.equal(testo(carte,'me'),'Quando si sposta: scarta 1 carta a scelta dalla mano, poi pesca 1 carta.');
  assert.equal(testo(carte,'cu'),'Esaurisci (anche come reazione): ottieni 2 energia spendibile solo per giocare incantesimi.');
  assert.equal(testo(carte,'ap'),'Finché è su un campo: gli incantesimi che giochi costano 1 energia in meno (minimo 1 energia).');
  assert.equal(testo(carte,'fs'),'Infliggi 3 danni a un massimo di 2 unità nemiche.');
  assert.equal(testo(carte,'ti'),'Infliggi 3 danni a tutte le unità sui campi.');
  assert.equal(testo(carte,'st'),'Dai -4 forza a un’unità fino a fine turno (minimo 1 forza).');
  assert.equal(testo(carte,'av'),'Crea 4 pedine Recluta (1 forza) nella tua base o in un campo che controlli.');
  // Ogni attivazione resta una frase a sé, anche con costo e azioni uguali.
  const doppia=carica([unita('dd',[0,1].map(()=>({trigger:'ATTIVAZIONE',target:'NESSUNO',exhaustSource:true,
    actions:[{type:'PESCA_CARTE',value:1}]})))]);
  assert.deepEqual(testoItaliano(doppia.dd,doppia),['Esaurisci: pesca 1 carta.','Esaurisci: pesca 1 carta.']);
});

test('le etichette delle parole chiave hanno nome italiano, valore e spiegazione',()=>{
  const keywords=[
    {id:'IMPETO',name:'Assault',nome:'Impeto',parametrico:true,effects:[{trigger:'ALL_ATTACCO',target:'SE_STESSO',
      actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true,temporary:true}]}]},
    {id:'AZIONE',name:'Action',nome:'Azione',descrittivo:true,descrizione:'Si gioca nella fase di schieramento.'},
    {id:'GUARDIA',name:'Tank',nome:'Prima linea',maps_to:'PRIMA_LINEA'}
  ];
  const carte=carica([unita('im',[],{keywords:[{type:'IMPETO',value:2},'AZIONE','GUARDIA']})],keywords);
  const c=carte.im;
  assert.deepEqual(c.etichetteKeyword,['Impeto 2','Azione','Prima linea']);
  // Gli effetti della parola chiave non si ripetono nel testo della carta.
  assert.deepEqual(testoItaliano(c,carte),[]);
  const [impeto,azione,guardia]=c.noteKeyword;
  assert.equal(spiegazioneParola(impeto,c,carte),'Quando attacca: dai +2 forza a questa unità fino a fine turno.');
  assert.equal(spiegazioneParola(azione,c,carte),'Si gioca nella fase di schieramento.');
  assert.deepEqual(guardia,{nome:'Prima linea',comportamento:'PRIMA_LINEA'});
  for(const descrizione of ['','x'.repeat(301),3])
    assert.throws(()=>carica([],[{id:'VUOTA',name:'Vuota',descrittivo:true,descrizione}]),/Descrizione della parola chiave VUOTA/);
});

test('le pedine mostrano il nome della faccia anteriore senza numero di collezione',()=>{
  const {catalogo}=convertiRecordCarte([{file:'t',dati:{cards:[
    {id:'r1',set:'OGN',name:'Recruit (271) // Buff',type:'Unit',supertype:'Token',domains:[],energy:null,power:0,might:1,rules_text:''},
    {id:'n1',set:'OGN',name:'Rune (1) // Retro',type:'Unit',domains:['Order'],energy:1,power:0,might:1,rules_text:''}]}}]);
  const per=Object.fromEntries(catalogo.cards.map(c=>[c.id,c.name]));
  assert.equal(per.r1,'Recruit');
  assert.equal(per.n1,'Rune (1) // Retro','il nome delle carte ordinarie resta invariato');
});

test('descrive in italiano filtri di luogo, ingresso pronto e conquista del giocatore',()=>{
  const carte=carica([
    unita('cm',[{trigger:'AURA_PASSIVA',target:{type:'UNITA_ALLEATA',all:true,another:true,here:true},actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true}]}]),
    unita('fm',[{trigger:'ALLA_GIOCATA',target:{type:'QUALSIASI_UNITA',another:true},actions:[{type:'RIPRISTINA_CARTA',value:1}]}]),
    unita('dr',[{trigger:'ALL_ATTACCO',target:'SE_STESSO',condizione:{chi:'NEMICO',zona:'QUI',minimo:1,pronta:true},
      actions:[{type:'POTENZIA_STATISTICHE',value:2,soloForza:true,temporary:true}]}]),
    unita('mw',[{trigger:'AURA_PASSIVA',target:{type:'UNITA_ALLEATA',all:true,another:true},actions:[{type:'ENTRANO_PRONTE',value:1}]}]),
    incantesimo('cf',[{trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'ENTRANO_PRONTE',value:1}]},
      {trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}]),
    {id:'lg',set:'test',name:'Leggenda G',type:'Legend',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_CONQUISTA_GIOCATORE',target:'NESSUNO',condizione:{chi:'ALLEATO',zona:'QUI',minimo:4},actions:[{type:'PESCA_CARTE',value:2}]}]}
  ]);
  assert.equal(testo(carte,'cm'),'Le altre unità alleate qui hanno +1 forza.');
  assert.equal(testo(carte,'fm'),'Quando entra in gioco: rendi pronta un’altra unità.');
  assert.equal(testo(carte,'dr'),'Quando attacca: se qui c’è un’unità nemica pronta, dai +2 forza a questa unità fino a fine turno.');
  assert.equal(testo(carte,'mw'),'Le altre unità alleate entrano pronte.');
  assert.equal(testo(carte,'cf'),'Le unità che schieri in questo turno entrano pronte, poi pesca 1 carta.');
  assert.equal(testo(carte,'lg'),'Quando conquisti un campo: se hai almeno 4 unità su quel campo, pesca 2 carte.');
});

test('descrive in italiano scontro, solitudine, rune esaurite e bonus condizionato',()=>{
  const carte=carica([
    unita('wi',[{trigger:'AURA_PASSIVA',target:{type:'SE_STESSO',inClash:true,alone:true},actions:[{type:'POTENZIA_STATISTICHE',value:2,soloForza:true}]}]),
    unita('me',[{trigger:'AURA_PASSIVA',target:'SE_STESSO',condizione:{chi:'ALLEATO',zona:'RUNE',minimo:8},actions:[{type:'POTENZIA_STATISTICHE',value:4,soloForza:true}]}]),
    incantesimo('mo',[{trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'CANALIZZA_RUNE',value:1,esaurite:true,altrimentiPesca:1}]}]),
    incantesimo('cb',[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_NEMICA',all:true,inClash:true},actions:[{type:'INFLIGGI_DANNI',value:2}]}]),
    incantesimo('eg',[{trigger:'ALLA_GIOCATA',target:'UNITA_ALLEATA',actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true,temporary:true},
      {type:'POTENZIA_STATISTICHE',value:1,soloForza:true,temporary:true,seSola:true}]}]),
    {id:'lw',set:'test',name:'Leggenda W',type:'Legend',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'AURA_PASSIVA',target:{type:'UNITA_ALLEATA',all:true,combatRole:'DIFENSORE',alone:true},actions:[{type:'POTENZIA_STATISTICHE',value:2,soloForza:true}]}]}
  ]);
  assert.equal(testo(carte,'wi'),'Questa unità, quando è nello scontro da sola, ha +2 forza.');
  assert.equal(testo(carte,'me'),'Se hai almeno 8 rune, questa unità ha +4 forza.');
  assert.equal(testo(carte,'mo'),'Canalizza 1 runa esaurita (senza energia in questo turno); se non puoi, pesca 1 carta.');
  assert.equal(testo(carte,'cb'),'Infliggi 2 danni a tutte le unità nemiche nello scontro.');
  assert.equal(testo(carte,'eg'),'Dai +1 forza a un’unità alleata fino a fine turno, poi altri +1 forza fino a fine turno se è l’unica unità del suo controllore lì.');
  assert.equal(testo(carte,'lw'),'Tutte le unità alleate che difendono da sole hanno +2 forza.');
});

test('descrive in italiano il costo aggiuntivo e gli effetti legati al pagamento',()=>{
  const carte=carica([
    {id:'md',set:'test',name:'Meditazione',type:'Spell',domains:['Fury'],energy:0,power:0,additionalCost:{type:'ESAURISCI_UNITA',optional:true},
      effects:[{trigger:'ALLA_GIOCATA',target:'NESSUNO',ifAdditionalCostPaid:true,actions:[{type:'PESCA_CARTE',value:2}]},
        {trigger:'ALLA_GIOCATA',target:'NESSUNO',ifAdditionalCostPaid:false,actions:[{type:'PESCA_CARTE',value:1}]}]},
    unita('cp',[],{additionalCost:{type:'DISTRUGGI_UNITA',optional:false}}),
    unita('bb',[],{energy:3,additionalCost:{type:'SCARTA_CARTE',optional:true,reduction:2}})
  ]);
  assert.deepEqual(testoItaliano(carte.md,carte),['Costo aggiuntivo facoltativo: esaurisci un’unità alleata pronta.',
    'Se hai pagato il costo aggiuntivo, pesca 2 carte.','Se non hai pagato il costo aggiuntivo, pesca 1 carta.']);
  assert.equal(testo(carte,'cp'),'Costo aggiuntivo: distruggi un’unità alleata.');
  assert.equal(testo(carte,'bb'),'Costo aggiuntivo facoltativo: scarta 1 carta dalla mano; se lo paghi, la carta costa 2 energia in meno.');
});

test('descrive in italiano il duello e il richiamo invece della morte',()=>{
  const carte=carica([
    incantesimo('gd',[{trigger:'ALLA_GIOCATA',target:'UNITA_ALLEATA',actions:[{type:'POTENZIA_STATISTICHE',value:3,soloForza:true,temporary:true}]},
      {trigger:'ALLA_GIOCATA',target:'UNITA_NEMICA',actions:[{type:'DUELLO',value:1}]}]),
    incantesimo('hl',[{trigger:'ALLA_GIOCATA',target:'UNITA_ALLEATA',actions:[{type:'RICHIAMO_INVECE_DELLA_MORTE',value:1}]}])
  ]);
  assert.equal(testo(carte,'gd'),'Dai +3 forza a un’unità alleata fino a fine turno, poi scegli un’unità nemica: lei e l’unità scelta prima si infliggono a vicenda danni pari alla propria forza.');
  assert.equal(testo(carte,'hl'),'Scegli un’unità alleata: la prossima volta che muore in questo turno, torna invece nella base esaurita (non è uno spostamento).');
});

test('descrive in italiano il ripristino delle rune',()=>{
  const carte=carica([{id:'la',set:'test',name:'Leggenda A',type:'Legend',domains:['Fury'],energy:0,power:0,
    effects:[{trigger:'FINE_TURNO',target:'NESSUNO',actions:[{type:'RIPRISTINA_RUNE',value:2}]}]}]);
  assert.equal(testo(carte,'la'),'A fine turno: rendi pronte 2 rune esaurite.');
});

test('descrive in italiano recupero, scarto, gioco dagli scarti, riciclo e parole condizionate',()=>{
  const carte=carica([
    incantesimo('mr',[{trigger:'ALLA_GIOCATA',target:{type:'CARTA_SCARTI',cardType:'INCANTESIMO'},actions:[{type:'RECUPERA_IN_MANO',value:1}]}]),
    unita('fc',[{trigger:'ALLO_SCARTO',target:'NESSUNO',optional:true,cost:{energy:0,power:{Fury:1}},actions:[{type:'GIOCA_DAGLI_SCARTI',value:1}]}]),
    unita('vi',[{trigger:'ATTIVAZIONE',target:'SE_STESSO',cost:{recycleFromTrash:1},actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true,temporary:true}]}]),
    unita('rh',[],{riduzionePerScarti:1}),
    unita('rs',[],{paroleCondizionali:[{condizione:{zona:'SCARTI_TURNO',chi:'ALLEATO',minimo:1},parole:['MOBILITA']}]})]);
  assert.equal(testo(carte,'mr'),'Riprendi in mano un incantesimo dai tuoi scarti.');
  assert.equal(testo(carte,'fc'),'Quando la scarti: puoi pagare 1 potere di Furia per giocarla dagli scarti nella tua base (entra esaurita).');
  assert.equal(testo(carte,'vi'),'Ricicla 1 carta dai tuoi scarti: dai +1 forza a questa unità fino a fine turno.');
  assert.equal(testo(carte,'rh'),'Costa 1 energia in meno per ogni carta nei tuoi scarti.');
  assert.equal(testo(carte,'rs'),'Se hai scartato almeno una carta in questo turno, ha Mobilità.');
});

test('descrive in italiano bonus danni, campo a scelta, pesca se uccide e ritiro alla base',()=>{
  const carte=carica([
    unita('fy',[{trigger:'AURA_PASSIVA',target:'NESSUNO',actions:[{type:'BONUS_DANNI',value:1}]}]),
    incantesimo('fs',[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_NEMICA',all:true,atBattlefield:true,oneBattlefield:true},actions:[{type:'INFLIGGI_DANNI',value:3}]}]),
    incantesimo('ds',[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_NEMICA',atBattlefield:true},actions:[{type:'INFLIGGI_DANNI',value:3}]},
      {trigger:'ALLA_GIOCATA',target:'NESSUNO',ifKilled:true,actions:[{type:'PESCA_CARTE',value:1}]}]),
    incantesimo('fl',[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_ALLEATA',upTo:2,atBattlefield:true},actions:[{type:'SPOSTA_UNITA',value:1,isola:-1}]}])]);
  assert.equal(testo(carte,'fy'),'I tuoi incantesimi e le tue abilità infliggono 1 danno bonus a ogni bersaglio (non in combattimento).');
  assert.equal(testo(carte,'fs'),'Infliggi 3 danni a tutte le unità nemiche di un campo a scelta.');
  assert.equal(testo(carte,'ds'),'Infliggi 3 danni a un’unità nemica su un campo. Se così l’unità muore, pesca 1 carta.');
  assert.equal(testo(carte,'fl'),'Riporta un massimo di 2 unità alleate sui campi alla base del proprietario.');
});

test('descrive in italiano Visione e la giocata su un campo libero',()=>{
  const carte=carica([unita('ss',[{trigger:'ALLA_GIOCATA',target:'NESSUNO',optional:true,actions:[{type:'VISIONE',value:1}]}],{openBattlefield:true})]);
  assert.equal(testo(carte,'ss'),'Puoi giocarla su un campo libero (senza unità né controllo) invece che nella base. Quando entra in gioco: guarda la prima carta del tuo mazzo: puoi riciclarla in fondo al mazzo.');
});

test('descrive in italiano Temporaneo, la distruzione per ogni giocatore e i nuovi inneschi',()=>{
  const carte=carica([
    incantesimo('fm',[{trigger:'ALLA_GIOCATA',target:{type:'QUALSIASI_UNITA',atBattlefield:true,orGear:true},actions:[{type:'TEMPORANEO',value:1}]}]),
    incantesimo('cw',[{trigger:'ALLA_GIOCATA',target:'UNITA_ALLEATA',eachPlayer:true,actions:[{type:'DISTRUGGI_UNITA',value:1}]}]),
    unita('we',[{trigger:'PRIMA_MORTE_ALLEATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}]),
    unita('vk',[{trigger:'GIOCATA_TURNO_AVVERSARIO',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}])]);
  assert.equal(testo(carte,'fm'),'Rendi temporanea un’unità su un campo o un artefatto (muore all’inizio della fase iniziale del suo controllore, prima del punteggio).');
  assert.equal(testo(carte,'cw'),'Ogni giocatore distrugge una propria unità a scelta (prima chi la gioca, poi l’avversario).');
  assert.equal(testo(carte,'we'),'La prima volta in ogni turno che muore un’unità alleata, mentre questa carta è in gioco: pesca 1 carta.');
  assert.equal(testo(carte,'vk'),'Quando giochi una carta nel turno avversario: pesca 1 carta.');
});

test('descrive in italiano le abilità dei campi di battaglia',()=>{
  const campo=(id,effects)=>({id,set:'test',name:'Campo '+id,type:'Battlefield',domains:[],energy:0,power:0,effects});
  const qui={type:'QUALSIASI_UNITA',all:true,here:true};
  const carte=carica([
    campo('tc',[{trigger:'AURA_PASSIVA',target:qui,actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true}]}]),
    campo('vg',[{trigger:'AURA_PASSIVA',target:qui,actions:[{type:'BONUS_DANNI',value:1}]}]),
    campo('tp',[{trigger:'CONQUISTA_QUI',target:'NESSUNO',atEndOfTurn:true,actions:[{type:'RIPRISTINA_RUNE',value:2}]}]),
    campo('gp',[{trigger:'TENUTA_QUI',target:'NESSUNO',condizione:{chi:'ALLEATO',zona:'QUI',minimo:7},actions:[{type:'VITTORIA',value:1}]}]),
    campo('fp',[{trigger:'DIFESA_QUI',target:{type:'QUALSIASI_UNITA',combatRole:'DIFENSORE'},actions:[{type:'POTENZIA_STATISTICHE',value:2,soloForza:true,thisCombat:true}]}])]);
  assert.deepEqual(['tc','vg','tp','gp','fp'].map(id=>testo(carte,id)),[
    'Tutte le unità qui hanno +1 forza.',
    'Incantesimi e abilità di qualsiasi giocatore infliggono 1 danno bonus a ogni unità qui (non in combattimento).',
    'Quando conquisti questo campo: rendi pronte 2 rune esaurite alla fine di questo turno.',
    'Quando tieni questo campo all’inizio del tuo turno: se qui hai almeno 7 unità, vinci la partita.',
    'Quando difendi su questo campo: dai +2 forza a un’unità che difende fino alla fine dello scontro.']);
});
