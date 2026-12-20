
const etichette={
  morte:()=>'Distrutta',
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
  if(e.tipo==='pesca')return app.querySelector('[data-mano="'+e.p+'"] :is(.carte-mano,.dorsi-rivali)')??app.querySelector('[data-mazzo="'+e.p+'"]');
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
  if(stato.scelta||stato.catena.length)return eventi?1370:850;
  return eventi?1240:690;
}

export function rilevaUnita(app){
  return new Map([...app.querySelectorAll('.unita[data-uid]')].map(elemento=>[
    elemento.dataset.uid,{elemento,rettangolo:elemento.getBoundingClientRect(),
      zona:elemento.closest('[data-campo],[data-base]')?.dataset,pronta:elemento.classList.contains('unita-pronta')}
  ]));
}

export function animaUnita(app,prima,transito,eventi=[]){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(const elemento of app.querySelectorAll('.unita[data-uid]')){
    const origine=prima.get(elemento.dataset.uid);
    const zona=elemento.closest('[data-campo],[data-base]')?.dataset;
    const r=elemento.getBoundingClientRect();
    let fotogrammi;
    if(!origine){
      const inizio=elemento.dataset.carta===transito?.id?transito.rettangolo:null;
      const x=inizio?inizio.left-r.left:0,y=inizio?inizio.top-r.top:26;
      fotogrammi=[{opacity:.34,transform:'translate('+x+'px,'+y+'px) scale(.74)',filter:'brightness(1.7)'},
        {opacity:1,transform:'none',filter:'brightness(1)'}];
    }
    else if(origine.zona?.campo!==zona?.campo||origine.zona?.base!==zona?.base){
      const limita=n=>Math.max(-260,Math.min(260,n));
      fotogrammi=[{transform:'translate('+limita(origine.rettangolo.left-r.left)+'px,'+
        limita(origine.rettangolo.top-r.top)+'px)'},{transform:'none'}];
    }else if(origine.pronta!==elemento.classList.contains('unita-pronta')){
      fotogrammi=[{rotate:origine.pronta?'0deg':'-7deg'},{rotate:origine.pronta?'-7deg':'0deg'}];
    }
    if(fotogrammi)elemento.animate(fotogrammi,{duration:480,easing:'cubic-bezier(.15,.83,.3,1)'});
  }
  const piano=document.querySelector('#effetti-visivi');
  for(const evento of eventi){
    const origine=prima.get(evento.uid);
    if(!origine)continue;
    const r=origine.rettangolo;
    if(r.bottom<0||r.top>innerHeight)continue;
    if(evento.tipo==='morte'){
      const copia=origine.elemento.cloneNode(true);
      copia.classList.add('dissolvenza-unita');
      copia.setAttribute('aria-hidden','true');
      copia.inert=true;
      Object.assign(copia.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px'});
      piano.append(copia);
      copia.animate([{opacity:1,filter:'brightness(1.15)'},{opacity:.75,filter:'sepia(1) brightness(1.5)',offset:.3},
        {opacity:0,transform:'translateY(-13px) scale(.82)',filter:'blur(8px)'}],
        {duration:780,fill:'both',easing:'ease-out'}).onfinish=()=>copia.remove();
    }
    if(evento.tipo==='attacco'){
      const arrivo=prima.get(evento.bersaglio);
      const unita=ancora(app,evento);
      if(!arrivo||!unita?.matches('.unita'))continue;
      const dx=(arrivo.rettangolo.left-r.left)*.16,dy=(arrivo.rettangolo.top-r.top)*.16;
      unita.animate([{transform:'none'},{transform:'translate('+dx+'px,'+dy+'px) scale(1.08)',offset:.35},{transform:'none'}],
        {duration:360,easing:'ease-out'});
    }
  }
}

export function animaCambioTurno(turno,giocatore){
  const piano=document.querySelector('#effetti-visivi');
  piano.querySelector('.passaggio-turno')?.remove();
  const titolo=document.createElement('span');
  titolo.className='passaggio-turno';
  titolo.textContent='Turno '+turno+' · '+giocatore;
  piano.append(titolo);
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const scia=document.createElement('span');
    scia.className='scia-cambio-turno';
    piano.append(scia);
    setTimeout(()=>scia.remove(),950);
  }
  setTimeout(()=>titolo.remove(),1200);
}

export function preparaEffettiVisivi(app,eventi){
  const gruppi=new Map();
  for(const e of eventi??[]){
    const chiave=[e.tipo,e.uid??'',e.bersaglio??'',e.campo??'',e.p].join(':');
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
    if(!Object.hasOwn(etichette,e.tipo))continue;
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
    if(movimento&&['danno','barriera','conquista','risolta'].includes(e.tipo)){
      const onda=document.createElement('span');
      onda.className='onda-azione onda-'+e.tipo;
      onda.style.left=(r.left+r.width*.5)+'px';
      onda.style.top=(r.top+r.height*.5)+'px';
      piano.append(onda);
      setTimeout(()=>onda.remove(),550);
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

export function centriPuntamento(fonte,bersaglio){
  if(!fonte||!bersaglio||fonte===bersaglio)return null;
  const centro=e=>{const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};};
  const a=centro(fonte),b=centro(bersaglio);
  return Math.hypot(b.x-a.x,b.y-a.y)>12?{a,b}:null;
}

export function disegnaPuntamento(punti,confermata=false){
  const piano=document.querySelector('#effetti-visivi');
  piano?.querySelector('.puntamento-anteprima')?.remove();
  if(!piano||!punti)return;
  if(confermata)piano.querySelector('.puntamento-confermato')?.remove();
  const {a,b}=punti, dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
  const ux=dx/d,uy=dy/d;
  const inizio={x:a.x+ux*9,y:a.y+uy*9},fine={x:b.x-ux*8,y:b.y-uy*8};
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('class','puntamento '+(confermata?'puntamento-confermato':'puntamento-anteprima'));
  svg.setAttribute('aria-hidden','true');
  const linea=document.createElementNS(ns,'path');
  linea.setAttribute('d','M '+inizio.x+' '+inizio.y+' Q '+((a.x+b.x)/2-uy*32)+' '+
    ((a.y+b.y)/2+ux*32)+' '+fine.x+' '+fine.y);
  const punta=document.createElementNS(ns,'path');
  punta.setAttribute('d','M '+fine.x+' '+fine.y+' L '+(fine.x-ux*18-uy*7)+' '+(fine.y-uy*18+ux*7)+
    ' L '+(fine.x-ux*18+uy*7)+' '+(fine.y-uy*18-ux*7)+' Z');
  punta.setAttribute('class','punta-freccia');
  const bagliore=linea.cloneNode();
  bagliore.setAttribute('class','scia-puntamento');
  const cerchio=document.createElementNS(ns,'circle');
  cerchio.setAttribute('cx',b.x);
  cerchio.setAttribute('cy',b.y);
  cerchio.setAttribute('r','17');
  cerchio.setAttribute('class','anello-puntamento');
  svg.append(linea,bagliore,cerchio,punta);
  piano.append(svg);
  if(confermata)setTimeout(()=>svg.remove(),650);
}

export function cartaVistaNellaScelta(stato,prospettiva){
  const scelta=stato.scelta;
  if(!scelta||scelta.p!==prospettiva)return null;
  if(scelta.job.a.azioni[0].tipo==='VISIONE')return stato.giocatori[prospettiva].mazzo[0]??null;
  return scelta.job.f.id??null;
}
