import test from 'node:test';
import assert from 'node:assert/strict';
import {leggiAccount,salvaAccount,aggiungiAccount,accountAttivo,aggiornaAccount,faseAccesso,concludiIntroduzione} from '../src/profilo.js';
import {riscattaIniziale} from '../src/negozio.js';
import {ingresso,introduzione,sceltaMazzoIniziale} from '../src/vetrina.js';

test('un nuovo account riprende la fase salvata e gioca direttamente dopo il riscatto',()=>{
  let json=null;
  const disco={getItem:()=>json,setItem:(chiave,valore)=>{json=valore;}};
  let dati=leggiAccount(disco);
  assert.equal(faseAccesso(accountAttivo(dati)),'accesso');
  dati=aggiungiAccount(dati,{id:'ada',nome:'Ada',avatar:'maestra'});
  salvaAccount(disco,dati);
  const appenaCreato=accountAttivo(leggiAccount(disco));
  assert.equal(faseAccesso(appenaCreato),'introduzione');
  const presentato=concludiIntroduzione(appenaCreato);
  dati=aggiornaAccount(dati,presentato);
  salvaAccount(disco,dati);
  assert.equal(faseAccesso(accountAttivo(leggiAccount(disco))),'mazzo');
  const concluso=riscattaIniziale(presentato,'jinx',[{id:'jinx'}]);
  salvaAccount(disco,aggiornaAccount(dati,concluso));
  const avvio=accountAttivo(leggiAccount(disco));
  assert.equal(faseAccesso(avvio),'gioco');
  assert.equal(faseAccesso(avvio,true),'accesso');
  assert.equal(concludiIntroduzione(avvio),avvio);
});

test('gli account preesistenti saltano l’introduzione e mantengono il proprio mazzo',()=>{
  assert.equal(faseAccesso({id:'vecchio',iniziale:null}),'mazzo');
  assert.equal(faseAccesso({id:'vecchio',iniziale:'lux'}),'gioco');
});

test('accesso, benvenuto e scelta mazzo espongono comandi distinti',()=>{
  const porta=ingresso({profili:[],avatar:'maestra',nome:'',gestione:false});
  assert.match(porta,/id="crea-account"/);
  assert.match(porta,/id="accedi-account"/);
  assert.match(porta,/type="submit" disabled>Entra nel gioco/);
  assert.doesNotMatch(porta,/data-iniziale|conferma-iniziale|avanti-introduzione/);
  const scena=introduzione();
  for(const frase of ['Domina il tavolo','Colleziona e crea','Scala il ranking','avanti-introduzione'])
    assert.ok(scena.includes(frase),frase);
  assert.doesNotMatch(scena,/crea-account|conferma-iniziale/);
  const scelta=sceltaMazzoIniziale({offerte:[],carte:{},scelta:'',provvisorio:false});
  assert.match(scelta,/conferma-iniziale" disabled/);
  assert.doesNotMatch(scelta,/crea-account|avanti-introduzione/);
});
