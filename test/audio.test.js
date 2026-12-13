import test from 'node:test';
import assert from 'node:assert/strict';
import {creaAudioGioco,impostazioniAudioPredefinite,leggiAudio,salvaAudio,suoniDellaMossa} from '../src/audio.js';

function banco(){
  const avvii=[],uscite=[],timer=new Map();
  let creati=0,prossimo=0;
  const contesto={currentTime:0,state:'suspended',destination:{},
    async resume(){this.state='running';},
    createGain(){
      const nodo={gain:{value:0,setTargetAtTime(v){this.value=v;},setValueAtTime(){},exponentialRampToValueAtTime(){}},
        connect(){},disconnect(){}};
      uscite.push(nodo);
      return nodo;
    },
    createOscillator(){return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},
      connect(){},disconnect(){},start(t){avvii.push(t);},stop(){}};}
  };
  return {contesto,avvii,uscite,timer,get creati(){return creati;},creaContesto(){creati++;return contesto;},
    pianifica(fn){timer.set(++prossimo,fn);return prossimo;},annulla(id){timer.delete(id);}};
}

test('le preferenze audio persistono, si normalizzano e partono spente',()=>{
  let valore=null;
  const archivio={getItem:()=>valore,setItem:(_,v)=>{valore=v;}};
  assert.deepEqual(leggiAudio(archivio),impostazioniAudioPredefinite);
  salvaAudio(archivio,{attivo:true,master:130,musica:11.2,effetti:-4});
  assert.deepEqual(leggiAudio(archivio),{attivo:true,master:100,musica:11,effetti:0});
  valore='{';
  assert.deepEqual(leggiAudio(archivio),impostazioniAudioPredefinite);
});

test('il mixer si sblocca su richiesta, separa i volumi e ferma il loop quando è silenziato',async()=>{
  const b=banco();
  const audio=creaAudioGioco({...b,iniziali:{attivo:true,master:80,musica:25,effetti:60}});
  audio.riproduci('clic');
  assert.equal(b.creati,0);
  assert.equal(await audio.sblocca(),true);
  assert.deepEqual(b.uscite.slice(0,3).map(n=>n.gain.value),[.8,.25,.6]);
  assert.equal(b.timer.size,1);
  assert.equal(b.avvii.length,7);
  await audio.sblocca();
  assert.equal(b.timer.size,1);
  b.contesto.currentTime=2.7;
  for(const fn of b.timer.values())fn();
  assert.equal(b.avvii.length,14);
  audio.imposta({musica:0});
  assert.equal(b.timer.size,0);
  audio.riproduci('bersaglio');
  assert.equal(b.avvii.length,16);
  audio.imposta({effetti:0,musica:30});
  const prima=b.avvii.length;
  audio.riproduci('carta');
  assert.equal(b.avvii.length,prima);
  audio.imposta({attivo:false});
  assert.equal(b.timer.size,0);
  assert.equal(b.uscite[0].gain.value,0);
});

test('un primo tentativo di avvio rifiutato non impedisce un nuovo sblocco',async()=>{
  const b=banco();
  b.contesto.resume=async()=>{throw Error('Interazione richiesta');};
  const audio=creaAudioGioco({...b,iniziali:{attivo:true}});
  assert.equal(await audio.sblocca(),false);
  assert.equal(b.timer.size,0);
  b.contesto.resume=async()=>{b.contesto.state='running';};
  assert.equal(await audio.sblocca(),true);
  assert.equal(b.timer.size,1);
});

test('le mosse e gli eventi generano segnali distinti e limitati al momento giusto',()=>{
  const prima={turno:1,fase:'principale',vincitore:null,giocatori:[{canalizzate:[],artefatti:[]}]};
  const esito=(stato={},effettiVisivi=[],eventi=[])=>({stato:{...prima,...stato},effettiVisivi,eventi});
  const suoni=(esito,azione)=>suoniDellaMossa(prima,esito,azione,{g:{tipo:'Gear'}});
  assert.deepEqual(suoni(esito({fase:'combattimento'}),{tipo:'avanza'}),['fase']);
  assert.deepEqual(suoni(esito({turno:2,fase:'ripristino'}),{tipo:'avanza'}),['turno']);
  assert.deepEqual(suoni(esito({giocatori:[{canalizzate:[{id:'r',pronta:true}],artefatti:[]}]})),['risorsa']);
  assert.deepEqual(suoni(esito(),{tipo:'attiva',id:'g'}),['artefatto']);
  assert.deepEqual(suoni(esito(),{tipo:'salpa'}),['attacco']);
  assert.deepEqual(suoni(esito(),{tipo:'scegli',bersaglio:'a'}),['bersaglio']);
  assert.deepEqual(suoni(esito({},[{tipo:'danno'},{tipo:'danno'},{tipo:'barriera'}])),['barriera','danno']);
  assert.deepEqual(suoni(esito({vincitore:0},[{tipo:'conquista'}])),['vittoria']);
  assert.deepEqual(suoni(esito({vincitore:1})),['sconfitta']);
  assert.deepEqual(suoni({errore:'Mossa non ammessa'}),[]);
});
