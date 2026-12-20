import {getCodeFromDeck,getDeckFromCode} from './piltover-generato.js';
import {stampe,aliasRune} from './stampe-mazzi.js';
import {bozzaMazzo,erroriMazzoPersonale} from './editor-mazzi.js';

const codiceBase=codice=>codice.toUpperCase().replace(/[ABS*]$/,'');
export const stampaDi=carta=>Object.hasOwn(stampe,carta.id)?stampe[carta.id]:undefined;

export function importaCodiceMazzo(testo,id,carte){
  const codice=testo.trim().toUpperCase();
  if(!/^[A-Z2-7]{1,2048}={0,6}$/.test(codice))throw Error('Incolla un codice mazzo Piltover Archive valido.');
  let letto;
  try{letto=getDeckFromCode(codice);}catch{throw Error('Codice Piltover Archive illeggibile o in una versione non supportata.');}
  if(letto.sideboard.length)throw Error('Il codice contiene un mazzo di riserva, che qui non è supportato.');
  const indice=new Map(Object.values(carte).filter(c=>!c.pedina&&stampaDi(c)).map(c=>[codiceBase(stampaDi(c)),c]));
  function risolvi(codice){
    const base=codiceBase(codice), c=indice.get(aliasRune[base]??base);
    if(!c)throw Error('Carta assente dal catalogo locale: '+codice+'.');
    return c;
  }
  const m=bozzaMazzo(id);
  m.nome='Mazzo importato';
  if(letto.chosenChampion){
    const c=risolvi(letto.chosenChampion);
    if(c.tipo!=='Champion')throw Error('Il Campione indicato nel codice non è un Campione.');
    m.champion=c.id;
  }
  let copieCampione=0;
  const voci=[...letto.mainDeck,...(letto.additionalLegends??[]).map(cardCode=>({cardCode,count:1}))];
  for(const {cardCode,count} of voci){
    if(!Number.isInteger(count)||count<1||count>12)throw Error('Quantità non valida per '+cardCode+'.');
    const c=risolvi(cardCode);
    switch(c.tipo){
      case 'Legend':
        if(m.legend||count!==1)throw Error('Il mazzo deve contenere una sola Leggenda.');
        m.legend=c.id;
        break;
      case 'Battlefield':
        if(count!==1||m.campi.includes(c.id))throw Error('I campi di battaglia devono essere distinti.');
        m.campi.push(c.id);
        break;
      case 'Rune':
        m.rune[c.id]=(m.rune[c.id]??0)+count;
        break;
      default:
        if(c.id===m.champion)copieCampione+=count;
        else m.main[c.id]=(m.main[c.id]??0)+count;
    }
  }
  if(m.champion&&copieCampione>1)m.main[m.champion]=copieCampione-1;
  return m;
}

export function esportaCodiceMazzo(mazzo,carte,formato,collezione){
  const errori=erroriMazzoPersonale(mazzo,carte,formato,collezione);
  if(errori.length)throw Error(errori[0]);
  function stampa(id){
    const codice=stampaDi(carte[id]);
    if(!codice)throw Error('Codice di stampa non disponibile per '+carte[id].nome+'.');
    return codice;
  }
  const principale={...mazzo.main,[mazzo.champion]:(mazzo.main[mazzo.champion]??0)+1};
  const voci=[...Object.entries(principale),...Object.entries(mazzo.rune),
    ...(mazzo.campi??[]).map(id=>[id,1]),[mazzo.legend,1]];
  return getCodeFromDeck(voci.map(([id,count])=>({cardCode:stampa(id),count})),[],stampa(mazzo.champion));
}
