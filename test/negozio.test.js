import {tavolaPrecostruita} from '../src/tavole-precostruiti.js';
import {arteCarta} from '../src/art.js';
import {preparaCatalogoIntegrato} from '../src/catalogo-integrato.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {leggiAccount,salvaAccount,accountAttivo,attivaAccount,aggiungiAccount,aggiornaAccount,
  creaProfilo,salvaProfilo,registraEsito} from '../src/profilo.js';
import {offertePer,mazziUtilizzabili,statoOfferta,riscattaIniziale,acquistaMazzo} from '../src/negozio.js';

import {negozio} from '../src/vetrina.js';

const archivio=()=>{const v=new Map();return {getItem:k=>v.get(k)??null,setItem:(k,d)=>v.set(k,d)};};
const nuovo=(dati,id,nome)=>aggiungiAccount(dati,{id,nome,avatar:'maestra'});
const offerte=[
  {id:'jinx',prezzo:700,mazzo:{nome:'Jinx (precon)',legend:'69bc5bd4d308c64675ca87cc'}},
  {id:'viktor',prezzo:1000,mazzo:{nome:'Viktor (precon)',legend:'69bc5bd5d308c64675ca87da'}}
];

test('gli account restano separati e si può tornare al profilo precedente dopo il riavvio',()=>{
  const disco=archivio();
  let dati=nuovo(leggiAccount(disco),'a','Ada');
  dati=aggiornaAccount(dati,{...accountAttivo(dati),saldo:1700});
  dati=nuovo(dati,'b','Beatrice');
  salvaAccount(disco,dati);
  const riletto=leggiAccount(disco);
  assert.equal(accountAttivo(riletto).nome,'Beatrice');
  assert.equal(accountAttivo(riletto).saldo,0);
  assert.equal(accountAttivo(attivaAccount(riletto,'a')).saldo,1700);
  assert.throws(()=>nuovo(riletto,'c','ada'),/Esiste già/);
});

test('la migrazione conserva nome, saldo e partite del vecchio profilo',()=>{
  const disco=archivio();
  const prima=registraEsito(creaProfilo('Ada'),{id:'p',avversario:'Bot',vincitore:0});
  salvaProfilo(disco,prima);
  const dopo=accountAttivo(leggiAccount(disco));
  assert.equal(dopo.nome,prima.nome);
  assert.equal(dopo.saldo,prima.saldo);
  assert.deepEqual(dopo.risultati,prima.risultati);
  assert.equal(dopo.iniziale,null);
});

test('il mazzo iniziale è gratis, utilizzabile e riscattabile una sola volta',()=>{
  const disco=archivio();
  const dati=nuovo(leggiAccount(disco),'a','Ada');
  const prima=accountAttivo(dati);
  const dopo=riscattaIniziale(prima,'jinx',offerte);
  assert.equal(dopo.saldo,0);
  assert.deepEqual(dopo.mazzi,['jinx']);
  assert.throws(()=>riscattaIniziale(dopo,'viktor',offerte),/già riscattato/);
  assert.throws(()=>riscattaIniziale(prima,'mancante',offerte),/disponibile/);
  salvaAccount(disco,aggiornaAccount(dati,dopo));
  assert.deepEqual(mazziUtilizzabili(offerte.map(o=>o.mazzo),accountAttivo(leggiAccount(disco))),[offerte[0].mazzo]);
});

test('il negozio rifiuta acquisti doppi e fondi insufficienti e scala il prezzo esatto',()=>{
  const prima=riscattaIniziale(accountAttivo(nuovo(leggiAccount(archivio()),'a','Ada')),'jinx',offerte);
  assert.equal(statoOfferta(prima,offerte[0]),'posseduto');
  assert.equal(statoOfferta(prima,offerte[1]),'fondi');
  assert.throws(()=>acquistaMazzo(prima,'jinx',offerte),/già/);
  assert.throws(()=>acquistaMazzo({...prima,saldo:999},'viktor',offerte),/saldo/);
  const dopo=acquistaMazzo({...prima,saldo:1000},'viktor',offerte);
  assert.equal(dopo.saldo,0);
  assert.equal(statoOfferta(dopo,offerte[1]),'posseduto');
  assert.deepEqual(dopo.mazzi,['jinx','viktor']);
  assert.throws(()=>acquistaMazzo(dopo,'viktor',offerte),/già/);
});

const catalogo=new URL('../user-output/precon-completi.json',import.meta.url);
test('tutti i sei precostruiti reali alimentano la vetrina', {skip:!existsSync(catalogo)},()=>{
  const {decks,cards}=JSON.parse(readFileSync(catalogo,'utf8'));
  const vetrina=offertePer(decks);
  assert.deepEqual(vetrina.map(o=>o.id).sort(),['annie','garen','jinx','lux','master-yi','viktor']);
  for(const offerta of vetrina)
    assert.ok(cards.some(c=>c.id===offerta.mazzo.legend)&&cards.some(c=>c.id===offerta.mazzo.champion));
});


test('la vetrina abilita il pulsante solo con fondi sufficienti e mostra il possesso dopo l’acquisto',()=>{
  const base={nome:'Ada',iniziale:'jinx',mazzi:['jinx'],saldo:1000,risultati:[]};
  const carta={id:'l',nome:'Leggenda di prova',tipo:'Legend',domini:['Order']};
  const vetrina=offerte.map(o=>({...o,colore:'#ddd',mazzo:{...o.mazzo,champion:'c'}}));
  const carte={c:{...carta,id:'c',tipo:'Champion'},...Object.fromEntries(vetrina.map(o=>[o.mazzo.legend,carta]))};
  const mostra=profilo=>negozio({offerte:vetrina,profilo,carte});
  assert.match(mostra(base),/data-acquista="viktor" aria-label="Acquista mazzo · Viktor" *>/);
  assert.match(mostra({...base,saldo:999}),/data-acquista="viktor" aria-label="Fondi insufficienti · Viktor" disabled>/);
  assert.match(mostra(acquistaMazzo(base,'viktor',vetrina)),/data-acquista="viktor" aria-label="Già posseduto · Viktor" disabled>/);
});

test('il catalogo integrato accetta solo i sei precostruiti e usa illustrazioni locali', {skip:!existsSync(catalogo)},()=>{
  const fonte=JSON.parse(readFileSync(catalogo,'utf8'));
  const [primo,...altri]=fonte.decks;
  fonte.cards[0].artworkUrl='https://esempio.invalid/carta.webp';
  const integrato=preparaCatalogoIntegrato(fonte);
  assert.equal(integrato.mazzi.length,6);
  assert.ok(Object.values(integrato.carte).every(c=>!Object.hasOwn(c,'artworkUrl')));
  assert.throws(()=>preparaCatalogoIntegrato({...fonte,decks:[...altri,{...primo,nome:'Lista alterata',name:'Lista alterata'}]}),/sei precostruiti/);
  assert.throws(()=>preparaCatalogoIntegrato({...fonte,decks:[...altri]}),/sei precostruiti/);
});

test('tutte le carte dei precostruiti renderizzano da un atlante incluso', {skip:!existsSync(catalogo)},()=>{
  const {carte}=preparaCatalogoIntegrato(JSON.parse(readFileSync(catalogo,'utf8')));
  for(const carta of Object.values(carte)){
    const tavola=tavolaPrecostruita(carta.id);
    assert.ok(tavola,carta.nome);
    assert.ok(existsSync(new URL('..'+tavola.file,import.meta.url)),tavola.file);
    assert.ok(arteCarta(carta).includes('src="'+tavola.file+'"'),carta.nome);
  }
});
