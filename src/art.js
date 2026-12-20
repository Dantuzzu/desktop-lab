import {tavolaPrecostruita} from './tavole-precostruiti.js';

import { ritrattoLux, ritrattoStudioso, poroSullaNeve, fratturaPrismatica, cieloDiComete, pianoInterrotto } from './illustrazioni.js';

const colori={
  Fury:['#48203b','#db6548','#ffdd8a'], Calm:['#153d51','#53b4c6','#e8f4dc'],
  Body:['#343453','#bd8857','#ffe8a3'], Mind:['#24265c','#7d81cc','#f2dfff'],
  Order:['#20473a','#86b176','#fff0ba'], Chaos:['#492758','#d97c9b','#ffc8a7'],
  neutro:['#213548','#82a7a5','#f5e5bb']
};
const cache=new WeakMap();

export function immagineSicura(riferimento){
  if(typeof riferimento!=='string')return null;
  if(/^\/riot-locale\/(?:OGN|OGS|ARC|SFD|UNL|VEN|RAD)-(?:R\d{2}|SP\d+|\d{3})[abs]?\.png$/.test(riferimento))return riferimento;
  if(/^\/illustrazioni\/[a-zA-Z0-9][a-zA-Z0-9_-]*\.(?:png|jpe?g|webp|avif)$/.test(riferimento))return riferimento;
  try {
    const url=new URL(riferimento);
    if(url.origin!=='https://cmsassets.rgpub.io'||url.username||url.password||
      !/^\/sanity\/images\/dsfx7636\/game_data_live\/[a-f0-9]+-\d+x\d+\.(?:png|jpe?g|webp)$/.test(url.pathname))return null;
    return url.origin+url.pathname;
  } catch {return null;}
}

function generatore(c){
  let n=2166136261;
  for(const v of JSON.stringify([c.id,c.nome,c.titolo,c.tipo,c.domini,c.sottotipi,c.pedina,c.reazione,c.rarita])){
    n=Math.imul(n^v.codePointAt(0),16777619);
  }
  return (a,b)=>{
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return a+Math.floor(n/4294967296*(b-a+1));
  };
}

function soggetto(c){
  const nome=(c.nome??'').toLowerCase();
  const sottotipi=(c.sottotipi??[]).map(v=>v.toLowerCase());
  if(nome.startsWith('lux - '))return ['incantatrice-santuario','ritratto-in-controluce',ritrattoLux];
  if(c.tipo==='Unit'&&/lecturing|studios|docente/.test(nome))return ['studioso','biblioteca',ritrattoStudioso];
  if(c.pedina&&(/recruit|recluta/.test(nome)||sottotipi.some(v=>['recruit','recluta'].includes(v))))
    return ['recluta','sentiero-e-scudo',recluta];
  if(c.pedina&&/sprite|spirito|spirit/.test(nome))
    return ['spirito-silvestre','radura-luminosa',spirito];
  if(sottotipi.includes('poro'))return ['poro-neve','creatura-in-primo-piano',poroSullaNeve];
  if(c.tipo==='Spell'){
    if(/comet|cometa|meteora/.test(nome))return ['meteora','cielo-incendiato',casuale=>cieloDiComete(casuale,false)];
    if(/firestorm|barrage|sciame|tempesta/.test(nome))return ['sciame','cielo-incendiato',casuale=>cieloDiComete(casuale,true)];
    if(/spark|blast of power|raggio|prisma/.test(nome))return ['prisma','raggi-obliqui',fratturaPrismatica];
    if(/saetta|fulmine|lightning/.test(nome))return ['folgore','impatto-diagonale',folgore];
    if(c.reazione)return ['intercetto','scudo-in-prospettiva',pianoInterrotto];
    const infligge=c.effetti?.some(e=>e.azioni.some(a=>a.tipo==='INFLIGGI_DANNI'));
    return [infligge?'impatto':'sortilegio','diagramma',infligge?casuale=>cieloDiComete(casuale,true):fratturaPrismatica];
  }
  if(c.tipo==='Rune')return ['sigillo-runico','incisione',sigilloRunico];
  if(c.tipo==='Gear'||sottotipi.some(v=>['mech','costrutto'].includes(v)))return ['costrutto-officina','reliquia',officina];
  if(c.tipo==='Battlefield')return ['rovine','veduta',rovine];
  if(c.tipo==='Legend'||c.tipo==='Champion')return ['eroe','primo-piano',eroe];
  if(sottotipi.some(v=>['bird','dragon','uccello','drago'].includes(v)))return ['creatura-alata','volo',creaturaAlata];
  if(c.pedina)return ['creatura-evocata','figura-in-volo',creaturaAlata];
  const scene=[
    ['viandante','scena',eroe],['custode-astrale','controluce',custode],
    ['esploratrice','rovine',esploratrice],['creatura-alata','volo',creaturaAlata]
  ];
  return scene[generatore(c)(0,scene.length-1)];
}

