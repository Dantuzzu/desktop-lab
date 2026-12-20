import {readFile,mkdir,writeFile,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {stampe} from '../src/stampe-mazzi.js';
import {immagineSicura} from '../src/art.js';
import {cartellaRiot,disponibiliRiot} from './cache-riot-locale.mjs';

const presenti=new Set(await disponibiliRiot(cartellaRiot));
const mancanti=Object.values(stampe).filter(s=>!presenti.has(s));
if(!mancanti.length){
  console.log('Cache Riot completa ('+presenti.size+' immagini).');
  process.exit(0);
}
const galleria='https://content.publishing.riotgames.com/publishing-content/v2.0/public/channel/riftbound_website/list/riftbound_gallery_cards?locale=en_US&from=0&limit=2000';
async function scarica(url){
  const risposta=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:'error',headers:{'User-Agent':'Mozilla/5.0'}});
  if(!risposta.ok)throw Error('Risposta HTTP '+risposta.status);
  return risposta;
}
const fonte=process.argv[2]?JSON.parse(await readFile(process.argv[2],'utf8')):await (await scarica(galleria)).json();
const immagini=new Map(fonte.data.map(c=>[c.publicCode?.split('/')[0],c.cardImage?.url]));
await mkdir(cartellaRiot,{recursive:true});
let salvate=0;
for(let i=0;i<mancanti.length;i+=4){
  await Promise.all(mancanti.slice(i,i+4).map(async stampa=>{
    const finale=join(cartellaRiot,stampa+'.png'), tmp=finale+'.'+process.pid+'.tmp';
    try{
      const url=immagineSicura(immagini.get(stampa));
      if(!url?.endsWith('.png'))throw Error('Stampa PNG ufficiale assente.');
      const dati=Buffer.from(await (await scarica(url)).arrayBuffer());
      if(dati.length<24||dati.length>10_000_000||dati.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||
        dati.toString('ascii',12,16)!=='IHDR'||!dati.readUInt32BE(16)||!dati.readUInt32BE(20))
        throw Error('Immagine PNG non valida.');
      await writeFile(tmp,dati,{flag:'wx'});
      await rename(tmp,finale);
      salvate++;
    }catch(e){
      await rm(tmp,{force:true});
      console.error(stampa+' · '+e.message);
    }
  }));
}
console.log(salvate+' immagini aggiunte su '+mancanti.length+' mancanti. Cache: '+cartellaRiot);
if(salvate!==mancanti.length)process.exitCode=1;
