import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {convertiRecordCarte} from './conversione.mjs';
import {preparaDati} from '../src/data/carica.js';

const radice=new URL('../',import.meta.url);
const leggi=async file=>JSON.parse(await readFile(new URL(file,radice),'utf8'));
const [{mazzi,registri},{keywords:dizionario,sinonimi},correzioni]=await Promise.all([
  leggi('user-import/precon/fonte.json'),leggi('user-import/keywords.json'),
  leggi('user-import/correzioni.json').then(d=>d.correzioni).catch(e=>{if(e.code==='ENOENT')return [];throw e;})
]);
if(mazzi.length!==6||new Set(mazzi.map(m=>m.chiave)).size!==6)throw Error('Servono le sei liste precostruite distinte.');
const perCodice=Map.groupBy(registri,r=>r.riftbound_id.toUpperCase().replace(/^([A-Z]+-[A-Z]?\d+[A-Z]?)-\d+$/,'$1'));
function trova(codice) {
  const varianti=perCodice.get(codice)??[];
  const principali=varianti.length===1?varianti:varianti.filter(r=>!r.metadata?.alternate_art&&!r.metadata?.overnumbered);
  if(principali.length!==1)throw Error('Stampa assente o ambigua: '+codice);
  return principali[0];
}

const componenti=mazzi.map(({nome,d})=>({nome,legenda:trova(d.leader).id,
  voci:Object.entries(d.deck).map(([codice,n])=>[trova(codice),Number(n)])}));
const record=new Map(componenti.flatMap(m=>m.voci.map(([r])=>[r.id,r])));
for(const r of registri)if(r.classification?.type==='Unit'&&r.classification?.supertype==='Token')record.set(r.id,r);
const {catalogo}=convertiRecordCarte([{file:'Precostruiti',dati:{cards:[...record.values()]}}],{dizionario,sinonimi,correzioni});
const {carte}=preparaDati(catalogo);
const decks=componenti.map(({nome,legenda,voci})=>{
  const mazzo={nome:nome+' (precon)',legend:legenda,main:{},rune:{},campi:[]};
  for(const [r,n] of voci){
    if(!Number.isSafeInteger(n)||n<1)throw Error(nome+' · Quantità non valida: '+r.name);
    const c=carte[r.id];
    if(!c)throw Error(nome+' · Carta non convertita: '+r.name);
    if(c.tipo==='Legend'){
      if(c.id!==legenda||n!==1)throw Error(nome+' · Leggenda inattesa.');
    }else if(c.tipo==='Battlefield'){
      if(n!==1)throw Error(nome+' · Campo duplicato: '+c.nome);
      mazzo.campi.push(c.id);
    }else if(c.tipo==='Rune')mazzo.rune[c.id]=n;
    else mazzo.main[c.id]=n;
  }
  const campione=Object.keys(mazzo.main).find(id=>carte[id].tipo==='Champion'&&carte[id].nome.startsWith(nome+' - '));
  if(!campione)throw Error(nome+' · Campione della lista non trovato.');
  mazzo.champion=campione;
  if(--mazzo.main[campione]===0)delete mazzo.main[campione];
  return mazzo;
});
const risultato={...catalogo,decks};
const validato=preparaDati(risultato);
const uscita=new URL('user-output/',radice);
await mkdir(uscita,{recursive:true});
await writeFile(new URL('precon-completi.json',uscita),JSON.stringify(risultato,null,2)+'\n');
console.log('Catalogo validato: '+validato.mazzi.length+' mazzi, '+Object.keys(validato.carte).length+' schede.');
