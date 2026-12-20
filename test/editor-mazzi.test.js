import test from 'node:test';
import assert from 'node:assert/strict';
import {bozzaMazzo,erroriMazzoPersonale,registraMazzoPersonale} from '../src/editor-mazzi.js';
import {leggiAccount,salvaAccount,accountAttivo} from '../src/profilo.js';

const carta=(nome,tipo,domini=['Order'])=>({nome,tipo,domini});
const unita=Object.fromEntries(Array.from({length:13},(_,i)=>['u'+i,carta('Unità '+i,'Unit')]));
const carte={...unita,l:carta('Leggenda','Legend'),c:carta('Campione','Champion'),
  rivale:carta('Campione rivale','Champion',['Fury']),r:carta('Runa','Rune'),f:carta('Campo','Battlefield',[])};
const formato={copieMassime:3};
const collezione={copie:{...Object.fromEntries(Object.keys(unita).map(id=>[id,3])),l:1,c:1,r:1,f:1}};
const profilo={id:'ada',collezione};
const lista={...bozzaMazzo('nuovo'),nome:' Guardia ',legend:'l',champion:'c',campi:['f'],
  main:Object.fromEntries(Object.keys(unita).map(id=>[id,3])),rune:{r:12}};

test('Il mazzo personale rispetta costruzione e possesso',()=>{
  const errori=m=>erroriMazzoPersonale(m,carte,formato,collezione).join(' ');
  assert.match(errori(bozzaMazzo('vuoto')),/Leggenda.*Campione.*40 a 60.*12 carte/);
  assert.equal(errori(lista),'');
  assert.match(errori({...lista,rune:{r:11}}),/12 carte/);
  assert.match(errori({...lista,champion:'rivale'}),/dominio della Leggenda/);
  assert.match(errori({...lista,main:{...lista.main,u0:4}}),/Voce non valida/);
  assert.match(errori({...lista,campi:['f','f']}),/campi diversi/);
  const copie={...collezione.copie,u0:2};
  assert.match(erroriMazzoPersonale(lista,carte,formato,{copie}).join(' '),/Possiedi 2 copie/);
});

test('Creare e modificare una copia conserva il precostruito e isola i profili',()=>{
  const copia=bozzaMazzo('copia',lista);
  copia.main.u0=1;
  assert.equal(lista.main.u0,3);
  assert.throws(()=>registraMazzoPersonale(profilo,copia,carte,formato),/40 a 60/);
  const nuovo=registraMazzoPersonale(profilo,lista,carte,formato);
  const modificato=registraMazzoPersonale(nuovo,{...lista,nome:'Guardia II'},carte,formato);
  const altro={id:'altro'};
  let salvato;
  const archivio={setItem:(_,v)=>{salvato=v;},getItem:()=>salvato};
  salvaAccount(archivio,{versione:2,attivo:'ada',profili:[modificato,altro]});
  const dati=leggiAccount(archivio);
  assert.equal(accountAttivo(dati).mazziPersonali.length,1);
  assert.equal(accountAttivo(dati).mazziPersonali[0].nome,'Guardia II');
  assert.equal(nuovo.mazziPersonali[0].nome,'Guardia');
  assert.equal(dati.profili[1].mazziPersonali,undefined);
});
