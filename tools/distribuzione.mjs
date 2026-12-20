import {tavolaPrecostruita} from '../src/tavole-precostruiti.js';
import {preparaCatalogoIntegrato} from '../src/catalogo-integrato.js';
import {Data,NtExecutable,NtExecutableResource,Resource} from 'resedit';
import {createHash} from 'node:crypto';
import {cp,mkdir,readFile,readdir,rename,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';

const radice=fileURLToPath(new URL('../',import.meta.url));
const archivio=join(radice,'distribuzione');
const registro=join(archivio,'ultima-inviata.json');
const nomeManifesto='manifesto-tavolo.json';
const versioneValida=v=>typeof v==='string'&&/^[0-9]+\.[0-9]+\.[0-9]+$/.test(v);
const leggi=async file=>JSON.parse(await readFile(file,'utf8'));
const scrivi=(file,oggetto)=>writeFile(file,JSON.stringify(oggetto,null,2)+'\n');
const digest=dati=>createHash('sha256').update(dati).digest('hex');

export async function inventario(cartella,versione){
  const file=[];
  async function visita(relativo=''){
    const voci=await readdir(join(cartella,relativo),{withFileTypes:true});
    for(const voce of voci){
      const percorso=relativo?relativo+'/'+voce.name:voce.name;
      if(percorso===nomeManifesto)continue;
      if(voce.isDirectory())await visita(percorso);
      else if(voce.isFile())file.push({percorso,sha256:digest(await readFile(join(cartella,percorso)))});
      else throw Error('Voce non distribuibile: '+percorso);
    }
  }
  await visita();
  return {versione,file:file.sort((a,b)=>a.percorso.localeCompare(b.percorso,'it'))};
}

export function confronta(prima,dopo){
  const origine=new Map(prima.file.map(f=>[f.percorso,f.sha256]));
  const destinazione=new Set(dopo.file.map(f=>f.percorso));
  return {da:prima.versione,a:dopo.versione,
    modificati:dopo.file.filter(f=>origine.get(f.percorso)!==f.sha256).map(f=>f.percorso),
    rimossi:prima.file.filter(f=>!destinazione.has(f.percorso)).map(f=>f.percorso)};
}

async function copiaSePresente(da,a){
  try{await cp(da,a,{recursive:true});}
  catch(e){if(e.code!=='ENOENT')throw e;}
}
async function incorporaIcona(percorso){
  const dati=await readFile(percorso);
  const exe=NtExecutable.from(dati);
  const risorse=NtExecutableResource.from(exe);
  const gruppi=Resource.IconGroupEntry.fromEntries(risorse.entries);
  if(gruppi.length!==1)throw Error('Gruppo icona Windows inatteso nell’eseguibile.');
  const icona=Data.IconFile.from(await readFile(join(radice,'src/grafica/icona-tavolo.ico')));
  const gruppo=gruppi[0];
  const immagini=icona.icons.map(i=>i.data);
  Resource.IconGroupEntry.replaceIconsForResource(risorse.entries,gruppo.id,gruppo.lang,immagini);
  risorse.outputResource(exe);
  const aggiornato=Buffer.from(exe.generate());
  const controllo=NtExecutableResource.from(NtExecutable.from(aggiornato));
  const [incorporata]=Resource.IconGroupEntry.fromEntries(controllo.entries);
  const immaginiIncorporate=incorporata.getIconItemsFromEntries(controllo.entries);
  if(immagini.length!==immaginiIncorporate.length||immagini.some((i,n)=>
    !immaginiIncorporate[n].isRaw()||!Buffer.from(i.bin).equals(Buffer.from(immaginiIncorporate[n].bin))))
    throw Error('Verifica dell’icona incorporata non riuscita.');
  await writeFile(percorso,aggiornato);
}

async function compila(versione){
  await import('./prepara-piltover.mjs');
  const catalogo=await leggi(join(radice,'user-output/precon-completi.json'));
  const {carte}=preparaCatalogoIntegrato(catalogo);
  const atlanti=new Set();
  for(const carta of Object.values(carte)){
    const tavola=tavolaPrecostruita(carta.id);
    if(!tavola)throw Error('Illustrazione integrata mancante per '+carta.nome+'.');
    atlanti.add(tavola.file.slice(1));
  }
  for(const file of atlanti)await readFile(join(radice,file));
  for(const carta of Object.values(catalogo.carte??catalogo.cards)){
    delete carta.artworkUrl;
    delete carta.image_url;
    if(carta.media)delete carta.media.image_url;
  }
  await mkdir(archivio,{recursive:true});
  const destinazione=join(archivio,'Tavolo-TCG-'+versione);
  const provvisoria=await mkdtemp(join(archivio,'.build-'));
  try{
    await cp(join(radice,'node_modules/electron/dist'),provvisoria,{recursive:true});
    const eseguibile=join(provvisoria,'Tavolo TCG.exe');
    await rename(join(provvisoria,'electron.exe'),eseguibile);
    await incorporaIcona(eseguibile);
    const app=join(provvisoria,'resources','app');
    await mkdir(join(app,'tools'),{recursive:true});
    await mkdir(join(app,'user-output'),{recursive:true});
    for(const file of ['index.html','src','tools/desktop.cjs','tools/cache-riot-locale.mjs'])
      await cp(join(radice,file),join(app,file),{recursive:true});
    await scrivi(join(app,'user-output/precon-completi.json'),catalogo);
    await cp(join(radice,'node_modules/@piltoverarchive/riftbound-deck-codes/LICENSE'),join(provvisoria,'LICENZA-PILTOVER-ARCHIVE.txt'));
    await copiaSePresente(join(radice,'src/musica/CREDITI.txt'),join(provvisoria,'CREDITI-MUSICA.txt'));
    await writeFile(join(provvisoria,'LEGGIMI.txt'),
      'Estrai l’intera cartella e apri Tavolo TCG.exe. I precostruiti, le illustrazioni locali e la musica sono inclusi. Il profilo viene salvato nell’archivio utente di Windows.\r\n');
    await scrivi(join(app,'package.json'),{name:'tavolo-tcg',productName:'Tavolo TCG',type:'module',version:versione,main:'tools/desktop.cjs'});
    await scrivi(join(provvisoria,nomeManifesto),await inventario(provvisoria,versione));
    await rename(provvisoria,destinazione);
    console.log(destinazione);
  }finally{await rm(provvisoria,{recursive:true,force:true});}
}
async function verificaBuild(versione){
  const cartella=join(archivio,'Tavolo-TCG-'+versione);
  const dichiarato=await leggi(join(cartella,nomeManifesto));
  const effettivo=await inventario(cartella,versione);
  if(JSON.stringify(dichiarato)!==JSON.stringify(effettivo))throw Error('La compilazione è stata modificata dopo la creazione.');
  return {cartella,manifesto:effettivo};
}

function creaZip(cartella,zip,contenitore=false){
  const comando=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
    '$ErrorActionPreference="Stop"; Add-Type -AssemblyName System.IO.Compression; Add-Type -AssemblyName System.IO.Compression.FileSystem; '+
    '$radice=(Resolve-Path -LiteralPath $env:TAVOLO_PACCHETTO).ProviderPath.TrimEnd([char]92); '+
    '$prefisso=if($env:TAVOLO_CONTENITORE -eq "1"){(Split-Path -Leaf $radice)+"/"}else{""}; '+
    '$archivio=[IO.Compression.ZipFile]::Open($env:TAVOLO_ZIP,[IO.Compression.ZipArchiveMode]::Create); '+
    'try { foreach($file in Get-ChildItem -LiteralPath $radice -File -Recurse -Force){ '+
    '$voce=$prefisso+$file.FullName.Substring($radice.Length+1).Replace([char]92,[char]47); '+
    '[IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archivio,$file.FullName,$voce,[IO.Compression.CompressionLevel]::Optimal) | Out-Null } '+
    '} finally { $archivio.Dispose() }'],
    {env:{...process.env,TAVOLO_PACCHETTO:cartella,TAVOLO_ZIP:zip,TAVOLO_CONTENITORE:contenitore?'1':'0'},stdio:'inherit'});
  if(comando.status!==0)throw Error('Impossibile creare lo ZIP.');
}

