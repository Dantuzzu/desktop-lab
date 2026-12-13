import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { compilaSinonimi, interpreta } from '../tools/parser.mjs';
import { convertiRecordCarte, convertiRecordMazzi, leggiLista } from '../tools/conversione.mjs';
import { preparaDati, preparaMazzi } from '../src/data/carica.js';
import { creaMotore } from '../src/engine.js';

const fixture=JSON.parse(await readFile(new URL('./fixture.json',import.meta.url),'utf8'));
const daFile=(dati,file='sintetico.json')=>({dati,file});
function catalogoConTesto(testo) {
  const sorgente=structuredClone(fixture);
  const c=sorgente.cards[1];
  delete c.effects;
  c.rules_text=testo;
  return sorgente;
}

test('mappa i campi dei database e conserva i numeri, il testo e il riferimento all’immagine',()=>{
  const text='Quando viene giocata, pesca una carta.\r\nA fine turno: ottieni 2 energia.';
  const record={code:'unit-1',expansion:'Set di prova',nome:'Scheda tecnica',subtitle:'Variante',
    card_type:'unit',colors:['Furia'],cost:{energy:0,power:1},power_value:7,health:9,
    image:{url:'https://example.invalid/scheda.png'},keywords:['first strike'],text};
  const {catalogo,report}=convertiRecordCarte([daFile({items:[record]})]);
  assert.equal(report.giocabili,1);
  const c=catalogo.cards[0];
  assert.equal(c.rules_text,text);
  assert.equal(c.image_url,record.image.url);
  assert.equal(c.energy,0);
  assert.equal(c.power,1);
  assert.equal(c.might,7);
  assert.equal(c.health,9);
  assert.equal(c.title,record.subtitle);
  assert.equal(catalogo.set[c.set],record.expansion);
  assert.deepEqual(c.keywords,[{tipo:'ASSALTO'}]);
  assert.deepEqual(c.effects.map(e=>e.innesco),['ALLA_GIOCATA','FINE_TURNO']);
});

test('legge record annidati conservando il testo semplice e dando precedenza ai campi espliciti',()=>{
  const scheda={id:'annidata',name:'Scheda tecnica',set:{set_id:'PROVA',label:'Set di prova'},
    classification:{type:'Unit',domain:['Fury']},attributes:{energy:6,power:1,might:7,health:9},
    text:{plain:'On play: draw a card.',rich:'<b>Testo ricco</b>',flavour:'Testo descrittivo'},energy:0};
  const {catalogo,report}=convertiRecordCarte([daFile({items:[scheda]})]);
  assert.equal(report.giocabili,1,JSON.stringify(report.segnalazioni));
  const c=catalogo.cards[0];
  assert.equal(catalogo.set.PROVA,'Set di prova');
  assert.equal(c.rules_text,scheda.text.plain);
  assert.equal(c.energy,0);
  assert.equal(c.power,1);
  assert.equal(c.might,7);
  assert.equal(c.health,9);
  assert.deepEqual(c.domains,['Fury']);
});

test('decodifica le icone testuali solo per il parsing e compila pesca breve e entrata pronta',()=>{
  const sorgente=catalogoConTesto('When you play a spell, give me +2 :rb_might: this turn.\nI enter ready.');
  sorgente.cards[1].keywords=[];
  sorgente.cards[2].effects=undefined;
  sorgente.cards[2].rules_text='Play: Draw 2.\nPlay: Gain :rb_energy_3:.\n:rb_exhaust:: Draw 1.';
  const {catalogo,report}=convertiRecordCarte([daFile(sorgente)]);
  assert.equal(report.giocabili,4,JSON.stringify(report.segnalazioni));
  const d=preparaDati(catalogo), c=d.carte.c;
  assert.equal(c.testo,sorgente.cards[1].rules_text);
  assert.deepEqual(c.paroleChiave.map(k=>k.tipo),['RAPIDO']);
  assert.equal(c.effetti[0].innesco,'AL_LANCIO_INCANTESIMO');
  assert.deepEqual(c.effetti[0].azioni[0].valore,2);
  assert.equal(c.effetti[0].azioni[0].temporaneo,true);
  assert.deepEqual(d.carte.u.effetti.map(e=>[e.innesco,e.azioni[0].tipo,e.azioni[0].valore]),[
    ['ALLA_GIOCATA','PESCA_CARTE',2],['ALLA_GIOCATA','GUADAGNA_ENERGIA',3],['ATTIVAZIONE','PESCA_CARTE',1]
  ]);
});

test('Colorless mappa a dominio neutro e le condizioni fuori grammatica restano in revisione',()=>{
  const campo={id:'n',set:'T',name:'Campo tecnico',classification:{type:'Battlefield',domain:['Colorless']},
    attributes:{energy:null,power:null,might:null},text:{plain:''}};
  const a=convertiRecordCarte([daFile([campo])]);
  assert.deepEqual(a.catalogo.cards[0].domains,[]);
  campo.text.plain='While a unit is alone, it gets +3 :rb_might:.';
  const b=convertiRecordCarte([daFile([campo])]);
  assert.equal(b.report.giocabili,0);
  assert.equal(b.report.segnalazioni[0].frase,campo.text.plain);
});

test('separa marcatori riconosciuti, definizioni esterne, prefissi ignoti e annotazioni inline',()=>{
  const r=interpreta({tipo:'Spell',testo:
    'Reaction: Draw a card.\n[Misura] Gain 1 energy.\n[Da definire] Draw a card.\nDraw [valore] cards.'},['Misura']);
  assert.equal(r.reazione,true);
  assert.deepEqual(r.paroleChiave,[{tipo:'MISURA'}]);
  assert.deepEqual(r.marcatori.map(m=>[m.testo,m.forma,m.riconosciuto]),[
    ['Reaction','prefisso',true],['Misura','prefisso',true],['Da definire','prefisso',false],['valore','inline',false]
  ]);
  assert.deepEqual(r.nonMappati.map(m=>m.frase),['[Da definire] Draw a card.','Draw [valore] cards.']);
  assert.ok(interpreta({tipo:'Spell',testo:'Reaction 2: Draw a card.'}).nonMappati.length);
});

test('isola parentesi annidate o attaccate e accetta solo i promemoria espliciti del marcatore',()=>{
  const sorgente=catalogoConTesto('[Segnale] (Nota tecnica (breve).)Play: Draw 1.');
  sorgente.keywords.push({id:'segnale',name:'Segnale',maps_to:'RAPIDO',reminders:['Nota tecnica (breve).']});
  const valido=convertiRecordCarte([daFile(sorgente)]);
  assert.equal(valido.report.giocabili,4,JSON.stringify(valido.report.segnalazioni));
  assert.equal(valido.catalogo.cards.find(c=>c.id==='c').rules_text,sorgente.cards[1].rules_text);
  for(const testo of ['(Nota tecnica (breve).)[Segnale] Play: Draw 1.','[Segnale] Play: Draw 1 (Nota tecnica (breve).).']){
    const r=interpreta({tipo:'Unit',testo},['Segnale'],new Map([['SEGNALE',['Nota tecnica (breve).']]]));
    assert.deepEqual(r.nonMappati,[],testo);
    assert.equal(r.effetti[0].azioni[0].tipo,'PESCA_CARTE');
  }
  sorgente.cards[1].rules_text='[Segnale] Play: Draw 1 (only if you control two fields).';
  const escluso=convertiRecordCarte([daFile(sorgente)]);
  assert.equal(escluso.report.giocabili,3);
  assert.equal(escluso.report.segnalazioni[0].frase,sorgente.cards[1].rules_text);
  assert.equal(escluso.report.segnalazioni[0].motivo,'Testo tra parentesi non autorizzato');
});

test('il costo stampato filtra l’innesco e il danno collettivo risolve senza scelta di bersaglio',()=>{
  const sorgente=catalogoConTesto('When you play a spell with a printed cost of 2 energy or more, draw 1.');
  sorgente.cards.push({id:'a',set:'test',name:'Area tecnica',type:'Spell',domains:['Fury'],
    energy:2,rules_text:'Deal 2 damage to all enemy units.'});
  const {catalogo,report}=convertiRecordCarte([daFile(sorgente)]);
  assert.equal(report.giocabili,5,JSON.stringify(report.segnalazioni));
  const dati=preparaDati({...catalogo,decks:fixture.decks}), m=creaMotore(dati.carte,dati.formato);
  assert.equal(dati.carte.c.effetti[0].costoMinIncantesimo,2);
  assert.equal(dati.carte.a.effetti[0].bersaglio.tutti,true);
  for(const costo of [1,2]){
    dati.carte.a.costoEnergia=costo;
    let s=m.nuovaPartita([dati.mazzi[0],dati.mazzi[0]]);
    s.fase='principale';
    const u=(id,p,uid)=>({id,p,uid,pronto:true,danni:0,barriera:false,mod:[]});
    s.giocatori[0].base=[u('c',0,'fonte')];s.giocatori[0].energia=3;
    s.giocatori[0].mano=['a'];
    s.giocatori[1].base=[u('u',1,'a'),u('u',1,'b')];
    for(const tipo of ['gioca','passa','passa']){
      const a=m.mosseLegali(s).find(x=>x.tipo===tipo);
      const r=m.applicaAzione(s,a);
      assert.equal(r.errore,undefined);s=r.stato;
    }
    assert.equal(s.scelta,null);
    assert.equal(s.giocatori[1].base.length,0);
    assert.equal(s.giocatori[0].base[0].danni,0);
    assert.equal(s.giocatori[0].mano.length,costo===2?1:0);
  }
});

