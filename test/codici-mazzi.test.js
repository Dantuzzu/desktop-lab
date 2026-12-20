import test from 'node:test';
import assert from 'node:assert/strict';
import {getCodeFromDeck,getDeckFromCode} from '@piltoverarchive/riftbound-deck-codes';
import {esportaCodiceMazzo,importaCodiceMazzo} from '../src/codici-mazzi.js';
import {stampe,aliasRune} from '../src/stampe-mazzi.js';
import {immagineSicura} from '../src/art.js';
import {nomeImmagineRiot} from '../tools/cache-riot-locale.mjs';

const ids=Object.keys(stampe).slice(0,16);
const [legend,champion,runa,campo,...unita]=ids;
const carte=Object.fromEntries(ids.map((id,i)=>[id,{id,nome:'Scheda '+i,domini:['Order'],
  tipo:['Legend','Champion','Rune','Battlefield'][i]??'Unit'}]));
const collezione={copie:Object.fromEntries(ids.map(id=>[id,id===champion?4:3]))};
const lista={id:'originale',nome:'Guardia',legend,champion,campi:[campo],
  main:{[champion]:3,...Object.fromEntries(unita.map(id=>[id,3]))},rune:{[runa]:12}};

test('Un codice esportato è leggibile da Piltover Archive e conserva le copie del Campione',()=>{
  const codice=esportaCodiceMazzo(lista,carte,{},collezione);
  const decodificato=getDeckFromCode(codice);
  assert.equal(decodificato.chosenChampion,stampe[champion]);
  assert.equal(decodificato.mainDeck.find(v=>v.cardCode===stampe[champion]).count,4);
  assert.deepEqual(importaCodiceMazzo(codice,'nuovo',carte),{...lista,id:'nuovo',nome:'Mazzo importato'});
});

test('Il codice non aggira il possesso, i limiti o il catalogo locale',()=>{
  assert.throws(()=>importaCodiceMazzo('???','nuovo',carte),/Incolla un codice/);
  assert.throws(()=>importaCodiceMazzo('A','nuovo',carte),/illeggibile/);
  const genera=(main,side=[],scelto)=>getCodeFromDeck(main,side,scelto);
  assert.throws(()=>importaCodiceMazzo(genera([{cardCode:'RAD-999',count:1}]),'nuovo',carte),/Carta assente/);
  assert.throws(()=>importaCodiceMazzo(genera([],[{cardCode:stampe[runa],count:1}]),'nuovo',carte),/riserva/);
  assert.throws(()=>importaCodiceMazzo(genera([{cardCode:stampe[runa],count:13}]),'nuovo',carte),/Quantità/);
  assert.throws(()=>esportaCodiceMazzo(lista,carte,{copieMassime:3},collezione),/Voce non valida/);
  assert.throws(()=>esportaCodiceMazzo(lista,carte,{}, {copie:{}}),/Possiedi 0/);
});

test('Le ristampe delle rune puntano a stampe locali e la cache ammette solo file PNG dedicati',()=>{
  for(const originale of Object.values(aliasRune))assert.ok(Object.values(stampe).includes(originale));
  assert.equal(immagineSicura('/riot-locale/OGN-001.png'),'/riot-locale/OGN-001.png');
  assert.equal(nomeImmagineRiot('/riot-locale/OGN-001.png'),'OGN-001.png');
  for(const percorso of ['/riot-locale/../OGN-001.png','/riot-locale/OGN-001.svg','/riot-locale/%2E%2E/OGN-001.png']){
    assert.equal(nomeImmagineRiot(percorso),null);
    assert.equal(immagineSicura(percorso),null);
  }
});
