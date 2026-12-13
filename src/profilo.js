import {economia,giornoLocale} from './economia.js';
import {collezioneVuota} from './collezione.js';

export const chiaveProfilo='tavolo-tcg.profilo.v1';
export const premioVittoria=economia.vittoria;

export function creaProfilo(nome){
  const pulito=typeof nome==='string'?nome.trim():'';
  if(!pulito||pulito.length>40)throw Error('Inserisci un nome da 1 a 40 caratteri.');
  return {versione:1,nome:pulito,saldo:0,risultati:[]};
}

export function leggiProfilo(archivio){
  const valore=archivio.getItem(chiaveProfilo);
  if(valore===null)return null;
  const profilo=JSON.parse(valore);
  if(profilo?.versione!==1||typeof profilo.nome!=='string'||!Number.isSafeInteger(profilo.saldo)||
      profilo.saldo<0||!Array.isArray(profilo.risultati))throw Error('Profilo locale non leggibile.');
  return profilo;
}

export function salvaProfilo(archivio,profilo){
  archivio.setItem(chiaveProfilo,JSON.stringify(profilo));
}

export function registraEsito(profilo,{id,avversario,vincitore,tutorial=false,data}){
  if(tutorial||![0,1].includes(vincitore)||profilo.risultati.some(r=>r.id===id))return profilo;
  if(!id||!avversario)throw Error('Identificativo o avversario della partita mancante.');
  const vinta=vincitore===0;
  const giorno=data?giornoLocale(data):undefined;
  const bonus=vinta&&giorno&&!profilo.risultati.some(r=>r.vinta&&r.giorno===giorno)?economia.primaVittoria:0;
  const premio=vinta?economia.vittoria+bonus:0;
  return {...profilo,saldo:profilo.saldo+premio,
    risultati:[...profilo.risultati,{id,avversario,vinta,...(giorno?{giorno,premio,bonus}:{})}]};
}

const gradi=[
  {nome:'Novizio',vinte:0},{nome:'Esploratore',vinte:3},{nome:'Veterano',vinte:10},{nome:'Maestro',vinte:20}
];
const indiceGrado=vinte=>gradi.findLastIndex(grado=>vinte>=grado.vinte);

export function riepilogoProfilo({risultati}){
  const avversari=new Map();
  let vinte=0;
  for(const {avversario,vinta} of risultati){
    if(!avversari.has(avversario))avversari.set(avversario,{avversario,giocate:0,vinte:0,perse:0});
    const voce=avversari.get(avversario);
    voce.giocate++;
    if(vinta){voce.vinte++;vinte++;}else voce.perse++;
  }
  const giocate=risultati.length;
  return {giocate,vinte,perse:giocate-vinte,percentuale:giocate?Math.round(vinte*100/giocate):0,
    grado:gradi[indiceGrado(vinte)].nome,
    avversari:[...avversari.values()].sort((a,b)=>b.giocate-a.giocate||a.avversario.localeCompare(b.avversario,'it'))};
}

export const euro=centesimi=>new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(centesimi/100);


export const chiaveAccount='tavolo-tcg.account.v2';
export const avatarDisponibili=['maestra','capitana','guardia','esploratrice','sentinella','scorta'];

export function leggiAccount(archivio){
  const valore=archivio.getItem(chiaveAccount);
  if(valore!==null){
    const dati=JSON.parse(valore);
    if(dati?.versione!==2||!Array.isArray(dati.profili))throw Error('Archivio degli account non leggibile.');
    return dati;
  }
  const precedente=leggiProfilo(archivio);
  return {versione:2,attivo:precedente?'precedente':null,profili:precedente?
    [{...precedente,id:'precedente',avatar:avatarDisponibili[0],mazzi:[],iniziale:null,collezione:collezioneVuota()}]:[]};
}

export const accountAttivo=dati=>dati.profili.find(p=>p.id===dati.attivo)??null;
export function attivaAccount(dati,id){
  if(!dati.profili.some(p=>p.id===id))throw Error('Profilo locale inesistente.');
  return {...dati,attivo:id};
}
export function aggiungiAccount(dati,{id,nome,avatar}){
  const base=creaProfilo(nome);
  if(!id||dati.profili.some(p=>p.id===id||p.nome.toLocaleLowerCase('it')===base.nome.toLocaleLowerCase('it')))
    throw Error('Esiste già un profilo con questo nome. Usa Accedi.');
  if(!avatarDisponibili.includes(avatar))throw Error('Avatar sconosciuto.');
  return {...dati,attivo:id,profili:[...dati.profili,{...base,id,avatar,mazzi:[],iniziale:null,introduzioneVista:false,collezione:collezioneVuota()}]};
}
export function aggiornaAccount(dati,profilo){
  if(!dati.profili.some(p=>p.id===profilo.id))throw Error('Profilo locale inesistente.');
  return {...dati,profili:dati.profili.map(p=>p.id===profilo.id?profilo:p)};
}
export function salvaAccount(archivio,dati){
  archivio.setItem(chiaveAccount,JSON.stringify(dati));
}

export function progressioneProfilo(vinte){
  const fascia=indiceGrado(vinte);
  const xp=vinte*50;
  const precedente=gradi[fascia].vinte*50;
  const prossimo=gradi[fascia+1];
  const successivo=prossimo?prossimo.vinte*50:null;
  return {xp,precedente,successivo,percentuale:successivo===null?100:Math.floor((xp-precedente)*100/(successivo-precedente))};
}


export function faseAccesso(profilo,gestione=false){
  if(!profilo||gestione)return 'accesso';
  if(profilo.iniziale)return 'gioco';
  return profilo.introduzioneVista===false?'introduzione':'mazzo';
}

export function concludiIntroduzione(profilo){
  return faseAccesso(profilo)==='introduzione'?{...profilo,introduzioneVista:true}:profilo;
}
