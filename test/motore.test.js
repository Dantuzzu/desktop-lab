import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {preparaDati, preparaMazzi} from '../src/data/carica.js';
import {creaMotore} from '../src/engine.js';
import {validaMazzo} from '../src/cards.js';
import {creaBot} from '../src/bot.js';
import {iniziaTurno} from '../src/flusso-partita.js';

const fixture=JSON.parse(await readFile(new URL('./fixture.json',import.meta.url),'utf8'));
const dati=preparaDati(fixture);
const motore=creaMotore(dati.carte,dati.formato);
const {nuovaPartita,applicaAzione,mosseLegali,giocatoreDiTurno,statistiche}=motore;
const mazzi=[dati.mazzi[0],dati.mazzi[0]];
function fai(s,tipo,condizione=()=>true){
  const a=mosseLegali(s).find(m=>m.tipo===tipo&&condizione(m));
  assert.ok(a,tipo);
  const r=applicaAzione(s,a);
  assert.equal(r.errore,undefined);
  return r.stato;
}
const risolvi=s=>fai(fai(s,'passa'),'passa');
const u=(id,p,uid)=>({uid,id,p,pronto:true,danni:0,barriera:false,mod:[]});

test('importa le quattro schede esterne, interpreta i costi e compila una keyword composta',()=>{
  assert.equal(Object.keys(dati.carte).length,4);
  assert.deepEqual({...dati.carte.c.costoPotere},{Fury:1});
  assert.equal(dati.carte.c.forza,3);
  assert.deepEqual(dati.carte.c.etichetteKeyword,['Impulso']);
  assert.equal(dati.carte.c.effetti.at(-1).azioni[0].tipo,'GUADAGNA_ENERGIA');
  assert.deepEqual(preparaMazzi(fixture.decks,dati.carte,dati.formato),dati.mazzi);
});

test('segnala keyword, operazioni, quantità e riferimenti sconosciuti',()=>{
  const datiErrati=structuredClone(fixture);
  datiErrati.cards[1].keywords=['NON_DEFINITA'];
  assert.throws(()=>preparaDati(datiErrati),/NON_DEFINITA/);
  datiErrati.cards[1].keywords=[];
  datiErrati.cards[1].effects[0].actions=[{type:'SCONOSCIUTA',value:1}];
  assert.throws(()=>preparaDati(datiErrati),/SCONOSCIUTA/);
  datiErrati.cards[1].effects[0].actions=[{type:'CREA_PEDINA',value:1,card:'assente'}];
  datiErrati.cards[1].effects[0].target='NESSUNO';
  assert.throws(()=>preparaDati(datiErrati),/ID di una pedina/);
  assert.throws(()=>preparaMazzi([{...fixture.decks[0],main_deck:{assente:40}}],dati.carte,dati.formato),/assente/);
  assert.throws(()=>preparaMazzi([{...fixture.decks[0],rune_deck:{r:11}}],dati.carte,dati.formato),/12 carte/);
});

test('interpreta in ordine più azioni e addebita il costo dichiarato nella fonte inglese',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards[1].keywords=['RAPIDO'];
  sorgente.cards[1].effects=[{trigger:'ALLA_GIOCATA',target:'UNITA_ALLEATA',cost:{energy:1},
    actions:[{type:'POTENZIA_STATISTICHE',value:2,temporary:true},{type:'ESAURISCI_CARTA',value:1},
      {type:'RIPRISTINA_CARTA',value:1},{type:'GUADAGNA_POTERE',value:2,domain:'Fury'}]}];
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  const fa=(tipo,filtra=()=>true)=>{
    const r=m.applicaAzione(s,m.mosseLegali(s).find(a=>a.tipo===tipo&&filtra(a)));
    assert.equal(r.errore,undefined);s=r.stato;
  };
  fa('avanza');fa('avanza');
  // Due rune pagano il campione (2 energia, poi una delle due riciclata per il potere): 1 energia in riserva paga l'effetto.
  s.giocatori[0].energia=2;
  fa('gioca',a=>a.indice===-1);fa('passa');fa('passa');
  const campione=s.giocatori[0].base[0];
  assert.equal(s.giocatori[0].energia,0);
  assert.equal(s.giocatori[0].potere.Fury,2);
  assert.equal(campione.pronto,true);
  assert.equal(m.statistiche(s,campione).forza,5);
  fa('avanza');fa('avanza');fa('avanza');
  assert.equal(m.statistiche(s,s.giocatori[0].base[0]).forza,3);
});

test('canalizzazione, campione in comando, spesa, catena, scelta e modifica dello stato',()=>{
  let s=fai(fai(nuovaPartita(mazzi),'avanza'),'avanza');
  // Regola 315.4: due rune pronte, riserva vuota.
  assert.deepEqual(s.giocatori[0].canalizzate,[{id:'r',pronta:true},{id:'r',pronta:true}]);
  assert.deepEqual([s.giocatori[0].energia,s.giocatori[0].potere.Fury,s.giocatori[0].rune.length],[0,0,10]);
  s.giocatori[1].base=[u('u',1,'u8'),u('u',1,'u9')];
  const prima=structuredClone(s);
  const pendente=fai(s,'gioca',a=>a.indice===-1);
  assert.deepEqual(s,prima);
  // 2 energia esaurendo le due rune, 1 potere Furia riciclando una runa già esaurita: torna in fondo al mazzo delle rune.
  assert.deepEqual(pendente.giocatori[0].canalizzate,[{id:'r',pronta:false}]);
  assert.equal(pendente.giocatori[0].rune.length,11);
  assert.ok(pendente.log.some(e=>e.m==='Giocatore 1 esaurisce 2 rune e ricicla 1 runa Furia.'));
  assert.equal(giocatoreDiTurno(pendente),1);
  s=risolvi(pendente);
  assert.deepEqual(s.scelta.validi,['u8','u9']);
  assert.ok(applicaAzione(s,{tipo:'scegli',bersaglio:'u7'}).errore);
  const esito=applicaAzione(s,{tipo:'scegli',bersaglio:'u9'});
  assert.equal(esito.errore,undefined);
  assert.deepEqual(esito.effettiVisivi,[{tipo:'danno',uid:'u9',p:1,campo:-1,numero:1}]);
  s=esito.stato;
  assert.equal(s.effettiVisivi,undefined);
  assert.equal(s.giocatori[1].base[1].danni,1);
  assert.equal(s.giocatori[0].energia,1,'Impulso aggiunge 1 energia alla riserva');
  assert.equal(s.giocatori[0].base[0].id,'c');
});

test('inizia turno unisce le fasi automatiche ma si ferma davanti a una scelta',()=>{
  const s=nuovaPartita(mazzi);
  const senzaScelta=iniziaTurno(s,0,motore);
  assert.equal(senzaScelta.errore,undefined);
  assert.equal(senzaScelta.stato.fase,'principale');
  assert.equal(senzaScelta.stato.giocatori[0].mano.length,s.giocatori[0].mano.length+1);

  const fonte=structuredClone(fixture);
  const leggenda=fonte.cards.find(c=>c.type==='Legend');
  leggenda.effects=[...(leggenda.effects??[]),{trigger:'INIZIO_FASE_INIZIALE',target:'NESSUNO',optional:true,
    actions:[{type:'PESCA_CARTE',value:1}]}];
  const d=preparaDati(fonte),m=creaMotore(d.carte,d.formato);
  const apertura=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  const attesa=iniziaTurno(apertura,0,m);
  assert.equal(attesa.errore,undefined);
  assert.equal(attesa.stato.fase,'canalizzazione');
  assert.ok(attesa.stato.scelta);
  assert.equal(attesa.stato.giocatori[0].mano.length,apertura.giocatori[0].mano.length);
});

test('scontro con Assalto, morte, conquista da due punti, presidio e vittoria a otto',()=>{
  let s=nuovaPartita(mazzi);
  assert.equal(s.soglia,8);
  s.fase='combattimento';
  s.giocatori[0].punti=5;
  s.giocatori[0].base=[u('c',0,'u8')];
  s.isole[2].unita=[u('u',1,'u9')];
  const mazzoPrima=s.giocatori[1].mazzo.length;
  s=risolvi(fai(s,'salpa',a=>a.pos===2));
  assert.equal(s.isole[2].controllo,0);
  assert.equal(statistiche(s,s.isole[2].unita[0]).salute,4);
  assert.equal(s.giocatori[0].punti,7);
  assert.equal(s.giocatori[1].mazzo.length,mazzoPrima-1);
  s.fase='canalizzazione';
  s=fai(s,'avanza');
  assert.equal(s.vincitore,0);
  assert.equal(s.giocatori[0].punti,8);
  assert.deepEqual(mosseLegali(s),[]);
});

test('due motori mantengono isolati i cataloghi con gli stessi ID',()=>{
  const altra=structuredClone(fixture);
  altra.cards[2].might=7;
  const a=preparaDati(altra), m=creaMotore(a.carte,a.formato), unita=u('u',0,'u9');
  assert.equal(m.statistiche(m.nuovaPartita([a.mazzi[0],a.mazzi[0]]),unita).forza,7);
  assert.equal(statistiche(nuovaPartita(mazzi),unita).forza,2);
});

test('l’avversario automatico conclude partite complete con dati caricati',()=>{
  const bot=creaBot(dati.carte,motore);
  for(let seme=2;seme<8;seme++){
    let s=nuovaPartita(mazzi,{seme});
    for(let n=0;n<2000&&s.vincitore===null;n++) {
      const r=applicaAzione(s,bot(s));
      assert.equal(r.errore,undefined);
      s=r.stato;
    }
    assert.ok([0,1].includes(s.vincitore));
  }
});

test('il filtro campo esclude le unità alla base e richiede un bersaglio unità',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.find(c=>c.id==='c').effects[0].target={type:'UNITA_NEMICA',ready:true,atBattlefield:true};
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const esegui=(s,tipo,cond=()=>true)=>{
    const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&cond(x));
    assert.ok(a,tipo);
    const r=m.applicaAzione(s,a);
    assert.equal(r.errore,undefined);
    return r.stato;
  };
  let s=esegui(esegui(m.nuovaPartita([d.mazzi[0],d.mazzi[0]]),'avanza'),'avanza');
  s.giocatori[1].base=[u('u',1,'u8')];
  s.isole[2].unita=[u('u',1,'u9')];
  s=esegui(esegui(esegui(s,'gioca',a=>a.indice===-1),'passa'),'passa');
  // Un solo bersaglio valido: il motore lo applica senza chiedere una scelta.
  assert.equal(s.scelta,null);
  assert.equal(s.isole[2].unita[0].danni,1);
  assert.equal(s.giocatori[1].base[0].danni,0);
  const errata=structuredClone(fixture);
  errata.cards.find(c=>c.id==='c').effects[0].target={type:'BATTLEFIELD',inCampo:true};
  assert.throws(()=>preparaDati(errata),/filtro campo/);
});

test('il buff collettivo modifica ogni unità compatibile; le altre azioni restano singole',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.find(c=>c.id==='c').effects[0]={trigger:'ALLA_GIOCATA',target:{type:'UNITA_ALLEATA',all:true},
    actions:[{type:'POTENZIA_STATISTICHE',value:2,soloForza:true,temporary:true}]};
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const esegui=(s,tipo,cond=()=>true)=>{
    const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&cond(x));
    assert.ok(a,tipo);
    const r=m.applicaAzione(s,a);
    assert.equal(r.errore,undefined);
    return r.stato;
  };
  let s=esegui(esegui(m.nuovaPartita([d.mazzi[0],d.mazzi[0]]),'avanza'),'avanza');
  s.giocatori[0].base=[u('u',0,'u8')];
  s.isole[1].unita=[u('u',0,'u9')];
  s.giocatori[1].base=[u('u',1,'u7')];
  const forza=uid=>m.statistiche(s,[...s.giocatori.flatMap(g=>g.base),...s.isole.flatMap(i=>i.unita)].find(x=>x.uid===uid)).forza;
  const prima={u8:forza('u8'),u9:forza('u9'),u7:forza('u7')};
  s=esegui(esegui(esegui(s,'gioca',a=>a.indice===-1),'passa'),'passa');
  assert.equal(s.scelta,null);
  assert.deepEqual({u8:forza('u8'),u9:forza('u9'),u7:forza('u7')},{u8:prima.u8+2,u9:prima.u9+2,u7:prima.u7});
  const errata=structuredClone(fixture);
  errata.cards.find(c=>c.id==='c').effects[0]={trigger:'ALLA_GIOCATA',target:{type:'UNITA_NEMICA',all:true},
    actions:[{type:'DISTRUGGI_UNITA',value:1}]};
  assert.throws(()=>preparaDati(errata),/collettivi/);
});

