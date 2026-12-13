import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm,writeFile,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {confronta,inventario} from '../tools/distribuzione.mjs';
import {risorsaLocale} from '../src/risorse-locali.js';

test('il programma desktop risolve solo le risorse pubbliche del gioco',()=>{
  assert.equal(risorsaLocale('/catalogo-locale.json').file,'user-output/precon-completi.json');
  assert.equal(risorsaLocale('/src/grafica/atlante-tutorial.jpg').tipo,'image/jpeg');
  for(const p of ['/user-import/correzioni.json','/illustrazioni/esterna.webp','/user-output/precon-completi.json','/src/../server.js','/tools/desktop.cjs','/src/%2e%2e/foo.js'])
    assert.equal(risorsaLocale(p),null);
});

test('l’aggiornamento include file nuovi e cambiati ed esclude file rimossi o invariati',()=>{
  const f=(percorso,sha256)=>({percorso,sha256});
  const base={versione:'1.0.0',file:[f('a','1'),f('b','2'),f('c','3')]};
  const dopo={versione:'1.1.0',file:[f('a','1'),f('b','4'),f('d','5')]};
  assert.deepEqual(confronta(base,dopo),{da:'1.0.0',a:'1.1.0',modificati:['b','d'],rimossi:['c']});
});

test('Windows applica un aggiornamento campione accanto alla copia precedente', {skip:process.platform!=='win32'}, async t=>{
  const radice=await mkdtemp(join(tmpdir(),'tavolo-test-'));
  t.after(()=>rm(radice,{recursive:true,force:true}));
  const prima=join(radice,'vecchia'), dopo=join(radice,'nuova'), pacchetto=join(radice,'pacchetto');
  await Promise.all([mkdir(prima),mkdir(dopo),mkdir(join(pacchetto,'file'),{recursive:true})]);
  await Promise.all([writeFile(join(prima,'resta.txt'),'immutato'),writeFile(join(prima,'via.txt'),'vecchio'),
    writeFile(join(dopo,'resta.txt'),'immutato'),writeFile(join(dopo,'nuovo.txt'),'nuovo'),
    writeFile(join(pacchetto,'file','nuovo.txt'),'nuovo')]);
  const nome='manifesto-tavolo.json';
  const base=await inventario(prima,'1.0.0'), finale=await inventario(dopo,'1.1.0');
  await Promise.all([writeFile(join(prima,nome),JSON.stringify(base)),writeFile(join(pacchetto,'origine.json'),JSON.stringify(base)),
    writeFile(join(pacchetto,nome),JSON.stringify(finale)),copyFile(fileURLToPath(new URL('../tools/applica-aggiornamento.ps1',import.meta.url)),join(pacchetto,'applica.ps1'))]);
  const arrivo=join(radice,'applicata');
  const avvia=dest=>spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-File',join(pacchetto,'applica.ps1'),
    '-Installazione',prima,'-Destinazione',dest],{encoding:'utf8'});
  const esito=avvia(arrivo);
  assert.equal(esito.status,0,esito.stderr);
  assert.deepEqual(await inventario(arrivo,'1.1.0'),finale);
  assert.equal(await readFile(join(prima,'via.txt'),'utf8'),'vecchio');
  await writeFile(join(prima,'resta.txt'),'alterato');
  assert.notEqual(avvia(join(radice,'rifiutata')).status,0);
});
