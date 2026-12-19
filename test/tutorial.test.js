import test from 'node:test';
import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import {arte,arteCarta} from '../src/art.js';
import {creaTutorial,partitaTutorial,mosseTutorial,giocaPassoTutorial} from '../src/tutorial.js';

test('il tutorial riproduce le mosse guidate usando il motore della partita',()=>{
  const t=creaTutorial();
  for(const [indice,passo] of t.passi.entries()){
    const {stato}=partitaTutorial(t,indice);
    const legali=t.motore.mosseLegali(stato);
    assert.deepEqual(mosseTutorial(legali,passo,true),[]);
    assert.deepEqual(mosseTutorial(legali,passo,false),passo.azione?[passo.azione]:[]);
    if(!passo.azione)continue;
    assert.equal(t.motore.giocatoreDiTurno(stato),0);
    const risultato=giocaPassoTutorial(stato,passo,passo.azione,t.motore);
    assert.equal(risultato.errore,undefined);
    // Dopo il passaggio del turno il bot prepara il secondo esercizio.
    if(passo.titolo!=='Passa il turno')assert.deepEqual(risultato.stato,t.passi[indice+1].stato);
    else assert.equal(risultato.stato.attivo,1);
  }
});

test('saltare o tornare indietro ripristina una copia indipendente del tavolo',()=>{
  const t=creaTutorial();
  const partenza=partitaTutorial(t,0).stato;
  const avanti=partitaTutorial(t,8).stato;
  assert.equal(avanti.fase,'combattimento');
  avanti.giocatori[0].mano.length=0;
  avanti.giocatori[0].canalizzate[0].pronta=true;
  const ripetizione=partitaTutorial(t,8).stato;
  assert.notDeepEqual(avanti,ripetizione);
  assert.deepEqual(ripetizione,t.passi[8].stato);
  assert.deepEqual(partitaTutorial(t,0).stato,partenza);
});

test('rune, schieramento, conquista, reazione e scontro hanno esiti osservabili',()=>{
  const t=creaTutorial();
  const prima=t.passi.find(p=>p.titolo==='Schiera la Guardia del ponte').stato;
  assert.deepEqual(prima.giocatori[0].canalizzate.map(r=>r.pronta),[true,true]);
  const dopo=t.passi.find(p=>p.titolo==='Vai al combattimento').stato;
  assert.deepEqual(dopo.giocatori[0].canalizzate.map(r=>r.pronta),[false,false]);
  assert.deepEqual(dopo.giocatori[0].base.map(u=>[u.id,u.pronto]),[['guardia',false],['esploratrice',true]]);
  const conquistato=t.passi.find(p=>p.titolo==='Chiudi la fase di combattimento').stato;
  assert.equal(conquistato.isole[0].controllo,0);
  assert.equal(conquistato.giocatori[0].punti,1);
  const reazione=t.passi.find(p=>p.titolo==='Risolvi la Reazione').stato;
  assert.deepEqual(reazione.catena.map(e=>e.fai),['scontro','carta']);
  const bersagli=t.passi.find(p=>p.titolo==='Scegli il bersaglio').stato;
  assert.equal(bersagli.scelta.validi.length,2);
  const scelta=t.passi.find(p=>p.titolo==='Scegli il bersaglio');
  const esito=giocaPassoTutorial(bersagli,scelta,scelta.azione,t.motore);
  assert.ok(esito.effettiVisivi.some(e=>e.tipo==='morte'&&e.uid===scelta.azione.bersaglio));
  const finale=t.passi.at(-1).stato;
  assert.deepEqual(finale.giocatori.map(g=>g.scarti),[['saetta'],['scorta','sentinella']]);
  assert.equal(finale.isole[0].unita[0].danni,2);
  assert.equal(finale.catena.length,0);
});

test('ogni carta didattica ha una tavola locale distinta e un ripiego senza rete',()=>{
  const {carte}=creaTutorial();
  assert.ok(statSync(new URL('../src/grafica/atlante-tutorial.jpg',import.meta.url)).size>0);
  const tavola=(c,variante)=>arteCarta(c,variante).match(/data-tavola="([0-9]+)"/)?.[1];
  const schede=Object.values(carte);
  const ritagli=schede.map(c=>tavola(c,0));
  assert.ok(ritagli.every(Boolean));
  assert.equal(new Set(ritagli).size,schede.length);
  for(const c of schede){
    assert.match(arteCarta(c),/src="\/src\/grafica\/atlante-tutorial\.jpg"/);
    assert.match(arte(c),/^<svg /);
    assert.doesNotMatch(arte(c),/https?:/);
  }
  assert.notEqual(tavola(carte.esploratrice,0),tavola(carte.esploratrice,1));
  assert.match(arte(carte.saetta),/data-composizione="folgore"/);
});