test('il minimo di forza limita la riduzione e Prima linea attira i colpi',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.push({id:'g',set:'test',name:'Guardia G',type:'Unit',domains:['Fury'],energy:1,power:0,might:1,health:5,
    keywords:['PRIMA_LINEA']});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  const conMod=(id,uid,mod)=>({...u(id,0,uid),mod});
  // forza 2: -4 con minimo 1 si ferma a 1; con forza già sotto il minimo non agisce; senza minimo arriva a 0.
  assert.equal(m.statistiche(s,conMod('u','a',[{forza:-4,salute:0,minimo:1}])).forza,1);
  assert.equal(m.statistiche(s,conMod('u','b',[{forza:-2,salute:0},{forza:-1,salute:0,minimo:1}])).forza,0);
  assert.equal(m.statistiche(s,conMod('u','c',[{forza:-4,salute:0}])).forza,0);
  s.fase='combattimento';
  s.giocatori[0].base=[u('c',0,'u8')];
  s.isole[2].unita=[u('u',1,'u9'),u('g',1,'g1')];
  const fa=(st,tipo,cond=()=>true)=>{
    const a=m.mosseLegali(st).find(x=>x.tipo===tipo&&cond(x));
    assert.ok(a,tipo);
    const r=m.applicaAzione(st,a);
    assert.equal(r.errore,undefined);
    return r.stato;
  };
  s=fa(fa(fa(s,'salpa',a=>a.pos===2),'passa'),'passa');
  const tutte=[...s.giocatori.flatMap(g=>g.base),...s.isole.flatMap(i=>i.unita)];
  assert.ok(tutte.find(x=>x.uid==='g1')?.danni>0,'la Prima linea riceve il colpo');
  assert.equal(tutte.find(x=>x.uid==='u9')?.danni,0);
  const errata=structuredClone(fixture);
  errata.cards.find(c=>c.id==='c').effects[0].actions=[{type:'POTENZIA_STATISTICHE',value:1,minimum:1}];
  assert.throws(()=>preparaDati(errata),/Il minimo vale solo/);
});

test('il campione scelto conta nel mazzo e solo lui torna alla zona di comando',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.push({id:'k',set:'test',name:'Colosso K',type:'Unit',domains:['Fury'],energy:1,power:0,might:9,health:9});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const base={legend:'l',champion:'c',rune:{r:12}};
  assert.deepEqual(validaMazzo({...base,main:{u:37,c:2}},d.carte,d.formato),[]);
  assert.match(validaMazzo({...base,main:{u:37,c:1}},d.carte,{copieMassime:4}).join(),/40 a 60/);
  assert.match(validaMazzo({...base,main:{u:36,c:4}},d.carte,{copieMassime:4}).join(),/Voce non valida/);
  const fa=(st,tipo,cond=()=>true)=>{
    const a=m.mosseLegali(st).find(x=>x.tipo===tipo&&cond(x));
    assert.ok(a,tipo);
    const r=m.applicaAzione(st,a);
    assert.equal(r.errore,undefined);
    return r.stato;
  };
  const muore=(s,daComando)=>{
    s=fa(s,'gioca',a=>daComando?a.indice===-1:a.indice===0);
    s=fa(fa(s,'passa'),'passa');
    const unita=s.giocatori[0].base.find(x=>x.id==='c');
    assert.equal(!!unita.comando,daComando);
    unita.pronto=true;
    s.fase='combattimento';
    s.isole[2].unita=[{...u('k',1,'k1'),pronto:false}];
    return fa(fa(fa(s,'salpa',a=>a.uid===unita.uid&&a.pos===2),'passa'),'passa');
  };
  let s=fa(fa(m.nuovaPartita([d.mazzi[0],d.mazzi[0]]),'avanza'),'avanza');
  s.giocatori[0].campione=null;
  s.giocatori[0].mano=['c'];
  s=muore(s,false);
  assert.equal(s.giocatori[0].campione,null,'una copia dalla mano non sostituisce il campione scelto');
  assert.ok(s.giocatori[0].scarti.includes('c'));
  let t=fa(fa(m.nuovaPartita([d.mazzi[0],d.mazzi[0]]),'avanza'),'avanza');
  t=muore(t,true);
  assert.equal(t.giocatori[0].campione,'c');
  assert.ok(!t.giocatori[0].scarti.includes('c'));
});

test('l’aura su un campo riduce il costo degli incantesimi e l’energia riservata paga solo incantesimi',()=>{
  const sorgente=structuredClone(fixture);
  const pesca={trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]};
  sorgente.cards.push(
    {id:'s',set:'test',name:'Incantesimo S',type:'Spell',domains:['Fury'],energy:3,power:0,effects:[pesca]},
    {id:'t',set:'test',name:'Incantesimo T',type:'Spell',domains:['Fury'],energy:1,power:0,effects:[pesca]},
    {id:'a',set:'test',name:'Apprendista A',type:'Unit',domains:['Fury'],energy:1,power:0,might:1,health:1,
      effects:[{trigger:'AURA_PASSIVA',target:'NESSUNO',soloInCampo:true,actions:[{type:'RIDUCI_COSTO_INCANTESIMI',value:1,minimum:1}]}]},
    {id:'k',set:'test',name:'Custode K',type:'Unit',domains:['Fury'],energy:1,power:0,might:1,health:1,
      effects:[{trigger:'ATTIVAZIONE',target:'NESSUNO',exhaustSource:true,window:'REAZIONE',
        actions:[{type:'GUADAGNA_ENERGIA',value:2,soloIncantesimi:true}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  const g=s.giocatori[0];
  Object.assign(g,{energia:2,energiaIncantesimi:0,mano:['s','t','u'],base:[u('a',0,'a1'),u('k',0,'k1')]});
  for(const i of s.isole)i.unita=[];
  const giocabili=st=>m.mosseLegali(st).filter(x=>x.tipo==='gioca').map(x=>x.id);
  // Alla base l'aura non agisce: 3 energia per S.
  assert.deepEqual(giocabili(s).sort(),['t','u']);
  g.base=[u('k',0,'k1')]; s.isole[0].unita=[u('a',0,'a1')];
  // Su un campo S costa 2; T resta a 1 per il minimo.
  assert.deepEqual(giocabili(s).sort(),['s','t','u']);
  g.energia=0;
  const attiva=m.mosseLegali(s).find(x=>x.tipo==='attiva'&&x.uid==='k1');
  assert.ok(attiva);
  let r=m.applicaAzione(s,attiva); assert.equal(r.errore,undefined); s=r.stato;
  while(m.mosseLegali(s).some(x=>x.tipo==='passa')&&s.catena.length){r=m.applicaAzione(s,{tipo:'passa'});s=r.stato;}
  assert.equal(s.giocatori[0].energiaIncantesimi,2);
  assert.equal(s.giocatori[0].energia,0);
  // L'energia riservata non paga un'unità ma paga l'incantesimo ridotto.
  assert.deepEqual(giocabili(s).sort(),['s','t']);
  r=m.applicaAzione(s,m.mosseLegali(s).find(x=>x.tipo==='gioca'&&x.id==='s')); assert.equal(r.errore,undefined);
  assert.equal(r.stato.giocatori[0].energiaIncantesimi,0);
  const errata=structuredClone(sorgente);
  errata.cards.find(c=>c.id==='u').effects=[{trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1,soloIncantesimi:true}]}];
  assert.throws(()=>preparaDati(errata),/soli incantesimi/);
});

test('lo spostamento innesca pedine sul campo e uno scarto a scelta esatta',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.push(
    {id:'rc',set:'test',name:'Recluta R',type:'Unit',domains:[],energy:0,power:0,might:1,health:1,token:true},
    {id:'d',set:'test',name:'Tamburo D',type:'Unit',domains:['Fury'],energy:1,power:0,might:1,health:3,
      effects:[{trigger:'AL_MOVIMENTO',target:'NESSUNO',soloInCampo:true,actions:[{type:'CREA_PEDINA',value:1,card:'rc',qui:true}]}]},
    {id:'m',set:'test',name:'Mercante M',type:'Unit',domains:['Fury'],energy:1,power:0,might:1,health:3,
      effects:[{trigger:'AL_MOVIMENTO',target:'CARTA_MANO',actions:[{type:'SCARTA_CARTE',value:2}]},
        {trigger:'AL_MOVIMENTO',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}]},
    {id:'v',set:'test',name:'Avanguardia V',type:'Spell',domains:['Fury'],energy:1,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'BATTLEFIELD',controlloCampo:'ALLEATO',base:true},actions:[{type:'CREA_PEDINA',value:2,card:'rc'}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(st,tipo,cond=()=>true)=>{
    const a=m.mosseLegali(st).find(x=>x.tipo===tipo&&cond(x));
    assert.ok(a,tipo);
    const r=m.applicaAzione(st,a);
    assert.equal(r.errore,undefined);
    return r.stato;
  };
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'combattimento',attivo:0,priorita:null,scelta:null});
  for(const i of s.isole)i.unita=[];
  s.giocatori[1].base=[];
  s.giocatori[0].base=[u('d',0,'d1'),u('m',0,'m1')];
  s.giocatori[0].mano=['u','u','v'];
  // Il tamburo arriva su un campo vuoto: la pedina compare lì, non alla base.
  s=fa(s,'salpa',a=>a.uid==='d1'&&a.pos===0);
  while(s.catena.length)s=fa(s,'passa');
  assert.deepEqual(s.isole[0].unita.map(x=>x.id).sort(),['d','rc']);
  assert.equal(s.giocatori[0].base.some(x=>x.id==='rc'),false);
  // Il mercante sceglie esattamente due carte: la conferma compare solo alla seconda.
  s=fa(s,'salpa',a=>a.uid==='m1'&&a.pos===1);
  while(s.catena.length&&!s.scelta)s=fa(s,'passa');
  assert.equal(s.scelta.esatti,2);
  s=fa(s,'scegli',a=>a.bersaglio==='m0');
  assert.equal(m.mosseLegali(s).some(a=>a.tipo==='conferma'),false);
  s=fa(fa(s,'scegli',a=>a.bersaglio==='m2'),'conferma');
  assert.deepEqual(s.giocatori[0].scarti.slice(-2).sort(),['u','v']);
  assert.equal(s.giocatori[0].mano.length,2,'una carta rimasta più una pescata');
  // Con meno carte del richiesto si scarta tutta la mano senza scelta.
  s.giocatori[0].mano=['u'];
  s.isole[1].unita=[]; s.giocatori[0].base.push(u('m',0,'m1'));
  s=fa(s,'salpa',a=>a.uid==='m1'&&a.pos===2);
  while(s.catena.length&&!s.scelta)s=fa(s,'passa');
  assert.equal(s.scelta,null);
  assert.equal(s.giocatori[0].mano.length,1,'resta solo la carta pescata');
  // La destinazione delle pedine ammette la base (-1) e i campi controllati.
  Object.assign(s,{fase:'principale',priorita:null,scelta:null,catena:[]});
  s.giocatori[0].mano=['v']; s.giocatori[0].energia=5;
  s=fa(s,'gioca',a=>a.id==='v');
  while(s.catena.length&&!s.scelta)s=fa(s,'passa');
  assert.ok(s.scelta.validi.includes(-1));
  s=fa(s,'scegli',a=>a.bersaglio===-1);
  assert.equal(s.giocatori[0].base.filter(x=>x.id==='rc').length,2);
  const errata=structuredClone(sorgente);
  errata.cards.find(c=>c.id==='m').effects[0].target='NESSUNO';
  assert.throws(()=>preparaDati(errata),/SCARTA_CARTE richiede il bersaglio CARTA_MANO/);
});

test('filtri «altra» e «qui», condizione sul luogo, ingresso pronto e conquista del giocatore',()=>{
  const sorgente=structuredClone(fixture);
  const unita=(id,effects)=>({id,set:'test',name:'Unità '+id,type:'Unit',domains:['Fury'],energy:1,power:0,might:2,health:3,effects});
  sorgente.cards.push(
    unita('pl',[]),
    unita('cm',[{trigger:'AURA_PASSIVA',target:{type:'UNITA_ALLEATA',all:true,another:true,here:true},actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true}]}]),
    unita('dr',[{trigger:'ALL_ATTACCO',target:'SE_STESSO',condizione:{chi:'NEMICO',zona:'QUI',minimo:1,pronta:true},
      actions:[{type:'POTENZIA_STATISTICHE',value:2,soloForza:true,temporary:true}]}]),
    unita('mw',[{trigger:'AURA_PASSIVA',target:{type:'UNITA_ALLEATA',all:true,another:true},actions:[{type:'ENTRANO_PRONTE',value:1}]}]),
    {id:'cf',set:'test',name:'Confronto',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'ENTRANO_PRONTE',value:1}]}]},
    {id:'lg',set:'test',name:'Leggenda G',type:'Legend',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_CONQUISTA_GIOCATORE',target:'NESSUNO',condizione:{chi:'ALLEATO',zona:'QUI',minimo:2},actions:[{type:'PESCA_CARTE',value:2}]}]});
  sorgente.decks[0].legend='lg';
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(st,tipo,cond=()=>true)=>{
    const a=m.mosseLegali(st).find(x=>x.tipo===tipo&&cond(x));
    assert.ok(a,tipo);
    const r=m.applicaAzione(st,a);
    assert.equal(r.errore,undefined);
    return r.stato;
  };
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  for(const i of s.isole)i.unita=[];
  s.giocatori[1].base=[u('u',1,'n1')];
  // Comandante alla base: +1 alle altre unità alleate nella stessa base, non a sé né alle unità nemiche o lontane.
  s.giocatori[0].base=[u('cm',0,'c1'),u('u',0,'a1')];
  s.isole[0].unita=[u('u',0,'a2')];
  const forza=uid=>m.statistiche(s,[...s.giocatori.flatMap(g=>g.base),...s.isole.flatMap(i=>i.unita)].find(x=>x.uid===uid)).forza;
  assert.deepEqual(['c1','a1','a2','n1'].map(forza),[2,3,2,2]);
  // Ingresso pronto: aura per le altre unità, effetto del turno per tutte, annullato a fine turno.
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  const g=s.giocatori[0];
  g.energia=9; g.mano=['pl','cf','mw','pl'];
  s=fa(s,'gioca',a=>a.id==='pl');
  while(s.catena.length)s=fa(s,'passa');
  assert.equal(s.giocatori[0].base.at(-1).pronto,false);
  s.giocatori[0].base.push(u('mw',0,'w1'));
  s=fa(s,'gioca',a=>a.id==='pl');
  while(s.catena.length)s=fa(s,'passa');
  assert.equal(s.giocatori[0].base.at(-1).pronto,true,'l’aura rende pronta l’unità nuova');
  s.giocatori[0].base=s.giocatori[0].base.filter(x=>x.uid!=='w1');
  s.giocatori[0].mano=['cf','pl'];
  s=fa(s,'gioca',a=>a.id==='cf');
  while(s.catena.length)s=fa(s,'passa');
  assert.equal(s.giocatori[0].entranoPronte,true);
  s=fa(s,'gioca',a=>a.id==='pl');
  while(s.catena.length)s=fa(s,'passa');
  assert.equal(s.giocatori[0].base.at(-1).pronto,true);
  while(s.attivo===0)s=fa(s,'avanza');
  assert.equal(s.giocatori[0].entranoPronte,false);
  // Condizione «qui»: il bonus d'attacco vale solo con un nemico pronto nel luogo della fonte.
  s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  for(const i of s.isole)i.unita=[];
  Object.assign(s,{fase:'combattimento',attivo:0,priorita:null,scelta:null});
  s.giocatori[1].base=[];
  s.giocatori[0].base=[u('dr',0,'d1'),u('dr',0,'d2'),u('pl',0,'a3')];
  s.isole[1].unita=[{...u('u',1,'e1'),pronto:false}];
  s.isole[2].unita=[u('u',1,'e2')];
  const attacca=(st,uid,pos)=>{st=fa(st,'salpa',a=>a.uid===uid&&a.pos===pos);while(st.catena.length&&st.campoScontro===null)st=fa(st,'passa');return st;};
  let t=attacca(structuredClone(s),'d1',1);
  assert.equal(t.isole[1].unita.find(x=>x.uid==='d1')?.mod.length??0,0,'nemico esaurito: nessun bonus');
  t=attacca(structuredClone(s),'d2',2);
  assert.ok(t.log.some(e=>e.m==='Unità dr · Aumenta forza e salute.'),'nemico pronto: bonus');
  // Conquista del giocatore: la Leggenda pesca solo con almeno 2 unità sul campo conquistato.
  const mano=t=>t.giocatori[0].mano.length;
  s.isole[1].unita=[]; s.isole[2].unita=[];
  let uno=attacca(structuredClone(s),'a3',0);
  while(uno.catena.length)uno=fa(uno,'passa');
  assert.equal(mano(uno),mano(s));
  const due=structuredClone(s);
  // Campo conteso: l’arrivo di a3 elimina il nemico e la conquista avviene con due unità alleate.
  due.isole[0].unita=[u('pl',0,'a4'),u('pl',1,'e3')];
  let fatto=attacca(due,'a3',0);
  while(fatto.catena.length)fatto=fa(fatto,'passa');
  assert.equal(mano(fatto),mano(s)+2);
  const errata=structuredClone(sorgente);
  errata.cards.find(c=>c.id==='cf').effects[0].target={type:'UNITA_ALLEATA',all:true};
  assert.throws(()=>preparaDati(errata),/ENTRANO_PRONTE/);
});

