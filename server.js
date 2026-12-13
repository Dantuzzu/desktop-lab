import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { rispostaMusica } from './src/risorse-locali.js';
const types = {html:'text/html',js:'text/javascript',css:'text/css',mp3:'audio/mpeg',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',avif:'image/avif'};
createServer(async (req,res) => {
  const path = req.url.split('?')[0];
  if(path==='/catalogo-locale.json'){
    try {
      const dati=await readFile(new URL('user-output/precon-completi.json',import.meta.url));
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(dati);
    } catch(e) {
      res.writeHead(e.code==='ENOENT'?204:500).end();
    }
    return;
  }
  const file = path === '/' ? 'index.html' : path.slice(1);
  const illustrazione=file==='src/grafica/icona-tavolo.png'||/^src\/grafica\/(arena-ardesia|campi-illustrati|atlante-collaudo|atlante-tutorial)\.jpg$/.test(file);
  const musica=/^src\/musica\/[a-z][a-z-]*\.mp3$/.test(file);
  const locale=/^illustrazioni\/[a-zA-Z0-9][a-zA-Z0-9_-]*\.(?:png|jpe?g|webp|avif)$/.test(file);
  if (!locale&&!illustrazione&&!musica&&!/^(?:src\/(?:[a-z]+\/)*)?[a-z][a-z.-]*\.(html|js|css)$/.test(file)) {
    res.writeHead(404).end(); return;
  }
  try {
    const data = await readFile(new URL(locale?'user-import/'+file:file, import.meta.url));
    if(musica){
      const risposta=rispostaMusica(data,req.headers.range);
      res.writeHead(risposta.status,risposta.headers).end(risposta.dati);
      return;
    }
    res.writeHead(200, {'Content-Type': types[file.split('.').at(-1)] + '; charset=utf-8'}).end(data);
  } catch { res.writeHead(404).end(); }
}).listen(Number(process.env.PORT ?? 5173),'127.0.0.1',() => {
  console.log('Tavolo TCG · http://127.0.0.1:' + (process.env.PORT ?? 5173));
});