function punti(casuale,chiaro){
  return '<g fill="'+chiaro+'">'+Array.from({length:26},()=>{
    const x=casuale(3,416),y=casuale(10,253);
    return '<circle cx="'+x+'" cy="'+y+'" r="'+casuale(1,2)+'" opacity=".'+casuale(2,7)+'"/>';
  }).join('')+'</g>';
}

function folgore(casuale,medio,chiaro,scuro){
  const x=casuale(139,233),y=casuale(174,209);
  const tratto='M430 -12L306 69 319 91 250 112 257 136 '+x+' '+y;
  const rami=Array.from({length:11},()=>'<path d="M'+x+' '+y+'l'+casuale(-160,160)+' '+casuale(-55,46)+
    '" stroke="'+chiaro+'" opacity=".65" stroke-width="'+casuale(1,3)+'"/>').join('');
  return '<rect width="420" height="268" fill="'+scuro+'"/><path d="M0 125Q120 28 420 140L420 0H0Z" fill="'+medio+'"/>'+
    '<path d="M0 239L85 198 127 220 180 189 252 211 300 170 420 220V268H0Z" fill="'+medio+'"/>'+
    '<path d="'+tratto+'" fill="none" stroke="'+medio+'" stroke-width="23" opacity=".8"/>'+
    '<path d="'+tratto+'" fill="none" stroke="'+chiaro+'" stroke-width="6"/>'+rami+punti(casuale,chiaro);
}

function paesaggio(casuale,medio,chiaro,scuro){
  const soleX=casuale(38,380),soleY=casuale(32,82),raggio=casuale(19,38);
  const luce=Array.from({length:5},(_,i)=>'<circle cx="'+soleX+'" cy="'+soleY+'" r="'+(raggio+i*11)+
    '" fill="'+chiaro+'" opacity="'+(i===0?.81:.08)+'"/>').reverse().join('');
  const profili=Array.from({length:13},(_,i)=>(i*38-18)+','+casuale(94,147)).join(' ');
  const creste=Array.from({length:10},(_,i)=>(i*49-12)+','+casuale(65,158)).join(' ');
  return '<rect width="420" height="268" fill="'+medio+'"/><path d="M0 0H420V107Q245 53 0 123Z" fill="'+chiaro+'" opacity=".65"/>'+
    luce+'<polygon points="'+profili+' 440,269 0,269" fill="'+scuro+'" opacity=".35"/>'+
    '<polygon points="'+creste+' 430,269 0,269" fill="'+scuro+'"/>'+
    '<path d="M0 206L105 157 158 187 224 145 298 181 420 150V268H0Z" fill="'+medio+'"/>'+
    '<path d="M0 246Q73 167 167 182Q239 192 408 144Q342 208 186 215L109 268Z" fill="'+chiaro+'" opacity=".87"/>'+
    '<path d="M0 251L97 239 138 249 210 214 317 217 420 185V268H0Z" fill="'+scuro+'" opacity=".68"/>'+
    Array.from({length:22},()=>{
      const x=casuale(0,420),y=casuale(218,268),l=casuale(8,29);
      return '<path d="M'+x+' '+y+'l'+l+' -3" stroke="'+chiaro+'" opacity=".24" stroke-width="'+casuale(1,2)+'"/>';
    }).join('')+punti(casuale,chiaro);
}

function officina(casuale,medio,chiaro,scuro){
  const assi=Array.from({length:6},(_,i)=>'<path d="M'+(i*74-12)+' 0l41 0 -16 268h-15Z" fill="'+
    (i%2?medio:scuro)+'" opacity=".58"/>').join('');
  const x=casuale(133,287), y=casuale(99,148);
  return '<rect width="420" height="268" fill="'+scuro+'"/>'+assi+
    '<path d="M0 201L420 147V268H0Z" fill="'+medio+'"/><path d="M0 232L420 164" stroke="'+chiaro+'" opacity=".65" stroke-width="4"/>'+
    '<g transform="translate('+x+' '+y+')"><path d="M-89 59-66 37-54-16-26-52 40-48 61-19 73 35 93 55 74 75-75 76Z" fill="'+scuro+'" stroke="'+chiaro+'" stroke-width="4"/>'+
    '<path d="M-54-16-26-52 40-48 22-18-20 1Z M-66 37-54-16-31 13-38 49Z M39 14 61-19 73 35 57 56Z" fill="'+medio+'"/>'+
    '<circle r="31" fill="'+medio+'" stroke="'+chiaro+'" stroke-width="3"/><circle r="19" fill="'+chiaro+'"/><path d="M0-15L10 0 0 15-10 0Z" fill="'+scuro+'"/></g>'+punti(casuale,chiaro);
}