test('la scelta multipla permette di cambiare bersagli, applica il limite e attende la conferma',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.push({id:'m',set:'test',name:'Scelta tecnica',type:'Spell',domains:['Fury'],
    energy:1,rules_text:'Deal 2 to each of up to two enemy units.'});
  const {catalogo,report}=convertiRecordCarte([daFile(sorgente)]);
  assert.equal(report.giocabili,5,JSON.stringify(report.segnalazioni));
  const d=preparaDati({...catalogo,decks:fixture.decks}), m=creaMotore(d.carte,d.formato);
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  s.fase='principale';s.giocatori[0].mano=['m'];s.giocatori[0].energia=3;
  s.giocatori[1].base=['a','b','c'].map(uid=>({uid,id:'u',p:1,pronto:true,danni:0,barriera:false,mod:[]}));
  const fai=(tipo,bersaglio)=>{
    const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&(bersaglio===undefined||x.bersaglio===bersaglio));
    const r=m.applicaAzione(s,a);
    assert.equal(r.errore,undefined);s=r.stato;
  };
  for(const tipo of ['gioca','passa','passa'])fai(tipo);
  fai('scegli','a');fai('scegli','b');
  assert.ok(m.applicaAzione(s,{tipo:'scegli',bersaglio:'c'}).errore);
  fai('scegli','a');fai('scegli','c');
  assert.deepEqual(s.giocatori[1].base.map(u=>u.uid),['a','b','c']);
  fai('conferma');
  assert.deepEqual(s.giocatori[1].base.map(u=>u.uid),['a']);
  assert.equal(s.scelta,null);
});

test('solitudine e bersagli nello scontro si verificano solo sul campo attivo',()=>{
  const testo='On attack: If I am the only allied unit in this clash, deal 3 damage to all enemy units in this clash.';
  const {catalogo,report}=convertiRecordCarte([daFile(catalogoConTesto(testo))]);
  assert.equal(report.giocabili,4,JSON.stringify(report.segnalazioni));
  const d=preparaDati({...catalogo,decks:fixture.decks}), m=creaMotore(d.carte,d.formato);
  const u=(uid,id,p)=>({uid,id,p,pronto:true,danni:0,barriera:false,mod:[]});
  for(const compagnia of [false,true]){
    let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
    s.fase='combattimento';
    s.giocatori[0].base=[u('fonte','c',0)];
    s.isole[0].unita=[u('altrove','u',1)];
    s.isole[1].unita=[u('nemico','u',1),...(compagnia?[u('alleato','u',0)]:[])];
    for(const tipo of ['salpa','passa','passa']){
      const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&(tipo!=='salpa'||x.pos===1));
      const r=m.applicaAzione(s,a);
      assert.equal(r.errore,undefined);s=r.stato;
    }
    assert.equal(s.campoScontro,null);
    assert.equal(s.isole[0].unita[0].danni,0);
    assert.equal(s.log.some(e=>e.m.includes('Campione C · Infliggi danni')), !compagnia);
  }
});

test('compila il controllo del campo e applica il movimento solo quando la condizione è vera',()=>{
  const t='On play: if you control a battlefield, move an allied unit at a battlefield you control to its owner\'s base.';
  const {catalogo,report}=convertiRecordCarte([daFile(catalogoConTesto(t))]);
  assert.equal(report.giocabili,4,JSON.stringify(report.segnalazioni));
  const d=preparaDati({...catalogo,decks:fixture.decks}), m=creaMotore(d.carte,d.formato);
  const compilato=d.carte.c.effetti[0];
  assert.deepEqual(compilato.condizione,{chi:'ALLEATO',minimo:1});
  assert.equal(compilato.bersaglio.controlloCampo,'ALLEATO');
  for(const p of [0,1]){
    let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
    s.isole[0].unita=[{uid:'bersaglio',id:'u',p,pronto:true,danni:0,barriera:false,mod:[]}];
    for(const tipo of ['avanza','avanza','gioca','passa','passa']) {
      const a=m.mosseLegali(s).find(a=>a.tipo===tipo&&(tipo!=='gioca'||a.indice===-1));
      const r=m.applicaAzione(s,a);
      assert.equal(r.errore,undefined);s=r.stato;
    }
    assert.equal(s.isole[0].unita.length,p);
    assert.equal(s.giocatori[0].base.some(u=>u.uid==='bersaglio'),p===0);
  }
});

test('riconosce gli inneschi in prima persona e distingue modifiche temporanee e permanenti',()=>{
  const frasi=[
    ['Play: Draw a card.','ALLA_GIOCATA'],['When you play me, draw a card.','ALLA_GIOCATA'],
    ['When I attack, I get +2 Might this turn.','ALL_ATTACCO'],
    ['When I conquer, I get +2 Might.','ALLA_CONQUISTA_BATTLEFIELD'],
    ['When I die, draw a card.','ALLA_MORTE_UNITA'],['At the start of turn, draw a card.','INIZIO_TURNO'],
    ['At the end of your turn, draw a card.','FINE_TURNO']
  ];
  for(const [testo,innesco] of frasi){
    const r=interpreta({tipo:'Unit',testo});
    assert.deepEqual(r.nonMappati,[],testo);
    assert.equal(r.effetti[0].innesco,innesco);
    if(testo.includes('Might')){
      assert.equal(r.effetti[0].azioni[0].temporaneo,testo.includes('this turn'));
      assert.equal(r.effetti[0].azioni[0].soloForza,true);
    }
  }
});

test('esaurisce la fonte e paga Energia e Potere all’attivazione, poi risolve dopo i passaggi',()=>{
  const testo='Exhaust and pay 1 energy and 1 Fury power: Draw two cards.';
  const {catalogo,report}=convertiRecordCarte([daFile(catalogoConTesto(testo))]);
  assert.equal(report.giocabili,4,JSON.stringify(report.segnalazioni));
  const d=preparaDati({...catalogo,decks:fixture.decks}), m=creaMotore(d.carte,d.formato);
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  s.giocatori[0].base=[{uid:'fonte',id:'c',p:0,pronto:true,danni:0,barriera:false,mod:[]}];
  const fai=tipo=>{
    const a=m.mosseLegali(s).find(x=>x.tipo===tipo);
    const r=m.applicaAzione(s,a);
    assert.equal(r.errore,undefined);s=r.stato;
  };
  fai('avanza');fai('avanza');
  const mano=s.giocatori[0].mano.length;
  fai('attiva');
  // 1 energia esaurendo una runa, 1 potere Furia riciclando la stessa runa: resta una runa pronta.
  assert.deepEqual(s.giocatori[0].canalizzate,[{id:'r',pronta:true}]);
  assert.equal(s.giocatori[0].energia,0);
  assert.equal(s.giocatori[0].potere.Fury,0);
  assert.equal(s.giocatori[0].base[0].pronto,false);
  assert.equal(s.giocatori[0].mano.length,mano);
  assert.equal(s.priorita,1);
  fai('passa');fai('passa');
  assert.equal(s.giocatori[0].mano.length,mano+2);
  assert.equal(m.mosseLegali(s).some(a=>a.tipo==='attiva'),false);
});

