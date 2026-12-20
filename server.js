import {join} from 'node:path';
import {cartellaRiot,disponibiliRiot,nomeImmagineRiot} from './tools/cache-riot-locale.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { risorsaLocale, rispostaMusica } from './src/risorse-locali.js';
createServer(async (req,res) => {
  const path = req.url.split('?')[0];
  if(path==='/riot-locale.json'||nomeImmagineRiot(path)){
    try{
      if(path==='/riot-locale.json'){
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(await disponibiliRiot(cartellaRiot)));
      }else{
        const dati=await readFile(join(cartellaRiot,nomeImmagineRiot(path)));
        res.writeHead(200,{'Content-Type':'image/png'}).end(dati);
      }
    }catch{res.writeHead(404).end();}
    return;
  }
  if(path==='/catalogo-locale.json'){
    try {
      const dati=await readFile(new URL('user-output/precon-completi.json',import.meta.url));
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(dati);
    } catch(e) {
      res.writeHead(e.code==='ENOENT'?204:500).end();
    }
    return;
  }
  const risorsa=risorsaLocale(path);
  if(!risorsa){res.writeHead(404).end();return;}
  try {
    const data=await readFile(new URL(risorsa.file,import.meta.url));
    if(risorsa.tipo==='audio/mpeg'){
      const risposta=rispostaMusica(data,req.headers.range);
      res.writeHead(risposta.status,risposta.headers).end(risposta.dati);
      return;
    }
    res.writeHead(200, {'Content-Type': risorsa.tipo}).end(data);
  } catch { res.writeHead(404).end(); }
}).listen(Number(process.env.PORT ?? 5173),'127.0.0.1',() => {
  console.log('Tavolo TCG · http://127.0.0.1:' + (process.env.PORT ?? 5173));
});