function eroe(casuale,medio,chiaro,scuro){
  const x=casuale(129,286),verso=casuale(0,1)?1:-1,alto=casuale(81,117);
  return paesaggio(casuale,medio,chiaro,scuro)+'<path d="M25 0L201 268H261L92 0Z" fill="'+chiaro+'" opacity=".4"/>'+
    '<g transform="translate('+x+' '+alto+') scale('+verso+' 1)"><path d="M-110 172Q-103 91-50 67L-33 42-38 4-24-30 21-40 53-18 59 19 29 47 43 70Q86 96 114 172Z" fill="'+scuro+'" stroke="'+chiaro+'" stroke-width="2"/>'+
    '<path d="M-103 172-82 109-49 72-21 94-39 167Z M31 72 62 91 96 153 38 172 9 121Z M-27 4-19-24 20-30 42-17 49 12 21 41-9 24Z" fill="'+medio+'"/>'+
    '<path d="M-29-8-4-24 31-23 42-9 22-4Z M-65 104-42 85-22 98-57 122Z M31 83 63 102 73 118 39 111Z" fill="'+chiaro+'"/>'+
    '<path d="M-12 8l12-3m20-1 12-4M-3 89l21 24-19 23-22-27Z" fill="none" stroke="'+chiaro+'" stroke-width="4"/></g>';
}

function creaturaAlata(casuale,medio,chiaro,scuro){
  const x=casuale(142,281);
  return '<rect width="420" height="268" fill="'+medio+'"/><path d="M0 109L420 5V48L0 164Z M0 223L420 96V124L0 250Z" fill="'+chiaro+'" opacity=".55"/>'+
    '<g transform="translate('+x+' 127)"><path d="M-149 37Q-116-69-27-33L2-12 35-30Q74-75 132-60L108-45 89-11 60 15 34 31 16 81-1 58-19 34-56 24-89 35Z" fill="'+scuro+'"/>'+
    '<path d="M-143 22Q-113-53-40-26L-6-10-49 2-82 23Z M36-14Q75-66 124-57L86-38 77-11 52 13Z M-17 12 10-10 38-15 58-1 23 25 12 62-4 30Z" fill="'+medio+'"/>'+
    '<path d="M-117 4-94-24-70-21-99 4Z M72-32 99-50 118-54 98-38Z M15 0 35-8 43-4 31 7Z" fill="'+chiaro+'"/></g>'+punti(casuale,chiaro);
}

function rovine(casuale,medio,chiaro,scuro){
  const colonne=Array.from({length:7},(_,i)=>{
    const x=i*68-15,y=casuale(24,105);
    return '<path d="M'+x+' 235V'+y+'l24 -9 12 11v218Z" fill="'+(i%2?medio:scuro)+'"/>'+
      '<path d="M'+(x+3)+' 212V'+(y+6)+'l5 -2v126Z" fill="'+chiaro+'" opacity=".32"/>';
  }).join('');
  return paesaggio(casuale,medio,chiaro,scuro)+colonne;
}

function sigilloRunico(casuale,medio,chiaro,scuro){
  const x=casuale(142,275),y=casuale(97,151),rotazione=casuale(-24,24);
  const anelli=[48,66,92,122].map((r,i)=>'<circle r="'+r+'" fill="none" stroke="'+chiaro+
    '" opacity="'+(.74-i*.15)+'" stroke-width="'+(i===0?4:1)+'" stroke-dasharray="'+(i===2?'5 9':'none')+'"/>').join('');
  const iscrizioni=Array.from({length:12},(_,i)=>'<path transform="rotate('+(i*30)+
    ')" d="M-5-105h10l-5-12Z" fill="'+(casuale(0,1)?chiaro:medio)+'"/>').join('');
  return '<rect width="420" height="268" fill="'+scuro+'"/>'+punti(casuale,chiaro)+
    '<g transform="translate('+x+' '+y+') rotate('+rotazione+')"><circle r="82" fill="'+medio+'" opacity=".32"/>'+
    anelli+iscrizioni+'<path d="M0-40 29-8 20 33-24 34-32-3Z" fill="'+medio+'" stroke="'+chiaro+
    '" stroke-width="3"/><path d="M2-24-11 0 7 0-5 24 20-6 2-6Z" fill="'+chiaro+'"/></g>';
}

