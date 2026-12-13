const {app,BrowserWindow,protocol,session}=require('electron');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');

const origine='tavolo://gioco';
const verifica=process.argv.includes('--verifica');
app.setName('Tavolo TCG');
protocol.registerSchemesAsPrivileged([{scheme:'tavolo',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);

async function avvia(){
  const radice=app.getAppPath();
  const {risorsaLocale,rispostaMusica}=await import(pathToFileURL(join(radice,'src/risorse-locali.js')).href);
  const csp="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; media-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
  const partizione=verifica?'verifica':'persist:tavolo-tcg';
  const ambiente=session.fromPartition(partizione);
  if(verifica)ambiente.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_richiesta,rispondi)=>rispondi({cancel:true}));
  ambiente.protocol.handle('tavolo',async richiesta=>{
    const url=new URL(richiesta.url);
    const risorsa=url.host==='gioco'&&richiesta.method==='GET'?risorsaLocale(url.pathname):null;
    if(!risorsa)return new Response('Risorsa non disponibile.',{status:404});
    try{
      const dati=await readFile(join(radice,risorsa.file));
      if(risorsa.tipo==='audio/mpeg'){
        const risposta=rispostaMusica(dati,richiesta.headers.get('range'));
        return new Response(risposta.dati,{status:risposta.status,headers:risposta.headers});
      }
      return new Response(dati,{headers:{'Content-Type':risorsa.tipo,'Content-Security-Policy':csp}});
    }catch{
      return new Response('Risorsa non disponibile.',{status:404});
    }
  });
  ambiente.setPermissionRequestHandler((_contents,_permesso,consenti)=>consenti(false));
  const finestra=new BrowserWindow({title:'Tavolo TCG',width:1440,height:940,show:!verifica,
    icon:join(radice,'src/grafica/icona-tavolo.png'),
    webPreferences:{partition:partizione,contextIsolation:true,sandbox:true,nodeIntegration:false}});
  finestra.removeMenu();
  finestra.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  finestra.webContents.on('will-navigate',e=>e.preventDefault());
  await finestra.loadURL(origine+'/');
  if(verifica){
    const esito=await finestra.webContents.executeJavaScript(`Promise.all([
      fetch('/catalogo-locale.json').then(r=>r.json()).then(d=>(d.decks??d.mazzi).length===6),
      fetch('/src/grafica/atlante-tutorial.jpg').then(r=>r.ok),
      fetch('/src/grafica/icona-tavolo.png').then(r=>r.ok&&r.headers.get('Content-Type')==='image/png'),
      fetch('/src/stile.css').then(r=>r.ok)
    ]).then(v=>v.every(Boolean)&&!!document.querySelector('#crea-account'))`);
    if(!esito)throw Error('Catalogo, risorse o schermata del profilo non disponibili.');
    const suono=await finestra.webContents.executeJavaScript(`(async()=>{
      const {creaAudioGioco}=await import('/src/audio.js');
      async function picco(musica,effetti,master=70){
        const offline=new OfflineAudioContext(1,24000,24000);
        const mixer=creaAudioGioco({iniziali:{attivo:true,master,musica,effetti},
          creaContesto:()=>({state:'running',currentTime:0,destination:offline.destination,
            resume:async()=>{},createGain:()=>offline.createGain(),createOscillator:()=>offline.createOscillator()}),
          pianifica:()=>1});
        await mixer.sblocca();
        mixer.riproduci('carta');
        const campioni=(await offline.startRendering()).getChannelData(0);
        return campioni.reduce((massimo,v)=>Math.max(massimo,Math.abs(v)),0);
      }
      const [musica,effetti,silenzio]=await Promise.all([picco(50,0),picco(0,70),picco(50,70,0)]);
      return musica>0.001&&musica<.6&&effetti>0.001&&effetti<.8&&silenzio===0;
    })()`);
    if(!suono)throw Error('La verifica dei canali audio non è riuscita.');
    const musicaLocale=await finestra.webContents.executeJavaScript(`(async()=>{
      const {tracceMusicali}=await import('/src/playlist.js');
      const decoder=new OfflineAudioContext(1,24000,24000);
      for(const traccia of tracceMusicali){
        const risposta=await fetch(traccia.file);
        if(!risposta.ok||risposta.headers.get('Content-Type')!=='audio/mpeg')return false;
        const dati=await decoder.decodeAudioData(await risposta.arrayBuffer());
        if(dati.duration<20)return false;
      }
      return true;
    })()`);
    if(!musicaLocale)throw Error('Una traccia musicale locale non è decodificabile.');

    const tavole=await finestra.webContents.executeJavaScript(`(async()=>{
      const {preparaCatalogoIntegrato}=await import('/src/catalogo-integrato.js');
      const {tavolaPrecostruita}=await import('/src/tavole-precostruiti.js');
      const {carte}=preparaCatalogoIntegrato(await fetch('/catalogo-locale.json').then(r=>r.json()));
      const file=new Set();
      for(const carta of Object.values(carte)){
        const tavola=tavolaPrecostruita(carta.id);
        if(!tavola)return false;
        file.add(tavola.file);
      }
      for(const percorso of file){
        const immagine=new Image();
        immagine.src=percorso;
        await immagine.decode();
        if(immagine.naturalWidth<1000||immagine.naturalHeight<800)return false;
      }
      return CSS.supports('object-view-box','xywh(0% 0% 25% 25%)');
    })()`);
    if(!tavole)throw Error('Atlanti delle carte non disponibili offline.');
    const tutorial=await finestra.webContents.executeJavaScript(`(async()=>{
      async function attendi(selettore){
        const entro=performance.now()+5000;
        while(performance.now()<entro){
          const nodo=document.querySelector(selettore);
          if(nodo)return nodo;
          await new Promise(r=>setTimeout(r,25));
        }
        throw Error('Schermata non disponibile: '+selettore);
      }
      async function tavoleVisibili(zona,numero){
        const entro=performance.now()+5000;
        while(performance.now()<entro){
          const immagini=[...document.querySelectorAll(zona+' .tavola-pronta > .tavola-carta')];
          if(immagini.length>=numero&&immagini.every(img=>img.naturalWidth>0&&getComputedStyle(img).visibility==='visible'&&
            getComputedStyle(img).objectViewBox!=='none'))return true;
          await new Promise(r=>setTimeout(r,25));
        }
        throw Error('Illustrazioni non visibili: '+zona);
      }
      const form=await attendi('#crea-account');
      if(!document.querySelector('#accedi-account')||document.querySelector('[data-iniziale]'))return false;
      form.elements.nome.value='Profilo di collaudo';
      form.requestSubmit(form.querySelector('button[type="submit"]'));
      (await attendi('[data-comando="avanti-introduzione"]')).click();
      await attendi('[data-iniziale]');
      await tavoleVisibili('.scelta-iniziale',12);
      (await attendi('[data-comando="conferma-iniziale"]:enabled')).click();
      const avvio=await attendi('#avvia');
      await tavoleVisibili('.ritratto-mazzo',2);
      if(avvio.elements.mazzo.options.length!==1||avvio.elements.rivale.options.length!==6||
        document.querySelector('input[type="file"]'))return false;
      location.hash='mazzi';
      const mazzi=await attendi('#mazzo-da-consultare');
      if(mazzi.options.length!==6||document.querySelector('input[type="file"], textarea, [data-comando="esporta"]'))
        return false;
      location.hash='partita';
      const nuova=await attendi('#avvia');
      nuova.requestSubmit(nuova.querySelector('button[value="ia"]'));
      await tavoleVisibili('.carte-mano',5);
      const uscita=await attendi('[data-comando="uscita"]');
      const conferma=window.confirm;
      try{window.confirm=()=>true;uscita.click();}finally{window.confirm=conferma;}
      (await attendi('[data-comando="tutorial"]')).click();
      return (await attendi('#titolo-tutorial')).textContent==='Esplora il tavolo';
    })()`);
    if(!tutorial)throw Error('Il tutorial non si è aperto con i precostruiti disponibili.');
    app.exit(0);
  }
}
if(!verifica&&!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>BrowserWindow.getAllWindows()[0]?.focus());
  app.on('window-all-closed',()=>app.quit());
  app.whenReady().then(avvia).catch(errore=>{
    if(verifica)console.error(errore);
    else require('electron').dialog.showErrorBox('Avvio non riuscito',errore.message);
    app.exit(1);
  });
}
