import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {creaRiproduttoreTracce,ordineCasuale,tracceMusicali} from '../src/playlist.js';
import {risorsaLocale,rispostaMusica} from '../src/risorse-locali.js';

test('la playlist contiene tre file MP3 locali con licenza documentata',()=>{
  assert.equal(tracceMusicali.length,3);
  const crediti=readFileSync(new URL('../src/musica/CREDITI.txt',import.meta.url),'utf8');
  for(const t of tracceMusicali){
    const risorsa=risorsaLocale(t.file);
    assert.equal(risorsa.tipo,'audio/mpeg');
    const dati=readFileSync(new URL('../'+risorsa.file,import.meta.url));
    assert.ok(dati.length>1000000,t.file);
    assert.ok(dati.subarray(0,3).toString()==='ID3'||dati[0]===255,t.file);
    assert.ok(crediti.includes(t.autore),t.autore);
    assert.ok(crediti.includes(t.licenza),t.licenza);
  }
  assert.equal(risorsaLocale('/src/musica/../server.js'),null);
});
test('l’ordine casuale esaurisce ogni giro ed evita la ripetizione tra due giri',()=>{
  const originali=['a','b','c'];
  const ultima='b';
  const ordine=ordineCasuale(originali,ultima,()=>0);
  assert.notEqual(ordine[0],ultima);
  assert.deepEqual([...ordine].sort(),originali);
  assert.deepEqual(ordineCasuale(['a'],'a',()=>0),['a']);
});

test('la playlist riprende dalla stessa traccia e prosegue dopo fine o errore',async()=>{
  const eventi={},fonti=[];
  const elemento={paused:true,ended:false,file:'',addEventListener:(e,fn)=>{eventi[e]=fn;},
    set src(file){fonti.push(file);this.file=file;this.ended=false;this.paused=true;},
    play(){this.paused=false;eventi.playing();return Promise.resolve();},
    pause(){this.paused=true;}};
  let esaurita=false;
  const tracce=[{file:'a'},{file:'b'},{file:'c'}];
  const player=creaRiproduttoreTracce({creaElemento:()=>elemento,tracce,casuale:()=>.999,assente:()=>{esaurita=true;}});
  player.imposta(true);
  await new Promise(setImmediate);
  assert.deepEqual(fonti,['a']);
  player.imposta(false);
  assert.equal(elemento.paused,true);
  player.imposta(true);
  await new Promise(setImmediate);
  assert.deepEqual(fonti,['a']);
  elemento.paused=true;
  eventi.ended();
  await new Promise(setImmediate);
  assert.deepEqual(fonti,['a','b']);
  eventi.error();
  await new Promise(setImmediate);
  assert.deepEqual(fonti,['a','b','c']);
  eventi.error();
  await new Promise(setImmediate);
  assert.equal(elemento.file,'a');
  eventi.error();
  assert.equal(esaurita,true);
});


test('i file musicali dichiarano la lunghezza e rispondono agli intervalli del lettore',()=>{
  const dati=Uint8Array.from([1,2,3,4,5]);
  const completo=rispostaMusica(dati);
  assert.equal(completo.status,200);
  assert.equal(completo.headers['Content-Length'],'5');
  const parziale=rispostaMusica(dati,'bytes=2-');
  assert.equal(parziale.status,206);
  assert.equal(parziale.headers['Content-Range'],'bytes 2-4/5');
  assert.deepEqual([...parziale.dati],[3,4,5]);
  assert.deepEqual([...rispostaMusica(dati,'bytes=-2').dati],[4,5]);
  assert.equal(rispostaMusica(dati,'bytes=10-20').status,416);
});
