import {homedir} from 'node:os';
import {join} from 'node:path';
import {readdir} from 'node:fs/promises';

export const cartellaRiot=join(process.env.APPDATA??join(homedir(),'.local','share'),'Tavolo TCG','illustrazioni-riot');
const nomeStampa=/^(?:OGN|OGS|ARC|SFD|UNL|VEN|RAD)-(?:R\d{2}|SP\d+|\d{3})[abs]?\.png$/;

export function nomeImmagineRiot(percorso){
  if(!percorso.startsWith('/riot-locale/'))return null;
  const nome=percorso.slice('/riot-locale/'.length);
  return nomeStampa.test(nome)?nome:null;
}

export async function disponibiliRiot(cartella){
  if(!cartella)return [];
  try{
    const voci=await readdir(cartella,{withFileTypes:true});
    return voci.filter(v=>v.isFile()&&nomeStampa.test(v.name)).map(v=>v.name.slice(0,-4));
  }catch(e){if(e.code==='ENOENT')return [];throw e;}
}