test('una reazione attivabile entra in catena anche durante il turno avversario',()=>{
  const t='[Reaction] Exhaust: Draw a card.\nPay 1 energy: Draw a card.';
  const {catalogo}=convertiRecordCarte([daFile(catalogoConTesto(t))]);
  const d=preparaDati({...catalogo,decks:fixture.decks}), m=creaMotore(d.carte,d.formato);
  assert.equal(d.carte.c.reazione,false);
  assert.equal(d.carte.c.effetti[0].finestra,'REAZIONE');
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  s.giocatori[1].base=[{uid:'fonte',id:'c',p:1,pronto:true,danni:0,barriera:false,mod:[]}];
  s.giocatori[1].energia=1;
  const fai=(tipo,filtro=()=>true)=>{
    const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&filtro(x));
    const r=m.applicaAzione(s,a);
    assert.equal(r.errore,undefined);s=r.stato;
  };
  fai('avanza');fai('avanza');fai('gioca',a=>a.id==='u');
  const attivazioni=m.mosseLegali(s).filter(a=>a.tipo==='attiva');
  assert.deepEqual(attivazioni.map(a=>a.indice),[0]);
  const mano=s.giocatori[1].mano.length;
  fai('attiva');fai('passa');fai('passa');
  assert.equal(s.giocatori[1].mano.length,mano+1);
  assert.equal(s.catena.at(-1).id,'u');
});

test('la condizione sulla mano apre una scelta e la rinuncia non consuma il costo',()=>{
  const sorgente=catalogoConTesto('Play: If you have at most 6 cards in hand, you may draw a card.');
  sorgente.cards[1].keywords=['RAPIDO'];
  const {catalogo,report}=convertiRecordCarte([daFile(sorgente)]);
  assert.equal(report.giocabili,4,JSON.stringify(report.segnalazioni));
  const effetto=catalogo.cards.find(c=>c.id==='c').effects[0];
  assert.equal(effetto.facoltativo,true);
  assert.deepEqual(effetto.condizione,{zona:'MANO',chi:'ALLEATO',massimo:6});
  effetto.costo={costoEnergia:1};
  const d=preparaDati({...catalogo,decks:fixture.decks}), m=creaMotore(d.carte,d.formato);
  for(const confermare of [false,true]){
    let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
    for(const tipo of ['avanza','avanza','gioca','passa','passa']){
      // 1 energia in riserva: con le due rune paga il campione e lascia una runa pronta per il costo dell'effetto.
      if(tipo==='gioca')s.giocatori[0].energia=1;
      const a=m.mosseLegali(s).find(a=>a.tipo===tipo&&(tipo!=='gioca'||a.indice===-1));
      s=m.applicaAzione(s,a).stato;
    }
    assert.deepEqual(m.mosseLegali(s),[{tipo:'conferma'},{tipo:'rinuncia'}]);
    const g=s.giocatori[0];
    const r=m.applicaAzione(s,{tipo:confermare?'conferma':'rinuncia'});
    assert.equal(r.errore,undefined);
    assert.equal(r.stato.giocatori[0].mano.length,g.mano.length+Number(confermare));
    const disponibile=x=>x.energia+x.canalizzate.filter(r=>r.pronta).length;
    assert.equal(disponibile(r.stato.giocatori[0]),disponibile(g)-Number(confermare));
  }
});

test('i campi neutri configurano un tavolo e le abilità di campo fuori schema restano in revisione',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.push(...[1,2,3].map(n=>({id:'campo'+n,set:'test',name:'Campo di prova '+n,type:'Battlefield',battlefield_points:n})));
  sorgente.formato.campi=['campo1','campo2','campo3'];
  const {catalogo,report}=convertiRecordCarte([daFile(sorgente)]);
  assert.equal(report.giocabili,7,JSON.stringify(report.segnalazioni));
  const d=preparaDati({...catalogo,decks:fixture.decks}), m=creaMotore(d.carte,d.formato);
  const s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  assert.deepEqual(s.isole.map(i=>[i.id,i.nome,i.punti]),[
    ['campo1','Campo di prova 1',1],['campo2','Campo di prova 2',2],['campo3','Campo di prova 3',3]
  ]);
  sorgente.cards.at(-1).rules_text='At the end of turn, draw a card.';
  const parziale=convertiRecordCarte([daFile(sorgente)]);
  assert.equal(parziale.catalogo.formato.campi,undefined);
  assert.ok(parziale.report.segnalazioni.some(r=>r.id==='campo3'&&r.motivo.includes('Innesco non ammesso su un campo')));
});

test('riconosce costi bersaglio, negazioni alle statistiche, finestre e quantità in due lingue',()=>{
  const r=interpreta({tipo:'Spell',keywords:['Reaction',{name:'Damage Reduction',value:2}],
    testo:'Deal 2 damage to a ready enemy unit with cost up to 3, then give this unit +1/-2 until end of turn.'});
  assert.equal(r.reazione,true);
  assert.deepEqual(r.paroleChiave,[{tipo:'DEVIAZIONE',valore:2}]);
  assert.deepEqual(r.nonMappati,[]);
  assert.deepEqual(r.effetti[0].bersaglio,{tipo:'UNITA_NEMICA',pronto:true,costoMax:3});
  assert.deepEqual(r.effetti[1].azioni,[
    {tipo:'POTENZIA_STATISTICHE',valore:1,soloForza:true,temporaneo:true},
    {tipo:'INDEBOLISCI_STATISTICHE',valore:2,soloSalute:true,temporaneo:true}
  ]);
  assert.equal(interpreta({tipo:'Unit',testo:'Alla morte: pesca due carte.'}).effetti[0].azioni[0].valore,2);
});

test('ogni azione pubblicizzata ha almeno una forma testuale coperta',()=>{
  const frasi=[
    ['Pesca una carta','PESCA_CARTE'],['Ottieni 1 energia','GUADAGNA_ENERGIA'],
    ['Gain 1 power of Fury','GUADAGNA_POTERE'],['Deal 2 damage to an enemy unit','INFLIGGI_DANNI'],
    ['Cura un’unità alleata di 2','CURA'],['Give an allied unit +2 attack','POTENZIA_STATISTICHE'],
    ['Dai a un’unità nemica -1 salute','INDEBOLISCI_STATISTICHE'],['Distruggi un’unità nemica','DISTRUGGI_UNITA'],
    ['Rimanda un’unità in mano','RIMBALZA_IN_MANO'],['Sposta un’unità alleata al campo successivo','SPOSTA_UNITA'],
    ['Ready an allied unit','RIPRISTINA_CARTA'],['Esaurisci un’unità nemica','ESAURISCI_CARTA'],
    ['Ottieni 1 punto','GUADAGNA_PUNTI'],['Crea 1 pedina [token] in un campo','CREA_PEDINA'],
    ['Canalizza 1 runa','CANALIZZA_RUNE'],['Evoca 1 [u] dalla mano','EVOCA_UNITA'],['Esilia un’unità','ESILIA_UNITA']
  ];
  for(const [testo,tipo] of frasi){
    const r=interpreta({tipo:'Spell',testo});
    assert.deepEqual(r.nonMappati,[],testo);
    assert.equal(r.effetti[0].azioni[0].tipo,tipo,testo);
  }
});

test('converte testo composto in azioni ed esegue il risultato attraverso una partita',()=>{
  const originale=catalogoConTesto(
    'Quando entra in gioco: ottieni 2 energia e canalizza una runa. '+
    'On play: deploy 1 [u] from your hand. '+
    'A fine turno: pesca una carta.'
  );
  const {catalogo,report}=convertiRecordCarte([daFile(originale)]);
  assert.equal(report.giocabili,4,JSON.stringify(report.segnalazioni));
  const d=preparaDati({...catalogo,decks:fixture.decks}), m=creaMotore(d.carte,d.formato);
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  const fai=(tipo,filtra=()=>true)=>{
    const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&filtra(x));
    assert.ok(a,tipo);
    const r=m.applicaAzione(s,a);
    assert.equal(r.errore,undefined);s=r.stato;
  };
  fai('avanza');fai('avanza');
  const mano=s.giocatori[0].mano.length;
  fai('gioca',a=>a.indice===-1);fai('passa');fai('passa');
  // Il campione esaurisce le due rune e ne ricicla una; poi +2 energia, una runa canalizzata pronta e +1 energia da Impulso.
  assert.equal(s.giocatori[0].energia,3);
  assert.equal(s.giocatori[0].potere.Fury,0);
  assert.deepEqual(s.giocatori[0].canalizzate,[{id:'r',pronta:false},{id:'r',pronta:true}]);
  assert.equal(s.giocatori[0].mano.length,mano-1);
  assert.deepEqual(s.giocatori[0].base.map(u=>u.id),['c','u']);
  fai('avanza');fai('avanza');fai('avanza');
  assert.equal(s.giocatori[0].mano.length,mano);
});