function custode(casuale,medio,chiaro,scuro){
  return sigilloRunico(casuale,medio,chiaro,scuro)+
    '<path d="M117 268q10-70 66-95l7-21-19-26 8-33 34-21 34 24 3 35-20 23 10 21q55 23 70 93Z" fill="'+scuro+'" stroke="'+chiaro+'" stroke-width="3"/>'+
    '<path d="M178 108l35-22 29 21-4 18-21 10-30-13Z M146 226l33-35 22 17-28 40Z M231 203l21-12 34 36-25 16Z" fill="'+medio+'"/>'+
    '<path d="M187 114l22 4 25-7m-22 86v52" fill="none" stroke="'+chiaro+'" stroke-width="4"/>';
}

function esploratrice(casuale,medio,chiaro,scuro){
  const x=casuale(118,265);
  return rovine(casuale,medio,chiaro,scuro)+'<g transform="translate('+x+' 84)">'+
    '<path d="M0 49q-25-38 0-49 21-10 34 10l-1 35 33 33-17 68-13 34H-6l18-62-49 38-42 9 2-20 38-30 20-56Z" fill="'+scuro+'" stroke="'+chiaro+'" stroke-width="3"/>'+
    '<path d="M-18 60q-10 30-74 49l36-5-29 34q81-20 103-61Z M-1 49 18 2 31 16 26 44 14 54Z" fill="'+medio+'"/>'+
    '<path d="M72 40 51 176 M63 69q55 26-11 85L63 69Z M9 21l18-4" fill="none" stroke="'+chiaro+'" stroke-width="3"/></g>';
}

function recluta(casuale,medio,chiaro,scuro){
  const x=casuale(142,271),alto=casuale(74,114),verso=casuale(0,1)?1:-1;
  const emblemi=['M35 100l13 17 13-17-13-19Z','M32 107l16-25 16 25Z','M37 87h22v22H37Z'];
  const stemma=emblemi[casuale(0,2)];
  return paesaggio(casuale,medio,chiaro,scuro)+
    '<g transform="translate('+x+' '+alto+') scale('+verso+' 1)">'+
    '<path d="M-88 168q25-77 54-126l-3-31 31-31 34 14 12 39-16 24 61 85-22 26Z" fill="'+scuro+'" stroke="'+chiaro+'" stroke-width="2"/>'+
    '<path d="M-29 17L-5-13 25 0l11 25-42-10Z M-34 46l27 9 23 70-32 31-31-54Z" fill="'+medio+'"/>'+
    '<path d="M13 85q42-27 79-2l-5 51q-12 22-38 35-27-15-34-36Z" fill="'+medio+'" stroke="'+chiaro+'" stroke-width="4"/>'+
    '<path d="'+stemma+'" fill="'+chiaro+'"/><path d="M-66 153L-62-4l-7-25 12 8 8 24-9 149Z" fill="'+chiaro+'"/></g>';
}

function spirito(casuale,medio,chiaro,scuro){
  const x=casuale(138,278),y=casuale(90,145),ampiezza=casuale(106,134);
  const scintille=Array.from({length:20},()=>{
    const dx=casuale(-160,160),dy=casuale(-92,105),r=casuale(1,5);
    return '<circle cx="'+dx+'" cy="'+dy+'" r="'+r+'" fill="'+chiaro+'" opacity=".65"/>';
  }).join('');
  return rovine(casuale,medio,chiaro,scuro)+
    '<g transform="translate('+x+' '+y+')"><ellipse rx="101" ry="78" fill="'+chiaro+'" opacity=".22"/>'+
    '<path d="M0 13Q-'+ampiezza+' -20 -99 -70Q-24 -63 0 1Q60 -102 '+ampiezza+' -68Q93 -11 0 30Z" fill="'+chiaro+'" opacity=".76"/>'+
    '<path d="M-23 20Q-11-18 17-11Q51 2 17 34L-4 64-35 77Q-17 42-23 20Z" fill="'+scuro+'" stroke="'+chiaro+'" stroke-width="3"/>'+
    '<path d="M-7 11l10-4m9 1 11 4M-74 26q43-45 73-16 39 23 101-26" fill="none" stroke="'+chiaro+'" stroke-width="3"/>'+
    scintille+'</g>';
}

