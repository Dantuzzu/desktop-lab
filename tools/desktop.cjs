const {app,BrowserWindow,protocol,session}=require('electron');
const {readFile,writeFile}=require('node:fs/promises');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');

const origine='tavolo://gioco';
const verifica=process.argv.includes('--verifica');
const verificaCache=verifica&&process.argv.includes('--verifica-cache-riot');
const cartellaScatti=verifica&&!verificaCache?process.env.TAVOLO_SCATTI:null;
const compatta=verifica&&process.argv.includes('--finestra-compatta');
app.setName('Tavolo TCG');
protocol.registerSchemesAsPrivileged([{scheme:'tavolo',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);

async function avvia(){
  const radice=app.getAppPath();
  const {cartellaRiot,disponibiliRiot,nomeImmagineRiot}=await import('./cache-riot-locale.mjs');
  const cartellaImmagini=verifica&&!verificaCache?null:cartellaRiot;
  const {risorsaLocale,rispostaMusica}=await import(pathToFileURL(join(radice,'src/risorse-locali.js')).href);
  const csp="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; media-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
  const partizione=verifica?'verifica':'persist:tavolo-tcg';
  const ambiente=session.fromPartition(partizione);
  if(verifica)ambiente.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_richiesta,rispondi)=>rispondi({cancel:true}));
  ambiente.protocol.handle('tavolo',async richiesta=>{
    const url=new URL(richiesta.url);
    const locale=url.host==='gioco'&&richiesta.method==='GET';
    if(locale&&url.pathname==='/riot-locale.json'){
      try{return Response.json(await disponibiliRiot(cartellaImmagini));}
      catch{return Response.json([]);}
    }
    const immagine=locale&&cartellaImmagini&&nomeImmagineRiot(url.pathname);
    if(immagine){
      try{return new Response(await readFile(join(cartellaImmagini,immagine)),{headers:{'Content-Type':'image/png'}});}
      catch{return new Response(null,{status:404});}
    }
    const risorsa=locale?risorsaLocale(url.pathname):null;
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
  const finestra=new BrowserWindow({title:'Tavolo TCG',width:compatta?920:1440,height:compatta?760:940,show:!verifica,
    icon:join(radice,'src/grafica/icona-tavolo.png'),
    webPreferences:{partition:partizione,contextIsolation:true,backgroundThrottling:!cartellaScatti,offscreen:!!cartellaScatti,sandbox:true,nodeIntegration:false}});
  finestra.removeMenu();
  finestra.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  finestra.webContents.on('will-navigate',e=>e.preventDefault());
  await finestra.loadURL(origine+'/');
  if(verificaCache){
    const immagini=await finestra.webContents.executeJavaScript(`(async()=>{
      const stampe=await fetch('/riot-locale.json').then(r=>r.json());
      const {stampe:previste}=await import('/src/stampe-mazzi.js');
      for(const codice of Object.values(previste)){
        if(!stampe.includes(codice))return false;
        const immagine=new Image();
        immagine.src='/riot-locale/'+codice+'.png';
        await immagine.decode();
        if(immagine.naturalWidth<744||immagine.naturalHeight<744)return false;
      }
      return true;
    })()`);
    if(!immagini)throw Error('Cache Riot non disponibile.');
    app.quit();
    return;
  }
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
    let scattoInCorso=false;
    const scatti=cartellaScatti?setInterval(async()=>{
      if(scattoInCorso||finestra.isDestroyed())return;
      scattoInCorso=true;
      try{
        const nome=await finestra.webContents.executeJavaScript('document.body.dataset.scatto');
        if(!/^[a-z0-9-]+$/.test(nome??'')||nome==='in-corso')return;
        await finestra.webContents.executeJavaScript('document.body.dataset.scatto="in-corso"');
        if(nome==='12-mano'){
          const punto=await finestra.webContents.executeJavaScript(`(()=>{
            const carta=document.querySelector('.carta-mano:nth-child(3)');
            const r=carta.getBoundingClientRect();
            return {x:Math.round(r.left+r.width*.5),y:Math.round(r.top+40)};
          })()`);
          finestra.webContents.sendInputEvent({type:'mouseMove',...punto});
          await new Promise(r=>setTimeout(r,240));
        }
        const scatto=await new Promise((resolve,reject)=>{
          const limite=setTimeout(()=>reject(Error('Renderer fuori schermo senza fotogramma.')),5000);
          finestra.webContents.once('paint',(_evento,_zona,immagine)=>{clearTimeout(limite);resolve(immagine);});
          finestra.webContents.invalidate();
        });
        await writeFile(join(cartellaScatti,nome+'.png'),scatto.toPNG());
        await finestra.webContents.executeJavaScript('delete document.body.dataset.scatto');
      }catch(errore){console.error(errore);app.exit(1);}
      finally{scattoInCorso=false;}
    },100):null;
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
      async function fotografa(nome){
        if(!${Boolean(cartellaScatti)})return;
        document.body.dataset.scatto=nome;
        const entro=performance.now()+8000;
        while(document.body.dataset.scatto&&performance.now()<entro)await new Promise(r=>setTimeout(r,25));
        if(document.body.dataset.scatto)throw Error('Acquisizione schermata scaduta.');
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
      if(${Boolean(cartellaScatti)})document.startViewTransition=undefined;
      const form=await attendi('#crea-account');
      if(!document.querySelector('#accedi-account')||document.querySelector('[data-iniziale]'))return false;
      form.elements.nome.value='Ada';
      form.requestSubmit(form.querySelector('button[type="submit"]'));
      (await attendi('[data-comando="avanti-introduzione"]')).click();
      await attendi('[data-iniziale]');
      await tavoleVisibili('.scelta-iniziale',12);
      if(${Boolean(cartellaScatti)}) (await attendi('[data-iniziale="garen"]')).click();
      (await attendi('[data-comando="conferma-iniziale"]:enabled')).click();
      await attendi('#avvia');
      location.hash='collezione';
      const possesso=await attendi('[data-filtro="possesso"]');
      const tutte=document.querySelectorAll('.scheda-collezione').length;
      possesso.value='solo';
      possesso.dispatchEvent(new Event('change',{bubbles:true}));
      const filtrate=[...document.querySelectorAll('.scheda-collezione')];
      if(!filtrate.length||filtrate.length>=tutte||filtrate.some(c=>c.querySelector('.azioni-collezione strong').textContent.startsWith('0/')))
        throw Error('Il filtro Solo possedute mostra copie non possedute.');
      await new Promise(r=>setTimeout(r,350));
      await fotografa(${Boolean(compatta)}?'passo4-collezione-compatto':'passo4-collezione');
      (await attendi('.sala-iniziale a[href="#profilo"]')).click();
      await attendi('.griglia-profilo');
      await new Promise(r=>setTimeout(r,350));
      await fotografa(${Boolean(compatta)}?'passo4-profilo-compatto':'passo4-profilo');
      (await attendi('.sala-iniziale a[href="#partita"]')).click();
      const avvio=await attendi('#avvia');
      if(!document.querySelector('.sala-iniziale nav a[href="#collezione"]')||
        document.querySelector('header.testata').getBoundingClientRect().height||
        document.querySelector('.scena-partita'))
        throw Error('Il menu e la partita non sono scene separate.');
      await new Promise(r=>setTimeout(r,380));
      const rivale=avvio.elements.rivale.value;
      (await attendi('[data-scorri-mazzo="rivale"][data-direzione="1"]')).click();
      if(avvio.elements.rivale.value===rivale||!avvio.querySelector('[data-nome-mazzo="rivale"]').textContent)
        throw Error('Il selettore illustrato non cambia il mazzo.');
      await new Promise(r=>setTimeout(r,350));
      await fotografa(${Boolean(compatta)}?'passo4-menu-compatto':'passo4-menu');
      (await attendi('[data-scorri-mazzo="rivale"][data-direzione="-1"]')).click();
      await tavoleVisibili('.ritratto-mazzo',2);
      if(avvio.querySelectorAll('.selettore-illustrato').length!==2||avvio.querySelectorAll('.scelta-duellante')[1].dataset.numeroMazzi!=='6'||
        document.querySelector('input[type="file"]'))return false;
      (await attendi('.sala-iniziale a[href="#mazzi"]')).click();
      const mazzi=await attendi('.galleria-mazzi');
      if(mazzi.querySelectorAll('button').length!==6||document.querySelector('input[type="file"], textarea, [data-comando="esporta"]'))
        return false;
      mazzi.querySelector('[data-mazzo-archivio="1"]').click();
      if((await attendi('[data-mazzo-archivio="1"]')).getAttribute('aria-pressed')!=='true')
        throw Error('La galleria non aggiorna il mazzo consultato.');
      await new Promise(r=>setTimeout(r,350));
      await fotografa(${Boolean(compatta)}?'passo4-mazzi-compatto':'passo4-mazzi');
      async function scattoEditor(nome){
        if(!${Boolean(cartellaScatti)})return;
        await new Promise(r=>setTimeout(r,350));
        await fotografa(nome+(${Boolean(compatta)}?'-compatto':''));
      }
      (await attendi('[data-comando="nuovo-editor"]')).click();
      await attendi('#editor-nome');
      await scattoEditor('passo7-creazione');
      (await attendi('[data-comando="salva-editor"]')).click();
      if(!(await attendi('.verifica-editor [role="alert"]')).textContent.includes('Inserisci un nome'))
        throw Error('La bozza vuota non è stata rifiutata.');
      await scattoEditor('passo7-validazione');
      (await attendi('[data-comando="esci-editor"]')).click();
      const originale=[...document.querySelectorAll('[data-mazzo-archivio]')].find(
        b=>b.textContent.includes(${Boolean(cartellaScatti)}?'Garen':'Jinx'));
      if(!originale)throw Error('Precostruito iniziale non disponibile.');
      originale.click();
      (await attendi('[data-comando="copia-editor"]')).click();
      function rinominaMazzo(nome){
        const campo=document.querySelector('#editor-nome');
        campo.value=nome;
        campo.dispatchEvent(new Event('input',{bubbles:true}));
      }
      (await attendi('[data-comando="esporta-codice"]')).click();
      const codice=(await attendi('#editor-codice')).value;
      if(!/^[A-Z2-7]+$/.test(codice))throw Error('Il codice non è stato esportato.');
      await scattoEditor('passo7-export-codice');
      function incolla(codice){
        const campo=document.querySelector('#editor-codice');
        campo.value=codice;
        campo.dispatchEvent(new Event('input',{bubbles:true}));
      }
      incolla('???');
      (await attendi('[data-comando="importa-codice"]')).click();
      if(!(await attendi('.codici-editor [role="alert"]')).textContent.includes('codice mazzo'))
        throw Error('Il codice malformato non è stato rifiutato.');
      await scattoEditor('passo7-errore-codice');
      incolla(codice);
      (await attendi('[data-comando="importa-codice"]')).click();
      if((await attendi('#editor-nome')).value!=='Mazzo importato'||!(await attendi('.codici-editor [role="status"]')))
        throw Error('Il codice non è entrato nell’editor.');
      await tavoleVisibili('.lista-editor',2);
      await scattoEditor('passo7-import-codice');
      rinominaMazzo('Guardia della Frontiera');
      (await attendi('[data-comando="salva-editor"]')).click();
      (await attendi('.mazzi-personali [data-personale]')).click();
      await tavoleVisibili('.lista-editor',2);
      await scattoEditor('passo7-modifica');
      rinominaMazzo('Guardia della Frontiera II');
      (await attendi('[data-comando="salva-editor"]')).click();
      if(JSON.parse(localStorage.getItem('tavolo-tcg.account.v2')).profili[0].mazziPersonali[0].nome!=='Guardia della Frontiera II')
        throw Error('Il mazzo modificato non è persistito.');
      location.hash='partita';
      const nuova=await attendi('#avvia');
      if(nuova.querySelector('[data-nome-mazzo="mazzo"]').textContent!=='Guardia della Frontiera II')
        throw Error('Il nuovo mazzo non è selezionato per la partita.');
      await scattoEditor('passo7-selezione');
      if(${Boolean(cartellaScatti)})nuova.elements.seme.value='3';
      nuova.requestSubmit(nuova.querySelector('button[value="ia"]'));
      await tavoleVisibili('.carte-mano',5);
      await attendi('.pv-scena');
      if(document.querySelector('.sala-iniziale'))throw Error('Il menu è ancora visibile in partita.');
      if(!document.querySelector('.azione-scena .avanza-turno')||
        document.querySelectorAll('.arena [data-campo]').length!==3||
        document.querySelectorAll('.flotta .carte-comando').length!==2||
        document.querySelectorAll('.flotta .mazzo-rune').length!==2||
        !document.querySelector('.layout-partita > .lato-partita #ispezione'))
        throw Error('La plancia non espone tutte le zone o i comandi permanenti.');
      const manoRivale=await attendi('.mano-rivale');
      if(manoRivale.querySelectorAll('.dorso-pila').length!==5||manoRivale.querySelector('[data-carta],img'))
        throw Error('La mano coperta non rispetta la riservatezza.');
      if(document.documentElement.scrollWidth>innerWidth+2)
        throw Error('Il tavolo supera la larghezza della finestra.');
      await attendi('.flotta-propria .comando-campione .visuale-carta');
      if(document.querySelector('header nav').getBoundingClientRect().width||
        document.querySelector('.posto-vuoto,.base-libera'))throw Error('La plancia mostra elementi estranei alla partita.');
      await new Promise(r=>setTimeout(r,500));
      const cronaca=await attendi('.azione-scena .cronaca');
      if(!${Boolean(compatta)}&&document.querySelector('.azione-scena .avanza-turno').getBoundingClientRect().bottom>innerHeight)
        throw Error('Il comando di fase iniziale è tagliato.');
      if(cronaca.closest('.superficie-scena'))
        throw Error('La cronaca copre i campi.');
      const ritratto=document.querySelector('.carte-comando .carta-laterale').getBoundingClientRect();
      if(ritratto.width<(${Boolean(compatta)}?55:96)||ritratto.height<ritratto.width)
        throw Error('Il campione laterale è troppo piccolo o ha proporzioni errate.');
      const mano=document.querySelector('.piede-scena .carte-mano');
      if(mano.getBoundingClientRect().bottom>innerHeight+1||document.querySelector('.zona-catena').closest('.superficie-scena'))
        throw Error('Mano o pila fuori dalla zona riservata.');
      if(!document.querySelector('.piede-scena .volto-scena .ritratto-avatar')||
        !document.querySelector('.testa-scena .ritratto-scena strong').textContent.startsWith('Bot · '))
        throw Error('Nomi o ritratti dei partecipanti errati.');
      const lato=document.querySelector('.scena-partita .lato-partita');
      if(!document.querySelector('.comandi-tavolo.con-azioni')&&lato.getBoundingClientRect().width>1)
        throw Error('La colonna laterale riserva spazio mentre è vuota.');
      await fotografa(${Boolean(compatta)}?'passo6-inizio-compatto':'passo6-inizio');
      const dorso=document.querySelector('.flotta .pila-mazzo .dorso-pila').getBoundingClientRect();
      if(dorso.height<24||dorso.height<=dorso.width)throw Error('Il dorso del mazzo non ha proporzioni da carta.');
      if(${Boolean(cartellaScatti)}){
        document.querySelector('.carte-mano').scrollIntoView({block:'end'});
        await fotografa('12-mano');
      }
      (await attendi('.flotta-propria [data-pila="scarti"]')).click();
      const pila=await attendi('#dialogo-pile[open]');
      if(!pila.querySelector('h2').textContent.startsWith('Scarti'))return false;
      pila.close();
      await new Promise(r=>setTimeout(r,200));
      const carteGiocabili=Array.from(document.querySelectorAll('.carta-mano[data-trascina]'));
      if(!carteGiocabili.length)throw Error('Nessuna carta per il collaudo del trascinamento.');
      const carta=carteGiocabili[0];
      const punta=(nodo,tipo,x,y,buttons)=>nodo.dispatchEvent(new PointerEvent(tipo,
        {bubbles:true,pointerType:'mouse',pointerId:1,button:0,buttons,clientX:x,clientY:y}));
      const r=carta.getBoundingClientRect();
      punta(carta,'pointerdown',r.left+10,r.top+10,1);
      punta(window,'pointermove',r.left+30,r.top+10,1);
      if(!document.querySelector('.carta-trascinata .visuale-carta'))
        throw Error('L’anteprima del trascinamento non è comparsa.');
      const zona=document.querySelector('[data-rilascio="base"], [data-rilascio="catena"], [data-rilascio^="campo:"]');
      if(!zona)throw Error('Nessuna destinazione legale evidenziata.');
      zona.scrollIntoView({block:'center'});
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const entro=performance.now()+2400;
      let punto;
      while(!punto&&performance.now()<entro){
        const z=zona.getBoundingClientRect();
        for(const fy of [.5,.32,.7])for(const fx of [.5,.28,.74]){
          const x=z.left+z.width*fx,y=z.top+z.height*fy;
          if(document.elementFromPoint(x,y)?.closest('[data-rilascio]')===zona)punto={x,y};
        }
        if(!punto)await new Promise(r=>setTimeout(r,40));
      }
      if(!punto)throw Error('La zona di rilascio non è visibile: '+zona.dataset.rilascio);
      const {x,y}=punto;
      punta(window,'pointermove',x,y,1);
      if(!zona.classList.contains('rilascio-attivo'))
        throw Error('Destinazione non evidenziata al passaggio: '+zona.dataset.rilascio+' · '+document.elementFromPoint(x,y)?.className);
      punta(window,'pointerup',x,y,0);
      if(carta.isConnected)throw Error('Il rilascio non ha avviato la giocata o la scelta della variante.');
      await new Promise(r=>setTimeout(r,25));
      const uscita=await attendi('[data-comando="uscita"]');
      const conferma=window.confirm;
      try{window.confirm=()=>true;uscita.click();}finally{window.confirm=conferma;}
      if(${Boolean(cartellaScatti)}){
        // Seme 3, Garen contro Annie. Il motore e il bot giocano come nella finestra normale.
        const sfida=await attendi('#avvia');
        sfida.elements.mazzo.value='0';
        sfida.elements.rivale.value='2';
        sfida.elements.seme.value='3';
        sfida.requestSubmit(sfida.querySelector('button[value="ia"]'));
        async function premi(testo){
          const entro=performance.now()+12000;
          while(performance.now()<entro){
            const bottone=[...document.querySelectorAll('button[data-mossa],button[data-comando="inizia-turno"]')]
              .find(b=>b.textContent.trim()===testo);
            if(bottone){bottone.click();return;}
            await new Promise(r=>setTimeout(r,45));
          }
          throw Error('Azione di partita non disponibile: '+testo);
        }
        (await attendi('.mano [data-carta="69bc5bd2d308c64675ca879e"][data-mossa]')).click();
        await premi('Passa priorità');
        await premi('Vai al combattimento');
        await premi('Vai a fine turno');
        await premi('Passa turno');
        await attendi('.passaggio-turno');
        await new Promise(r=>setTimeout(r,140));
        await fotografa(${Boolean(compatta)}?'passo6-turno-compatto':'passo6-turno');
        await premi('Passa priorità');
        await premi('Inizia turno');
        (await attendi('.mano [data-carta="69bc5bced308c64675ca8747"][data-mossa]')).click();
        await premi('Passa priorità');
        const bersaglio=await attendi('.bersaglio-valido');
        if(!document.querySelector('.isola .unita')||!document.querySelector('.porti .unita')||
          !document.querySelector('.gemma-accesa')||!document.querySelector('.gemma-spenta')||
          document.querySelector('.guida-tutorial'))
          throw Error('La partita avanzata non presenta lo stato previsto.');
        bersaglio.scrollIntoView({block:'nearest'});
        bersaglio.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));
        await attendi('.puntamento-anteprima .anello-puntamento');
        const codaMano=document.querySelectorAll('.piede-scena .piede-mini');
        if(!codaMano.length||[...codaMano].some(c=>c.getBoundingClientRect().bottom>innerHeight+1))
          throw Error('Nome o statistiche oltre il limite della finestra. '+JSON.stringify({altezza:innerHeight,fondo:[...codaMano].map(c=>c.getBoundingClientRect().bottom),scorrimento:scrollY,scena:document.querySelector('.scena-partita').getBoundingClientRect().bottom,footer:document.querySelector('.piede-scena').getBoundingClientRect().bottom}));
        await new Promise(r=>setTimeout(r,260));
        await fotografa(${Boolean(compatta)}?'passo6-partita-compatta':'passo6-partita');
        bersaglio.click();
        await attendi('.puntamento-confermato .anello-puntamento');
        const fine=await attendi('[data-comando="uscita"]');
        const conferma=window.confirm;
        try{window.confirm=()=>true;fine.click();}finally{window.confirm=conferma;}
      }
      (await attendi('[data-comando="tutorial"]')).click();
      if((await attendi('#titolo-tutorial')).textContent!=='Esplora il tavolo')return false;
      return true;
    })()`);
    clearInterval(scatti);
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
