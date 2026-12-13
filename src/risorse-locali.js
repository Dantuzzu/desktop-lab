const tipi={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',
  json:'application/json; charset=utf-8',mp3:'audio/mpeg',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',avif:'image/avif'};

export function risorsaLocale(percorso){
  if(percorso==='/catalogo-locale.json')return {file:'user-output/precon-completi.json',tipo:tipi.json};
  const nome=percorso==='/'?'index.html':percorso.slice(1);
  if(!percorso.startsWith('/'))return null;
  let file=nome;
  if(/^illustrazioni\/[a-zA-Z0-9][a-zA-Z0-9_-]*\.(?:png|jpe?g|webp|avif)$/.test(nome))file='user-import/'+nome;
  else if(nome!=='src/grafica/icona-tavolo.png'&&!/^src\/musica\/[a-z][a-z-]*\.mp3$/.test(nome)&&!/^src\/grafica\/[a-z][a-z-]*\.jpg$/.test(nome)&&
    !/^(?:src\/(?:[a-z]+\/)*)?[a-z][a-z.-]*\.(?:html|js|css)$/.test(nome))return null;
  return {file,tipo:tipi[nome.split('.').at(-1)]};
}


// Con i file musicali il lettore può richiedere un intervallo per trovare durata e metadati.
export function rispostaMusica(dati,intervallo){
  const lunghezza=dati.length;
  const headers={'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':String(lunghezza)};
  if(!intervallo)return {status:200,headers,dati};
  const match=/^bytes=([0-9]*)-([0-9]*)$/.exec(intervallo);
  if(match&&(match[1]||match[2])){
    const inizio=match[1]?Number(match[1]):Math.max(0,lunghezza-Number(match[2]));
    const fine=match[1]&&match[2]?Math.min(lunghezza-1,Number(match[2])):lunghezza-1;
    if(Number.isSafeInteger(inizio)&&Number.isSafeInteger(fine)&&inizio<=fine&&inizio>=0){
      headers['Content-Length']=String(fine-inizio+1);
      headers['Content-Range']='bytes '+inizio+'-'+fine+'/'+lunghezza;
      return {status:206,headers,dati:dati.subarray(inizio,fine+1)};
    }
  }
  headers['Content-Length']='0';
  headers['Content-Range']='bytes */'+lunghezza;
  return {status:416,headers,dati:undefined};
}