test('aure di scontro e solitudine, rune esaurite con alternativa e bonus se il bersaglio è solo',()=>{
  const sorgente=structuredClone(fixture);
  const unita=(id,effects)=>({id,set:'test',name:'Unità '+id,type:'Unit',domains:['Fury'],energy:1,power:0,might:2,health:3,effects});
  sorgente.cards.push(
    unita('wi',[{trigger:'AURA_PASSIVA',target:{type:'SE_STESSO',inClash:true,alone:true},actions:[{type:'POTENZIA_STATISTICHE',value:2,soloForza:true}]}]),
    unita('pl',[]),
    unita('me',[{trigger:'AURA_PASSIVA',target:'SE_STESSO',condizione:{chi:'ALLEATO',zona:'RUNE',minimo:3},actions:[{type:'POTENZIA_STATISTICHE',value:4,soloForza:true}]}]),
    {id:'mo',set:'test',name:'Mobilita',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'CANALIZZA_RUNE',value:1,esaurite:true,altrimentiPesca:1}]}]},
    {id:'eg',set:'test',name:'In guardia',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:'UNITA_ALLEATA',actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true,temporary:true},
        {type:'POTENZIA_STATISTICHE',value:1,soloForza:true,temporary:true,seSola:true}]}]},
    {id:'lw',set:'test',name:'Leggenda W',type:'Legend',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'AURA_PASSIVA',target:{type:'UNITA_ALLEATA',all:true,combatRole:'DIFENSORE',alone:true},actions:[{type:'POTENZIA_STATISTICHE',value:2,soloForza:true}]}]});
  sorgente.decks[0].legend='lw';
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(st,tipo,cond=()=>true)=>{
    const a=m.mosseLegali(st).find(x=>x.tipo===tipo&&cond(x));
    assert.ok(a,tipo);
    const r=m.applicaAzione(st,a);
    assert.equal(r.errore,undefined);
    return r.stato;
  };
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  for(const i of s.isole)i.unita=[];
  const tutte=st=>[...st.giocatori.flatMap(g=>g.base),...st.isole.flatMap(i=>i.unita)];
  const forza=(st,uid)=>m.statistiche(st,tutte(st).find(x=>x.uid===uid)).forza;
  // Scontro in corso al campo 0: attacca w1 da sola, difende d1 da sola; al campo 1 nessuno scontro.
  s.giocatori[0].base=[]; s.giocatori[1].base=[];
  s.isole[0].unita=[u('wi',0,'w1'),u('pl',1,'d1')];
  s.isole[1].unita=[u('wi',0,'w2'),u('pl',1,'d2')];
  Object.assign(s,{campoScontro:0,attaccante:0});
  assert.equal(forza(s,'w1'),4,'da sola nello scontro');
  assert.equal(forza(s,'w2'),2,'fuori dallo scontro');
  // La Leggenda di ogni giocatore aiuta solo il proprio difensore solitario.
  assert.equal(forza(s,'d1'),4);
  assert.equal(forza(s,'d2'),2);
  s.isole[0].unita.push(u('pl',1,'d3'));
  assert.equal(forza(s,'d1'),2,'il difensore non è più solo');
  // Condizione sulle rune canalizzate.
  s.isole[1].unita.push(u('me',0,'m1'));
  const runa=()=>({id:'r',pronta:false});
  s.giocatori[0].canalizzate=[runa(),runa()];
  assert.equal(forza(s,'m1'),2);
  s.giocatori[0].canalizzate.push(runa());
  assert.equal(forza(s,'m1'),6);
  // La runa canalizzata entra esaurita: niente energia finché non torna pronta; con il mazzo delle rune vuoto si pesca.
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null,campoScontro:null,attaccante:null});
  const g=s.giocatori[0];
  Object.assign(g,{energia:0,mano:['mo','mo','eg'],potere:{...g.potere,Fury:0}});
  const rune=g.rune.length, canalizzate=g.canalizzate.length;
  s=fa(s,'gioca',a=>a.id==='mo');
  while(s.catena.length)s=fa(s,'passa');
  assert.deepEqual([s.giocatori[0].canalizzate.length,s.giocatori[0].rune.length,s.giocatori[0].energia,s.giocatori[0].canalizzate.at(-1)],
    [canalizzate+1,rune-1,0,{id:'r',pronta:false}]);
  s.giocatori[0].rune=[];
  const mano=s.giocatori[0].mano.length;
  s=fa(s,'gioca',a=>a.id==='mo');
  while(s.catena.length)s=fa(s,'passa');
  assert.equal(s.giocatori[0].mano.length,mano,'una carta giocata e una pescata');
  // Bonus aggiuntivo solo se il bersaglio è l'unica unità alleata nel suo luogo.
  s.isole[2].unita=[u('pl',0,'p1')];
  s=fa(s,'gioca',a=>a.id==='eg');
  while(s.catena.length&&!s.scelta)s=fa(s,'passa');
  if(s.scelta)s=fa(s,'scegli',a=>a.bersaglio==='p1');
  assert.equal(forza(s,'p1'),4);
  const errata=structuredClone(sorgente);
  errata.cards.find(c=>c.id==='mo').effects[0].actions[0].esaurite='si';
  assert.throws(()=>preparaDati(errata),/rune esaurite/);
});

test('costo aggiuntivo: esaurire, distruggere o scartare alla giocata, con effetto e riduzione legati al pagamento',()=>{
  const sorgente=structuredClone(fixture);
  const unita=(id,extra={})=>({id,set:'test',name:'Unità '+id,type:'Unit',domains:['Fury'],energy:0,power:0,might:2,health:2,effects:[],...extra});
  sorgente.cards.push(unita('pl'),
    {id:'md',set:'test',name:'Meditazione',type:'Spell',domains:['Fury'],energy:0,power:0,reaction:true,
      additionalCost:{type:'ESAURISCI_UNITA',optional:true},
      effects:[{trigger:'ALLA_GIOCATA',target:'NESSUNO',ifAdditionalCostPaid:true,actions:[{type:'PESCA_CARTE',value:2}]},
        {trigger:'ALLA_GIOCATA',target:'NESSUNO',ifAdditionalCostPaid:false,actions:[{type:'PESCA_CARTE',value:1}]}]},
    unita('cp',{additionalCost:{type:'DISTRUGGI_UNITA',optional:false}}),
    unita('bb',{energy:3,additionalCost:{type:'SCARTA_CARTE',optional:true,reduction:2}}));
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(st,a)=>{const r=m.applicaAzione(st,a);assert.equal(r.errore,undefined);let s=r.stato;
    while(s.catena.length)s=m.applicaAzione(s,{tipo:'passa'}).stato;return s;};
  const varianti=(st,id)=>m.mosseLegali(st).filter(a=>a.tipo==='gioca'&&a.id===id&&a.indice===st.giocatori[0].mano.indexOf(id)).map(a=>a.costo);
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  const g=s.giocatori[0];
  Object.assign(g,{energia:1,mano:['md','md','cp','bb','pl'],base:[u('pl',0,'a1')]});
  // Facoltativo: si può giocare senza pagarlo o esaurendo un'unità alleata pronta; pagato, si pescano 2 carte.
  assert.deepEqual(varianti(s,'md'),[undefined,'a1']);
  s=fa(s,{tipo:'gioca',id:'md',indice:0,costo:'a1'});
  assert.equal(s.giocatori[0].base[0].pronto,false);
  assert.equal(s.giocatori[0].mano.length,6);
  assert.deepEqual(varianti(s,'md'),[undefined],'nessuna unità pronta da esaurire');
  s=fa(s,{tipo:'gioca',id:'md',indice:0});
  assert.equal(s.giocatori[0].mano.length,6,'senza costo si pesca 1 carta');
  // Obbligatorio: senza un'unità alleata da distruggere la carta non si gioca.
  const icp=s.giocatori[0].mano.indexOf('cp');
  assert.deepEqual(varianti(s,'cp'),['a1']);
  assert.match(m.applicaAzione(s,{tipo:'gioca',id:'cp',indice:icp,costo:'zz'}).errore,/Mossa non consentita/);
  assert.match(m.applicaAzione(s,{tipo:'gioca',id:'cp',indice:icp}).errore,/Mossa non consentita/);
  s=fa(s,{tipo:'gioca',id:'cp',indice:icp,costo:'a1'});
  assert.ok(s.giocatori[0].scarti.includes('pl'),'l’unità distrutta va negli scarti');
  assert.deepEqual(s.giocatori[0].base.map(x=>x.id),['cp']);
  assert.ok(s.log.some(e=>e.m.includes('distrugge Unità pl come costo aggiuntivo')));
  // Lo scarto riduce il costo da 3 a 1: con 1 energia la carta si gioca solo pagandolo.
  const h=s.giocatori[0];
  h.energia=1;h.mano=['bb','pl','md'];
  assert.deepEqual(varianti(s,'bb'),['m1','m2']);
  s=fa(s,{tipo:'gioca',id:'bb',indice:0,costo:'m1'});
  assert.deepEqual(s.giocatori[0].mano,['md']);
  assert.equal(s.giocatori[0].energia,0);
  assert.equal(s.giocatori[0].scarti.at(-1),'pl');
  assert.ok(s.giocatori[0].base.some(x=>x.id==='bb'));
  // Validazione dei dati.
  const errata=structuredClone(sorgente);
  errata.cards.find(c=>c.id==='cp').additionalCost={type:'PAGA_VITA',optional:false};
  assert.throws(()=>preparaDati(errata),/Costo aggiuntivo non valido/);
  const legata=structuredClone(sorgente);
  legata.cards.find(c=>c.id==='cp').effects=[{trigger:'ALLA_GIOCATA',target:'NESSUNO',ifAdditionalCostPaid:true,actions:[{type:'PESCA_CARTE',value:1}]}];
  assert.throws(()=>preparaDati(legata),/costo aggiuntivo facoltativo/);
});