test('crea pedine dal catalogo ed esilia una carta senza farne scattare la morte',()=>{
  const sorgente=catalogoConTesto('Alla giocata: esilia un’unità nemica e crea 1 pedina [token].');
  sorgente.cards.push({...sorgente.cards[2],id:'token',name:'Pedina tecnica',token:true,effects:[]});
  const {catalogo,report}=convertiRecordCarte([daFile(sorgente)]);
  assert.equal(report.giocabili,5,JSON.stringify(report.segnalazioni));
  const d=preparaDati({...catalogo,decks:fixture.decks}), m=creaMotore(d.carte,d.formato);
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  s.giocatori[1].base=[{uid:'bersaglio',id:'u',p:1,pronto:true,danni:0,barriera:false,mod:[]}];
  const lunghezza=s.giocatori[1].mazzo.length;
  for(const tipo of ['avanza','avanza','gioca','passa','passa']){
    const a=m.mosseLegali(s).find(a=>a.tipo===tipo&&(tipo!=='gioca'||a.indice===-1));
    const r=m.applicaAzione(s,a);
    assert.equal(r.errore,undefined);s=r.stato;
  }
  assert.deepEqual(s.giocatori[1].esilio,['u']);
  assert.equal(s.giocatori[1].mazzo.length,lunghezza);
  assert.deepEqual(s.giocatori[0].base.map(u=>u.id),['c','token']);
});

test('mantiene in revisione una clausola condizionale e le carte che ne dipendono',()=>{
  const frase='Alla giocata: se controlli esattamente due campi, pesca 4 carte.';
  const originale=catalogoConTesto('Alla giocata: ottieni 1 energia.\n'+frase);
  delete originale.cards[2].effects;
  originale.cards[2].rules_text='Alla giocata: evoca 1 [assente] dalla mano.';
  const {catalogo,revisione,report}=convertiRecordCarte([daFile(originale)]);
  assert.deepEqual(catalogo.cards.map(c=>c.id),['l','r']);
  assert.equal(revisione.cards.find(c=>c.id==='c').rules_text,originale.cards[1].rules_text);
  assert.ok(report.segnalazioni.some(s=>s.id==='c'&&s.frase===frase));
  assert.ok(report.segnalazioni.some(s=>s.id==='u'&&s.frase==='assente'));
});

test('preserva gli effetti strutturati delle carte e segnala gli ID duplicati',()=>{
  const {catalogo}=convertiRecordCarte([daFile(fixture)]);
  assert.deepEqual(catalogo.cards.find(c=>c.id==='c').effects,fixture.cards[1].effects);
  const doppio={...fixture,cards:[...fixture.cards,fixture.cards[0]]};
  const {report}=convertiRecordCarte([daFile(doppio)]);
  assert.equal(report.daRivedere,2);
  assert.ok(report.segnalazioni.every(r=>r.motivo==='Identificativo duplicato'));
});

const lista = 'Nome: Mazzo di prova\nLeggenda: Leggenda L\nCampione scelto: c\n[Main Deck]\n40x Unità U\n[Rune Deck]\n12 r';
test('converte mazzi JSON e testo, respinge riferimenti mancanti e quantità errate',()=>{
  const {catalogo}=convertiRecordCarte([daFile(fixture)]);
  const d=preparaDati(catalogo);
  const res=convertiRecordMazzi([
    {file:'sintetico.txt',testo:lista},daFile({decks:fixture.decks}),
    {file:'mancante.txt',testo:lista.replace('Unità U','assente')},
    // 38 carte più il campione scelto restano sotto il minimo di 40.
    {file:'quantita.deck',testo:lista.replace('40x','38x')}
  ],catalogo);
  assert.equal(res.mazzi.length,2,JSON.stringify(res.report));
  assert.equal(preparaMazzi(res.mazzi,d.carte,d.formato).length,2);
  assert.match(res.report.segnalazioni[0].motivo,/assente/);
  assert.match(res.report.segnalazioni[1].motivo,/40 a 60/);
  assert.throws(()=>leggiLista('40x u'),/intestazione/);
});

test('i comandi CLI leggono cartelle locali e riscrivono i file pronti per il tavolo',async t=>{
  const base=resolve(tmpdir());
  const root=await mkdtemp(join(base,'tcg-test-'));
  t.after(async()=>{if(dirname(root)===base)await rm(root,{recursive:true,force:true});});
  await Promise.all(['cards','decks'].map(d=>mkdir(join(root,'user-import',d),{recursive:true})));
  await Promise.all([
    writeFile(join(root,'user-import','cards','sintetico.json'),'\uFEFF'+JSON.stringify(fixture)),
    writeFile(join(root,'user-import','keywords.json'),JSON.stringify({
      keywords:[{id:'impulso',name:'Impulso locale',maps_to:'DEVIAZIONE',value:2}]
    })),
    writeFile(join(root,'user-import','decks','sintetico.txt'),lista)
  ]);
  const cli=fileURLToPath(new URL('../tools/cli.mjs',import.meta.url));
  for(const comando of ['cards','cards','decks']){
    const r=spawnSync(process.execPath,[cli,comando,'--root',root],{encoding:'utf8'});
    assert.equal(r.status,0,r.stderr);
  }
  const carica=async file=>JSON.parse(await readFile(join(root,'user-output',file),'utf8'));
  const d=preparaDati(await carica('cards.json'));
  assert.ok(d.carte.c.paroleChiave.some(k=>k.tipo==='DEVIAZIONE'&&k.valore===2));
  assert.equal(preparaMazzi(await carica('decks.json'),d.carte,d.formato).length,1);
  assert.deepEqual((await carica('unmapped-report.json')).segnalazioni,[]);
  assert.deepEqual((await carica('cards-review.json')).cards,[]);
});

test('accetta marcatori descrittivi solo se dichiarati e senza comportamento o valore',()=>{
  const base=structuredClone(fixture);
  base.keywords=[{id:'SEGNALE',name:'Segnale',descrittivo:true,reminders:['Solo un promemoria.']}];
  base.cards[1].keywords=['SEGNALE'];
  const d=preparaDati(base);
  assert.deepEqual(d.carte[base.cards[1].id].etichetteKeyword,['Segnale']);
  const conValore=structuredClone(base);
  conValore.cards[1].keywords=[{type:'SEGNALE',value:2}];
  assert.throws(()=>preparaDati(conValore),/descrittiva/);
  const ibrida=structuredClone(base);
  ibrida.keywords[0].maps_to='RAPIDO';
  assert.throws(()=>preparaDati(ibrida),/descrittiva/);
  const vuota=structuredClone(base);
  delete vuota.keywords[0].descrittivo;
  assert.throws(()=>preparaDati(vuota),/non ha un comportamento/);
});

test('collega i promemoria ai marcatori in forma di prefisso e al frammento precedente',()=>{
  const promemoria=new Map([['VEGLIA',['Vale quando la fonte lascia il gioco.']],['PASSO',['Si muove leggero.']]]);
  const r=interpreta({testo:'Veglia — pesca 1 carta. (Vale quando la fonte lascia il gioco.)',tipo:'Unit'},['VEGLIA'],promemoria);
  assert.ok(!r.nonMappati.some(e=>e.motivo==='Testo tra parentesi non autorizzato'),JSON.stringify(r.nonMappati));
  const estraneo=interpreta({testo:'Alla giocata: pesca 1 carta. (Vale quando la fonte lascia il gioco.)',tipo:'Unit'},['VEGLIA'],promemoria);
  assert.ok(estraneo.nonMappati.some(e=>e.motivo==='Testo tra parentesi non autorizzato'));
  const pronta=interpreta({testo:'[PASSO] (Si muove leggero.)I enter ready.',tipo:'Unit'},['PASSO'],promemoria);
  assert.deepEqual(pronta.nonMappati,[]);
  assert.deepEqual(pronta.paroleChiave.map(k=>k.tipo).sort(),['PASSO','RAPIDO']);
});

test('usa il sottotipo per riconoscere campioni e pedine senza cambiare le leggende',()=>{
  const record=(id,type,supertype,extra={})=>({id,set:'prova',name:'Scheda '+id,
    classification:{type,supertype,domain:['Fury']},attributes:{energy:1,might:2},...extra});
  const {catalogo}=convertiRecordCarte([daFile({cards:[
    record('campione-1','Unit','Champion'),record('pedina-1','Unit','Token'),
    record('leggenda-1','Legend','Champion',{attributes:{}}),record('unita-1','Unit',null)
  ]})]);
  const per=Object.fromEntries(catalogo.cards.map(c=>[c.id,c]));
  assert.equal(per['campione-1'].type,'Champion');
  assert.equal(per['pedina-1'].token,true);
  assert.equal(per['leggenda-1'].type,'Legend');
  assert.equal(per['unita-1'].type,'Unit');
  assert.equal(per['unita-1'].token,false);
});

