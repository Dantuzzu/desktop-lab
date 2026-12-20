import {preparaDati} from './data/carica.js';
import {stampe} from './stampe-mazzi.js';
import {offertePer} from './negozio.js';

export function preparaCatalogoIntegrato(fonte,immagini=[]){
  const dati=preparaDati(fonte);
  if(dati.mazzi.length!==6||offertePer(dati.mazzi).length!==6)
    throw Error('Il catalogo integrato deve contenere i sei precostruiti del gioco.');
  const disponibili=new Set(Array.isArray(immagini)?immagini:[]);
  for(const carta of Object.values(dati.carte)){
    const stampa=stampe[carta.id];
    if(stampa&&disponibili.has(stampa))carta.artworkUrl='/riot-locale/'+stampa+'.png';
    else delete carta.artworkUrl;
  }
  return dati;
}
