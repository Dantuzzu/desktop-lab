import {preparaDati} from './data/carica.js';
import {offertePer} from './negozio.js';

export function preparaCatalogoIntegrato(fonte){
  const dati=preparaDati(fonte);
  if(dati.mazzi.length!==6||offertePer(dati.mazzi).length!==6)
    throw Error('Il catalogo integrato deve contenere i sei precostruiti del gioco.');
  for(const carta of Object.values(dati.carte))delete carta.artworkUrl;
  return dati;
}