test('duello tra l’unità scelta prima e un’unità nemica, richiamo nella base invece della morte',()=>{
  const sorgente=structuredClone(fixture);
  const unita=(id,might,effects=[])=>({id,set:'test',name:'Unità '+id,type:'Unit',domains:['Fury'],energy:0,power:0,might,health:might,effects});
  sorgente.cards.push(unita('dk',2,[{trigger:'ALLA_MORTE_UNITA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}]),unita('gr',4),unita('pl',2),
    {id:'gd',set:'test',name:'Duello',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:'UNITA_ALLEATA',actions:[{type:'POTENZIA_STATISTICHE',value:3,soloForza:true,temporary:true}]},
        {trigger:'ALLA_GIOCATA',target:'UNITA_NEMICA',actions:[{type:'DUELLO',value:1}]}]},
    {id:'hl',set:'test',name:'Richiamo',type:'Spell',domains:['Fury'],energy:0,power:0,reaction:true,
      effects:[{trigger:'ALLA_GIOCATA',target:'UNITA_ALLEATA',actions:[{type:'RICHIAMO_INVECE_DELLA_MORTE',value:1}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(st,tipo,cond=()=>true)=>{
    const a=m.mosseLegali(st).find(x=>x.tipo===tipo&&cond(x));
    assert.ok(a,tipo);
    const r=m.applicaAzione(st,a);
    assert.equal(r.errore,undefined);
    return r.stato;
  };
  const risolvi=st=>{while(st.catena.length&&!st.scelta)st=fa(st,'passa');return st;};
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  Object.assign(s.giocatori[0],{mano:['hl','gd','gd','dk'],base:[u('dk',0,'a1')]});
  s.giocatori[1].base=[u('gr',1,'e2')];
  s.isole[0].unita=[u('pl',1,'e1')];
  // Il richiamo protegge a1; nel duello a1 (2+3) uccide e2 (4) e ne subisce 4, ma torna nella base invece di morire.
  s=risolvi(fa(s,'gioca',a=>a.id==='hl'));
  assert.equal(s.giocatori[0].base[0].richiamo,true);
  const mano=s.giocatori[0].mano.length;
  s=risolvi(fa(s,'gioca',a=>a.id==='gd'));
  assert.deepEqual(m.mosseLegali(s).map(a=>a.bersaglio).sort(),['e1','e2']);
  s=risolvi(fa(s,'scegli',a=>a.bersaglio==='e2'));
  assert.ok(s.giocatori[1].scarti.includes('gr'),'il bersaglio del duello muore');
  const a1=s.giocatori[0].base.find(x=>x.uid==='a1');
  assert.deepEqual([a1.pronto,a1.danni,a1.richiamo],[false,0,false]);
  assert.equal(s.giocatori[0].mano.length,mano-1,'nessun effetto alla morte: è stata richiamata');
  assert.ok(s.log.some(e=>e.m.includes('torna nella base esaurita invece di morire')));
  // La protezione vale una sola volta: la seconda volta l'unità muore e scatta il suo effetto alla morte.
  s.giocatori[0].base[0].mod=[];
  s=risolvi(fa(s,'gioca',a=>a.id==='gd'));
  if(s.scelta)s=risolvi(fa(s,'scegli',a=>a.bersaglio==='e1'));
  assert.ok(s.giocatori[0].scarti.includes('dk'));
  assert.ok(s.giocatori[1].scarti.includes('pl'),'5 danni contro 2 salute');
  // Senza unità nemiche il duello non blocca la giocata: si applica solo il +3.
  s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  Object.assign(s.giocatori[0],{mano:['gd'],base:[u('pl',0,'b1')]});
  s=risolvi(fa(s,'gioca',a=>a.id==='gd'));
  assert.equal(m.statistiche(s,s.giocatori[0].base[0]).forza,5);
  // Il richiamo scade a fine turno.
  s.giocatori[0].base[0].richiamo=true;
  while(s.attivo===0)s=fa(s,'avanza');
  assert.equal(s.giocatori[0].base[0].richiamo,undefined);
  // Validazione: il duello richiede un effetto precedente che scelga un’unità.
  const errata=structuredClone(sorgente);
  errata.cards.find(c=>c.id==='gd').effects.shift();
  assert.throws(()=>preparaDati(errata),/DUELLO richiede/);
});

test('rune: 2 per turno (3 al primo turno del secondo giocatore), esaurire e riciclare, riserva e reazioni nel turno avversario',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.push({id:'rx',set:'test',name:'Reazione',type:'Spell',domains:['Fury'],energy:1,power:{Fury:1},reaction:true,
    effects:[{trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(st,tipo,cond=()=>true)=>{
    const a=m.mosseLegali(st).find(x=>x.tipo===tipo&&cond(x));
    assert.ok(a,tipo);
    const r=m.applicaAzione(st,a);
    assert.equal(r.errore,undefined);
    return r.stato;
  };
  const pronte=g=>g.canalizzate.filter(r=>r.pronta).length;
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  s=fa(fa(s,'avanza'),'avanza');
  assert.equal(s.giocatori[0].canalizzate.length,2);
  // La riserva si svuota all'inizio della fase principale e a fine turno.
  s.giocatori[0].energia=4;
  while(s.attivo===0)s=fa(s,'avanza');
  assert.equal(s.giocatori[0].energia,0);
  s=fa(fa(s,'avanza'),'avanza');
  assert.equal(s.giocatori[1].canalizzate.length,3,'il secondo giocatore canalizza una runa in più la prima volta');
  // Nel turno avversario le rune pronte pagano una reazione: 1 energia esaurendo, 1 potere riciclando la stessa runa.
  s.giocatori[0].mano.push('rx');
  s.giocatori[1].mano=['u'];
  s=fa(s,'gioca',a=>a.id==='u');
  assert.equal(m.giocatoreDiTurno(s),0);
  s=fa(s,'gioca',a=>a.id==='rx');
  assert.deepEqual([pronte(s.giocatori[0]),s.giocatori[0].canalizzate.length,s.giocatori[0].rune.length],[1,1,11]);
  // Al ripristino le rune tornano pronte; al secondo turno si canalizzano di nuovo 2 rune.
  while(s.catena.length)s=fa(s,'passa');
  while(s.attivo===1)s=fa(s,'avanza');
  s=fa(fa(s,'avanza'),'avanza');
  assert.deepEqual([pronte(s.giocatori[0]),s.giocatori[0].canalizzate.length],[3,3]);
  assert.equal(s.giocatori[1].canalizzate.length,3,'il bonus vale solo la prima volta');
  // Con meno di 2 rune nel mazzo se ne canalizzano quante ce ne sono; senza rune pronte né riserva non si paga energia.
  const g=s.giocatori[0];
  g.rune=['r'];g.canalizzate=g.canalizzate.map(r=>({...r,pronta:false}));
  assert.equal(m.mosseLegali(s).some(a=>a.tipo==='gioca'&&a.id==='u'),false);
  while(s.attivo===0)s=fa(s,'avanza');
  while(s.attivo===1)s=fa(s,'avanza');
  s=fa(fa(s,'avanza'),'avanza');
  assert.deepEqual([s.giocatori[0].canalizzate.length,s.giocatori[0].rune.length],[4,0]);
});

test('Accelera: 1 energia e 1 potere del dominio in più, l’unità entra pronta; fine turno che rende pronte le rune',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.keywords.push({id:'ACC',name:'Accelerate',nome:'Accelera',maps_to:'ACCELERA'});
  sorgente.cards.push({id:'ac',set:'test',name:'Rapida',type:'Unit',domains:['Fury'],energy:2,power:0,might:2,health:2,keywords:['ACC'],effects:[]},
    {id:'la',set:'test',name:'Leggenda A',type:'Legend',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'FINE_TURNO',target:'NESSUNO',actions:[{type:'RIPRISTINA_RUNE',value:2}]}]});
  sorgente.decks[0].legend='la';
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  assert.deepEqual(d.carte.ac.etichetteKeyword,['Accelera']);
  const fa=(st,a)=>{const r=m.applicaAzione(st,a);assert.equal(r.errore,undefined);let s=r.stato;
    while(s.catena.length)s=m.applicaAzione(s,{tipo:'passa'}).stato;return s;};
  const varianti=st=>m.mosseLegali(st).filter(a=>a.tipo==='gioca'&&a.id==='ac').map(a=>!!a.accelera);
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  const g=s.giocatori[0];
  const runa=pronta=>({id:'r',pronta});
  Object.assign(g,{mano:['ac'],canalizzate:[runa(true),runa(true)]});
  assert.deepEqual(varianti(s),[false],'con 2 rune non basta per Accelera (3 energia)');
  g.canalizzate.push(runa(true));
  assert.deepEqual(varianti(s),[false,true]);
  assert.match(m.applicaAzione(s,{tipo:'gioca',id:'ac',indice:0,accelera:'si'}).errore??'',/Mossa non consentita/);
  s=fa(s,{tipo:'gioca',id:'ac',indice:0,accelera:true});
  const unita=s.giocatori[0].base.find(u=>u.id==='ac');
  assert.equal(unita.pronto,true);
  // 3 energia esaurendo le 3 rune, poi una riciclata per il potere Furia.
  assert.deepEqual(s.giocatori[0].canalizzate,[runa(false),runa(false)]);
  assert.ok(s.log.some(e=>e.m==='Rapida entra pronta grazie ad Accelera.'));
  // Senza Accelera l'unità entra esaurita come di consueto.
  s.giocatori[0].mano=['ac'];s.giocatori[0].canalizzate=[runa(true),runa(true),runa(true)];
  s=fa(s,{tipo:'gioca',id:'ac',indice:0});
  assert.equal(s.giocatori[0].base.at(-1).pronto,false);
  // A fine turno la Leggenda rende pronte 2 rune esaurite, utilizzabili nel turno avversario.
  s.giocatori[0].canalizzate=[runa(false),runa(false),runa(false)];
  while(s.attivo===0)s=m.applicaAzione(s,m.mosseLegali(s).find(a=>a.tipo==='avanza')).stato;
  assert.equal(s.giocatori[0].canalizzate.filter(r=>r.pronta).length,2);
  const errata=structuredClone(sorgente);
  errata.cards.push({id:'sx',set:'test',name:'Incantesimo X',type:'Spell',domains:['Fury'],energy:1,power:0,keywords:['ACC'],
    effects:[{trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}]});
  assert.throws(()=>preparaDati(errata),/Accelera vale solo/);
});

test('Leggenda e artefatti attivano abilità con esaurimento; la fase iniziale precede canalizzazione e pesca',()=>{
  const sorgente=structuredClone(fixture);
  const leggenda=sorgente.cards.find(c=>c.id==='l');
  leggenda.effects=[
    {trigger:'ATTIVAZIONE',target:'NESSUNO',exhaustSource:true,cost:{energy:1},actions:[{type:'PESCA_CARTE',value:1}]},
    {trigger:'INIZIO_FASE_INIZIALE',target:'NESSUNO',condizione:{zona:'MANO',chi:'ALLEATO',massimo:1},actions:[{type:'PESCA_CARTE',value:1}]}];
  sorgente.cards.push(
    {id:'o',set:'test',name:'Sfera O',type:'Gear',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ATTIVAZIONE',target:'QUALSIASI_UNITA',exhaustSource:true,
        actions:[{type:'INDEBOLISCI_STATISTICHE',value:1,soloForza:true,temporary:true,minimum:1}]}]},
    {id:'v',set:'test',name:'Folata V',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'QUALSIASI_UNITA',maxMight:2,atBattlefield:true},actions:[{type:'RIMBALZA_IN_MANO',value:1}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(s,tipo,c=()=>true)=>{const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&c(x));assert.ok(a,tipo);const r=m.applicaAzione(s,a);assert.equal(r.errore,undefined);return r.stato;};
  const chiudi=s=>{while(s.catena.length&&m.mosseLegali(s).some(x=>x.tipo==='passa'))s=fa(s,'passa');return s;};
  const finoAScelta=s=>{while(!s.scelta&&m.mosseLegali(s).some(x=>x.tipo==='passa'))s=fa(s,'passa');return s;};
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  const g=s.giocatori[0];
  Object.assign(g,{energia:1,mano:['v'],base:[],artefatti:[{id:'o',pronto:true}]});
  for(const i of s.isole)i.unita=[];
  s.isole[0].unita=[u('c',1,'c1'),u('u',1,'u1')];
  // Folata: solo l'unità con forza 2 o meno è un bersaglio.
  // Con un solo bersaglio valido la scelta è automatica: rientra u1, il campione resta.
  s=finoAScelta(fa(s,'gioca',x=>x.id==='v'));
  if(s.scelta){
    assert.deepEqual(m.mosseLegali(s).filter(x=>x.tipo==='scegli').map(x=>x.bersaglio),['u1']);
    s=fa(s,'scegli',x=>x.bersaglio==='u1');
  }
  s=chiudi(s);
  assert.ok(s.giocatori[1].mano.includes('u'));
  assert.deepEqual(s.isole[0].unita.map(x=>x.uid),['c1']);
  // Leggenda: un'attivazione, poi resta esaurita.
  const mano=s.giocatori[0].mano.length;
  s=chiudi(fa(s,'attiva',x=>x.fonte==='leggenda'));
  assert.equal(s.giocatori[0].mano.length,mano+1);
  assert.equal(s.giocatori[0].leggendaPronta,false);
  assert.ok(!m.mosseLegali(s).some(x=>x.tipo==='attiva'&&x.fonte==='leggenda'));
  // Artefatto: indebolisce il campione nemico fino al minimo 1, poi è esaurito.
  s=finoAScelta(fa(s,'attiva',x=>x.fonte==='artefatto'&&x.n===0));
  if(s.scelta)s=fa(s,'scegli',x=>x.bersaglio==='c1');
  s=chiudi(s);
  assert.equal(m.statistiche(s,s.isole[0].unita[0]).forza,2);
  assert.equal(s.giocatori[0].artefatti[0].pronto,false);
  // Fase iniziale: con una carta in mano pesca prima di canalizzare; artefatto e Leggenda tornano pronti.
  Object.assign(s,{fase:'ripristino',attivo:0});
  s.giocatori[0].mano=['u'];
  const rune=s.giocatori[0].canalizzate.length;
  s=fa(s,'avanza');
  assert.equal(s.fase,'canalizzazione');
  assert.equal(s.giocatori[0].mano.length,2,'pesca della Leggenda prima della fase di pesca');
  assert.equal(s.giocatori[0].canalizzate.length,rune,'nessuna runa canalizzata ancora');
  assert.equal(s.giocatori[0].leggendaPronta,true);
  assert.equal(s.giocatori[0].artefatti[0].pronto,true);
  s=fa(s,'avanza');
  assert.equal(s.giocatori[0].mano.length,3);
  // Con due carte in mano la condizione non è soddisfatta.
  Object.assign(s,{fase:'ripristino',attivo:0});
  s.giocatori[0].mano=['u','u'];
  s=fa(s,'avanza');
  assert.equal(s.giocatori[0].mano.length,2);
});

// Catalogo di prova per il pacchetto scarti: recupero, scarto con inneschi, riciclo e parole condizionate.
function datiScarti(){
  const sorgente=structuredClone(fixture);
  sorgente.keywords.push({id:'scatto',name:'Scatto',effects:[{trigger:'ALL_ATTACCO',target:'SE_STESSO',
    actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true,temporary:true}]}]});
  const pesca={trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]};
  sorgente.cards.push(
    {id:'mr',set:'test',name:'Ritorno R',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'CARTA_SCARTI',cardType:'UNITA'},actions:[{type:'RECUPERA_IN_MANO',value:1}]}]},
    {id:'fc',set:'test',name:'Fiammata F',type:'Unit',domains:['Fury'],energy:2,power:0,might:2,health:2,
      effects:[{trigger:'ALLO_SCARTO',target:'NESSUNO',optional:true,cost:{energy:0,power:{Fury:1}},actions:[{type:'GIOCA_DAGLI_SCARTI',value:1}]}]},
    {id:'ge',set:'test',name:'Euforia E',type:'Spell',domains:['Fury'],energy:0,power:0,effects:[
      {trigger:'ALLA_GIOCATA',target:'CARTA_MANO',actions:[{type:'SCARTA_CARTE',value:1}]},
      {trigger:'ALLA_GIOCATA',target:{type:'QUALSIASI_UNITA',atBattlefield:true},actions:[{type:'INFLIGGI_DANNI',value:0,valoreDa:'COSTO_SCARTATA'}]}]},
    {id:'d1',set:'test',name:'Scarto D',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:'CARTA_MANO',actions:[{type:'SCARTA_CARTE',value:1}]}]},
    {id:'sh',set:'test',name:'Rottami S',type:'Gear',domains:['Fury'],energy:0,power:0,
      effects:['ALLA_GIOCATA','ALLO_SCARTO','ALLA_MORTE_UNITA'].map(trigger=>({...pesca,trigger}))},
    {id:'rh',set:'test',name:'Distruttore H',type:'Unit',domains:['Fury'],energy:5,power:0,might:5,health:5,riduzionePerScarti:1},
    {id:'vi',set:'test',name:'Picchiatrice V',type:'Unit',domains:['Fury'],energy:1,power:0,might:2,health:2,
      effects:[{trigger:'ATTIVAZIONE',target:'SE_STESSO',cost:{recycleFromTrash:1},
        actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true,temporary:true}]}]},
    {id:'rs',set:'test',name:'Anima R',type:'Unit',domains:['Fury'],energy:1,power:0,might:1,health:2,
      paroleCondizionali:[{condizione:{zona:'SCARTI_TURNO',chi:'ALLEATO',minimo:1},parole:['MOBILITA','scatto']}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(s,tipo,c=()=>true)=>{const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&c(x));assert.ok(a,tipo);const r=m.applicaAzione(s,a);assert.equal(r.errore,undefined);return r.stato;};
  const passa=s=>{while(!s.scelta&&s.catena.length&&m.mosseLegali(s).some(x=>x.tipo==='passa'))s=fa(s,'passa');return s;};
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  for(const i of s.isole)i.unita=[];
  return {d,m,fa,passa,s};
}

