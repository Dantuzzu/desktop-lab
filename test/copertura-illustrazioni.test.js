import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {arte,arteCarta,gestisciImmagini} from '../src/art.js';
import {preparaDati,preparaMazzi} from '../src/data/carica.js';
import {creaTutorial} from '../src/tutorial.js';
import {convertiRecordCarte,convertiRecordMazzi} from '../tools/conversione.mjs';

const percorso=(file)=>new URL('../'+file,import.meta.url);
const leggi=file=>readFileSync(percorso(file),'utf8');
const json=file=>JSON.parse(leggi(file));
const schede=dati=>dati.cards??dati.carte??[];
function* fileIn(cartella){
  if(!existsSync(percorso(cartella)))return;
  for(const voce of readdirSync(percorso(cartella),{withFileTypes:true})){
    const file=cartella+'/'+voce.name;
    if(voce.isDirectory())yield* fileIn(file);
    else yield file;
  }
}
function verifica(c,origine){
  const nome=origine+' · '+c.nome+' ('+c.id+')';
  const riserva=arte(c);
  assert.match(riserva,/^<svg [^>]+viewBox="0 0 420 268"/,nome);
  assert.ok((riserva.match(/<(?:path|circle|rect|polygon|ellipse|line)\b/g)??[]).length>=5,nome);
  assert.doesNotMatch(riserva,/NaN|undefined|<image\b|https?:/,nome);
  const completo=arteCarta(c);
  assert.ok(completo.includes(riserva),nome);
  for(const [,asset] of completo.matchAll(/src="\/(src\/grafica\/[^"]+)"/g)){
    assert.ok(statSync(percorso(asset)).size>0,nome+' · '+asset);
  }
  return riserva;
}
function verificaCatalogo(dati,origine){
  const carte=Object.values(dati.carte);
  const immagini=carte.map(c=>verifica(c,origine));
  assert.equal(new Set(immagini).size,carte.length,origine+' · ripieghi distinti per ID');
  for(const m of dati.mazzi){
    const ids=[m.legend,m.champion,...Object.keys(m.main),...Object.keys(m.rune),...(m.campi??[])];
    for(const id of ids){
      assert.ok(dati.carte[id],m.nome+' · '+id);
      verifica(dati.carte[id],m.nome);
    }
  }
}

test('cataloghi, pacchetti, mazzi, fixture e tutorial hanno illustrazioni verificabili',()=>{
  let cataloghi=0;
  let mazzi=0;
  const controlla=(dati,origine)=>{
    verificaCatalogo(dati,origine);
    cataloghi++;
    mazzi+=dati.mazzi.length;
  };
  for(const cartella of ['test','user-output']){
    for(const file of fileIn(cartella)){
      if(!file.endsWith('.json'))continue;
      const dati=json(file);
      if(schede(dati).length)controlla(preparaDati(dati),file);
    }
  }
  function controllaImport(input){
    const carte=[...fileIn(input+'/cards')].filter(f=>f.endsWith('.json')).map(file=>({file,dati:json(file)}));
    if(!carte.length)return;
    const keyword=input+'/keywords.json';
    const dizionario=existsSync(percorso(keyword))?json(keyword).keywords:[];
    const {catalogo,report}=convertiRecordCarte(carte,{dizionario});
    assert.equal(report.lette,report.giocabili,input);
    const liste=[...fileIn(input+'/decks')].filter(f=>f.endsWith('.txt')||f.endsWith('.json')).map(file=>
      file.endsWith('.txt')?{file,testo:leggi(file)}:{file,dati:json(file)});
    const risultato=convertiRecordMazzi(liste,catalogo);
    assert.equal(risultato.report.segnalazioni.length,0,input);
    controlla(preparaDati({...catalogo,mazzi:risultato.mazzi}),input);
  }
  controllaImport('user-import');
  for(const voce of readdirSync(percorso('examples'),{withFileTypes:true})){
    if(!voce.isDirectory())continue;
    const radice='examples/'+voce.name;
    controllaImport(radice+'/user-import');
    const uscita=radice+'/user-output';
    for(const file of fileIn(uscita)){
      if(!file.endsWith('.json'))continue;
      const dati=json(file);
      if(!schede(dati).length)continue;
      const catalogo=preparaDati(dati);
      const liste=uscita+'/decks.json';
      if(file===uscita+'/cards.json'&&existsSync(percorso(liste)))catalogo.mazzi=preparaMazzi(json(liste),catalogo.carte,catalogo.formato);
      controlla(catalogo,file);
    }
  }
  const fonte='user-import/precon/fonte.json';
  if(existsSync(percorso(fonte))){
    const {registri}=json(fonte);
    const {keywords:dizionario,sinonimi}=json('user-import/keywords.json');
    const {correzioni}=json('user-import/correzioni.json');
    const {catalogo,report}=convertiRecordCarte([{file:fonte,dati:registri}],{dizionario,sinonimi,correzioni});
    assert.equal(report.giocabili,registri.length,fonte);
    controlla(preparaDati(catalogo),fonte);
  }
  controlla(creaTutorial(),'Tutorial');
  assert.ok(cataloghi>=4);
  assert.ok(mazzi>=5);
});

test('pedine attuali e future conservano un soggetto distinto senza stampa',()=>{
  const base={set:'test',tipo:'Unit',domini:['Order'],pedina:true};
  const pedine=[
    {...base,id:'recluta-a',nome:'Recruit'},
    {...base,id:'recluta-b',nome:'Recruit'},
    {...base,id:'recluta-c',nome:'Recruit'},
    {...base,id:'sprite',nome:'Sprite'},
    {...base,id:'pedina-futura',nome:'Evocazione',artworkUrl:'https://esempio.invalid/immagine.png'}
  ];
  const immagini=pedine.map(c=>verifica(c,'Pedine simulate'));
  assert.equal(new Set(immagini).size,pedine.length);
  assert.match(immagini[0],/data-composizione="recluta"/);
  assert.match(immagini[3],/data-composizione="spirito-silvestre"/);
  assert.doesNotMatch(arteCarta(pedine[4]),/<img /);
});

test('una stampa o tavola mancante o di dimensione zero lascia visibile il ripiego',()=>{
  const gestori={};
  gestisciImmagini({addEventListener:(evento,fn)=>{gestori[evento]=fn;}});
  for(const [selettore,classe] of [['.stampa-carta','stampa-pronta'],['.tavola-carta','tavola-pronta']]){
    const classi=new Set();
    const img={matches:s=>s===selettore,naturalWidth:420,naturalHeight:268,
      parentElement:{classList:{add:k=>classi.add(k),remove:k=>classi.delete(k)}},
      remove(){this.rimossa=true;}};
    gestori.load({target:img});
    assert.ok(classi.has(classe));
    gestori.error({target:img});
    assert.equal(classi.size,0);
    assert.equal(img.rimossa,true);
    img.rimossa=false;
    img.naturalWidth=0;
    gestori.load({target:img});
    assert.equal(classi.size,0);
    assert.equal(img.rimossa,true);
  }
});
