import {economia} from './economia.js';

export const nomiRarita=Object.freeze({comune:'Comune',nonComune:'Non comune',rara:'Rara',epica:'Epica/Mitica'});
const varianti=new Map([
  ['uncommon','nonComune'],['non comune','nonComune'],['non-comune','nonComune'],['noncomune','nonComune'],
  ['rare','rara'],['rara','rara'],['epic','epica'],['epica','epica'],['mythic','epica'],['mythical','epica'],
  ['mitica','epica'],['epica/mitica','epica'],['legendary','epica'],['showcase','epica']
]);
export const raritaDi=c=>varianti.get(String(c?.rarita??c?.rarity??'').trim().toLowerCase())??'comune';
export function collezioneVuota(){
  return {copie:{},jolly:{comune:0,nonComune:0,rara:0,epica:0},mazziAccreditati:[]};
}
export function copiePossedute(collezione,id){
  return Object.hasOwn(collezione?.copie??{},id)?collezione.copie[id]:0;
}
export function contenutoMazzo(mazzo,carte){
  const quantita=new Map();
  function conta(id,n){
    if(!id)return;
    if(!Object.hasOwn(carte,id))throw Error('Carta del mazzo assente dal catalogo: '+id);
    quantita.set(id,(quantita.get(id)??0)+n);
  }
  conta(mazzo.legend,1);
  conta(mazzo.champion,1);
  for(const zona of [mazzo.main,mazzo.rune])for(const [id,n] of Object.entries(zona??{}))conta(id,n);
  for(const id of mazzo.campi??[])conta(id,1);
  return [...quantita].map(([id,copie])=>({id,copie,rarita:raritaDi(carte[id])}));
}

// Unica funzione di accredito. I futuri pacchetti potranno fornire la stessa lista di voci.
export function accreditaCarte(collezione,contenuto){
  const copie={...collezione.copie},jolly={...collezione.jolly};
  for(const carta of contenuto){
    if(!carta.id||!Number.isSafeInteger(carta.copie)||carta.copie<1||!Object.hasOwn(nomiRarita,carta.rarita))
      throw Error('Voce della collezione non valida.');
    const totale=copiePossedute({copie},carta.id)+carta.copie;
    const sottoTetto=Math.min(economia.copieMassime,totale);
    Object.defineProperty(copie,carta.id,{value:sottoTetto,writable:true,enumerable:true,configurable:true});
    jolly[carta.rarita]+=totale-sottoTetto;
  }
  return {...collezione,copie,jolly};
}

export function accreditaMazzi(profilo,offerte){
  let collezione=profilo.collezione??collezioneVuota();
  const daAccreditare=offerte.filter(o=>profilo.mazzi.includes(o.id)&&o.contenuto&&!collezione.mazziAccreditati.includes(o.id));
  for(const o of daAccreditare){
    collezione=accreditaCarte(collezione,o.contenuto);
    collezione.mazziAccreditati=[...collezione.mazziAccreditati,o.id];
  }
  return collezione===profilo.collezione?profilo:{...profilo,collezione};
}

export function forgiaCarta(collezione,carta){
  if(!carta?.id)throw Error('Carta assente dal catalogo.');
  if(copiePossedute(collezione,carta.id)>=economia.copieMassime)throw Error('Possiedi già tre copie di questa carta.');
  const rarita=raritaDi(carta);
  if(!collezione.jolly[rarita])throw Error('Non hai Jolly di questa rarità.');
  const aggiornata=accreditaCarte(collezione,[{id:carta.id,copie:1,rarita}]);
  aggiornata.jolly[rarita]--;
  return aggiornata;
}