test('scarto con innesco: i danni usano il costo della carta scartata, poi Fiammata si gioca dagli scarti',()=>{
  let {m,fa,passa,s}=datiScarti();
  const g=s.giocatori[0];
  Object.assign(g,{mano:['ge','fc','mr'],scarti:['u'],base:[]});
  g.potere.Fury=1;
  s.isole[0].unita=[u('c',1,'c1')];
  s=passa(fa(s,'gioca',x=>x.id==='ge'));
  // Scarto a scelta tra Fiammata e Ritorno.
  assert.equal(s.scelta?.esatti,1);
  s=fa(fa(s,'scegli',x=>x.bersaglio==='m0'),'conferma');
  // Prima si conclude l'incantesimo (2 danni, il costo di Fiammata), poi l'innesco allo scarto chiede il pagamento.
  assert.equal(s.isole[0].unita[0].danni,2);
  assert.equal(s.giocatori[0].scartateNelTurno,1);
  assert.equal(s.scelta?.job.a.azioni[0].tipo,'GIOCA_DAGLI_SCARTI');
  s=fa(s,'conferma');
  const fiammata=s.giocatori[0].base.find(x=>x.id==='fc');
  assert.ok(fiammata,'Fiammata nella base');
  assert.equal(fiammata.pronto,false);
  assert.equal(s.giocatori[0].potere.Fury,0);
  assert.deepEqual(s.giocatori[0].scarti,['u','ge']);
  // Ritorno riprende l'unica unità negli scarti.
  s=passa(fa(s,'gioca',x=>x.id==='mr'));
  assert.ok(s.giocatori[0].mano.includes('u'));
  assert.deepEqual(s.giocatori[0].scarti,['ge','mr']);
  // Senza unità negli scarti Ritorno non si può giocare.
  s.giocatori[0].mano.push('mr');
  assert.ok(!m.mosseLegali(s).some(x=>x.tipo==='gioca'&&x.id==='mr'));
  // Il contatore si azzera a fine turno per entrambi i giocatori.
  s.giocatori[1].scartateNelTurno=2;
  Object.assign(s,{fase:'finale'});
  s=fa(s,'avanza');
  assert.deepEqual(s.giocatori.map(x=>x.scartateNelTurno),[0,0]);
});

test('Rottami pesca quando viene scartata, Distruttore costa meno con gli scarti, Picchiatrice ricicla dagli scarti',()=>{
  let {m,fa,passa,s}=datiScarti();
  const g=s.giocatori[0];
  Object.assign(g,{mano:['d1','sh'],scarti:[],base:[]});
  // Con una sola carta in mano lo scarto è automatico e l'innesco di Rottami pesca 1.
  s=passa(fa(s,'gioca',x=>x.id==='d1'));
  assert.deepEqual(s.giocatori[0].scarti,['d1','sh']);
  assert.equal(s.giocatori[0].mano.length,1);
  // Con la mano vuota lo scarto è annullato ma l'incantesimo si può giocare.
  s.giocatori[0].mano=['d1'];
  assert.ok(m.mosseLegali(s).some(x=>x.tipo==='gioca'&&x.id==='d1'));
  // Distruttore: 5 energia meno 1 per ciascuna delle 3 carte negli scarti.
  s.giocatori[0].mano=['rh'];s.giocatori[0].scarti=['u','u','sh'];s.giocatori[0].energia=1;
  assert.ok(!m.mosseLegali(s).some(x=>x.tipo==='gioca'&&x.id==='rh'));
  s.giocatori[0].energia=2;
  assert.ok(m.mosseLegali(s).some(x=>x.tipo==='gioca'&&x.id==='rh'));
  // Picchiatrice: una variante per carta diversa negli scarti, senza limite di attivazioni per il giocatore.
  s.giocatori[0].energia=0;s.giocatori[0].mano=[];
  s.giocatori[0].base=[u('vi',0,'v1')];
  const varianti=m.mosseLegali(s).filter(x=>x.tipo==='attiva'&&x.uid==='v1').map(x=>x.ricicla);
  assert.deepEqual(varianti,['s0','s2']);
  s=passa(fa(s,'attiva',x=>x.uid==='v1'&&x.ricicla==='s2'));
  assert.equal(s.giocatori[0].mazzo.at(-1),'sh');
  s=passa(fa(s,'attiva',x=>x.uid==='v1'));
  s=passa(fa(s,'attiva',x=>x.uid==='v1'));
  assert.equal(s.giocatori[0].scarti.length,0);
  assert.equal(m.statistiche(s,s.giocatori[0].base[0]).forza,5);
  assert.ok(!m.mosseLegali(s).some(x=>x.tipo==='attiva'&&x.uid==='v1'),'senza scarti non si paga');
});

test('Anima ottiene Mobilità e Scatto solo dopo uno scarto nel turno',()=>{
  let {d,m,fa,passa,s}=datiScarti();
  assert.ok(d.carte.rs.effetti.some(e=>e.innesco==='ALL_ATTACCO'&&e.condizione?.zona==='SCARTI_TURNO'));
  assert.deepEqual(d.carte.rs.paroleCondizionate,[{condizione:{zona:'SCARTI_TURNO',chi:'ALLEATO',minimo:1},nomi:['Mobilità','Scatto']}]);
  s.isole[0].unita=[u('rs',0,'r1')];
  s.fase='combattimento';
  const salpa=st=>m.mosseLegali(st).filter(x=>x.tipo==='salpa'&&x.uid==='r1');
  assert.equal(salpa(s).length,0);
  assert.equal(m.parola(s,s.isole[0].unita[0],'MOBILITA'),0);
  s.giocatori[0].scartateNelTurno=1;
  assert.equal(m.parola(s,s.isole[0].unita[0],'MOBILITA'),1);
  assert.equal(salpa(s).length,2);
  // All'attacco l'effetto condizionato di Scatto aggiunge 1 forza.
  s.isole[1].unita=[u('u',1,'n1')];
  s=fa(s,'salpa',x=>x.uid==='r1'&&x.pos===1);
  const anima=()=>s.isole[1].unita.find(x=>x.uid==='r1');
  while(s.catena.length||s.lavori.length){
    if(!m.mosseLegali(s).some(x=>x.tipo==='passa'))break;
    s=fa(s,'passa');
  }
  assert.ok(s.log.some(e=>/Anima R · Aumenta forza/.test(e.m)),'Scatto si attiva');
});