test('applica sinonimi letterali con numeri e rifiuta definizioni incoerenti',()=>{
  const sinonimi=[{testo:'colpisci {n} su',diventa:'infliggi {n} danni a'},{testo:'annienta',diventa:'distruggi'}];
  const r=interpreta({testo:'Colpisci 3 su un’unità nemica. Alla giocata: annienta un’unità nemica.',tipo:'Unit'},[],new Map(),{sinonimi});
  assert.equal(r.nonMappati.length,1,'la prima frase non ha innesco per una unità');
  const s=interpreta({testo:'Colpisci 3 su un’unità nemica.',tipo:'Spell'},[],new Map(),{sinonimi});
  assert.deepEqual(s.effetti[0].azioni,[{tipo:'INFLIGGI_DANNI',valore:3}]);
  assert.equal(r.effetti[0].azioni[0].tipo,'DISTRUGGI_UNITA');
  const parola=interpreta({testo:'Alla giocata: annientarsi.',tipo:'Unit'},[],new Map(),{sinonimi});
  assert.equal(parola.effetti.length,0,'confronta solo parole intere');
  assert.throws(()=>compilaSinonimi([{testo:'colpisci',diventa:'infliggi {n} danni'}]),/\{n\}/);
  assert.throws(()=>compilaSinonimi([{testo:'',diventa:'x'}]),/testo e diventa/);
});

test('usa un marcatore come innesco e segnala gli inneschi doppi',()=>{
  const inneschiMarcatori=new Map([['CONGEDO','ALLA_MORTE_UNITA']]);
  const r=interpreta({testo:'[Congedo] — pesca 1 carta.',tipo:'Unit'},['CONGEDO'],new Map(),{inneschiMarcatori});
  assert.deepEqual(r.nonMappati,[]);
  assert.equal(r.effetti[0].innesco,'ALLA_MORTE_UNITA');
  assert.deepEqual(r.paroleChiave,[]);
  const doppio=interpreta({testo:'[Congedo] Alla giocata: pesca 1 carta.',tipo:'Unit'},['CONGEDO'],new Map(),{inneschiMarcatori});
  assert.ok(doppio.nonMappati.some(e=>e.motivo==='Innesco indicato più volte'));
  const base=structuredClone(fixture);
  base.keywords=[...(base.keywords??[]),{id:'CONGEDO',name:'Congedo',trigger:'ALLA_MORTE_UNITA'}];
  assert.doesNotThrow(()=>preparaDati(base));
  base.keywords.at(-1).trigger='ATTIVAZIONE';
  assert.throws(()=>preparaDati(base),/Innesco del marcatore/);
});

test('applica il valore della carta ai marcatori parametrici, anche in elenco',()=>{
  const sorgente=structuredClone(fixture);
  const c=sorgente.cards.find(x=>['Unit','Champion'].includes(x.type??x.tipo));
  delete c.effects; delete c.keywords;
  c.rules_text='[Slancio 2], [Guardia] (Più forte in attacco e in difesa.)';
  const {catalogo,report}=convertiRecordCarte([daFile(sorgente)],{dizionario:[
    {id:'SLANCIO',name:'Slancio',parametrico:true,value:1,
      effects:[{trigger:'ALL_ATTACCO',target:'SE_STESSO',actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true,temporary:true}]}]},
    {id:'GUARDIA',name:'Guardia',parametrico:true,reminders:['Più forte in attacco e in difesa.'],
      effects:[{trigger:'ALLA_DIFESA',target:'SE_STESSO',actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true,temporary:true}]}]}
  ]});
  assert.deepEqual(report.segnalazioni.filter(e=>e.id===c.id),[]);
  const d=preparaDati(catalogo);
  const valori=Object.fromEntries(d.carte[c.id].effetti.map(e=>[e.innesco,e.azioni[0].valore]));
  assert.deepEqual(valori,{ALL_ATTACCO:2,ALLA_DIFESA:1});
  assert.throws(()=>preparaDati({...catalogo,keywords:[{id:'SLANCIO',name:'Slancio',parametrico:true,maps_to:'ASSALTO'}]}),/parametrica/);
});

test('riconosce le unità su un campo come filtro del bersaglio',()=>{
  const uno=interpreta({testo:'Deal 3 damage to a unit at a battlefield.',tipo:'Spell'});
  assert.deepEqual(uno.effetti[0].bersaglio,{tipo:'QUALSIASI_UNITA',inCampo:true});
  const tutti=interpreta({testo:'Deal 3 damage to all units at battlefields.',tipo:'Spell'});
  assert.deepEqual(tutti.effetti[0].bersaglio,{tipo:'QUALSIASI_UNITA',tutti:true,inCampo:true});
  const base=interpreta({testo:'Move a unit from a battlefield to its base.',tipo:'Spell'});
  assert.deepEqual(base.effetti[0],{innesco:'ALLA_GIOCATA',bersaglio:{tipo:'QUALSIASI_UNITA',inCampo:true},
    azioni:[{tipo:'SPOSTA_UNITA',valore:1,isola:-1}]});
  const controllato=interpreta({testo:'Distruggi un’unità nemica in un campo che controlli.',tipo:'Spell'});
  assert.deepEqual(controllato.effetti[0].bersaglio,{tipo:'UNITA_NEMICA',controlloCampo:'ALLEATO'});
});

test('applica correzioni locali del dominio del Potere solo con campi ammessi',()=>{
  const scheda={id:'doppia',set:'prova',name:'Doppia',type:'Spell',domains:['Fury','Chaos'],energy:2,power:1,
    rules_text:'Pesca 1 carta.'};
  const senza=convertiRecordCarte([daFile({cards:[scheda]})]);
  assert.equal(senza.report.giocabili,0);
  const {catalogo,report}=convertiRecordCarte([daFile({cards:[scheda]})],{correzioni:[{id:'doppia',nota:'scelta',power_domain:'Chaos'}]});
  assert.equal(report.giocabili,1,JSON.stringify(report.segnalazioni));
  assert.deepEqual({...preparaDati(catalogo).carte.doppia.costoPotere},{Chaos:1});
  const estraneo=convertiRecordCarte([daFile({cards:[scheda]})],{correzioni:[{id:'doppia',power_domain:'Body'}]});
  assert.ok(estraneo.report.segnalazioni.some(e=>/non è tra quelli/.test(e.motivo)));
  assert.throws(()=>convertiRecordCarte([],{correzioni:[{id:'doppia',energy:0}]}),/campi ammessi/);
  assert.throws(()=>convertiRecordCarte([],{correzioni:[{id:'x',power_domain:'Fury'},{id:'x',power_domain:'Fury'}]}),/duplicata/);
});

test('riconosce i buff a tutte le unità di un gruppo o a una selezione multipla',()=>{
  const tutti=interpreta({testo:'Give friendly units +5 Might this turn.',tipo:'Spell'});
  assert.deepEqual(tutti.effetti[0].bersaglio,{tipo:'UNITA_ALLEATA',tutti:true});
  assert.deepEqual(tutti.effetti[0].azioni,[{tipo:'POTENZIA_STATISTICHE',valore:5,soloForza:true,temporaneo:true}]);
  const it=interpreta({testo:'Dai alle unità nemiche -1 forza fino a fine turno.',tipo:'Spell'});
  assert.deepEqual(it.effetti[0].bersaglio,{tipo:'UNITA_NEMICA',tutti:true});
  const scelta=interpreta({testo:'Give up to two friendly units each +2 Might this turn.',tipo:'Spell'});
  assert.deepEqual(scelta.effetti[0].bersaglio,{tipo:'UNITA_ALLEATA',finoA:2});
  const singola=interpreta({testo:'Give a friendly unit +3 Might this turn.',tipo:'Spell'});
  assert.deepEqual(singola.effetti[0].bersaglio,{tipo:'UNITA_ALLEATA'});
  assert.equal(interpreta({testo:'Give two friendly units each +2 Might this turn.',tipo:'Spell'}).effetti.length,0,
    'un numero esatto di bersagli resta fuori grammatica');
});

test('legge il minimo di forza solo per una riduzione della forza',()=>{
  const r=interpreta({testo:'Give a unit -4 Might this turn, to a minimum of 1 Might.',tipo:'Spell'});
  assert.deepEqual(r.effetti[0].azioni,[{tipo:'INDEBOLISCI_STATISTICHE',valore:4,soloForza:true,temporaneo:true,minimo:1}]);
  assert.equal(interpreta({testo:'Give a unit +4 Might this turn, to a minimum of 1 Might.',tipo:'Spell'}).effetti.length,0);
});