async function distribuzioneCompleta(versione){
  const {cartella}=await verificaBuild(versione);
  const zip=join(archivio,'Tavolo-TCG-'+versione+'-Windows-x64.zip');
  creaZip(cartella,zip,true);
  console.log(zip);
}

async function pacchetto(versione){
  const prima=await leggi(registro).catch(e=>{
    if(e.code==='ENOENT')throw Error('Nessuna versione inviata registrata. Registra la versione solo dopo averla inviata.');
    throw e;
  });
  const {cartella,manifesto}=await verificaBuild(versione);
  if(prima.versione===versione)throw Error('La versione richiesta è già registrata come inviata.');
  const delta=confronta(prima,manifesto);
  const temporanea=await mkdtemp(join(tmpdir(),'tavolo-update-'));
  try{
    await scrivi(join(temporanea,'origine.json'),prima);
    await scrivi(join(temporanea,nomeManifesto),manifesto);
    await scrivi(join(temporanea,'aggiornamento.json'),delta);
    await cp(join(radice,'tools','applica-aggiornamento.ps1'),join(temporanea,'Applica aggiornamento.ps1'));
    await writeFile(join(temporanea,'LEGGIMI.txt'),
      'Chiudi Tavolo TCG. Estrai lo ZIP e avvia «Applica aggiornamento.ps1» da PowerShell indicando la cartella della versione '+prima.versione+' e una nuova cartella di destinazione. Vedi la guida nel README.\r\n');
    for(const relativo of delta.modificati){
      const arrivo=join(temporanea,'file',relativo);
      await mkdir(dirname(arrivo),{recursive:true});
      await cp(join(cartella,relativo),arrivo);
    }
    const zip=join(archivio,'Aggiornamento-'+prima.versione+'-a-'+versione+'.zip');
    creaZip(temporanea,zip);
    console.log(zip+' · '+delta.modificati.length+' file aggiunti o aggiornati, '+delta.rimossi.length+' rimossi');
  }finally{await rm(temporanea,{recursive:true,force:true});}
}

async function principale(){
  const [azione,versione]=process.argv.slice(2);
  if(!['build','zip','registra','update'].includes(azione)||!versioneValida(versione))
    throw Error('Uso: node tools/distribuzione.mjs build|zip|registra|update X.Y.Z');
  if(azione==='build')await compila(versione);
  if(azione==='registra'){
    const {manifesto}=await verificaBuild(versione);
    const temporaneo=registro+'.tmp';
    await scrivi(temporaneo,manifesto);
    await rename(temporaneo,registro);
    console.log('Versione registrata come inviata: '+versione);
  }
  if(azione==='zip')await distribuzioneCompleta(versione);
  if(azione==='update')await pacchetto(versione);
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  principale().catch(e=>{console.error(e.message);process.exitCode=1;});
}