function datiDanni(){
  const sorgente=structuredClone(fixture);
  const aura={trigger:'AURA_PASSIVA',target:'NESSUNO',actions:[{type:'BONUS_DANNI',value:1}]};
  sorgente.cards.push(
    {id:'fy',set:'test',name:'Ardente F',type:'Unit',domains:['Fury'],energy:1,power:0,might:1,health:3,effects:[aura]},
    {id:'z0',set:'test',name:'Scintilla Z',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_NEMICA'},actions:[{type:'INFLIGGI_DANNI',value:0}]}]},
    {id:'fs',set:'test',name:'Tempesta T',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_NEMICA',all:true,atBattlefield:true,oneBattlefield:true},actions:[{type:'INFLIGGI_DANNI',value:3}]}]},
    {id:'ds',set:'test',name:'Disintegra D',type:'Spell',domains:['Fury'],energy:0,power:0,effects:[
      {trigger:'ALLA_GIOCATA',target:{type:'UNITA_NEMICA',atBattlefield:true},actions:[{type:'INFLIGGI_DANNI',value:3}]},
      {trigger:'ALLA_GIOCATA',target:'NESSUNO',ifKilled:true,actions:[{type:'PESCA_CARTE',value:1}]}]},
    {id:'fl',set:'test',name:'Lampo L',type:'Spell',domains:['Fury'],energy:0,power:0,reaction:true,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_ALLEATA',upTo:2,atBattlefield:true},actions:[{type:'SPOSTA_UNITA',value:1,isola:-1}]}]},
    {id:'mv',set:'test',name:'Viandante V',type:'Unit',domains:['Fury'],energy:1,power:0,might:1,health:3,
      effects:[{trigger:'AL_MOVIMENTO',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(s,tipo,c=()=>true)=>{const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&c(x));assert.ok(a,tipo);const r=m.applicaAzione(s,a);assert.equal(r.errore,undefined);return r.stato;};
  const passa=s=>{while(!s.scelta&&s.catena.length&&m.mosseLegali(s).some(x=>x.tipo==='passa'))s=fa(s,'passa');return s;};
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  for(const i of s.isole)i.unita=[];
  for(const g of s.giocatori)g.base=[];
  return {m,fa,passa,s};
}

test('il bonus danni si somma, trasforma 0 in danni e non vale per l\'avversario',()=>{
  let {fa,passa,s}=datiDanni();
  s.giocatori[0].base=[u('fy',0,'f1'),u('fy',0,'f2')];
  s.giocatori[1].base=[u('fy',1,'f3')];
  s.isole[0].unita=[u('u',1,'b1')];
  s.giocatori[0].mano=['z0'];
  s=passa(fa(s,'gioca',x=>x.id==='z0'));
  if(s.scelta)s=passa(fa(s,'scegli',x=>x.bersaglio==='b1'));
  // 0 danni base + 1 per ciascuna Ardente alleata; quella avversaria non conta.
  assert.ok(s.log.some(r=>r.m.includes('Infliggi danni (+2 danni bonus)')));
  assert.equal(s.isole[0].unita.length,0,'Unità U (salute 2) distrutta');
});

test('Tempesta sceglie un campo con nemici e non si gioca senza nemici sui campi',()=>{
  let {m,fa,passa,s}=datiDanni();
  s.giocatori[0].mano=['fs'];
  s.giocatori[1].base=[u('u',1,'b0')];
  assert.ok(!m.mosseLegali(s).some(x=>x.tipo==='gioca'&&x.id==='fs'),'solo unità alla base');
  s.isole[0].unita=[u('u',1,'a1'),u('u',1,'a2')];
  s.isole[1].unita=[u('u',1,'c1'),u('u',0,'mia')];
  s=passa(fa(s,'gioca',x=>x.id==='fs'));
  assert.deepEqual(s.scelta.validi,['c0','c1']);
  s=passa(fa(s,'scegli',x=>x.bersaglio==='c0'));
  assert.equal(s.isole[0].unita.length,0);
  assert.deepEqual(s.isole[1].unita.map(x=>x.uid),['c1','mia']);
});

test('Disintegra pesca solo se il bersaglio muore davvero',()=>{
  let {fa,passa,s}=datiDanni();
  const g=s.giocatori[0];
  g.mano=['ds','ds'];
  s.isole[0].unita=[{...u('u',1,'x1'),barriera:true}];
  s=passa(fa(s,'gioca',x=>x.id==='ds'));
  assert.equal(s.giocatori[0].mano.length,1,'Barriera assorbe: niente pesca');
  s.isole[0].unita=[u('u',1,'x2')];
  s=passa(fa(s,'gioca',x=>x.id==='ds'));
  assert.equal(s.isole[0].unita.length,0);
  assert.equal(s.giocatori[0].mano.length,1,'ucciso: pesca 1');
});

test('Lampo riporta fino a 2 unità alla base, innesca lo spostamento e annulla lo scontro',()=>{
  let {m,fa,passa,s}=datiDanni();
  s.giocatori[0].mano=['fl'];
  s.giocatori[0].base=[u('mv',0,'base')];
  assert.ok(!m.mosseLegali(s).some(x=>x.tipo==='gioca'&&x.id==='fl'),'nessuna unità sui campi');
  // L'avversario attacca il campo difeso da due unità: la reazione le ritira entrambe.
  s.giocatori[0].base=[];
  s.isole[0].unita=[u('mv',0,'d1'),u('u',0,'d2')];
  s.giocatori[1].base=[u('u',1,'att')];
  Object.assign(s,{attivo:1,fase:'combattimento'});
  s=fa(s,'salpa',a=>a.uid==='att'&&a.pos===0);
  const mano=s.giocatori[0].mano.length;
  s=fa(s,'gioca',x=>x.id==='fl');
  s=passa(s);
  s=fa(fa(fa(s,'scegli',x=>x.bersaglio==='d1'),'scegli',x=>x.bersaglio==='d2'),'conferma');
  while(s.catena.length&&!s.scelta)s=fa(s,'passa');
  assert.deepEqual(s.giocatori[0].base.map(x=>x.uid).sort(),['d1','d2']);
  assert.equal(s.giocatori[0].mano.length,mano,'pesca del Viandante compensa la carta giocata');
  assert.deepEqual(s.isole[0].unita.map(x=>x.uid),['att']);
  assert.equal(s.isole[0].unita[0].danni,0,'nessun danno da combattimento');
});

function datiVisione(){
  const sorgente=structuredClone(fixture);
  const visione={trigger:'ALLA_GIOCATA',target:'NESSUNO',optional:true,actions:[{type:'VISIONE',value:1}]};
  sorgente.cards.push(
    {id:'mp',set:'test',name:'Veggente M',type:'Unit',domains:['Fury'],energy:0,power:0,might:1,health:2,effects:[visione]},
    {id:'ss',set:'test',name:'Esploratrice S',type:'Unit',domains:['Fury'],energy:0,power:0,might:2,health:2,openBattlefield:true,
      effects:[visione,{trigger:'AL_MOVIMENTO',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(s,tipo,c=()=>true)=>{const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&c(x));assert.ok(a,tipo);const r=m.applicaAzione(s,a);assert.equal(r.errore,undefined);return r.stato;};
  const passa=s=>{while(!s.scelta&&s.catena.length&&m.mosseLegali(s).some(x=>x.tipo==='passa'))s=fa(s,'passa');return s;};
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  for(const i of s.isole)i.unita=[];
  for(const g of s.giocatori)g.base=[];
  return {m,fa,passa,s};
}

test('Visione ricicla o lascia in cima la prima carta senza rivelarla in cronaca',()=>{
  let {fa,passa,s}=datiVisione();
  const g=s.giocatori[0];
  g.mano=['mp','mp','mp'];g.mazzo=['u','mp','u'];
  s=passa(fa(s,'gioca',x=>x.id==='mp'&&x.pos===undefined));
  assert.equal(s.scelta?.job.a.azioni[0].tipo,'VISIONE');
  s=fa(s,'conferma');
  assert.deepEqual(s.giocatori[0].mazzo,['mp','u','u']);
  s=passa(fa(s,'gioca',x=>x.id==='mp'));
  s=fa(s,'rinuncia');
  assert.deepEqual(s.giocatori[0].mazzo,['mp','u','u']);
  const cronaca=s.log.filter(r=>/guarda|carta guardata/.test(r.m)).map(r=>r.m);
  assert.deepEqual(cronaca,['Giocatore 1 guarda la prima carta del proprio mazzo.','Giocatore 1 ricicla la carta guardata in fondo al mazzo.',
    'Giocatore 1 guarda la prima carta del proprio mazzo.','Giocatore 1 lascia la carta guardata in cima al mazzo.']);
  // Mazzo vuoto: nessuna scelta.
  s.giocatori[0].mazzo=[];
  s=passa(fa(s,'gioca',x=>x.id==='mp'));
  assert.equal(s.scelta,null);
});

test('Esploratrice si gioca su un campo libero, conquista subito e non conta come spostamento',()=>{
  let {m,fa,passa,s}=datiVisione();
  const g=s.giocatori[0];
  g.mano=['ss','ss'];g.mazzo=[];
  s.isole[1].unita=[u('u',1,'n1')];
  const posizioni=m.mosseLegali(s).filter(x=>x.tipo==='gioca'&&x.id==='ss'&&x.indice===0).map(x=>x.pos);
  assert.deepEqual(posizioni,[undefined,0,2]);
  assert.equal(m.applicaAzione(s,{tipo:'gioca',id:'ss',indice:0,pos:1}).errore,'Mossa non consentita in questa finestra.');
  s=passa(fa(s,'gioca',x=>x.id==='ss'&&x.pos===2));
  assert.deepEqual(s.isole[2].unita.map(x=>x.id),['ss']);
  assert.equal(s.isole[2].controllo,0);
  assert.equal(s.giocatori[0].punti,s.isole[2].punti);
  assert.equal(s.giocatori[0].mano.length,1,'nessuna pesca da «quando si sposta»');
  // Il campo non è più libero alla risoluzione: l'unità arriva comunque e parte lo scontro.
  s=fa(s,'gioca',x=>x.id==='ss'&&x.pos===0);
  s.isole[0].unita=[u('u',1,'n2')];
  s=passa(s);
  assert.ok(s.log.some(r=>r.m.includes('non è più libero. Scontro a')));
  assert.equal(s.campoScontro,null,'scontro concluso');
  assert.ok(s.log.some(r=>r.m==='Unità U è distrutta.'),'lo scontro si risolve con i danni di combattimento');
});

function datiH(){
  const sorgente=structuredClone(fixture);
  const pesca=(trigger)=>({trigger,target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]});
  sorgente.keywords.push({id:'respingi',name:'Respingi',maps_to:'RESPINGERE'});
  sorgente.cards.push(
    {id:'rc',set:'test',name:'Recluta R',type:'Unit',domains:[],energy:0,power:0,might:1,health:1,token:true},
    {id:'fm',set:'test',name:'Oblio O',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'QUALSIASI_UNITA',atBattlefield:true,orGear:true},actions:[{type:'TEMPORANEO',value:1}]}]},
    {id:'cw',set:'test',name:'Cernita C',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:'UNITA_ALLEATA',eachPlayer:true,actions:[{type:'DISTRUGGI_UNITA',value:1}]}]},
    {id:'sh',set:'test',name:'Rottami S',type:'Gear',domains:['Fury'],energy:0,power:0,effects:[pesca('ALLA_MORTE_UNITA')]},
    {id:'dk',set:'test',name:'Rintocco K',type:'Unit',domains:['Fury'],energy:0,power:0,might:1,health:1,effects:[pesca('ALLA_MORTE_UNITA')]},
    {id:'we',set:'test',name:'Spettro W',type:'Unit',domains:['Fury'],energy:0,power:0,might:1,health:1,effects:[pesca('PRIMA_MORTE_ALLEATA')]},
    {id:'vk',set:'test',name:'Inventore V',type:'Unit',domains:['Fury'],energy:0,power:0,might:1,health:3,
      effects:[{trigger:'GIOCATA_TURNO_AVVERSARIO',target:'NESSUNO',actions:[{type:'CREA_PEDINA',value:1,card:'rc'}]}]},
    {id:'rx',set:'test',name:'Riflesso X',type:'Spell',domains:['Fury'],energy:0,power:0,reaction:true,
      effects:[{trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:1}]}]},
    {id:'pp',set:'test',name:'Poro P',type:'Unit',domains:['Fury'],energy:0,power:0,might:1,health:2,keywords:['respingi']},
    {id:'zz',set:'test',name:'Fulmine Z',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:'UNITA_NEMICA',actions:[{type:'INFLIGGI_DANNI',value:1}]}]},
    {id:'aa',set:'test',name:'Ondata A',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_NEMICA',all:true},actions:[{type:'INFLIGGI_DANNI',value:1}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(s,tipo,c=()=>true)=>{const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&c(x));assert.ok(a,tipo);const r=m.applicaAzione(s,a);assert.equal(r.errore,undefined);return r.stato;};
  const passa=s=>{while(!s.scelta&&s.catena.length&&m.mosseLegali(s).some(x=>x.tipo==='passa'))s=fa(s,'passa');return s;};
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  for(const i of s.isole)i.unita=[];
  for(const g of s.giocatori){g.base=[];g.artefatti=[];g.canalizzate=[];}
  return {m,fa,passa,s};
}

test('Temporaneo: unità e artefatto muoiono all’inizio della fase iniziale del controllore, con gli inneschi «distrutto»',()=>{
  let {fa,passa,s}=datiH();
  s.giocatori[0].mano=['fm','fm'];
  s.isole[0].unita=[u('dk',1,'k1')];
  s.giocatori[1].artefatti=[{id:'sh',pronto:true,uid:'g90'}];
  s=passa(fa(s,'gioca',x=>x.id==='fm'));
  s=fa(s,'scegli',x=>x.bersaglio==='k1');
  s=passa(fa(s,'gioca',x=>x.id==='fm'));
  s=fa(s,'scegli',x=>x.bersaglio==='g90');
  assert.ok(s.isole[0].unita[0].temporaneo&&s.giocatori[1].artefatti[0].temporaneo);
  const mano=s.giocatori[1].mano.length;
  Object.assign(s,{attivo:1,fase:'ripristino'});
  s=fa(s,'avanza');
  assert.equal(s.isole[0].unita.length,0);
  assert.equal(s.giocatori[1].artefatti.length,0);
  assert.deepEqual(s.giocatori[1].scarti.slice(-2).sort(),['dk','sh']);
  assert.equal(s.giocatori[1].mano.length,mano+2,'pescano sia l’unità sia l’artefatto distrutti');
});

test('Cernita: ognuno distrugge una propria unità, si gioca anche senza unità',()=>{
  let {m,fa,passa,s}=datiH();
  s.giocatori[0].mano=['cw','cw'];
  assert.ok(m.mosseLegali(s).some(x=>x.tipo==='gioca'&&x.id==='cw'),'giocabile senza unità');
  s.giocatori[0].base=[u('dk',0,'a1'),u('vk',0,'a2')];
  s.isole[0].unita=[u('pp',1,'b1')];
  s=passa(fa(s,'gioca',x=>x.id==='cw'));
  assert.equal(s.scelta.p,0);
  s=fa(s,'scegli',x=>x.bersaglio==='a1');
  assert.equal(s.scelta,null,'l’avversario ha una sola unità: scelta automatica');
  assert.deepEqual(s.giocatori[0].base.map(x=>x.uid),['a2']);
  assert.equal(s.isole[0].unita.length,0);
  // Avversario senza unità: perde solo chi gioca.
  s=passa(fa(s,'gioca',x=>x.id==='cw'));
  assert.equal(s.giocatori[0].base.length,0);
});

test('Spettro pesca solo alla prima morte alleata del turno e non per sé stesso',()=>{
  let {fa,passa,s}=datiH();
  s.giocatori[0].mano=['cw','cw','cw'];
  s.giocatori[0].base=[u('we',0,'w1'),u('dk',0,'d1'),u('rc',0,'d2')];
  const mano=()=>s.giocatori[0].mano.length;
  s=passa(fa(s,'gioca',x=>x.id==='cw'));
  s=fa(s,'scegli',x=>x.bersaglio==='d2');
  assert.equal(mano(),3,'una carta giocata e una pescata dallo Spettro');
  s=passa(fa(s,'gioca',x=>x.id==='cw'));
  s=fa(s,'scegli',x=>x.bersaglio==='d1');
  assert.equal(mano(),3,'il Rintocco pesca, lo Spettro no: solo la prima morte');
  assert.equal(s.giocatori[0].mortiNelTurno,2);
  // Nuovo turno: lo Spettro muore per primo e non pesca.
  s.giocatori[0].mortiNelTurno=0;
  s=passa(fa(s,'gioca',x=>x.id==='cw'));
  assert.equal(mano(),2);
});

test('Inventore crea una Recluta per ogni carta giocata nel turno avversario',()=>{
  let {fa,passa,s}=datiH();
  s.giocatori[0].base=[u('vk',0,'v1')];
  s.giocatori[0].mano=['rx','rx'];
  s=passa(fa(s,'gioca',x=>x.id==='rx'));
  assert.equal(s.giocatori[0].base.length,1,'nel proprio turno nessuna pedina');
  Object.assign(s,{attivo:1,priorita:0});
  s=fa(s,'gioca',x=>x.id==='rx');
  s=passa(s);
  assert.deepEqual(s.giocatori[0].base.map(x=>x.id),['vk','rc']);
});

test('Respingere: sceglierla costa 1 potere, gli effetti su tutte le unità non pagano',()=>{
  let {m,fa,passa,s}=datiH();
  s.giocatori[0].mano=['zz','aa'];
  s.isole[0].unita=[u('pp',1,'p1')];
  assert.ok(!m.mosseLegali(s).some(x=>x.tipo==='gioca'&&x.id==='zz'),'senza potere non è un bersaglio valido');
  assert.ok(m.mosseLegali(s).some(x=>x.tipo==='gioca'&&x.id==='aa'));
  s.giocatori[0].potere.Calm=1;
  s=passa(fa(s,'gioca',x=>x.id==='zz'));
  assert.equal(s.giocatori[0].potere.Calm,0);
  assert.ok(s.log.some(r=>r.m.includes('(Respingere)')));
  assert.equal(s.isole[0].unita[0].danni,1);
  s=passa(fa(s,'gioca',x=>x.id==='aa'));
  assert.equal(s.isole[0].unita.length,0,'Ondata colpisce senza pagare');
});

function datiCampi(){
  const sorgente=structuredClone(fixture);
  const campo=(id,name,effects)=>({id,set:'test',name,type:'Battlefield',domains:[],energy:0,power:0,effects});
  const qui={type:'QUALSIASI_UNITA',all:true,here:true};
  sorgente.cards.push(
    {id:'rc',set:'test',name:'Recluta R',type:'Unit',domains:[],energy:0,power:0,might:1,health:1,token:true},
    campo('tc','Accampamento T',[{trigger:'AURA_PASSIVA',target:qui,actions:[{type:'POTENZIA_STATISTICHE',value:1,soloForza:true}]}]),
    campo('vg','Varco V',[{trigger:'AURA_PASSIVA',target:qui,actions:[{type:'BONUS_DANNI',value:1}]}]),
    campo('gp','Piazza G',[{trigger:'TENUTA_QUI',target:'NESSUNO',condizione:{chi:'ALLEATO',zona:'QUI',minimo:7},actions:[{type:'VITTORIA',value:1}]}]),
    campo('al','Altare A',[{trigger:'TENUTA_QUI',target:'NESSUNO',actions:[{type:'CREA_PEDINA',value:1,card:'rc'}]}]),
    campo('tp','Picco P',[{trigger:'CONQUISTA_QUI',target:'NESSUNO',atEndOfTurn:true,actions:[{type:'RIPRISTINA_RUNE',value:2}]}]),
    campo('rr','Fila F',[{trigger:'DIFESA_QUI',target:{type:'UNITA_ALLEATA',here:true},optional:true,actions:[{type:'SPOSTA_UNITA',value:1,isola:-1}]}]),
    campo('fp','Fortino O',[{trigger:'DIFESA_QUI',target:{type:'QUALSIASI_UNITA',combatRole:'DIFENSORE'},actions:[{type:'POTENZIA_STATISTICHE',value:2,soloForza:true,thisCombat:true}]}]),
    {id:'zz',set:'test',name:'Fulmine Z',type:'Spell',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_NEMICA',atBattlefield:true},actions:[{type:'INFLIGGI_DANNI',value:1}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(s,tipo,c=()=>true)=>{const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&c(x));assert.ok(a,tipo);const r=m.applicaAzione(s,a);assert.equal(r.errore,undefined);return r.stato;};
  const passa=s=>{while(!s.scelta&&s.catena.length&&m.mosseLegali(s).some(x=>x.tipo==='passa'))s=fa(s,'passa');return s;};
  // Partita con un campo a scelta per ciascun giocatore nelle prime due posizioni.
  const partita=(c0,c1)=>{
    const s=m.nuovaPartita([{...d.mazzi[0],campi:[c0]},{...d.mazzi[0],campi:[c1]}]);
    Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
    for(const i of s.isole)i.unita=[];
    for(const g of s.giocatori){g.base=[];g.artefatti=[];}
    return s;
  };
  return {d,m,fa,passa,partita};
}

test('i campi dei mazzi entrano nelle prime due posizioni con una pesca deterministica',()=>{
  const {d,m,partita}=datiCampi();
  const s=partita('tc','vg');
  assert.deepEqual(s.isole.map(i=>[i.id,i.portatoDa,i.punti]),[['tc',0,1],['vg',1,1],[undefined,undefined,2]]);
  const tre=[{...d.mazzi[0],campi:['tc','vg','gp']},d.mazzi[0]];
  assert.equal(m.nuovaPartita(tre,{seme:5}).isole[0].id,m.nuovaPartita(tre,{seme:5}).isole[0].id);
  assert.ok(new Set([1,2,3,4,5,6,7,8].map(seme=>m.nuovaPartita(tre,{seme}).isole[0].id)).size>1,'il seme cambia il campo pescato');
  assert.ok(validaMazzo({...d.mazzi[0],campi:['tc','vg','gp','al']},d.carte).length);
  assert.ok(validaMazzo({...d.mazzi[0],campi:['u']},d.carte).length);
});

test('aure dei campi: +1 forza a tutte le unità lì e +1 danno bonus a incantesimi e abilità',()=>{
  const {m,fa,passa,partita}=datiCampi();
  let s=partita('tc','vg');
  s.isole[0].unita=[u('u',0,'a'),u('u',1,'b')];
  assert.deepEqual(s.isole[0].unita.map(x=>m.statistiche(s,x).forza),[3,3]);
  s.isole[1].unita=[u('u',1,'c')];
  s.giocatori[0].mano=['zz'];
  s=passa(fa(s,'gioca',x=>x.id==='zz'));
  s=fa(s,'scegli',x=>x.bersaglio==='c');
  assert.ok(s.log.some(r=>r.m==='Varco V · +1 danno bonus a Unità U.'));
  assert.equal(s.isole[1].unita.length,0,'1 + 1 danni: Unità U (salute 2) muore');
});

test('tenuta: Altare crea una Recluta, Piazza fa vincere con 7 unità lì',()=>{
  const {fa,partita}=datiCampi();
  let s=partita('al','gp');
  s.isole[0].unita=[u('u',0,'a')];
  s.isole[1].unita=Array.from({length:6},(_,k)=>u('rc',0,'r'+k));
  for(const i of s.isole.slice(0,2))Object.assign(i,{controllo:0,ultimo:0});
  Object.assign(s,{fase:'ripristino'});
  s=fa(fa(s,'avanza'),'avanza');
  assert.ok(s.giocatori[0].base.some(x=>x.id==='rc'),'Recluta nella base');
  assert.equal(s.vincitore,null,'con 6 unità la Piazza non fa vincere');
  // Turno successivo dello stesso giocatore con 7 unità sulla Piazza.
  s.isole[1].unita.push(u('rc',0,'r6'));
  Object.assign(s,{fase:'ripristino',attivo:0,priorita:null});
  s=fa(fa(s,'avanza'),'avanza');
  assert.equal(s.vincitore,0);
  assert.ok(s.log.some(r=>r.m==='Piazza G · condizione di vittoria soddisfatta.'));
});

test('Picco rende pronte 2 rune a fine turno dopo la conquista',()=>{
  const {fa,partita}=datiCampi();
  let s=partita('tp','tc');
  s.giocatori[0].canalizzate=s.giocatori[0].canalizzate.concat(['r1','r2','r3'].map(()=>({id:s.giocatori[0].rune[0],pronta:false})));
  s.giocatori[0].base=[u('u',0,'a')];
  Object.assign(s,{fase:'combattimento'});
  s=fa(s,'salpa',x=>x.uid==='a'&&x.pos===0);
  while(s.catena.length)s=fa(s,'passa');
  assert.equal(s.isole[0].controllo,0);
  assert.ok(s.log.some(r=>r.m==='Picco P · effetto rinviato a fine turno.'));
  assert.equal(s.giocatori[0].canalizzate.filter(r=>r.pronta).length,0);
  Object.assign(s,{fase:'finale'});
  s=fa(s,'avanza');
  assert.equal(s.giocatori[0].canalizzate.filter(r=>r.pronta).length,2);
});

test('difesa: Fortino dà +2 forza a chi difende fino a fine scontro, Fila permette il ritiro facoltativo',()=>{
  const {m,fa,passa,partita}=datiCampi();
  let s=partita('fp','rr');
  s.isole[0].unita=[u('u',0,'d')];
  s.giocatori[1].base=[u('u',1,'x'),u('u',1,'y')];
  Object.assign(s,{attivo:1,fase:'combattimento'});
  for(const i of s.isole.slice(0,2))Object.assign(i,{controllo:null,ultimo:null});
  s.isole[0].controllo=0;s.isole[0].ultimo=0;
  s=fa(s,'salpa',x=>x.uid==='x'&&x.pos===0);
  while(s.catena.length&&!s.scelta)s=fa(s,'passa');
  // Fortino: un solo difensore, scelta automatica; lo scontro è chiuso e il bonus è sparito.
  assert.ok(s.log.some(r=>r.m==='Fortino O · Aumenta forza e salute.'));
  assert.equal(s.campoScontro,null);
  for(const x of [...s.isole[0].unita,...s.giocatori[0].base])assert.equal(x.mod.length,0);
  // Fila: il difensore può tornare alla base, oppure restare.
  s=partita('rr','fp');
  s.isole[0].unita=[u('u',0,'d')];
  s.giocatori[1].base=[u('u',1,'x')];
  Object.assign(s,{attivo:1,fase:'combattimento'});
  s.isole[0].controllo=0;s.isole[0].ultimo=0;
  s=fa(s,'salpa',x=>x.uid==='x'&&x.pos===0);
  while(s.catena.length&&!s.scelta)s=fa(s,'passa');
  assert.equal(s.scelta?.p,0);
  assert.ok(m.mosseLegali(s).some(x=>x.tipo==='rinuncia'));
  s=fa(s,'scegli',x=>x.bersaglio==='d');
  assert.deepEqual(s.giocatori[0].base.map(x=>x.uid),['d']);
  assert.equal(s.isole[0].controllo,1,'senza difensori l’attaccante conquista senza combattimento');
});

test('Heimerdinger copia le attivazioni con Esaurisci alleate: si esaurisce lui, l’originale resta com’è',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.find(c=>c.id==='l').effects=[
    {trigger:'ATTIVAZIONE',target:'NESSUNO',exhaustSource:true,cost:{energy:1},actions:[{type:'PESCA_CARTE',value:1}]}];
  sorgente.cards.push(
    {id:'h',set:'test',name:'Inventore H',type:'Unit',domains:['Fury'],energy:0,power:0,might:1,copyExhaustAbilities:true},
    {id:'o',set:'test',name:'Sfera O',type:'Gear',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ATTIVAZIONE',target:'QUALSIASI_UNITA',exhaustSource:true,
        actions:[{type:'INDEBOLISCI_STATISTICHE',value:1,soloForza:true,temporary:true,minimum:1}]}]},
    {id:'q',set:'test',name:'Sfera Q',type:'Gear',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'ATTIVAZIONE',target:'NESSUNO',exhaustSource:true,actions:[{type:'PESCA_CARTE',value:1}]}]},
    {id:'x',set:'test',name:'Custode X',type:'Unit',domains:['Fury'],energy:0,power:0,might:1,
      effects:[{trigger:'ATTIVAZIONE',target:'NESSUNO',exhaustSource:true,window:'REAZIONE',actions:[{type:'GUADAGNA_ENERGIA',value:2}]},
        {trigger:'ATTIVAZIONE',target:'NESSUNO',cost:{energy:1},actions:[{type:'PESCA_CARTE',value:1}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  assert.equal(d.carte.h.copiaAbilitaEsaurimento,true);
  const fa=(s,c)=>{const a=m.mosseLegali(s).find(x=>x.tipo==='attiva'&&c(x));assert.ok(a,'attiva');const r=m.applicaAzione(s,a);assert.equal(r.errore,undefined);return r.stato;};
  const chiudi=s=>{while(s.catena.length&&m.mosseLegali(s).some(x=>x.tipo==='passa'))s=m.applicaAzione(s,m.mosseLegali(s).find(x=>x.tipo==='passa')).stato;return s;};
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  for(const i of s.isole)i.unita=[];
  const g=s.giocatori[0];
  // Leggenda già esaurita, due Sfere uguali, un Custode e Heimerdinger; l'avversario ha la Sfera Q.
  Object.assign(g,{energia:1,mano:[],leggendaPronta:false,artefatti:[{id:'o',pronto:true,uid:'g1'},{id:'o',pronto:false,uid:'g2'}],
    base:[u('h',0,'h1'),u('x',0,'x1')]});
  s.giocatori[1].artefatti=[{id:'q',pronto:true,uid:'g3'}];
  s.isole[0].unita=[u('c',1,'c1')];
  const copie=s=>m.mosseLegali(s).filter(x=>x.tipo==='attiva'&&x.copia).map(x=>x.uid+':'+x.id+':'+x.indice).sort();
  // Una copia per abilità distinta; escluse attivazioni senza Esaurisci, carte nemiche e Heimerdinger stesso.
  assert.deepEqual(copie(s),['h1:l:0','h1:o:0','h1:x:0']);
  // Copia della Leggenda: paga Heimerdinger (1 energia) e si esaurisce lui.
  s=chiudi(fa(s,x=>x.copia&&x.id==='l'));
  assert.equal(s.giocatori[0].mano.length,1);
  assert.equal(s.giocatori[0].energia,0);
  assert.equal(s.giocatori[0].base.find(x=>x.uid==='h1').pronto,false);
  assert.equal(s.giocatori[0].leggendaPronta,false);
  assert.equal(s.giocatori[0].base.find(x=>x.uid==='x1').pronto,true);
  assert.ok(s.log.some(x=>x.m==='Inventore H usa l’abilità di Leggenda L.'));
  assert.deepEqual(copie(s),[]);
  // L'originale che lascia il gioco porta via la copia.
  s.giocatori[0].base.find(x=>x.uid==='h1').pronto=true;
  s.giocatori[0].base=s.giocatori[0].base.filter(x=>x.uid!=='x1');
  assert.deepEqual(copie(s),['h1:o:0'],'senza energia la copia della Leggenda non è pagabile');
  s.giocatori[0].energia=1;
  assert.deepEqual(copie(s),['h1:l:0','h1:o:0']);
  // Copia dell'artefatto: indebolisce il campione nemico, la Sfera resta pronta.
  s=chiudi(fa(s,x=>x.copia&&x.id==='o'));
  assert.ok(s.scelta,'scelta del bersaglio');
  s=m.applicaAzione(s,m.mosseLegali(s).find(x=>x.tipo==='scegli'&&x.bersaglio==='c1')).stato;
  s=chiudi(s);
  assert.equal(m.statistiche(s,s.isole[0].unita[0]).forza,2);
  assert.equal(s.giocatori[0].artefatti[0].pronto,true);
});

test('Nascosta: si nasconde pagando 1 potere, si gioca a costo 0 dal turno dopo con bersagli su quel campo',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.keywords.push({id:'nasc',name:'Nasc',maps_to:'NASCOSTA'},{id:'temp',name:'Temp',maps_to:'TEMPORANEA'});
  sorgente.cards.push({id:'nu',set:'test',name:'Neutra N',type:'Unit',domains:['Fury'],energy:0,power:0,might:1,health:1},
    {id:'hb',set:'test',name:'Lama H',type:'Spell',domains:['Fury'],energy:2,power:0,keywords:['nasc'],
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'QUALSIASI_UNITA',atBattlefield:true},actions:[{type:'DISTRUGGI_UNITA',value:1}]},
        {trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:2,targetController:true}]}]},
    {id:'ff',set:'test',name:'Fuga F',type:'Spell',domains:['Fury'],energy:1,power:0,keywords:['nasc'],
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'QUALSIASI_UNITA',atBattlefield:true},actions:[{type:'SPOSTA_UNITA',value:1,isola:-1}]}]},
    {id:'sp',set:'test',name:'Folletto S',type:'Unit',domains:[],energy:0,power:0,might:3,health:3,token:true,keywords:['temp']},
    {id:'sc',set:'test',name:'Richiamo S',type:'Spell',domains:['Fury'],energy:3,power:0,keywords:['nasc'],
      effects:[{trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'CREA_PEDINA',value:1,card:'sp',ready:true,temporaryToken:true}]}]},
    {id:'mp',set:'test',name:'Borsa M',type:'Gear',domains:['Fury'],energy:0,power:0,
      effects:[{trigger:'INIZIO_FASE_INIZIALE',target:'NESSUNO',condizione:{chi:'ALLEATO',zona:'NASCOSTE',minimo:1},actions:[{type:'PESCA_CARTE',value:1}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  assert.ok(d.carte.hb.paroleChiave.some(k=>k.tipo==='NASCOSTA'));
  const fa=(s,tipo,c=()=>true)=>{const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&c(x));assert.ok(a,tipo);const r=m.applicaAzione(s,a);assert.equal(r.errore,undefined);return r.stato;};
  const chiudi=s=>{while(s.catena.length&&m.mosseLegali(s).some(x=>x.tipo==='passa'))s=fa(s,'passa');return s;};
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  const g=s.giocatori[0];
  Object.assign(g,{energia:0,mano:['hb','sc','ff'],canalizzate:[],artefatti:[]});
  for(const d of Object.keys(g.potere))g.potere[d]=0;
  g.potere.Fury=2;
  for(const i of s.isole)i.unita=[];
  s.isole[0].unita=[u('nu',0,'a1')];s.isole[1].unita=[u('nu',1,'e1')];s.isole[2].unita=[u('nu',0,'a2')];
  // Nascondere: solo sui campi controllati (0 e 2); non apre la catena.
  const campi=s=>[...new Set(m.mosseLegali(s).filter(x=>x.tipo==='nascondi').map(x=>x.pos))].sort();
  assert.deepEqual(campi(s),[0,2]);
  s=fa(s,'nascondi',x=>x.id==='hb'&&x.pos===0);
  assert.equal(s.giocatori[0].potere.Fury,1);
  assert.deepEqual(s.isole[0].nascosta,{id:'hb',p:0,turno:s.turno});
  assert.equal(s.catena.length,0);
  assert.ok(s.log.some(x=>x.m==='Giocatore 1 nasconde una carta su '+s.isole[0].nome+' (1 potere).'));
  assert.deepEqual(campi(s),[2],'una sola carta nascosta per campo');
  s=fa(s,'nascondi',x=>x.id==='sc'&&x.pos===2);
  assert.deepEqual(campi(s),[],'senza potere non si nasconde');
  assert.ok(!m.mosseLegali(s).some(x=>x.nascosta!==undefined),'non nello stesso turno');
  // Turno successivo: Lama dalla zona coperta a costo 0; unico bersaglio l'unità su quel campo (non e1).
  s.turno++;
  s=fa(s,'gioca',x=>x.nascosta===0);
  assert.equal(s.isole[0].nascosta,undefined);
  const mano=s.giocatori[0].mano.length;
  s=chiudi(s);
  assert.equal(s.scelta,null);
  assert.ok(!s.isole[0].unita.length&&s.isole[1].unita.length===1,'distrutta solo a1');
  assert.equal(s.giocatori[0].mano.length,mano+2,'pesca il controllore dell’unità distrutta');
  assert.equal(s.giocatori[0].energia,0);
  assert.ok(s.giocatori[0].scarti.includes('hb'));
  // Richiamo dalla zona coperta: Folletto pronto e temporaneo su quel campo.
  s=chiudi(fa(s,'gioca',x=>x.nascosta===2));
  const folletto=s.isole[2].unita.find(x=>x.id==='sp');
  assert.ok(folletto&&folletto.pronto&&folletto.temporaneo);
  // Borsa: pesca a inizio fase iniziale solo con una carta nascosta; la carta va negli scarti se il campo non è più tuo.
  s.giocatori[0].artefatti=[{id:'mp',pronto:true,uid:'g9'}];
  s.giocatori[0].potere.Fury=1;
  s=fa(s,'nascondi',x=>x.id==='ff'&&x.pos===2);
  Object.assign(s,{fase:'ripristino',attivo:0});
  const prima=s.giocatori[0].mano.length;
  s=fa(s,'avanza');
  assert.equal(s.giocatori[0].mano.length,prima+1,'Borsa pesca con una carta nascosta');
  s.isole[2].unita=[u('nu',1,'e2')];
  s=fa(s,'avanza');
  assert.equal(s.isole[2].nascosta,undefined);
  assert.ok(s.giocatori[0].scarti.includes('ff'));
  assert.ok(s.log.some(x=>/La carta nascosta di Giocatore 1 su .*\(Fuga F\) va negli scarti: il campo non è più suo\./.test(x.m)));
});

test('Nascosta: «il suo controllore pesca» dalla mano fa pescare l’avversario; con il bersaglio non più valido non si pesca',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.push({id:'nu',set:'test',name:'Neutra N',type:'Unit',domains:['Fury'],energy:0,power:0,might:1,health:1},{id:'hb',set:'test',name:'Lama H',type:'Spell',domains:['Fury'],energy:0,power:0,
    effects:[{trigger:'ALLA_GIOCATA',target:{type:'QUALSIASI_UNITA',atBattlefield:true},actions:[{type:'DISTRUGGI_UNITA',value:1}]},
      {trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:2,targetController:true}]}]},
    {id:'fx',set:'test',name:'Ritirata X',type:'Spell',domains:['Fury'],energy:0,power:0,reaction:true,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_ALLEATA',atBattlefield:true},actions:[{type:'SPOSTA_UNITA',value:1,isola:-1}]}]});
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  const fa=(s,tipo,c=()=>true)=>{const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&c(x));assert.ok(a,tipo);const r=m.applicaAzione(s,a);assert.equal(r.errore,undefined);return r.stato;};
  const prepara=()=>{
    const s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
    Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
    for(const i of s.isole)i.unita=[];
    s.isole[1].unita=[u('nu',1,'e1')];
    s.giocatori[0].mano=['hb'];s.giocatori[1].mano=['fx'];
    return s;
  };
  let s=fa(prepara(),'gioca',x=>x.id==='hb');
  s=fa(fa(s,'passa'),'passa');
  assert.equal(s.giocatori[1].mano.length,3,'l’avversario pesca 2');
  // In risposta l'avversario riporta l'unità alla base: la Lama la ignora e nessuno pesca.
  s=fa(prepara(),'gioca',x=>x.id==='hb');
  s=fa(s,'gioca',x=>x.id==='fx');
  while(s.catena.length)s=fa(s,'passa');
  assert.ok(s.giocatori[1].base.some(x=>x.uid==='e1'));
  assert.equal(s.giocatori[1].mano.length,0);
  assert.equal(s.giocatori[0].mano.length,0);
});