test('legge energia per soli incantesimi dopo un costo con marcatori e la riduzione del costo su un campo',()=>{
  const promemoria=new Map([['ADD',["Abilities that add resources can't be reacted to."]]]);
  const opzioni={sinonimi:[{testo:'[Add] {n} energy',diventa:'gain {n} energy'}]};
  const lux=interpreta({testo:":rb_exhaust:: [Reaction] — [Add] :rb_energy_2:. Use only to play spells. (Abilities that add resources can't be reacted to.)",tipo:'Unit'},
    ['ADD'],promemoria,opzioni);
  assert.deepEqual(lux.nonMappati,[]);
  assert.deepEqual(lux.effetti,[{innesco:'ATTIVAZIONE',bersaglio:{tipo:'NESSUNO'},condizione:undefined,costo:undefined,esaurisciFonte:true,
    finestra:'REAZIONE',azioni:[{tipo:'GUADAGNA_ENERGIA',valore:2,soloIncantesimi:true}]}]);
  const apprendista=interpreta({testo:"While I'm at a battlefield, the Energy costs for spells you play is reduced by :rb_energy_1:, to a minimum of :rb_energy_1:.",tipo:'Unit'});
  assert.deepEqual(apprendista.nonMappati,[]);
  assert.equal(apprendista.effetti[0].innesco,'AURA_PASSIVA');
  assert.equal(apprendista.effetti[0].soloInCampo,true);
  assert.deepEqual(apprendista.effetti[0].azioni,[{tipo:'RIDUCI_COSTO_INCANTESIMI',valore:1,minimo:1}]);
  // Senza energia nel frammento precedente la restrizione resta da rivedere; su un incantesimo «While I'm…» non diventa aura.
  assert.equal(interpreta({testo:'Draw 1. Use only to play spells.',tipo:'Spell'}).nonMappati[0].motivo,'Restrizione senza energia da limitare');
  assert.equal(interpreta({testo:"While I'm at a battlefield, draw 1.",tipo:'Spell'}).effetti.length,0);
});

test('risolve le pedine dal testo, lo scarto e l’innesco al movimento',()=>{
  const scheda=(id,name,text,extra={})=>({id,set:'OGN',name,type:'Unit',domains:['Order'],energy:2,power:0,might:2,rules_text:text,...extra});
  const {catalogo,report}=convertiRecordCarte([{file:'t',dati:{cards:[
    scheda('r1','Recruit (271) // Buff','',{supertype:'Token',domains:[],energy:null,might:1}),
    scheda('d','Drummer D','When I move to a battlefield, play a 1 :rb_might: Recruit unit token here. (It is also at the battlefield.)'),
    {id:'v',set:'OGN',name:'Vanguard V',type:'Spell',domains:['Order'],energy:3,power:0,
      rules_text:'Play four 1 :rb_might: Recruit unit tokens. (They can be played to your base or to battlefields you control.)'},
    scheda('m','Merchant M','When I move, discard 1, then draw 1.'),
    scheda('s','Spriter S','When you play me, play a 3 :rb_might: Sprite unit token.')]}}]);
  const per=Object.fromEntries(catalogo.cards.map(c=>[c.id,c]));
  assert.deepEqual(per.d.effects,[{innesco:'AL_MOVIMENTO',soloInCampo:true,bersaglio:{tipo:'NESSUNO'},
    azioni:[{tipo:'CREA_PEDINA',valore:1,carta:'r1',qui:true}]}]);
  assert.deepEqual(per.v.effects[0].bersaglio,{tipo:'BATTLEFIELD',controlloCampo:'ALLEATO',base:true});
  assert.deepEqual(per.m.effects.map(e=>[e.innesco,e.bersaglio.tipo,e.azioni[0].tipo]),
    [['AL_MOVIMENTO','CARTA_MANO','SCARTA_CARTE'],['AL_MOVIMENTO','NESSUNO','PESCA_CARTE']]);
  assert.equal(per.s,undefined);
  assert.ok(report.segnalazioni.some(x=>x.id==='s'&&x.motivo==='Pedina non presente nei dati: Sprite 3 Might'));
  // Il promemoria sulla base non vale senza pedine nel frammento precedente.
  assert.ok(interpreta({testo:'Draw 1. (They can be played to your base or to battlefields you control.)',tipo:'Spell'}).nonMappati
    .some(x=>x.motivo==='Testo tra parentesi non autorizzato'));
});

test('legge un’altra unità, le aure di luogo, le condizioni «qui», l’ingresso pronto e la conquista del giocatore',()=>{
  const leggi=(testo,tipo='Unit')=>interpreta({testo,tipo},['ACTION'],new Map());
  assert.deepEqual(leggi('When you play me, ready another unit.').effetti[0].bersaglio,{tipo:'QUALSIASI_UNITA',altra:true});
  assert.deepEqual(leggi('Other friendly units have +1 :rb_might: here.').effetti,[{innesco:'AURA_PASSIVA',
    bersaglio:{tipo:'UNITA_ALLEATA',tutti:true,altra:true,qui:true},azioni:[{tipo:'POTENZIA_STATISTICHE',valore:1,soloForza:true}]}]);
  assert.deepEqual(leggi('Other friendly units enter ready.').effetti[0],{innesco:'AURA_PASSIVA',
    bersaglio:{tipo:'UNITA_ALLEATA',tutti:true,altra:true},azioni:[{tipo:'ENTRANO_PRONTE',valore:1}]});
  assert.deepEqual(leggi('[Action] Units you play this turn enter ready. Draw 1.','Spell').effetti.map(e=>e.azioni[0].tipo),
    ['ENTRANO_PRONTE','PESCA_CARTE']);
  assert.deepEqual(leggi('When I attack, give me +2 :rb_might: this turn if there is a ready enemy unit here.').effetti[0].condizione,
    {chi:'NEMICO',zona:'QUI',minimo:1,pronta:true});
  const leggenda=leggi('When you conquer, if you have 4+ units at that battlefield, draw 2.','Legend').effetti[0];
  assert.equal(leggenda.innesco,'ALLA_CONQUISTA_GIOCATORE');
  assert.deepEqual(leggenda.condizione,{chi:'ALLEATO',zona:'QUI',minimo:4});
  // Le frasi permanenti valgono solo come aura, non dentro un innesco.
  assert.equal(leggi('When you play me, other friendly units have +1 :rb_might:.').effetti.length,0);
  assert.equal(leggi('When you play me, draw 1 if there is an enemy unit here, if you have 4+ units here.').effetti.length,0);
});

test('legge le aure di scontro e solitudine, le rune esaurite con alternativa e il bonus condizionato sullo stesso bersaglio',()=>{
  const leggi=(testo,tipo='Unit')=>interpreta({testo,tipo},[],new Map(),{sinonimi:[{testo:'deal {n} to',diventa:'deal {n} damage to'}]});
  assert.deepEqual(leggi('While I\'m attacking or defending alone, I have +2 :rb_might:.').effetti,[{innesco:'AURA_PASSIVA',
    bersaglio:{tipo:'SE_STESSO',inScontro:true,sola:true},azioni:[{tipo:'POTENZIA_STATISTICHE',valore:2,soloForza:true}]}]);
  assert.deepEqual(leggi('While a friendly unit defends alone, it gets +2 :rb_might:.','Legend').effetti[0].bersaglio,
    {tipo:'UNITA_ALLEATA',tutti:true,ruolo:'DIFENSORE',sola:true});
  assert.deepEqual(leggi('While you have 8+ runes, I have +4 :rb_might:.').effetti[0].condizione,{chi:'ALLEATO',zona:'RUNE',minimo:8});
  assert.deepEqual(leggi('Deal 2 to all enemy units in combat.','Spell').effetti[0].bersaglio,{tipo:'UNITA_NEMICA',tutti:true,inScontro:true});
  assert.deepEqual(leggi('Channel 1 rune exhausted. If you can\'t, draw 1.','Spell').effetti[0].azioni,
    [{tipo:'CANALIZZA_RUNE',valore:1,esaurite:true,altrimentiPesca:1}]);
  assert.deepEqual(leggi('Give a friendly unit +1 :rb_might: this turn, then an additional +1 :rb_might: this turn if it is the only unit you control there.','Spell')
    .effetti[0].azioni.map(e=>e.seSola??false),[false,true]);
  // Rifiuti: frase permanente dentro un innesco, alternativa senza canalizzazione.
  assert.equal(leggi('When you play me, I have +2 :rb_might:.').effetti.length,0);
  assert.equal(leggi('Draw 1. If you can\'t, draw 1.','Spell').nonMappati[0].motivo,'Alternativa senza una canalizzazione da completare');
});