export function arte(c){
  if(cache.has(c))return cache.get(c);
  const casuale=generatore(c);
  const [scuro,medio,chiaro]=colori[c.domini?.[0]]??colori.neutro;
  const [composizione,inquadratura,disegna]=soggetto(c);
  const raro=['rare','epic','showcase','rara','epica'].includes(String(c.rarita??'').toLowerCase());
  let contenuto;
  if(disegna===ritrattoLux)contenuto=disegna(casuale,chiaro,c.tipo==='Legend');
  else if(disegna===fratturaPrismatica)contenuto=disegna(casuale,chiaro);
  else contenuto=disegna(casuale,medio,chiaro,scuro);
  const risultato='<svg class="arte" data-composizione="'+composizione+'" data-inquadratura="'+inquadratura+
    '" viewBox="0 0 420 268" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+contenuto+
    (raro?'<path d="M12 50L12 12 50 12 M370 256H408V218" stroke="'+chiaro+'" stroke-width="2" fill="none"/>':'')+'</svg>';
  cache.set(c,risultato);
  return risultato;
}

const tavoleOfficina=new Map([
  ['presidio',2],['guida',1],['ricognitore',6],['sentinella',0],
  ['corriere',8],['onda',3],['lanterna',7],['runa-crinale',5]
]);
const tavoleTutorial=new Map([
  ['maestra',0],['capitana',4],['guardia',2],['esploratrice',3],
  ['sentinella',1],['scorta',5],['saetta',6],['runa',7]
]);
function riquadroLocale(c,variante){
  const tavola=tavolaPrecostruita(c.id);
  if(tavola)return '<img class="tavola-carta" style="--riquadro:'+tavola.riquadro+
    '" src="'+tavola.file+'" alt="" loading="lazy" decoding="async">';
  let scelta;
  let atlante='atlante-collaudo';
  if(c.set==='tutorial'){
    atlante='atlante-tutorial';
    scelta=tavoleTutorial.get(c.id);
    if(c.id==='esploratrice'&&Math.abs(variante)%2===1)scelta=8;
  }
  if(c.set==='officina')scelta=tavoleOfficina.get(c.id);
  if(c.set==='test'&&(!c.id||['l','c','u','s','r','rc'].includes(c.id))){
    const alterna=Math.abs(variante)%2===1;
    scelta={Legend:2,Champion:1,Unit:alterna?6:0,Spell:alterna?7:3,Battlefield:8}[c.tipo];
    if(c.tipo==='Rune')scelta=c.domini?.[0]==='Calm'?5:4;
  }
  if(scelta===undefined)return '';
  const x=scelta%3*512+2,y=Math.floor(scelta/3)*341+2;
  return '<img class="tavola-carta" data-tavola="'+scelta+'" style="--riquadro:xywh('+x+'px '+y+'px 508px 337px)" '+
    'src="/src/grafica/'+atlante+'.jpg" alt="" loading="lazy" decoding="async">';
}

export function arteCarta(c,variante=0){
  const url=immagineSicura(c.artworkUrl);
  const orizzontale=c.orientamento==='landscape'||c.tipo==='Battlefield';
  const scansione=url?.startsWith('https://')||url?.startsWith('/riot-locale/');
  return '<span class="visuale-carta'+(scansione?' stampa-scansione':'')+(orizzontale?' stampa-orizzontale':'')+'" aria-hidden="true">'+arte(c)+riquadroLocale(c,variante)+
    (url?'<img class="stampa-carta" src="'+url+'" alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async">':'')+'</span>';
}

export function gestisciImmagini(elemento){
  const classe=img=>img.matches?.('.stampa-carta')?'stampa-pronta':img.matches?.('.tavola-carta')?'tavola-pronta':null;
  const ripiega=(img,stato)=>{
    img.parentElement?.classList.remove(stato);
    img.remove();
  };
  elemento.addEventListener('load',({target:img})=>{
    const stato=classe(img);
    if(!stato)return;
    if(img.naturalWidth>0&&img.naturalHeight>0)img.parentElement?.classList.add(stato);
    else ripiega(img,stato);
  },true);
  elemento.addEventListener('error',({target:img})=>{
    const stato=classe(img);
    if(stato)ripiega(img,stato);
  },true);
}

const orizzonti=[
  {id:'campo-generico-1',nome:'Picco dei venti',tipo:'Battlefield',domini:[]},
  {id:'campo-generico-2',nome:'Piazza del sole',tipo:'Battlefield',domini:[]},
  {id:'campo-generico-3',nome:'Piazza del raccolto',tipo:'Battlefield',domini:[]}
];

export function panorama(i){return arteCarta(orizzonti[i]??orizzonti[0]);}
