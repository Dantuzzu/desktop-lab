import test from 'node:test';
import assert from 'node:assert/strict';
import {creaProfilo,leggiProfilo,salvaProfilo,registraEsito,riepilogoProfilo,premioVittoria,euro} from '../src/profilo.js';

test('il profilo locale si crea, si salva e si rilegge senza catalogo',()=>{
  let json=null;
  const archivio={getItem:()=>json,setItem:(chiave,valore)=>{json=valore;}};
  assert.equal(leggiProfilo(archivio),null);
  const profilo=creaProfilo('  Anna  ');
  assert.throws(()=>creaProfilo('   '),/nome/);
  salvaProfilo(archivio,profilo);
  assert.deepEqual(leggiProfilo(archivio),profilo);
  assert.equal(profilo.nome,'Anna');
});

test('solo una vittoria conclusa accredita il premio e ogni partita conta una volta',()=>{
  const base=creaProfilo('Anna');
  const vinta={id:'a',avversario:'Bot',vincitore:0};
  assert.equal(registraEsito(base,{...vinta,tutorial:true}),base);
  assert.equal(registraEsito(base,{...vinta,vincitore:null}),base);
  const aggiornato=registraEsito(base,vinta);
  assert.equal(aggiornato.saldo,premioVittoria);
  assert.equal(registraEsito(aggiornato,vinta),aggiornato);
  const perso=registraEsito(aggiornato,{id:'b',avversario:'Marta',vincitore:1});
  assert.equal(perso.saldo,premioVittoria);
  assert.match(euro(perso.saldo),/1,00.*€/);
});

test('il profilo calcola il grado personale e ordina gli avversari per frequenza',()=>{
  const profilo=creaProfilo('Anna');
  const risultati=['Marta','Bot','Bot','Luigi','Bot'].map((avversario,i)=>({id:String(i),avversario,vinta:i<3}));
  const r=riepilogoProfilo({...profilo,risultati});
  assert.deepEqual([r.giocate,r.vinte,r.perse,r.percentuale,r.grado],[5,3,2,60,'Esploratore']);
  assert.deepEqual(r.avversari.map(a=>[a.avversario,a.giocate]),[['Bot',3],['Luigi',1],['Marta',1]]);
});