test('legge i costi aggiuntivi alla giocata, la riduzione e gli effetti legati al pagamento',()=>{
  const carta=(id,type,rules_text,energy=1)=>({id,set:'OGN',name:'Carta '+id,type,domains:['Calm'],energy,power:0,might:type==='Unit'?2:undefined,rules_text});
  const {catalogo}=convertiRecordCarte([{file:'t',dati:{cards:[
    carta('md','Spell','As an additional cost to play this, you may exhaust a friendly unit. If you do, draw 2. Otherwise, draw 1.'),
    carta('cp','Unit','As an additional cost to play me, kill a friendly unit.'),
    carta('bb','Unit','As you play me, you may discard 1 as an additional cost. If you do, reduce my cost by :rb_energy_2:.',3),
    carta('xx','Spell','If you do, draw 2.')]}}]);
  const per=Object.fromEntries(catalogo.cards.map(c=>[c.id,c]));
  assert.deepEqual(per.md.costoAggiuntivo,{tipo:'ESAURISCI_UNITA',facoltativo:true});
  assert.deepEqual(per.md.effects.map(e=>[e.seCostoPagato,e.azioni[0].valore]),[[true,2],[false,1]]);
  assert.deepEqual(per.cp.costoAggiuntivo,{tipo:'DISTRUGGI_UNITA',facoltativo:false});
  assert.deepEqual(per.bb.costoAggiuntivo,{tipo:'SCARTA_CARTE',facoltativo:true,riduzione:2});
  assert.equal(per.xx,undefined,'«If you do» senza costo facoltativo resta non riconosciuto');
  const {carte}=preparaDati(catalogo);
  assert.equal(carte.md.effetti.length,2);
  assert.equal(carte.bb.costoAggiuntivo.riduzione,2);
});

test('legge la scelta seguita dal duello o dal richiamo e ne riconosce il promemoria',()=>{
  const carta=(id,rules_text)=>({id,set:'OGN',name:'Carta '+id,type:'Spell',domains:['Calm'],energy:1,power:0,rules_text});
  const {catalogo,report}=convertiRecordCarte([{file:'t',dati:{cards:[
    carta('gd','Give a friendly unit +3 :rb_might: this turn. Then choose an enemy unit. They deal damage equal to their Mights to each other.'),
    carta('hl','Choose a friendly unit. The next time it dies this turn, recall it exhausted instead. (Send it to base. This isn\'t a move.)'),
    carta('xx','Choose a friendly unit. Draw 1.')]}}]);
  const per=Object.fromEntries(catalogo.cards.map(c=>[c.id,c]));
  assert.deepEqual(per.gd.effects.map(e=>[e.bersaglio.tipo,e.azioni[0].tipo]),[['UNITA_ALLEATA','POTENZIA_STATISTICHE'],['UNITA_NEMICA','DUELLO']]);
  assert.deepEqual(per.hl.effects.map(e=>[e.bersaglio.tipo,e.azioni[0].tipo]),[['UNITA_ALLEATA','RICHIAMO_INVECE_DELLA_MORTE']]);
  assert.equal(per.xx,undefined,'una scelta non usata resta da rivedere');
  assert.match(JSON.stringify(report),/Scelta senza un effetto che la usi/);
  assert.ok(preparaDati(catalogo).carte.gd);
});

test('legge «ready N runes» e il promemoria di Accelerate definito nel dizionario locale',()=>{
  const dizionario=[{id:'ACCELERATE',name:'Accelerate',maps_to:'ACCELERA',nome:'Accelera',
    reminders:['You may pay :rb_energy_1::rb_rune_fury: as an additional cost to have me enter ready.']}];
  const {catalogo}=convertiRecordCarte([{file:'t',dati:{cards:[
    {id:'la',set:'OGN',name:'Leggenda A',type:'Legend',domains:['Fury'],energy:0,power:0,rules_text:'At the end of your turn, ready 2 runes.'},
    {id:'bs',set:'OGN',name:'Unità B',type:'Unit',domains:['Fury'],energy:2,power:0,might:2,
      rules_text:'[Accelerate] (You may pay :rb_energy_1::rb_rune_fury: as an additional cost to have me enter ready.)'}]}}],{dizionario});
  const per=Object.fromEntries(catalogo.cards.map(c=>[c.id,c]));
  assert.deepEqual(per.la.effects.map(e=>[e.innesco,e.azioni[0].tipo,e.azioni[0].valore]),[['FINE_TURNO','RIPRISTINA_RUNE',2]]);
  assert.deepEqual(preparaDati(catalogo).carte.bs.paroleChiave.map(k=>k.tipo),['ACCELERA']);
});

test('interpreta forza massima, costi di attivazione con energia e la fase iniziale con condizione sulla mano',()=>{
  const gust=interpreta({testo:"Return a unit at a battlefield with 3 :rb_might: or less to its owner's hand.",tipo:'Spell'});
  assert.deepEqual(gust.effetti[0].bersaglio,{tipo:'QUALSIASI_UNITA',forzaMax:3,inCampo:true});
  const sfera=interpreta({testo:':rb_exhaust:: Give a unit -1 :rb_might: this turn, to a minimum of 1 :rb_might:.',tipo:'Gear'});
  assert.equal(sfera.effetti[0].innesco,'ATTIVAZIONE');
  assert.equal(sfera.effetti[0].esaurisciFonte,true);
  const viktor=interpreta({testo:':rb_energy_1:, :rb_exhaust:: Draw 1.',tipo:'Legend'});
  assert.deepEqual({...viktor.effetti[0].costo,costoPotere:{...viktor.effetti[0].costo.costoPotere}},{costoEnergia:1,costoPotere:{}});
  assert.equal(viktor.effetti[0].esaurisciFonte,true);
  const jinx=interpreta({testo:'At start of your Beginning Phase, draw 1 if you have one or fewer cards in your hand.',tipo:'Legend'});
  assert.equal(jinx.effetti[0].innesco,'INIZIO_FASE_INIZIALE');
  assert.deepEqual(jinx.effetti[0].condizione,{zona:'MANO',chi:'ALLEATO',massimo:1});
  assert.deepEqual(jinx.nonMappati,[]);
});

test('interpreta recupero dagli scarti, scarto con inneschi, riciclo e parole chiave condizionate',()=>{
  const morbid=interpreta({testo:'Return a unit from your trash to your hand.',tipo:'Spell'});
  assert.deepEqual(morbid.effetti[0].bersaglio,{tipo:'CARTA_SCARTI',tipoCarta:'UNITA'});
  assert.equal(morbid.effetti[0].azioni[0].tipo,'RECUPERA_IN_MANO');
  const annie=interpreta({testo:'When you play me, return a spell from your trash to your hand.',tipo:'Unit'});
  assert.equal(annie.effetti[0].bersaglio.tipoCarta,'INCANTESIMO');
  const chompers=interpreta({testo:'When you discard me, you may pay :rb_rune_fury: to play me.',tipo:'Unit'});
  assert.deepEqual(chompers.effetti[0],{innesco:'ALLO_SCARTO',facoltativo:true,bersaglio:{tipo:'NESSUNO'},
    costo:{costoEnergia:0,costoPotere:{Fury:1}},azioni:[{tipo:'GIOCA_DAGLI_SCARTI',valore:1}]});
  const excited=interpreta({testo:'Discard 1. Deal its Energy cost as damage to a unit at a battlefield. (Ignore its Power cost.)',tipo:'Spell'});
  assert.deepEqual(excited.nonMappati,[]);
  assert.equal(excited.effetti[1].azioni[0].valoreDa,'COSTO_SCARTATA');
  const scrap=interpreta({testo:'When this is played, discarded, or killed, draw 1.',tipo:'Gear'});
  assert.deepEqual(scrap.effetti.map(e=>e.innesco),['ALLA_GIOCATA','ALLO_SCARTO','ALLA_MORTE_UNITA']);
  const rhasa=interpreta({testo:'I cost :rb_energy_1: less for each card in your trash.',tipo:'Unit'});
  assert.equal(rhasa.riduzionePerScarti,1);
  assert.deepEqual(rhasa.effetti,[]);
  const vi=interpreta({testo:'Recycle 1 from your trash: Give me +1 :rb_might: this turn.',tipo:'Unit'});
  assert.equal(vi.effetti[0].costo.riciclaScarti,1);
  assert.equal(vi.effetti[0].esaurisciFonte,false);
  const promemoria=new Map([['ASSAULT',["+1 :rb_might: while I'm an attacker."]],['GANKING',['I can move from battlefield to battlefield.']]]);
  const soul=interpreta({testo:"If you've discarded a card this turn, I have [Assault] and [Ganking]. (+1 :rb_might: while I'm an attacker. I can move from battlefield to battlefield.)",
    tipo:'Unit'},['ASSAULT','GANKING'],promemoria);
  assert.deepEqual(soul.nonMappati,[]);
  assert.deepEqual(soul.paroleCondizionali,[{condizione:{zona:'SCARTI_TURNO',chi:'ALLEATO',minimo:1},parole:[{tipo:'ASSAULT'},{tipo:'GANKING'}]}]);
});

