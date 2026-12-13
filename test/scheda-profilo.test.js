import test from 'node:test';
import assert from 'node:assert/strict';
import {creaProfilo,progressioneProfilo,registraEsito} from '../src/profilo.js';
import {datiSchedaProfilo,schedaProfilo} from '../src/scheda-profilo.js';

test('la barra XP segue le soglie del grado senza cambiare l’economia',()=>{
  assert.deepEqual(progressioneProfilo(2),{xp:100,precedente:0,successivo:150,percentuale:66});
  assert.deepEqual(progressioneProfilo(3),{xp:150,precedente:150,successivo:500,percentuale:0});
  assert.deepEqual(progressioneProfilo(20),{xp:1000,precedente:1000,successivo:null,percentuale:100});
});

test('la scheda conta soltanto le carte distinte del catalogo corrente e i mazzi disponibili',()=>{
  const base={...creaProfilo('Ada'),mazzi:['a','vecchio'],
    collezione:{copie:{c1:3,c2:1,vecchia:3},jolly:{comune:4,nonComune:0,rara:1,epica:0}}};
  const profilo=registraEsito(base,{id:'p',avversario:'Bot',vincitore:0,data:new Date(2026,11,13,12)});
  const carte={c1:{},c2:{},c3:{}}, offerte=[{id:'a'},{id:'b'}];
  const dati=datiSchedaProfilo(profilo,carte,offerte);
  assert.deepEqual(dati.completamento,{possedute:2,totale:3,percentuale:67});
  assert.deepEqual(dati.mazzi,{posseduti:1,totale:2});
  assert.equal(dati.ultimo.bonus,100);
  const html=schedaProfilo(profilo,carte,offerte,'',String);
  assert.match(html,/Avversari più affrontati/);
  assert.match(html,/Ultimo incontro/);
  assert.match(html,/13\/12\/2026/);
  assert.match(html,/bonus giornaliero/);
});
