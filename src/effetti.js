
const etichette={
  danno:e=>'−'+e.numero,
  barriera:()=>'Barriera',
  conquista:e=>'Conquista · +'+e.numero+' PV',
  catena:()=>'In catena',
  risolta:()=>'Giocata risolta',
  pesca:e=>'+'+e.numero+(e.numero===1?' carta':' carte'),
  coperta:()=>'Carta coperta',
  rivelata:()=>'Carta rivelata',
  temporanea:()=>'Temporanea',
  svanisce:()=>'Temporaneo scade'
};

function ancora(app,e){
  if(e.tipo==='pesca')return app.querySelector('[data-mano="'+e.p+'"]')??app.querySelector('[data-mazzo="'+e.p+'"]');
  if(e.tipo==='catena')return app.querySelector('.zona-catena .prossima')??app.querySelector('.zona-catena');
  if(e.uid){
    const carta=app.querySelector('.unita[data-uid="'+e.uid+'"], .comando[data-uid="'+e.uid+'"]');
    if(carta)return carta;
  }
  if(e.campo>=0)return app.querySelector('[data-campo="'+e.campo+'"]');
  return app.querySelector('[data-base="'+e.p+'"]');
}

// Le destinazioni sono proiezioni delle mosse già autorizzate dal motore.
export function destinazioniTrascinamento(mosse,indice,tipoCarta){
  const destinazioni=new Map();
  for(const mossa of mosse){
    if(mossa.indice!==indice||mossa.nascosta!==undefined||!['gioca','nascondi'].includes(mossa.tipo))continue;
    const zona=mossa.pos>=0?'campo:'+mossa.pos:['Unit','Champion','Gear'].includes(tipoCarta)?'base':'catena';
    if(!destinazioni.has(zona))destinazioni.set(zona,[]);
    destinazioni.get(zona).push(mossa);
  }
  return destinazioni;
}

export function destinazioniUnita(mosse,uid){
  const destinazioni=new Map();
  for(const mossa of mosse){
    if(mossa.tipo!=='salpa'||mossa.uid!==uid)continue;
    const zona=mossa.pos<0?'base':'campo:'+mossa.pos;
    const opzioni=destinazioni.get(zona)??[];
    opzioni.push(mossa);
    destinazioni.set(zona,opzioni);
  }
  return destinazioni;
}

export function ritmoBot(stato,eventi){
  if(stato.scelta||stato.catena.length)return eventi?1100:730;
  return eventi?980:570;
}

export function rilevaUnita(app){
  return new Map([...app.querySelectorAll('.unita[data-uid]')].map(elemento=>[
    elemento.dataset.uid,{rettangolo:elemento.getBoundingClientRect(),
      zona:elemento.closest('[data-campo],[data-base]')?.dataset,pronta:elemento.classList.contains('unita-pronta')}
  ]));
}

export function animaUnita(app,prima){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(const elemento of app.querySelectorAll('.unita[data-uid]')){
    const origine=prima.get(elemento.dataset.uid);
    const zona=elemento.closest('[data-campo],[data-base]')?.dataset;
    const r=elemento.getBoundingClientRect();
    let fotogrammi;
    if(!origine)fotogrammi=[{opacity:.22,transform:'translateY(14px) scale(.91)'},{opacity:1,transform:'none'}];
    else if(origine.zona?.campo!==zona?.campo||origine.zona?.base!==zona?.base){
      const limita=n=>Math.max(-260,Math.min(260,n));
      fotogrammi=[{transform:'translate('+limita(origine.rettangolo.left-r.left)+'px,'+
        limita(origine.rettangolo.top-r.top)+'px)'},{transform:'none'}];
    }else if(origine.pronta!==elemento.classList.contains('unita-pronta')){
      fotogrammi=[{rotate:origine.pronta?'0deg':'-7deg'},{rotate:origine.pronta?'-7deg':'0deg'}];
    }
    if(fotogrammi)elemento.animate(fotogrammi,{duration:250,easing:'ease-out'});
  }
}

export function preparaEffettiVisivi(app,eventi){
  const gruppi=new Map();
  for(const e of eventi??[]){
    const chiave=[e.tipo,e.uid??'',e.campo??'',e.p].join(':');
    const gruppo=gruppi.get(chiave);
    if(gruppo)gruppo.numero+=(e.numero??1);
    else gruppi.set(chiave,{...e,numero:e.numero??1});
  }
  return [...gruppi.values()].slice(0,12).map(e=>({...e,prima:e.tipo==='pesca'?app.querySelector('[data-mazzo="'+e.p+'"]')?.getBoundingClientRect():e.uid?ancora(app,e)?.getBoundingClientRect():null}));
}

export function mostraEffettiVisivi(app,eventi){
  const piano=document.querySelector('#effetti-visivi');
  const movimento=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  for(const e of eventi){
    const elemento=ancora(app,e);
    if(movimento&&elemento&&['danno','barriera','conquista','catena'].includes(e.tipo)){
      const colore={danno:'#ff967c',barriera:'#9be8ff',conquista:'#ffdc8a',catena:'#c5a3ff'}[e.tipo];
      elemento.animate([{outline:'2px solid '+colore,outlineOffset:'2px'},
        {outline:'2px solid transparent',outlineOffset:'7px'}],{duration:380,easing:'ease-out'});
    }
    const ancoraAttuale=elemento?.getBoundingClientRect();
    const cartaPresente=e.uid&&app.querySelector('.unita[data-uid="'+e.uid+'"], .comando[data-uid="'+e.uid+'"]');
    const r=(cartaPresente||!e.uid)?ancoraAttuale:(e.prima??ancoraAttuale);
    if(!r||!r.width||(e.tipo!=='pesca'&&(r.bottom<0||r.top>innerHeight)))continue;
    if(e.tipo==='pesca'&&movimento&&e.prima){
      const arrivo=r.top+r.height*.33;
      const x=Math.max(24,Math.min(innerWidth-24,r.left+r.width/2));
      const y=Math.max(40,Math.min(innerHeight-45,arrivo));
      for(let i=0;i<Math.min(3,e.numero);i++){
        const dorso=document.createElement('span');
        dorso.className='dorso-pescato';
        dorso.setAttribute('aria-hidden','true');
        dorso.style.left=e.prima.left+e.prima.width/2+'px';
        dorso.style.top=e.prima.top+e.prima.height/2+'px';
        dorso.textContent='◆';
        piano.append(dorso);
        const dx=x-e.prima.left-e.prima.width/2+12*i,dy=y-e.prima.top-e.prima.height/2;
        const volo=dorso.animate([{transform:'translate(-50%,-50%) scale(.6)',opacity:.82},
          {transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px)) rotate(12deg)',opacity:.98,offset:.85},
          {transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px)) scale(.9)',opacity:0}],
          {duration:500,delay:i*65,easing:'ease-out',fill:'both'});
        volo.onfinish=()=>dorso.remove();
      }
    }
    const effetto=document.createElement('span');
    effetto.className='segnale-visivo segnale-'+e.tipo;
    effetto.style.left=Math.max(55,Math.min(innerWidth-55,r.left+r.width/2))+'px';
    effetto.style.top=Math.max(30,Math.min(innerHeight-24,r.top+r.height*.46))+'px';
    const testo=document.createElement('span');
    testo.textContent=etichette[e.tipo](e);
    effetto.append(testo);
    piano.append(effetto);
    setTimeout(()=>effetto.remove(),720);
  }
}