test('interpreta bonus danni, danni a un campo a scelta, pesca se uccide e ritiro multiplo alla base',()=>{
  const bonus=interpreta({testo:'Your spells and abilities deal 1 bonus damage.',tipo:'Legend'});
  assert.deepEqual(bonus.effetti,[{innesco:'AURA_PASSIVA',bersaglio:{tipo:'NESSUNO'},azioni:[{tipo:'BONUS_DANNI',valore:1}]}]);
  const area=interpreta({testo:'Deal 3 to all enemy units at a battlefield.',tipo:'Spell'});
  assert.deepEqual(area.effetti[0].bersaglio,{tipo:'UNITA_NEMICA',tutti:true,inCampo:true,unCampo:true});
  const uccide=interpreta({testo:'Deal 3 to a unit at a battlefield. If this kills it, draw 1.',tipo:'Spell'});
  assert.deepEqual(uccide.nonMappati,[]);
  assert.equal(uccide.effetti[1].seUcciso,true);
  assert.equal(uccide.effetti[1].azioni[0].tipo,'PESCA_CARTE');
  const ritiro=interpreta({testo:'Move up to 2 friendly units to base.',tipo:'Spell'});
  assert.deepEqual(ritiro.effetti[0].bersaglio,{tipo:'UNITA_ALLEATA',finoA:2,inCampo:true});
  assert.equal(ritiro.effetti[0].azioni[0].isola,-1);
});

test('interpreta la giocata su un campo libero',()=>{
  const deck=interpreta({testo:'You may play me to an open battlefield.',tipo:'Unit'});
  assert.deepEqual(deck.nonMappati,[]);
  assert.equal(deck.campoLibero,true);
  assert.deepEqual(deck.effetti,[]);
  assert.equal(interpreta({testo:'You may play me to an open battlefield.',tipo:'Spell'}).nonMappati.length,1);
});

test('conserva il marcatore iniziale quando il frammento prosegue con la giocata su un campo libero',()=>{
  const definizioni=['VISION'];
  const promemoria=new Map([['VISION',['When you play me, look at the top card of your Main Deck. You may recycle it.']]]);
  const r=interpreta({testo:'[Vision] (When you play me, look at the top card of your Main Deck. You may recycle it.)You may play me to an open battlefield.',tipo:'Unit'},definizioni,promemoria);
  assert.deepEqual(r.nonMappati,[]);
  assert.equal(r.campoLibero,true);
  assert.ok(r.marcatori.some(m=>m.testo==='Vision'));
});

test('interpreta Temporaneo con artefatto, distruzione per ogni giocatore e i nuovi inneschi',()=>{
  const fm=interpreta({testo:"Give a unit at a battlefield or a gear [Temporary]. (Kill it at the start of its controller's Beginning Phase, before scoring.)",tipo:'Spell'});
  assert.deepEqual(fm.nonMappati,[]);
  assert.deepEqual(fm.effetti[0].bersaglio,{tipo:'QUALSIASI_UNITA',inCampo:true,oArtefatto:true});
  assert.equal(fm.effetti[0].azioni[0].tipo,'TEMPORANEO');
  const cw=interpreta({testo:'Each player kills one of their units.',tipo:'Spell'});
  assert.equal(cw.effetti[0].ogniGiocatore,true);
  assert.deepEqual(cw.effetti[0].bersaglio,{tipo:'UNITA_ALLEATA'});
  assert.equal(interpreta({testo:'The first time a friendly unit dies each turn, draw 1.',tipo:'Unit'}).effetti[0].innesco,'PRIMA_MORTE_ALLEATA');
  assert.equal(interpreta({testo:"When you play a card on an opponent's turn, draw 1.",tipo:'Unit'}).effetti[0].innesco,'GIOCATA_TURNO_AVVERSARIO');
});

test('interpreta le abilità dei campi di battaglia',()=>{
  const campo=testo=>interpreta({testo,tipo:'Battlefield'},['SHIELD'],new Map([['SHIELD',["+1 :rb_might: while I'm a defender."]]]));
  const aura=campo('Units here have +1 :rb_might:. (This includes attackers.)');
  assert.deepEqual(aura.nonMappati,[]);
  assert.deepEqual(aura.effetti[0].bersaglio,{tipo:'QUALSIASI_UNITA',tutti:true,qui:true});
  assert.equal(campo('Spells and abilities affecting units here each deal 1 Bonus Damage. (Each instance of damage the spell deals is increased by 1.)').effetti[0].azioni[0].tipo,'BONUS_DANNI');
  const picco=campo('When you conquer here, ready 2 runes at the end of this turn.');
  assert.equal(picco.effetti[0].innesco,'CONQUISTA_QUI');
  assert.equal(picco.effetti[0].aFineTurno,true);
  const piazza=campo('When you hold here, if you have 7+ units here, you win the game.');
  assert.deepEqual([piazza.effetti[0].innesco,piazza.effetti[0].condizione.minimo,piazza.effetti[0].azioni[0].tipo],['TENUTA_QUI',7,'VITTORIA']);
  const fila=campo('When you defend here, you may move a friendly unit here to base.');
  assert.deepEqual(fila.effetti[0].bersaglio,{tipo:'UNITA_ALLEATA',qui:true});
  assert.equal(fila.effetti[0].facoltativo,true);
  const fortino=campo("When you defend here, choose a unit. It gains [Shield 2] this combat. (+2 :rb_might: while it's a defender.)");
  assert.deepEqual(fortino.nonMappati,[]);
  assert.deepEqual(fortino.paroleChiave,[]);
  assert.deepEqual(fortino.effetti[0].bersaglio,{tipo:'QUALSIASI_UNITA',ruolo:'DIFENSORE'});
  assert.equal(fortino.effetti[0].azioni[0].fineScontro,true);
});

test('Heimerdinger: la copia delle abilità con Esaurisci diventa un attributo della carta, solo su unità',()=>{
  const r=interpreta({testo:'I have all :rb_exhaust: abilities of all friendly legends, units, and gear.',tipo:'Unit'});
  assert.equal(r.copiaAbilitaEsaurimento,true);
  assert.equal(r.nonMappati.length,0);
  assert.equal(r.effetti.length,0);
  assert.equal(interpreta({testo:'I have all :rb_exhaust: abilities of all friendly legends, units, and gear.',tipo:'Gear'}).nonMappati.length,1);
});

test('Nascosta: promemoria, pedina pronta e temporanea, «il suo controllore pesca» e condizione sulle carte coperte',()=>{
  const definizioni=['HIDDEN','ACTION','TEMPORARY'];
  const promemoria=new Map([['HIDDEN',['Hide now for :rb_rune_rainbow: to react with later for :rb_energy_0:.']],
    ['ACTION',['Play on your turn or in showdowns.']],
    ['TEMPORARY',['Kill it at the start of its controller\'s Beginning Phase, before scoring.']]]);
  const lama=interpreta({testo:'[Hidden] (Hide now for :rb_rune_rainbow: to react with later for :rb_energy_0:.)[Action] (Play on your turn or in showdowns.)Destroy a unit at a battlefield. Its controller draws 2.',tipo:'Spell'},definizioni,promemoria);
  assert.deepEqual(lama.nonMappati,[]);
  assert.deepEqual(lama.effetti[1],{innesco:'ALLA_GIOCATA',bersaglio:{tipo:'NESSUNO'},azioni:[{tipo:'PESCA_CARTE',valore:2,alControllore:true}]});
  const richiamo=interpreta({testo:'Play a ready 3 :rb_might: Sprite unit token with [Temporary]. (Kill it at the start of its controller\'s Beginning Phase, before scoring.)',tipo:'Spell'},
    definizioni,promemoria,{pedine:new Map([['sprite|3','sp']])});
  assert.deepEqual(richiamo.nonMappati,[]);
  assert.deepEqual(richiamo.effetti[0].azioni,[{tipo:'CREA_PEDINA',valore:1,carta:'sp',pronta:true,temporanea:true}]);
  const borsa=interpreta({testo:'At the start of your Beginning Phase, if you control a facedown card at a battlefield, draw 1.',tipo:'Gear'});
  assert.deepEqual(borsa.nonMappati,[]);
  assert.deepEqual(borsa.effetti[0].condizione,{chi:'ALLEATO',zona:'NASCOSTE',minimo:1});
  assert.equal(interpreta({testo:'Its controller draws 2.',tipo:'Spell'}).nonMappati.length,1);
});
