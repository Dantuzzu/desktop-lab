import {validaMazzo} from './cards.js';
import {copiePossedute,contenutoMazzo} from './collezione.js';

export function bozzaMazzo(id,origine){
  return origine?{...structuredClone(origine),id,nome:origine.nome+' · Copia'}:
    {id,nome:'',legend:'',champion:'',main:{},rune:{},campi:[]};
}

export function erroriMazzoPersonale(mazzo,carte,formato,collezione){
  const nome=typeof mazzo?.nome==='string'?mazzo.nome.trim():'';
  const errori=nome&&nome.length<=60?[]:['Inserisci un nome da 1 a 60 caratteri.'];
  const {campi,...lista}=mazzo??{};
  const normale=campi?.length?{...lista,campi}:lista;
  const regole=validaMazzo(normale,carte,formato);
  if(regole.length)return errori.concat(regole);
  for(const voce of contenutoMazzo(normale,carte)){
    const c=carte[voce.id], richieste=c.tipo==='Rune'?1:voce.copie;
    if(copiePossedute(collezione,voce.id)<richieste)
      errori.push(c.nome+' · Possiedi '+copiePossedute(collezione,voce.id)+' copie, ne servono '+richieste+'.');
  }
  return errori;
}

export function registraMazzoPersonale(profilo,bozza,carte,formato){
  const errori=erroriMazzoPersonale(bozza,carte,formato,profilo.collezione);
  if(errori.length)throw Error(errori[0]);
  const mazzo={...structuredClone(bozza),nome:bozza.nome.trim()};
  if(!mazzo.campi?.length)delete mazzo.campi;
  return {...profilo,mazziPersonali:[...(profilo.mazziPersonali??[]).filter(m=>m.id!==mazzo.id),mazzo]};
}
