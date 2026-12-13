import {economia} from './economia.js';
import {accreditaMazzi,contenutoMazzo} from './collezione.js';

// Le offerte sono metadati commerciali. Carte, ritratto e lista arrivano dal catalogo.
const offerte=[
  ['jinx','69bc5bd4d308c64675ca87cc','#fb769c','Aggressivo · Scarti','Svuota la mano in fretta e usa gli scarti per alimentare nuove giocate e danni.'],
  ['viktor','69bc5bd5d308c64675ca87da','#52d4ed','Pedine · Catena','Crea Reclute, attiva artefatti e sfrutta le giocate nel turno avversario.'],
  ['annie','69bc5bd9d308c64675ca8826','#f68756','Incantesimi · Danni','Aumenta i danni di incantesimi e abilità per colpire più unità e liberare i campi.'],
  ['garen','69bc5bd9d308c64675ca882c','#f4bd6d','Unità · Difesa','Schiera unità resistenti e usa i rinforzi per contendere e tenere i campi.'],
  ['lux','69bc5bd9d308c64675ca882a','#ffe398','Incantesimi · Risorse','Riduci il costo degli incantesimi, accumula risorse dedicate e lancia magie costose.'],
  ['master-yi','69bc5bd9d308c64675ca8828','#97df9c','Duelli · Reazioni','Proteggi le unità isolate e scegli il momento giusto per un duello o un richiamo.']
];
export const prossimamente=['Bustine e pacchetti','Editor mazzi avanzato'];

export function offertePer(mazzi,carte){
  return offerte.flatMap(([id,leggenda,colore,tag,descrizione])=>{
    const mazzo=mazzi.find(m=>m.legend===leggenda&&m.nome.endsWith(' (precon)'));
    return mazzo?[{id,prezzo:economia.mazzo,colore,tag,descrizione,mazzo,categoria:'mazzo',
      ...(carte?{contenuto:contenutoMazzo(mazzo,carte)}:{})}]:[];
  });
}
export function statoOfferta(profilo,offerta){
  return profilo.mazzi.includes(offerta.id)?'posseduto':profilo.saldo>=offerta.prezzo?'disponibile':'fondi';
}
export function riscattaIniziale(profilo,id,offerte){
  if(profilo.iniziale)throw Error('Hai già riscattato il mazzo iniziale.');
  const offerta=offerte.find(o=>o.id===id);
  if(!offerta)throw Error('Scegli un mazzo iniziale disponibile.');
  return accreditaMazzi({...profilo,iniziale:id,mazzi:[...new Set([...profilo.mazzi,id])]},offerte);
}
export function acquistaMazzo(profilo,id,offerte){
  if(!profilo.iniziale)throw Error('Scegli prima il tuo mazzo iniziale.');
  const offerta=offerte.find(o=>o.id===id);
  if(!offerta)throw Error('Offerta non disponibile.');
  const stato=statoOfferta(profilo,offerta);
  if(stato==='posseduto')throw Error('Possiedi già questo mazzo.');
  if(stato==='fondi')throw Error('Il saldo virtuale non è sufficiente.');
  return accreditaMazzi({...profilo,saldo:profilo.saldo-offerta.prezzo,mazzi:[...profilo.mazzi,id]},offerte);
}
export function mazziUtilizzabili(mazzi,profilo){
  const bloccate=new Set(offertePer(mazzi).filter(o=>!profilo?.mazzi.includes(o.id)).map(o=>o.mazzo.legend));
  return mazzi.filter(m=>!m.nome.endsWith(' (precon)')||!bloccate.has(m.legend));
}
