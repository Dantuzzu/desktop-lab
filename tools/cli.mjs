import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertiRecordCarte, convertiRecordMazzi } from './conversione.mjs';

const progetto=fileURLToPath(new URL('../',import.meta.url));
const parse=s=>JSON.parse(s.replace(/^\uFEFF/,''));
async function leggiCartella(dir,formati){
  await mkdir(dir,{recursive:true});
  const voci=(await readdir(dir,{withFileTypes:true}))
    .filter(x=>x.isFile()&&formati.includes(extname(x.name).toLowerCase()))
    .sort((a,b)=>a.name.localeCompare(b.name,'it'));
  return Promise.all(voci.map(async({name:file})=>{
    try {
      const contenuto=await readFile(join(dir,file),'utf8');
      return extname(file).toLowerCase()==='.json'?{file,dati:parse(contenuto)}:{file,testo:contenuto.replace(/^\uFEFF/,'')};
    } catch(e) {return {file,errore:e.message};}
  }));
}
async function salva(dir,nome,dati){
  const temporaneo=join(dir,'.'+nome+'.'+randomUUID()+'.tmp');
  try {
    await writeFile(temporaneo,JSON.stringify(dati,null,2)+'\n',{flag:'wx'});
    await rename(temporaneo,join(dir,nome));
  } finally {await rm(temporaneo,{force:true});}
}

export async function esegui(comando,radice=progetto){
  const input=join(radice,'user-import'), output=join(radice,'user-output');
  await mkdir(output,{recursive:true});
  if(comando==='cards'){
    const file=await leggiCartella(join(input,'cards'),['.json']);
    if(!file.length)throw Error('Metti almeno un file JSON in user-import/cards e riprova.');
    const {dizionario,sinonimi}=await readFile(join(input,'keywords.json'),'utf8').then(t=>{
      const d=parse(t), v=Array.isArray(d)?d:d?.keywords??d?.paroleChiave;
      if(!Array.isArray(v))throw Error('keywords.json deve contenere una lista di definizioni.');
      return {dizionario:v,sinonimi:Array.isArray(d)?[]:d?.sinonimi??d?.synonyms??[]};
    }).catch(e=>{if(e.code==='ENOENT')return {dizionario:[],sinonimi:[]};throw new Error('keywords.json · '+e.message);});
    const correzioni=await readFile(join(input,'correzioni.json'),'utf8').then(t=>{
      const d=parse(t);
      return Array.isArray(d)?d:d?.correzioni??d?.corrections;
    }).catch(e=>{if(e.code==='ENOENT')return [];throw new Error('correzioni.json · '+e.message);});
    let conversione;
    try {conversione=convertiRecordCarte(file,{dizionario,sinonimi,correzioni});}
    catch(e){throw new Error('keywords.json o correzioni.json · '+e.message);}
    const {catalogo,revisione,report}=conversione;
    await salva(output,'cards-review.json',revisione);
    await salva(output,'unmapped-report.json',report);
    await salva(output,'cards.json',catalogo);
    console.log(report.giocabili+' carte giocabili, '+report.daRivedere+' in revisione, '+report.segnalazioni.length+' segnalazioni.');
    return report;
  }
  if(comando==='decks'){
    const file=await leggiCartella(join(input,'decks'),['.json','.txt','.deck']);
    if(!file.length)throw Error('Metti almeno una lista in user-import/decks e riprova.');
    const catalogo=await readFile(join(output,'cards.json'),'utf8').then(parse).catch(e=>{
      if(e.code==='ENOENT')throw Error('Esegui prima npm run convert:cards.');
      throw e;
    });
    if(!catalogo.cards?.length)throw Error('Il catalogo non contiene carte giocabili. Consulta user-output/unmapped-report.json.');
    const {mazzi,report}=convertiRecordMazzi(file,catalogo);
    await salva(output,'decks-report.json',report);
    await salva(output,'decks.json',{mazzi});
    console.log(report.giocabili+' mazzi giocabili, '+report.segnalazioni.length+' segnalazioni.');
    return report;
  }
  throw Error('Comando sconosciuto. Usa cards o decks.');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [comando,opzione,radice,...altro]=process.argv.slice(2);
  try {
    if(opzione&&(opzione!=='--root'||!radice||altro.length))throw Error('Argomenti attesi: cards|decks [--root percorso].');
    const report=await esegui(comando,radice&&resolve(radice));
    if(!report.giocabili&&report.segnalazioni.length)process.exitCode=2;
  } catch(e){console.error('Conversione interrotta. '+e.message);process.exitCode=1;}
}