test('Lama Nascosta conserva il bersaglio dichiarato se un’altra unità rimane sul campo',()=>{
  const sorgente=structuredClone(fixture);
  sorgente.cards.push(
    {id:'nu',set:'test',name:'Unità neutrale',type:'Unit',domains:['Fury'],energy:0,power:0,might:1,health:1},
    {id:'lama',set:'test',name:'Lama nascosta',type:'Spell',domains:['Fury'],energy:2,power:0,keywords:['NASCOSTA'],
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'QUALSIASI_UNITA',atBattlefield:true},actions:[{type:'DISTRUGGI_UNITA',value:1}]},
        {trigger:'ALLA_GIOCATA',target:'NESSUNO',actions:[{type:'PESCA_CARTE',value:2,targetController:true}]}]},
    {id:'ritiro',set:'test',name:'Ritiro',type:'Spell',domains:['Fury'],energy:0,power:0,reaction:true,
      effects:[{trigger:'ALLA_GIOCATA',target:{type:'UNITA_ALLEATA',atBattlefield:true},actions:[{type:'SPOSTA_UNITA',value:1,isola:-1}]}]}
  );
  const d=preparaDati(sorgente), m=creaMotore(d.carte,d.formato);
  let s=m.nuovaPartita([d.mazzi[0],d.mazzi[0]]);
  Object.assign(s,{fase:'principale',attivo:0,priorita:null,scelta:null});
  const fa=(tipo,filtro=()=>true)=>{
    const a=m.mosseLegali(s).find(x=>x.tipo===tipo&&filtro(x));
    assert.ok(a,'Mossa attesa: '+tipo);
    const r=m.applicaAzione(s,a);
    assert.equal(r.errore,undefined);
    s=r.stato;
  };
  s.isole[0].unita=[u('nu',0,'alleata')];
  s.giocatori[0].mano=['lama'];
  s.giocatori[0].potere.Fury=1;
  fa('nascondi',a=>a.pos===0);
  s.turno++;
  s.isole[0].unita.push(u('nu',1,'nemica'));
  s.giocatori[1].mano=['ritiro'];

  fa('gioca',a=>a.nascosta===0);
  assert.equal(s.catena.length,0,'la scelta precede la catena');
  assert.deepEqual(s.scelta?.validi,['alleata','nemica']);
  fa('scegli',a=>a.bersaglio==='nemica');
  fa('gioca',a=>a.id==='ritiro');
  while(s.catena.length)fa('passa');

  assert.equal(s.scelta,null,'la Lama non chiede un nuovo bersaglio');
  assert.deepEqual(s.isole[0].unita.map(x=>x.uid),['alleata']);
  assert.ok(s.giocatori[1].base.some(x=>x.uid==='nemica'));
  assert.deepEqual(s.giocatori.map(g=>g.mano.length),[0,0],'nessuno pesca');
});
