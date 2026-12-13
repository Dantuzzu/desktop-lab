export const tracceMusicali=Object.freeze([
  {file:'/src/musica/locanda.mp3',titolo:'Medieval: The Old Tower Inn',autore:'RandomMind',licenza:'CC0 1.0'},
  {file:'/src/musica/notte.mp3',titolo:'Fantasy Music – Night Town',autore:'Angus Macnaughton',licenza:'CC BY 4.0'},
  {file:'/src/musica/tema-orchestrale.mp3',titolo:'Fantasy Orchestral Theme',autore:'Joth',licenza:'CC0 1.0'}
]);

export function ordineCasuale(tracce,ultima,casuale=Math.random){
  const ordine=tracce.slice();
  for(let i=ordine.length-1;i>0;i--){
    const j=Math.floor(casuale()*(i+1));
    [ordine[i],ordine[j]]=[ordine[j],ordine[i]];
  }
  if(ordine.length>1&&ordine[0]===ultima){
    const j=1+Math.floor(casuale()*(ordine.length-1));
    [ordine[0],ordine[j]]=[ordine[j],ordine[0]];
  }
  return ordine;
}

export function creaRiproduttoreTracce({creaElemento,tracce=tracceMusicali,casuale=Math.random,notifica=()=>{},assente=()=>{}}){
  const elemento=creaElemento();
  let ordine=[],corrente,attivo=false,inAvvio;
  const fallite=new Set();
  function avanza(){
    if(!attivo)return;
    if(!ordine.length)ordine=ordineCasuale(tracce.filter(t=>!fallite.has(t)),corrente,casuale);
    const prossima=ordine.shift();
    if(!prossima){
      corrente=undefined;
      notifica(null);
      assente();
      return;
    }
    corrente=prossima;
    elemento.pause();
    elemento.src=corrente.file;
    suona();
  }
  function suona(){
    if(!attivo||inAvvio||!elemento.paused)return;
    const avvio=elemento.play();
    inAvvio=avvio;
    Promise.resolve(avvio).catch(()=>{/* Un gesto successivo riprova dopo un blocco del browser. */})
      .finally(()=>{
        if(inAvvio!==avvio)return;
        inAvvio=undefined;
        if(!attivo)elemento.pause();
      });
  }
  elemento.addEventListener('ended',avanza);
  elemento.addEventListener('playing',()=>notifica(corrente));
  elemento.addEventListener('error',()=>{
    if(!corrente)return;
    fallite.add(corrente);
    ordine=ordine.filter(t=>t!==corrente);
    inAvvio=undefined;
    avanza();
  });
  return {elemento,imposta(disponibile){
    attivo=disponibile;
    if(!attivo){elemento.pause();return;}
    if(!corrente||fallite.has(corrente)||elemento.ended)avanza();
    else suona();
  }};
}
