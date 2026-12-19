import { validaMazzo, domini, nomiDomini, effettiItaliani } from './cards.js';

export const nomi = ['Giocatore 1','Giocatore 2'];
export const fasi = {ripristino:'Ripristino',canalizzazione:'Canalizzazione',principale:'Schieramento',combattimento:'Combattimento',finale:'Fine turno'};

export function creaMotore(carte,formato={}) {
  const avversario = p => 1-p;
  const espandi = lista => Object.entries(lista).flatMap(([id,n])=>Array(n).fill(id));
  const valore = (c,k) => {
    const parola=c.paroleChiave.find(x=>x.tipo===k);
    return parola?(parola.valore??1):0;
  };
  const log = (s,m,tipo='azione') => {s.log.push({m,tipo});};
  // Segnali transitori per il tavolo. Non fanno parte dello stato restituito né della cronaca.
  const segnale=(s,tipo,dati)=>s.effettiVisivi?.push({tipo,...dati});
  const posizioneVisiva=(s,u)=>({uid:u.uid,p:u.p,campo:luogo(s,u)});
  // Parola chiave di un'unità in gioco: quella stampata oppure una condizionata attiva in questo momento.
  const parola = (s,u,k) => {
    const c=carte[u.id];
    let n=valore(c,k);
    for(const d of c.paroleDinamiche??[])if(d.tipo===k&&verificaCondizione(s,{condizione:d.condizione},u))n=Math.max(n,d.valore??1);
    return n;
  };
  const presente = (s,id) => [...s.giocatori.flatMap(p=>p.base),...s.isole.flatMap(i=>i.unita)].find(u=>u.uid===id);
  const unita = s => [...s.giocatori.flatMap(p=>p.base),...s.isole.flatMap(i=>i.unita)];
  const luogo = (s,u) => s.isole.findIndex(i=>i.unita.some(x=>x.uid===u.uid));
  const rimuovi = (s,u) => {
    const pos=luogo(s,u);
    const fila=pos<0?s.giocatori[u.p].base:s.isole[pos].unita;
    fila.splice(fila.findIndex(x=>x.uid===u.uid),1);
  };
  function mescola(lista, seme) {
    for (let i=lista.length-1;i>0;i--) {
      seme=(Math.imul(seme,1664525)+1013904223)>>>0;
      const j=seme%(i+1);
      [lista[i],lista[j]]=[lista[j],lista[i]];
    }
    return lista;
  }
  function nuovaPartita(mazzi,{seme=17,soglia=8}={}) {
    if (mazzi.length!==2 || mazzi.some(m=>validaMazzo(m,carte,formato).length)) throw Error('Servono due mazzi validi.');
    if (!Number.isInteger(soglia)||soglia<1||soglia>30) throw Error('La soglia deve essere tra 1 e 30.');
    const s={turno:1,attivo:0,primo:0,fase:'ripristino',vincitore:null,soglia,seriale:0,
      priorita:null,passaggi:0,catena:[],lavori:[],scelta:null,campoScontro:null,attaccante:null,log:[],
      // Campi: i primi due sono quelli pescati a caso (con il seme) dai campi dei mazzi, il terzo da formato.campi o generico.
      isole:[1,1,2].map((punti,i)=>{
        const pescato=i<2&&mazzi[i].campi?.length?mescola(mazzi[i].campi.slice(),seme+i*53)[0]:undefined;
        const c=carte[pescato??formato.campi?.[i]];
        return {id:c?.id,nome:c?.nome??'Campo '+(i+1),punti:c?.puntiCampo??punti,controllo:null,ultimo:null,unita:[],
          ...(pescato?{portatoDa:i}:{})};
      }),
      giocatori:mazzi.map((m,p)=>({legend:m.legend,campione:m.champion,campioneScelto:m.champion,mazzo:mescola(espandi(m.main),seme+p*31),
        rune:mescola(espandi(m.rune),seme+p*71),canalizzate:[],energia:0,energiaIncantesimi:0,entranoPronte:false,potere:Object.fromEntries(domini.map(d=>[d,0])),
        mano:[],scarti:[],esilio:[],base:[],artefatti:[],leggendaPronta:true,scartateNelTurno:0,punti:0}))};
    for (const p of s.giocatori) p.mano.push(...p.mazzo.splice(0,5));
    log(s,'La partita ha inizio.');
    return s;
  }
  const giocatoreDiTurno = s => s.scelta?.p ?? s.priorita ?? s.attivo;
  // Risorse (regole 163-167): le rune canalizzate sono {id,pronta}. Esaurire una runa aggiunge 1 energia,
  // riciclarla (torna in fondo al mazzo delle rune, anche se esaurita) aggiunge 1 potere del suo dominio.
  // energia, energiaIncantesimi e potere sono la riserva (Rune Pool), svuotata a inizio fase principale e a fine turno.
  const dominioRuna = r => carte[r.id].domini[0];
  const svuotaRiserve = s => {for(const g of s.giocatori){g.energia=0;g.energiaIncantesimi=0;for(const d of domini)g.potere[d]=0;}};
  // Pagamento automatico: prima la riserva (l'energia per soli incantesimi per prima), poi esaurisce rune pronte
  // per l'energia, preferendo quelle dei domini da riciclare, infine ricicla rune del dominio richiesto, prima le esaurite.
  const paga = (s,p,c,energia=c.costoEnergia??0,incantesimo=false) => {
    const riservata=incantesimo?Math.min(p.energiaIncantesimi,energia):0;
    p.energiaIncantesimi-=riservata;
    let resto=energia-riservata;
    const dallaRiserva=Math.min(p.energia,resto);
    p.energia-=dallaRiserva; resto-=dallaRiserva;
    const mancante=Object.create(null);
    for (const [d,n] of Object.entries(c.costoPotere??{})){
      const usato=Math.min(p.potere[d],n);
      p.potere[d]-=usato;
      if(n>usato)mancante[d]=n-usato;
    }
    const pronte=p.canalizzate.filter(r=>r.pronta).sort((a,b)=>(mancante[dominioRuna(b)]?1:0)-(mancante[dominioRuna(a)]?1:0));
    const esaurite=pronte.slice(0,resto);
    for(const r of esaurite)r.pronta=false;
    const riciclate=[];
    for(const [d,n] of Object.entries(mancante)){
      const candidate=p.canalizzate.filter(r=>dominioRuna(r)===d).sort((a,b)=>a.pronta-b.pronta).slice(0,n);
      for(const r of candidate){p.canalizzate.splice(p.canalizzate.indexOf(r),1);p.rune.push(r.id);riciclate.push(d);}
    }
    if(esaurite.length||riciclate.length){
      const parti=[...(esaurite.length?['esaurisce '+(esaurite.length===1?'1 runa':esaurite.length+' rune')]:[]),
        ...Object.entries(Object.groupBy(riciclate,d=>d)).map(([d,v])=>'ricicla '+(v.length===1?'1 runa':v.length+' rune')+' '+nomiDomini[d])];
      log(s,nomi[s.giocatori.indexOf(p)]+' '+parti.join(' e ')+'.');
    }
  };
  // Una runa pronta può dare sia energia (esaurendola) sia potere (riciclandola): i due controlli sono indipendenti.
  const puoPagare = (p,c,energia=c.costoEnergia??0,incantesimo=false) =>
    p.energia+(incantesimo?p.energiaIncantesimi:0)+p.canalizzate.filter(r=>r.pronta).length>=energia &&
    Object.entries(c.costoPotere??{}).every(([d,n])=>p.potere[d]+p.canalizzate.filter(r=>dominioRuna(r)===d).length>=n);
  // Campi di battaglia con abilità come fonti: «qui» è il campo stesso, p è il giocatore a cui si riferisce l'effetto.
  const fontiCampi = (s,p) => s.isole.flatMap((i,campo)=>i.id&&carte[i.id]?.effetti.length?[{id:i.id,p,campo}]:[]);
  const fonti = (s,p) => [
    {id:s.giocatori[p].legend,p}, ...s.giocatori[p].artefatti.map(a=>({id:a.id,p})), ...unita(s).filter(u=>u.p===p)
  ];
  // Luogo come stringa confrontabile: «c<n>» per un campo, «b<p>» per la base del giocatore p.
  const posizione=(s,u)=>{const i=luogo(s,u);return i>=0?'c'+i:'b'+u.p;};
  // «Qui» per una fonte: il campo indicato dall'innesco (per esempio quello conquistato), altrimenti il luogo dell'unità.
  // Fonti con abilità attivabili: unità (per uid), Leggenda e artefatti (senza uid, per non sembrare unità).
  const attivabili=(s,p)=>{
    const g=s.giocatori[p];
    return [
      ...(carte[g.legend]?[{f:{id:g.legend,p},pronto:g.leggendaPronta,rif:{fonte:'leggenda'},esaurisci:()=>{g.leggendaPronta=false;}}]:[]),
      ...g.artefatti.map((x,n)=>({f:{id:x.id,p},pronto:x.pronto,rif:{fonte:'artefatto',n},esaurisci:()=>{x.pronto=false;}})),
      ...unita(s).filter(u=>u.p===p).map(u=>({f:u,pronto:u.pronto,rif:{uid:u.uid},esaurisci:()=>{u.pronto=false;}}))
    ];
  };
  // Heimerdinger - Inventor: per ogni unità con copiaAbilitaEsaurimento, le attivazioni con Esaurisci distinte
  // (per carta e indice) di Leggenda, artefatti e altre unità alleate in gioco, anche se l'originale è esaurito.
  // Ricalcolate a ogni generazione delle mosse; la fonte, che si esaurisce e paga, è Heimerdinger.
  const copie=(s,p)=>{
    const fonti=attivabili(s,p);
    return fonti.filter(x=>x.f.uid!==undefined&&carte[x.f.id].copiaAbilitaEsaurimento).flatMap(h=>{
      const perCarta=new Map();
      for(const {f} of fonti)if(f.uid!==h.f.uid&&!carte[f.id].copiaAbilitaEsaurimento)carte[f.id].effetti.forEach((a,indice)=>{
        if(a.innesco==='ATTIVAZIONE'&&a.esaurisciFonte){if(!perCarta.has(f.id))perCarta.set(f.id,new Set());perCarta.get(f.id).add(indice);}
      });
      return [...perCarta].map(([id,copia])=>({...h,id,copia}));
    });
  };
  const luogoFonte=(s,f)=>f.campo!==undefined?'c'+f.campo:f.uid!==undefined&&presente(s,f.uid)?posizione(s,f):null;
  // Unica unità del proprio controllore nel suo luogo.
  const sola=(s,u)=>{const qui=posizione(s,u);return unita(s).filter(v=>v.p===u.p&&posizione(s,v)===qui).length===1;};
  function bersagli(s,b,fonte) {
    const filtri = {
      SE_STESSO:u=>u.uid===fonte.uid, UNITA_ALLEATA:u=>u.p===fonte.p,
      UNITA_NEMICA:u=>u.p!==fonte.p, QUALSIASI_UNITA:()=>true
    };
    const campoValido=i=>b.controlloCampo===undefined || i!==undefined&&({
      ALLEATO:()=>controllo(i)===fonte.p, NEMICO:()=>controllo(i)===avversario(fonte.p),
      LIBERO:()=>controllo(i)===null
    }[b.controlloCampo])();
    // Con «base: true» la base del controllore (-1) è una destinazione ammessa oltre ai campi.
    // Giocata dalla zona coperta: le scelte restano sul campo dov'era nascosta (regola 811.1.d.2).
    const coperta=fonte.nascosta;
    if (b.tipo==='BATTLEFIELD') return [...(b.base&&coperta===undefined?[-1]:[]),...s.isole.flatMap((i,n)=>campoValido(i)&&(coperta===undefined||n===coperta)?[n]:[])];
    if (b.tipo==='CARTA_MANO') return s.giocatori[fonte.p].mano.map((_,n)=>'m'+n);
    if (b.tipo==='GIOCATORE') return s.giocatori.map((_,i)=>i);
    // Carte dei propri scarti («s<indice>»), una scelta per ogni carta diversa.
    if (b.tipo==='CARTA_SCARTI'){
      const scarti=s.giocatori[fonte.p].scarti;
      const adatta=c=>b.tipoCarta==='INCANTESIMO'?c.tipo==='Spell':['Unit','Champion'].includes(c.tipo);
      return [...new Set(scarti)].filter(id=>adatta(carte[id])).map(id=>'s'+scarti.indexOf(id));
    }
    if (!filtri[b.tipo]) return [];
    return unita(s).filter(u=>filtri[b.tipo](u)&&campoValido(s.isole[luogo(s,u)])&&
      (!b.inScontro||luogo(s,u)===s.campoScontro)&&(!b.inCampo||luogo(s,u)>=0)&&
      (b.costoMax===undefined||carte[u.id].costoEnergia<=b.costoMax)&&
      (b.forzaMax===undefined||statistiche(s,u).forza<=b.forzaMax)&&
      (!b.dominio||carte[u.id].domini.includes(b.dominio))&&
      (b.pronto===undefined||u.pronto===b.pronto)&&(!b.altra||u.uid!==fonte.uid)&&
      (!b.ruolo||luogo(s,u)===s.campoScontro&&(u.p===s.attaccante)===(b.ruolo==='ATTACCANTE'))&&(!b.sola||sola(s,u))&&
      (!b.qui||posizione(s,u)===luogoFonte(s,fonte))&&(coperta===undefined||luogo(s,u)===coperta)).map(u=>u.uid)
      // «… o un artefatto»: anche gli artefatti in gioco di entrambi i giocatori («g<n>»).
      .concat(b.oArtefatto&&coperta===undefined?s.giocatori.flatMap(g=>g.artefatti.filter(x=>x.uid).map(x=>x.uid)):[]);
  }
  function verificaCondizione(s,a,f) {
    if(a.soloInCampo&&(f.uid===undefined||luogo(s,f)<0))return false;
    if(a.soloInScontro){
      const presenti=s.isole[s.campoScontro]?.unita.filter(u=>u.p===f.p)??[];
      if(presenti.length!==1||presenti[0].uid!==f.uid)return false;
    }
    if(!a.condizione)return true;
    const p=a.condizione.chi==='ALLEATO'?f.p:avversario(f.p);
    if(a.condizione.zona==='RUNE')return s.giocatori[p].canalizzate.length>=a.condizione.minimo;
    if(a.condizione.zona==='MANO')return s.giocatori[p].mano.length<=a.condizione.massimo;
    if(a.condizione.zona==='NASCOSTE')return s.isole.filter(i=>i.nascosta?.p===p).length>=a.condizione.minimo;
    if(a.condizione.zona==='SCARTI_TURNO')return s.giocatori[p].scartateNelTurno>=a.condizione.minimo;
    if(a.condizione.zona==='QUI'){
      const qui=luogoFonte(s,f), q=a.condizione;
      return qui!==null&&unita(s).filter(u=>u.p===p&&posizione(s,u)===qui&&(q.pronta===undefined||u.pronto===q.pronta)).length>=q.minimo;
    }
    return s.isole.filter(i=>controllo(i)===p).length>=a.condizione.minimo;
  }
  function modificatore(e,moltiplicatore=1) {
    const n=e.valore*moltiplicatore;
    return {forza:e.soloSalute?0:n,salute:e.soloForza?0:n,...(e.minimo===undefined?{}:{minimo:e.minimo})};
  }
  // Applica i modificatori in ordine: uno con minimo non porta la forza sotto quella soglia
  // e non agisce se la forza è già più bassa.
  const sommaForza=(base,mods)=>mods.reduce((n,m)=>m.minimo===undefined?n+m.forza:Math.max(n+m.forza,Math.min(n,m.minimo)),base);
  function statistiche(s,u) {
    const c=carte[u.id];
    const mods=[...u.mod];
    for (const f of [...fonti(s,u.p),...fonti(s,avversario(u.p)),...fontiCampi(s,u.p)]) for (const a of carte[f.id].effetti) {
      if (a.innesco!=='AURA_PASSIVA'||!verificaCondizione(s,a,f)||!bersagli(s,a.bersaglio,f).includes(u.uid)) continue;
      mods.push(...a.azioni.filter(e=>e.tipo==='POTENZIA_STATISTICHE'||e.tipo==='INDEBOLISCI_STATISTICHE')
        .map(e=>modificatore(e,e.tipo==='INDEBOLISCI_STATISTICHE'?-1:1)));
    }
    return {forza:Math.max(0,sommaForza(c.forza,mods)),
      salute:c.salute+mods.reduce((n,m)=>n+m.salute,0)-u.danni};
  }
  // Costo in energia di una carta per p, con le riduzioni delle aure sugli incantesimi applicate in ordine.
  // Con «pagato» si applica la riduzione legata al costo aggiuntivo della carta.
  function costoEnergia(s,p,c,pagato=false) {
    let n=c.costoEnergia??0;
    if(pagato&&c.costoAggiuntivo?.riduzione)n=Math.max(0,n-c.costoAggiuntivo.riduzione);
    if(c.riduzionePerScarti)n=Math.max(0,n-c.riduzionePerScarti*s.giocatori[p].scarti.length);
    if(c.tipo!=='Spell')return n;
    for(const f of fonti(s,p))for(const a of carte[f.id].effetti){
      if(a.innesco!=='AURA_PASSIVA'||!verificaCondizione(s,a,f))continue;
      for(const e of a.azioni)if(e.tipo==='RIDUCI_COSTO_INCANTESIMI')n=Math.max(n-e.valore,Math.min(n,e.minimo??0));
    }
    return n;
  }
  function accoda(s,innesco,sorgenti,...dopo) {
    const lavori=sorgenti.flatMap(f=>carte[f.id].effetti.filter(a=>a.innesco===innesco).map(a=>({a,f})));
    s.lavori.unshift(...lavori,...dopo);
  }
  function vittoria(s,p) {
    if(s.vincitore!==null) return;
    s.vincitore=p; s.priorita=null; s.scelta=null; s.campoScontro=null; s.lavori=[]; s.catena=[];
    log(s,nomi[p]+' vince la partita.','vittoria');
  }
  function punti(s,p,n,motivo) {
    s.giocatori[p].punti+=n;
    log(s,nomi[p]+' · +'+n+' punti ('+motivo+').','punteggio');
    if(s.giocatori[p].punti>=s.soglia) vittoria(s,p);
  }
  function pesca(s,i,n) {
    const p=s.giocatori[i];
    for(let j=0;j<n;j++){
      if(!p.mazzo.length){log(s,nomi[i]+' ha esaurito il mazzo.');vittoria(s,avversario(i));return;}
      p.mano.push(p.mazzo.shift());
      segnale(s,'pesca',{p:i});
    }
  }
  function schiera(s,p,id,pos) {
    const c=carte[id];
    const u={uid:'u'+ ++s.seriale,id,p,pronto:!!valore(c,'RAPIDO'),danni:0,barriera:!!valore(c,'BARRIERA'),mod:[],...(valore(c,'TEMPORANEA')?{temporaneo:true}:{})};
    (pos===-1?s.giocatori[p].base:s.isole[pos].unita).push(u);
    // Entra pronta per un effetto del turno o per un'aura che la include tra i propri bersagli.
    if(s.giocatori[p].entranoPronte||fonti(s,p).some(f=>carte[f.id].effetti.some(a=>a.innesco==='AURA_PASSIVA'&&
      a.azioni.some(e=>e.tipo==='ENTRANO_PRONTE')&&verificaCondizione(s,a,f)&&bersagli(s,a.bersaglio,f).includes(u.uid))))u.pronto=true;
    if(u.temporaneo)segnale(s,'temporanea',posizioneVisiva(s,u));
    return u;
  }
  function congeda(s,u,destinazione) {
    rimuovi(s,u);
    const p=s.giocatori[u.p], c=carte[u.id];
    if(c.pedina) return;
    // Solo il campione schierato dalla zona di comando vi ritorna; le altre copie seguono la destinazione ordinaria.
    if(c.tipo==='Champion'&&u.comando) p.campione=u.id;
    else p[destinazione].push(u.id);
  }
  function danno(s,u,n) {
    if(n<=0) return;
    if(u.barriera){
      u.barriera=false;
      segnale(s,'barriera',posizioneVisiva(s,u));
      return;
    }
    const ricevuto=Math.max(0,n-parola(s,u,'DEVIAZIONE'));
    u.danni+=ricevuto;
    if(ricevuto)segnale(s,'danno',{...posizioneVisiva(s,u),numero:ricevuto});
  }
  // Scarto dalla mano (regola 423): conta per «in questo turno» e accoda gli inneschi allo scarto delle carte scartate.
  // Gli inneschi seguono il resto dell'effetto della stessa fonte, che si risolve per intero.
  function scarta(s,p,indici,fonte,motivo='') {
    const g=s.giocatori[p], ids=[];
    for(const n of [...indici].sort((a,b)=>b-a))ids.unshift(...g.mano.splice(n,1));
    if(!ids.length)return ids;
    g.scarti.push(...ids);
    g.scartateNelTurno+=ids.length;
    if(fonte)fonte.scartata=ids.at(-1);
    log(s,nomi[p]+' scarta '+ids.map(id=>carte[id].nome).join(', ')+motivo+'.');
    const lavori=ids.flatMap(id=>carte[id].effetti.filter(a=>a.innesco==='ALLO_SCARTO').map(a=>({a,f:{id,p}})));
    const dopo=fonte?s.lavori.findLastIndex(j=>j.f===fonte)+1:0;
    s.lavori.splice(dopo,0,...lavori);
    return ids;
  }
  // Restituisce true se l'unità muore davvero. Con «richiamo» torna invece nella base esaurita e senza danni:
  // non è uno spostamento e non è una morte, quindi non scatta alcun innesco.
  function distruggi(s,u) {
    if(u.richiamo){
      rimuovi(s,u);
      Object.assign(u,{richiamo:false,danni:0,pronto:false});
      s.giocatori[u.p].base.push(u);
      log(s,carte[u.id].nome+' torna nella base esaurita invece di morire.','scontro');
      return false;
    }
    segnale(s,'morte',posizioneVisiva(s,u));
    congeda(s,u,'scarti');
    log(s,carte[u.id].nome+' è distrutta.','scontro');
    // Prima unità alleata morta nel turno: si innescano solo le fonti ancora in gioco (non quella appena morta).
    const g=s.giocatori[u.p];
    g.mortiNelTurno=(g.mortiNelTurno??0)+1;
    if(g.mortiNelTurno===1)accoda(s,'PRIMA_MORTE_ALLEATA',fonti(s,u.p));
    return true;
  }
  // Artefatto distrutto: va negli scarti del proprietario e innesca i suoi effetti «distrutto».
  function distruggiArtefatto(s,p,x) {
    const g=s.giocatori[p];
    g.artefatti.splice(g.artefatti.indexOf(x),1);
    g.scarti.push(x.id);
    log(s,carte[x.id].nome+' è distrutto.','scontro');
    accoda(s,'ALLA_MORTE_UNITA',[{id:x.id,p}]);
  }
  const artefatto=(s,uid)=>{for(const [p,g] of s.giocatori.entries()){const x=g.artefatti.find(a=>a.uid===uid);if(x)return {p,x};}return null;};
  // Respingere: chi sceglie come bersaglio un'unità avversaria con questa parola paga 1 potere di qualsiasi dominio.
  const sceltaSingola=b=>!b.tutti&&['UNITA_ALLEATA','UNITA_NEMICA','QUALSIASI_UNITA'].includes(b.tipo);
  const respinge=(s,f,uid)=>{const u=presente(s,uid);return u&&u.p!==f.p?parola(s,u,'RESPINGERE'):0;};
  const potereLibero=g=>domini.reduce((n,d)=>n+g.potere[d],0)+g.canalizzate.length;
  const scegliibili=(s,b,f,validi)=>sceltaSingola(b)?validi.filter(uid=>respinge(s,f,uid)<=potereLibero(s.giocatori[f.p])):validi;
  // 1 potere di qualsiasi dominio: prima dalla riserva, altrimenti riciclando una runa (prima quelle esaurite).
  function pagaPotereQualsiasi(s,g) {
    const d=domini.find(d=>g.potere[d]>0)??dominioRuna([...g.canalizzate].sort((a,b)=>a.pronta-b.pronta)[0]);
    paga(s,g,{costoPotere:{[d]:1}},0);
  }
  function pagaRespingere(s,f,uid) {
    const n=respinge(s,f,uid), g=s.giocatori[f.p];
    for(let k=0;k<n;k++)pagaPotereQualsiasi(s,g);
    if(n)log(s,nomi[f.p]+' paga '+n+' potere per scegliere '+carte[presente(s,uid).id].nome+' (Respingere).','effetto');
  }
  function morti(s) {
    const caduti=unita(s).filter(u=>statistiche(s,u).salute<=0).filter(u=>distruggi(s,u));
    if(caduti.length) accoda(s,'ALLA_MORTE_UNITA',caduti);
  }
  function controllo(i) {
    if(i.unita.some(u=>u.p===0)) return i.unita.some(u=>u.p===1)?'contesa':0;
    return i.unita.length?1:null;
  }
  function aggiornaIsole(s) {
    for (const i of s.isole) {
      const nuovo=controllo(i);
      // Carta nascosta su un campo che il suo controllore non controlla più: va negli scarti, rivelata.
      // Durante uno scontro (campo conteso) il controllo non cambia.
      if(i.nascosta&&nuovo!=='contesa'&&nuovo!==i.nascosta.p){
        const {id,p}=i.nascosta;
        s.giocatori[p].scarti.push(id);
        i.nascosta=undefined;
        log(s,'La carta nascosta di '+nomi[p]+' su '+i.nome+' ('+carte[id].nome+') va negli scarti: il campo non è più suo.','effetto');
      }
      if(i.controllo===nuovo) continue;
      i.controllo=nuovo;
      if(typeof nuovo!=='number'||i.ultimo===nuovo) continue;
      i.ultimo=nuovo;
      for(const u of i.unita) {
        const n=parola(s,u,'POTENZIA_ALLA_CONQUISTA');
        if(n) u.mod.push({forza:n,salute:0});
      }
      segnale(s,'conquista',{p:nuovo,campo:s.isole.indexOf(i),numero:i.punti});
      punti(s,nuovo,i.punti,'conquista di '+i.nome);
      if(s.vincitore!==null) return;
      accoda(s,'ALLA_CONQUISTA_BATTLEFIELD',i.unita);
      // Inneschi del giocatore che conquista (Leggenda, artefatti, unità): ricordano il campo conquistato.
      const campo=s.isole.indexOf(i);
      accoda(s,'ALLA_CONQUISTA_GIOCATORE',fonti(s,nuovo).map(f=>({...f,campo})));
      if(i.id)accoda(s,'CONQUISTA_QUI',[{id:i.id,p:nuovo,campo}]);
    }
  }
  const operazioni = {
    // «Il suo controllore pesca»: pesca chi controllava l'unità dell'effetto precedente della stessa carta.
    PESCA_CARTE:({s,p,n,e,f})=>pesca(s,e.alControllore?f.controllorePrecedente:p,n),
    // Senza bersaglio: le unità che il giocatore schiera fino a fine turno entrano pronte. Come aura la legge schiera().
    ENTRANO_PRONTE:({g,b})=>{if(b.tipo==='NESSUNO')g.entranoPronte=true;},
    GUADAGNA_ENERGIA:({g,n,e})=>{if(e.soloIncantesimi)g.energiaIncantesimi+=n;else g.energia+=n;},
    // Agisce solo come aura: il motore la legge nel calcolo del costo degli incantesimi.
    RIDUCI_COSTO_INCANTESIMI:()=>{},
    // Agisce solo come aura: il motore la somma ai danni di incantesimi e abilità in applica().
    BONUS_DANNI:()=>{},
    // Temporaneo su un'unità o su un artefatto (bersaglio «g<n>»).
    TEMPORANEO:({s,u,t})=>{
      if(u){
        u.temporaneo=true;
        segnale(s,'temporanea',posizioneVisiva(s,u));
        return;
      }
      const a=artefatto(s,t);
      if(a){
        a.x.temporaneo=true;
        segnale(s,'temporanea',{p:a.p,uid:a.x.uid});
      }
    },
    // Visione: la prima carta del mazzo va in fondo; la cronaca non ne rivela il nome.
    VISIONE:({s,p,g})=>{if(g.mazzo.length){g.mazzo.push(g.mazzo.shift());log(s,nomi[p]+' ricicla la carta guardata in fondo al mazzo.','effetto');}},
    GUADAGNA_POTERE:({g,n,e,f})=>{g.potere[e.dominio??carte[f.id].domini[0]]+=n;},
    INFLIGGI_DANNI:({s,u,n})=>u&&danno(s,u,n),
    CURA:({u,n})=>{if(u)u.danni=Math.max(0,u.danni-n);},
    POTENZIA_STATISTICHE:({u,e})=>u?.mod.push({...modificatore(e),temporaneo:e.temporaneo,...(e.fineScontro?{fineScontro:true,temporaneo:true}:{})}),
    VITTORIA:({s,p,f})=>{log(s,carte[f.id].nome+' · condizione di vittoria soddisfatta.','effetto');vittoria(s,p);},
    INDEBOLISCI_STATISTICHE:({u,e})=>u?.mod.push({...modificatore(e,-1),temporaneo:e.temporaneo}),
    DISTRUGGI_UNITA:({s,u})=>{if(u&&distruggi(s,u))accoda(s,'ALLA_MORTE_UNITA',[u]);},
    // La prossima volta che muore in questo turno, l'unità torna nella base esaurita.
    RICHIAMO_INVECE_DELLA_MORTE:({u})=>{if(u)u.richiamo=true;},
    // L'unità scelta dall'effetto precedente della stessa carta e il bersaglio si infliggono danni pari alla propria forza.
    DUELLO:({s,u,f})=>{
      const amica=f.precedente===undefined?null:presente(s,f.precedente);
      if(!u||!amica||amica===u){log(s,'Il duello non avviene: manca una delle due unità.','effetto');return;}
      const [fa,fn]=[statistiche(s,amica).forza,statistiche(s,u).forza];
      danno(s,u,fa);danno(s,amica,fn);
      log(s,carte[amica.id].nome+' e '+carte[u.id].nome+' si infliggono '+fa+' e '+fn+' danni.','scontro');
    },
    RIMBALZA_IN_MANO:({s,u})=>u&&congeda(s,u,'mano'),
    ESILIA_UNITA:({s,u})=>u&&congeda(s,u,'esilio'),
    SPOSTA_UNITA:({s,u,e})=>{
      if(!u)return;
      const dest=e.isola??(luogo(s,u)+1)%s.isole.length;
      rimuovi(s,u);
      (dest===-1?s.giocatori[u.p].base:s.isole[dest].unita).push(u);
      accoda(s,'AL_MOVIMENTO',[u]);
    },
    // Riceve l'intera selezione: scarta dalla posizione più alta per non spostare gli indici ancora da leggere.
    SCARTA_CARTE:({s,p,t,f})=>{scarta(s,p,t.map(x=>Number(x.slice(1))),f);},
    RECUPERA_IN_MANO:({s,p,g,t})=>{
      const i=Number(String(t).slice(1)), id=g.scarti[i];
      if(id===undefined)return;
      g.scarti.splice(i,1);g.mano.push(id);
      log(s,nomi[p]+' riprende in mano '+carte[id].nome+' dagli scarti.');
    },
    // Dall'innesco allo scarto: la carta, se è ancora negli scarti, si gioca nella base pagando il costo dell'effetto.
    GIOCA_DAGLI_SCARTI:({s,p,g,f})=>{
      const i=g.scarti.lastIndexOf(f.id);
      if(i<0){log(s,carte[f.id].nome+' non è più negli scarti.','effetto');return;}
      g.scarti.splice(i,1);
      const u=schiera(s,p,f.id,-1);
      log(s,nomi[p]+' gioca '+carte[f.id].nome+' dagli scarti nella base.');
      accoda(s,'ALLA_GIOCATA',[u]);
    },
    RIPRISTINA_CARTA:({u})=>{if(u)u.pronto=true;},
    // Rende pronte fino a N rune esaurite del giocatore.
    RIPRISTINA_RUNE:({g,n})=>{for(const r of g.canalizzate.filter(r=>!r.pronta).slice(0,n))r.pronta=true;},
    ESAURISCI_CARTA:({u})=>{if(u)u.pronto=false;},
    GUADAGNA_PUNTI:({s,p,n,f})=>punti(s,p,n,carte[f.id].nome),
    // «qui»: sul campo in cui si trova la fonte, altrimenti nella base.
    // Da una carta giocata dalla zona coperta le pedine arrivano sul campo dov'era nascosta.
    CREA_PEDINA:({s,n,f,t,b,e})=>{
      const pos=b.tipo==='BATTLEFIELD'?t:f.nascosta!==undefined?f.nascosta:e.qui&&f.uid!==undefined?luogo(s,f):-1;
      for(let k=0;k<n;k++){
        const u=schiera(s,f.p,e.carta,pos);
        if(e.pronta)u.pronto=true;
        if(e.temporanea&&!u.temporaneo){
          u.temporaneo=true;
          segnale(s,'temporanea',posizioneVisiva(s,u));
        }
      }
    },
    // Una runa canalizzata esaurita non dà energia finché non torna pronta, ma si può riciclare per il potere.
    // Con «altrimentiPesca» si pesca se non è stato possibile canalizzare alcuna runa.
    CANALIZZA_RUNE:({s,p,g,n,e})=>{
      const canalizzate=g.rune.splice(0,n);
      for(const id of canalizzate)g.canalizzate.push({id,pronta:!e.esaurite});
      if(!canalizzate.length&&e.altrimentiPesca)pesca(s,p,e.altrimentiPesca);
    },
    EVOCA_UNITA:({s,g,p,n,e,b,t})=>{
      const evocate=[];
      for(let k=0;k<n;k++){
        const indice=g.mano.indexOf(e.carta);
        if(indice<0)break;
        g.mano.splice(indice,1);
        evocate.push(schiera(s,p,e.carta,b.tipo==='BATTLEFIELD'?t:-1));
      }
      accoda(s,'ALLA_GIOCATA',evocate);
    }
  };
  // Danni bonus (regole 712-716) degli incantesimi e delle abilità di p: le aure si sommano e valgono per ogni bersaglio.
  const bonusDanni=(s,p)=>fonti(s,p).flatMap(f=>carte[f.id].effetti.filter(a=>a.innesco==='AURA_PASSIVA'&&verificaCondizione(s,a,f)))
    .flatMap(a=>a.azioni).filter(e=>e.tipo==='BONUS_DANNI').reduce((n,e)=>n+e.valore,0);
  // Bonus di un campo («Void Gate») ai danni di incantesimi e abilità contro le unità che si trovano lì, di qualsiasi giocatore.
  const bonusCampo=(s,p,uid)=>fontiCampi(s,p).flatMap(f=>carte[f.id].effetti.filter(a=>a.innesco==='AURA_PASSIVA'&&bersagli(s,a.bersaglio,f).includes(uid))
    .flatMap(a=>a.azioni).filter(e=>e.tipo==='BONUS_DANNI').map(e=>({n:e.valore,campo:f.id}))).reduce((x,y)=>({n:x.n+y.n,campo:y.campo}),{n:0});
  function applica(s,{a,f},t) {
    const p=a.bersaglio.tipo==='GIOCATORE'?t:f.p;
    const bersagliEffettivi=a.bersaglio.tipo==='CARTA_MANO'?[t]:a.bersaglio.tutti||a.bersaglio.finoA?t:[t];
    // «Se la uccide»: si ricorda se il bersaglio singolo di un effetto che infligge danni o distrugge muore davvero.
    const conta=typeof t==='string'&&a.azioni.some(e=>['INFLIGGI_DANNI','DISTRUGGI_UNITA'].includes(e.tipo));
    const vittima=conta?presente(s,t):null;
    const controllore=typeof t==='string'?presente(s,t)?.p:undefined;
    if((f.bersaglioDichiarato===undefined||a!==effettoConBersaglio(carte[f.id]))&&sceltaSingola(a.bersaglio)&&a.bersaglio.tipo!=='SE_STESSO')for(const uid of [t].flat())if(typeof uid==='string')pagaRespingere(s,f,uid);
    for(const e of a.azioni) {
      const bonus=e.tipo==='INFLIGGI_DANNI'?bonusDanni(s,f.p):0;
      for(const bersaglio of bersagliEffettivi){
        if(e.seSola){const u=typeof bersaglio==='string'?presente(s,bersaglio):null;if(!u||!sola(s,u))continue;}
        const qui=e.tipo==='INFLIGGI_DANNI'&&typeof bersaglio==='string'?bonusCampo(s,f.p,bersaglio):{n:0};
        if(qui.n)log(s,carte[qui.campo].nome+' · +'+qui.n+(qui.n===1?' danno bonus':' danni bonus')+' a '+carte[presente(s,bersaglio).id].nome+'.','effetto');
        operazioni[e.tipo]({
        s,p,g:s.giocatori[p],u:typeof bersaglio==='string'?presente(s,bersaglio):null,e,f,t:bersaglio,b:a.bersaglio,
        // Danni pari al costo in energia dell'ultima carta scartata dalla stessa fonte (0 se non ha scartato).
        n:(e.valoreDa==='COSTO_SCARTATA'?(f.scartata!==undefined?carte[f.scartata].costoEnergia:0):e.valore)+bonus+qui.n
      });
      }
      log(s,carte[f.id].nome+' · '+effettiItaliani[e.tipo]+(bonus?' (+'+bonus+(bonus===1?' danno bonus':' danni bonus')+')':'')+'.','effetto');
      if(s.vincitore!==null) return;
    }
    // Una carta che non è un'unità in gioco ricorda l'ultima unità scelta, per gli effetti successivi che vi fanno riferimento.
    if(f.uid===undefined&&typeof t==='string'&&['SE_STESSO','UNITA_ALLEATA','UNITA_NEMICA','QUALSIASI_UNITA'].includes(a.bersaglio.tipo)){f.precedente=t;f.controllorePrecedente=controllore;}
    morti(s);
    // La richiamata torna nella base: è ancora presente, quindi non conta come uccisa.
    if(conta)f.uccisa=!!vittima&&!presente(s,vittima.uid);
  }
  const unitaNelCampo=(s,{a,f},i)=>bersagli(s,a.bersaglio,f).filter(uid=>luogo(s,presente(s,uid))===i);
  function esegui(s) {
    let risoluzioni=0;
    while(s.vincitore===null&&!s.scelta){
      if(!s.lavori.length){
        aggiornaIsole(s);
        if(!s.lavori.length) break;
      }
      if(++risoluzioni>1000)return 'La mossa supera il limite di risoluzioni concatenate. Controlla gli inneschi del catalogo.';
      const job=s.lavori.shift();
      if(job.fai){ speciali[job.fai](s,job); continue; }
      const {a,f}=job;
      if(!verificaCondizione(s,a,f))continue;
      // «… alla fine di questo turno»: l'effetto si risolve quando il turno finisce.
      if(a.aFineTurno){(s.differiti??=[]).push({a:{...a,aFineTurno:undefined},f});log(s,carte[f.id].nome+' · effetto rinviato a fine turno.','effetto');continue;}
      if(a.seCostoPagato!==undefined&&a.seCostoPagato!==!!f.costoPagato)continue;
      if(a.seUcciso&&!f.uccisa)continue;
      // Istruzione legata: se l'effetto precedente è stato ignorato (bersaglio non più valido) non si pesca.
      if(a.azioni.some(e=>e.alControllore)&&f.controllorePrecedente===undefined)continue;
      if(a.costoMinIncantesimo!==undefined&&!(f.costoIncantesimo>=a.costoMinIncantesimo))continue;
      // «Ogni giocatore»: dopo chi gioca la carta sceglie l'avversario, ciascuno tra le proprie unità.
      if(a.ogniGiocatore)s.lavori.unshift({a:{...a,ogniGiocatore:undefined},f:{id:f.id,p:avversario(f.p)}});
      const candidati=bersagli(s,a.bersaglio,f);
      if(f.bersaglioDichiarato!==undefined&&a===effettoConBersaglio(carte[f.id])){
        if(candidati.includes(f.bersaglioDichiarato))applica(s,job,f.bersaglioDichiarato);
        continue;
      }
      const validi=scegliibili(s,a.bersaglio,f,candidati);
      if(a.bersaglio.tipo!=='NESSUNO'&&!validi.length) continue;
      if(a.costo&&!puoPagare(s.giocatori[f.p],a.costo)) continue;
      if(a.bersaglio.tipo==='CARTA_MANO'){
        // Scarto obbligatorio: con carte sufficienti si scelgono esattamente N carte, altrimenti si scarta tutta la mano.
        const n=a.azioni[0].valore;
        if(validi.length<=n)applica(s,job,validi);
        else s.scelta={p:f.p,job,validi,selezionati:[],esatti:n};
        continue;
      }
      if(a.bersaglio.finoA){
        if(a.costo&&!a.facoltativo)paga(s,s.giocatori[f.p],a.costo);
        s.scelta={p:f.p,job,validi,selezionati:[]};
        continue;
      }
      if(a.azioni[0].tipo==='VISIONE'){
        if(!s.giocatori[f.p].mazzo.length){log(s,nomi[f.p]+' non ha carte nel mazzo da guardare.','effetto');continue;}
        log(s,nomi[f.p]+' guarda la prima carta del proprio mazzo.','effetto');
      }
      if(a.facoltativo){s.scelta={p:f.p,job,validi};continue;}
      if(a.costo) paga(s,s.giocatori[f.p],a.costo);
      // Un campo a scelta: tutte le unità bersaglio di quel campo («c<indice>» nella scelta).
      if(a.bersaglio.unCampo){
        const campi=[...new Set(validi.map(uid=>luogo(s,presente(s,uid))).filter(i=>i>=0))];
        if(campi.length===1)applica(s,job,unitaNelCampo(s,job,campi[0]));
        else s.scelta={p:f.p,job,validi:campi.map(i=>'c'+i)};
        continue;
      }
      if(a.bersaglio.tutti)applica(s,job,validi);
      else if(validi.length>1) s.scelta={p:f.p,job,validi};
      else applica(s,job,validi[0]);
    }
  }
  function colpi(s,i,primi) {
    const vivi=[...i.unita];
    const assaltatori=vivi.filter(u=>!!parola(s,u,'ASSALTO')===primi);
    // I colpi vanno alla prima unità avversaria con Prima linea, altrimenti alla prima unità avversaria.
    const bersaglioColpo=u=>vivi.find(v=>v.p!==u.p&&parola(s,v,'PRIMA_LINEA'))??vivi.find(v=>v.p!==u.p);
    const assegnati=assaltatori.map(u=>{
      const bersaglio=bersaglioColpo(u);
      if(bersaglio)segnale(s,'attacco',{...posizioneVisiva(s,u),bersaglio:bersaglio.uid});
      return [bersaglio,statistiche(s,u).forza];
    });
    for(const [u,n] of assegnati) if(u)danno(s,u,n);
    morti(s);
  }
  const speciali = {
    abilita(s,{a,f}) {s.lavori.unshift({a,f});},
    carta(s,{p,id,pos,comando,costoPagato,accelera,nascosta,bersaglioDichiarato}) {
      const c=carte[id], g=s.giocatori[p];
      if(c.tipo==='Spell'){
        g.scarti.push(id);
        accoda(s,'AL_LANCIO_INCANTESIMO',fonti(s,p).map(f=>({...f,costoIncantesimo:c.costoEnergia})));
        accoda(s,'ALLA_GIOCATA',[{p,id,bersaglioDichiarato,...(costoPagato!==undefined?{costoPagato}:{}),...(nascosta!==undefined?{nascosta}:{})}]);
      } else if(c.tipo==='Gear'){
        g.artefatti.push({id,pronto:true,uid:'g'+ ++s.seriale});
        accoda(s,'ALLA_GIOCATA',[{p,id}]);
      } else {
        const u=schiera(s,p,id,pos);
        if(comando)u.comando=true;
        if(accelera){u.pronto=true;log(s,carte[id].nome+' entra pronta grazie ad Accelera.');}
        // Giocata su un campo non più libero: l'unità arriva comunque e il campo conteso apre lo scontro (non è uno spostamento).
        const difensori=pos>=0?s.isole[pos].unita.filter(v=>v.p!==p):[];
        if(difensori.length){
          s.campoScontro=pos;s.attaccante=p;
          log(s,carte[id].nome+' arriva su '+s.isole[pos].nome+', che non è più libero. Scontro a '+s.isole[pos].nome+'.','scontro');
          accoda(s,'ALLA_DIFESA',difensori,{fai:'primi',pos},{fai:'chiudiScontro'});
          if(s.isole[pos].id)accoda(s,'DIFESA_QUI',[{id:s.isole[pos].id,p:avversario(p),campo:pos}]);
          accoda(s,'ALL_ATTACCO',[u]);
        }
        accoda(s,'ALLA_GIOCATA',[u]);
      }
    },
    scontro(s,{p,uid,pos}) {
      const u=presente(s,uid);
      if(!u) return;
      rimuovi(s,u); s.isole[pos].unita.push(u);
      const difensori=s.isole[pos].unita.filter(v=>v.p!==p);
      if(difensori.length){s.campoScontro=pos;s.attaccante=p;log(s,'Scontro a '+s.isole[pos].nome+'.','scontro');}
      accoda(s,'ALLA_DIFESA',difensori,{fai:'primi',pos},{fai:'chiudiScontro'});
      if(difensori.length&&s.isole[pos].id)accoda(s,'DIFESA_QUI',[{id:s.isole[pos].id,p:avversario(p),campo:pos}]);
      accoda(s,'ALL_ATTACCO',[u]);
      // Gli effetti al movimento si risolvono prima di quelli di attacco e difesa.
      accoda(s,'AL_MOVIMENTO',[u]);
    },
    primi(s,{pos}) {
      s.lavori.unshift({fai:'ultimi',pos});
      colpi(s,s.isole[pos],true);
    },
    ultimi(s,{pos}) { colpi(s,s.isole[pos],false); },
    chiudiScontro(s) {s.campoScontro=null;s.attaccante=null;for(const u of unita(s))u.mod=u.mod.filter(m=>!m.fineScontro);},
    tenuta(s,{p}) {
      for(const i of s.isole.filter(i=>i.controllo===p)){
        punti(s,p,1,'presidio di '+i.nome);
        if(s.vincitore!==null)return;
        if(i.id)accoda(s,'TENUTA_QUI',[{id:i.id,p,campo:s.isole.indexOf(i)}]);
      }
    },
    fine(s) {
      // Prima gli effetti rinviati a fine turno, poi la chiusura del turno.
      if(s.differiti?.length){s.lavori.unshift(...s.differiti,{fai:'fine'});s.differiti=[];return;}
      for(const u of unita(s)){u.mod=u.mod.filter(m=>!m.temporaneo);delete u.richiamo;delete u.attivazioni;}
      for(const g of s.giocatori){g.entranoPronte=false;g.scartateNelTurno=0;g.mortiNelTurno=0;}
      svuotaRiserve(s);
      s.attivo=avversario(s.attivo);
      s.turno++;
      s.fase='ripristino';
      morti(s);
    }
  };
  function avanza(s) {
    const p=s.attivo,g=s.giocatori[p];
    switch(s.fase){
      case 'ripristino':
        for(const u of unita(s).filter(u=>u.p===p)){
          u.pronto=true;u.danni=0;u.barriera=!!parola(s,u,'BARRIERA');
        }
        for(const r of g.canalizzate)r.pronta=true;
        g.leggendaPronta=true;
        for(const a of g.artefatti)a.pronto=true;
        log(s,'Turno '+s.turno+' · '+nomi[p]+'.','turno');
        s.fase='canalizzazione';
        // Fase iniziale: gli inneschi «all'inizio della fase iniziale» si risolvono prima di canalizzare e pescare.
        accoda(s,'INIZIO_FASE_INIZIALE',fonti(s,p));
        // Temporaneo: unità e artefatti del giocatore muoiono prima di questi inneschi e del punteggio.
        for(const x of g.artefatti.filter(x=>x.temporaneo)){
          segnale(s,'svanisce',{p,uid:x.uid});
          log(s,carte[x.id].nome+' era temporaneo.','scontro');
          distruggiArtefatto(s,p,x);
        }
        const temporanee=unita(s).filter(u=>u.p===p&&u.temporaneo);
        for(const u of temporanee){
          segnale(s,'svanisce',posizioneVisiva(s,u));
          log(s,carte[u.id].nome+' era temporanea.','scontro');
        }
        const cadute=temporanee.filter(u=>distruggi(s,u));
        if(cadute.length)accoda(s,'ALLA_MORTE_UNITA',cadute);
        break;
      case 'canalizzazione': {
        // Regola 315.4: 2 rune pronte; in 1 contro 1 il secondo giocatore ne canalizza una in più la prima volta (489.6).
        const n=2+(!g.haCanalizzato&&p!==s.primo?1:0);
        g.haCanalizzato=true;
        for(const id of g.rune.splice(0,n))g.canalizzate.push({id,pronta:true});
        pesca(s,p,1);
        if(s.vincitore!==null)break;
        // La riserva si svuota all'inizio della fase principale.
        svuotaRiserve(s);
        s.fase='principale';
        const presidio=fonti(s,p).filter(u=>s.isole[luogo(s,u)]?.controllo===p);
        accoda(s,'INIZIO_TURNO_SE_CONTROLLATO',presidio);
        accoda(s,'INIZIO_TURNO',fonti(s,p),{fai:'tenuta',p});
        break;
      }
      case 'principale':s.fase='combattimento';break;
      case 'combattimento':s.fase='finale';break;
      case 'finale':accoda(s,'FINE_TURNO',fonti(s,p),{fai:'fine'});break;
    }
  }
  function mosseLegali(s) {
    if(s.vincitore!==null) return [];
    const p=giocatoreDiTurno(s),g=s.giocatori[p];
    if(s.scelta){
      if(s.scelta.selezionati){
        const {validi,selezionati,job,esatti}=s.scelta;
        const limite=esatti??job.a.bersaglio.finoA;
        const spesa=selezionati.reduce((n,id)=>n+respinge(s,job.f,id),0), libero=potereLibero(s.giocatori[job.f.p]);
        const scelte=validi.filter(id=>selezionati.includes(id)||selezionati.length<limite&&spesa+respinge(s,job.f,id)<=libero)
          .map(bersaglio=>({tipo:'scegli',bersaglio}));
        const conferma=esatti===undefined||selezionati.length===esatti?[{tipo:'conferma'}]:[];
        return [...scelte,...conferma,...(job.a.facoltativo?[{tipo:'rinuncia'}]:[])];
      }
      const b=s.scelta.job.a.bersaglio;
      const scelte=b.tutti&&!b.unCampo?[]:s.scelta.validi.map(bersaglio=>({tipo:'scegli',bersaglio}));
      if(!s.scelta.job.a.facoltativo)return scelte;
      if(!scelte.length)scelte.push({tipo:'conferma'});
      return [...scelte,{tipo:'rinuncia'}];
    }
    const mosse=[];
    const inFinestra=s.priorita!==null;
    if(inFinestra||s.fase==='principale'){
      const candidati=g.mano.map((id,indice)=>({id,indice}));
      if(g.campione)candidati.push({id:g.campione,indice:-1});
      for(const {id,indice} of candidati){
        const c=carte[id];
        if(inFinestra&&!c.reazione)continue;
        // Una variante per ogni modo di pagare il costo aggiuntivo; senza pagarlo solo se è facoltativo.
        const varianti=c.costoAggiuntivo?[...(c.costoAggiuntivo.facoltativo?[undefined]:[]),...opzioniCosto(s,p,c,indice)]:[undefined];
        for(const costo of varianti)for(const accelera of accelerabile(c)?[false,true]:[false]){
          const pagato=costo!==undefined;
          // Il duello non blocca la giocata: senza unità nemiche si applica solo il resto.
          // Lo scarto non blocca la giocata: con la mano vuota l'istruzione è annullata (regola 424.1.b).
          const spesa=spesaGiocata(s,p,c,pagato,accelera);
          if(!puoPagare(g,spesa,spesa.costoEnergia,c.tipo==='Spell')||!bersagliGiocata(s,c,{id,p},pagato,spesa))continue;
          const mossa={tipo:'gioca',id,indice,...(pagato?{costo}:{}),...(accelera?{accelera:true}:{})};
          mosse.push(mossa);
          // Campo libero: nessuna unità e nessun controllo (regola 170.11.c).
          if(c.campoLibero)s.isole.forEach((i,pos)=>{if(!i.unita.length)mosse.push({...mossa,pos});});
        }
      }
      for(const {f,pronto,rif,id,copia} of [...attivabili(s,p).map(x=>({...x,id:x.f.id})),...copie(s,p)])for(const [indice,a] of carte[id].effetti.entries()){
        if(copia&&!copia.has(indice))continue;
        if(a.innesco!=='ATTIVAZIONE'||(inFinestra&&a.finestra!=='REAZIONE')||(a.esaurisciFonte&&!pronto))continue;
        if(a.costo&&!puoPagare(g,a.costo)||!verificaCondizione(s,a,f))continue;
        if(a.bersaglio.tipo!=='NESSUNO'&&!bersagli(s,a.bersaglio,f).length)continue;
        // Riciclare dagli scarti: una variante per ogni carta diversa negli scarti («s<indice>»).
        const ricicli=a.costo?.riciclaScarti?[...new Set(g.scarti)].map(id=>'s'+g.scarti.indexOf(id)):[undefined];
        for(const ricicla of ricicli)mosse.push({tipo:'attiva',id,...rif,indice,...(copia?{copia:true}:{}),...(ricicla?{ricicla}:{})});
      }
    }
    // Carte nascoste: da un turno successivo si giocano come Reazione a costo 0, con bersagli su quel campo.
    if(inFinestra||s.fase==='principale')s.isole.forEach((i,nascosta)=>{
      const x=i.nascosta;
      if(x?.p===p&&x.turno<s.turno&&bersagliGiocata(s,carte[x.id],{id:x.id,p,nascosta},false))mosse.push({tipo:'gioca',id:x.id,nascosta});
    });
    // Nascondere: nel proprio turno in stato aperto (fase principale o di combattimento), pagando 1 potere qualsiasi,
    // su un campo che si controlla e senza un'altra carta nascosta.
    if(!inFinestra&&p===s.attivo&&['principale','combattimento'].includes(s.fase)&&potereLibero(g)>=1)
      g.mano.forEach((id,indice)=>{
        if(!valore(carte[id],'NASCOSTA'))return;
        s.isole.forEach((i,pos)=>{if(controllo(i)===p&&!i.nascosta)mosse.push({tipo:'nascondi',id,indice,pos});});
      });
    if(inFinestra) return [...mosse,{tipo:'passa'}];
    if(s.fase==='combattimento')for(const u of unita(s).filter(u=>u.p===p&&u.pronto)){
      const pos=luogo(s,u);
      if(pos>=0&&!parola(s,u,'MOBILITA'))continue;
      s.isole.forEach((_,i)=>{if(i!==pos)mosse.push({tipo:'salpa',uid:u.uid,pos:i});});
    }
    return [...mosse,{tipo:'avanza'}];
  }
  // Spesa di una giocata: costo in energia (con eventuali riduzioni) e potere; con Accelera 1 energia e
  // 1 potere del dominio della carta in più, e l'unità entra pronta.
  // Un incantesimo si gioca solo se ogni effetto obbligatorio alla giocata ha almeno un bersaglio sceglibile.
  // Il duello non blocca la giocata: senza unità nemiche si applica solo il resto.
  // Lo scarto non blocca la giocata: con la mano vuota l'istruzione è annullata (regola 424.1.b).
  // La pesca del controllore dipende da un bersaglio specifico, dichiarato prima della catena.
  const effettoConBersaglio=c=>c.effetti.find((a,i)=>a.innesco==='ALLA_GIOCATA'&&
    c.effetti[i+1]?.azioni.some(e=>e.alControllore));

  function bersagliDaDichiarare(s,a,f,spesa) {
    const validi=bersagli(s,a.bersaglio,f);
    if(!spesa||!validi.some(uid=>respinge(s,f,uid)))return scegliibili(s,a.bersaglio,f,validi);
    // Verifica il potere residuo senza consumare risorse né aggiungere eventi alla partita.
    const prova=structuredClone(s);
    paga(prova,prova.giocatori[f.p],spesa,spesa.costoEnergia,true);
    return scegliibili(prova,a.bersaglio,f,validi);
  }

  function bersagliGiocata(s,c,fonte,pagato,spesa) {
    return c.tipo!=='Spell'||c.effetti.filter(a=>a.innesco==='ALLA_GIOCATA'&&!a.facoltativo&&!a.azioni.some(e=>e.tipo==='DUELLO')&&
      a.bersaglio.tipo!=='CARTA_MANO'&&!a.ogniGiocatore&&
      (a.seCostoPagato===undefined||a.seCostoPagato===pagato)&&verificaCondizione(s,a,fonte)).every(a=>
      a.bersaglio.tipo==='NESSUNO'||(a===effettoConBersaglio(c)?
        bersagliDaDichiarare(s,a,fonte,spesa):scegliibili(s,a.bersaglio,fonte,bersagli(s,a.bersaglio,fonte))).length);
  }
  const accelerabile=c=>['Unit','Champion'].includes(c.tipo)&&c.paroleChiave.some(k=>k.tipo==='ACCELERA');
  function spesaGiocata(s,p,c,pagato,accelera) {
    const costoPotere={...c.costoPotere};
    let n=costoEnergia(s,p,c,pagato);
    if(accelera){n++;const d=c.domini[0];costoPotere[d]=(costoPotere[d]??0)+1;}
    return {costoEnergia:n,costoPotere};
  }
  // Scelte per pagare il costo aggiuntivo: unità alleate (pronte se vanno esaurite) o altre carte in mano («m<indice>»).
  function opzioniCosto(s,p,c,indice) {
    const k=c.costoAggiuntivo;
    if(k.tipo==='SCARTA_CARTE')return s.giocatori[p].mano.map((_,n)=>n).filter(n=>n!==indice).map(n=>'m'+n);
    return unita(s).filter(u=>u.p===p&&(k.tipo!=='ESAURISCI_UNITA'||u.pronto)).map(u=>u.uid);
  }
  function innesca(s,p,voce) {
    s.catena.push(voce);
    segnale(s,'catena',{p,campo:voce.nascosta??voce.pos});
    s.priorita=avversario(p);s.passaggi=0;
  }
  const azioni = {
    avanza:(s)=>avanza(s),
    // Nasconde una carta: non è una giocata, non apre la catena e non innesca nulla.
    nascondi(s,p,a) {
      const g=s.giocatori[p], i=s.isole[a.pos];
      g.mano.splice(a.indice,1);
      pagaPotereQualsiasi(s,g);
      i.nascosta={id:a.id,p,turno:s.turno};
      segnale(s,'coperta',{p,campo:a.pos});
      log(s,nomi[p]+' nasconde una carta su '+i.nome+' (1 potere).');
    },
    gioca(s,p,a,bersaglioDichiarato) {
      const c=carte[a.id], g=s.giocatori[p], pagato=a.costo!==undefined;
      const spesa=a.nascosta===undefined?spesaGiocata(s,p,c,pagato,!!a.accelera):undefined;
      const effetto=effettoConBersaglio(c);
      if(effetto&&bersaglioDichiarato===undefined){
        const f={id:a.id,p,nascosta:a.nascosta};
        const validi=bersagliDaDichiarare(s,effetto,f,spesa);
        if(validi.length>1){
          s.scelta={p,job:{a:effetto,f},validi,giocata:a};
          return;
        }
        bersaglioDichiarato=validi[0];
      }
      if(a.nascosta!==undefined){
        // Dalla zona coperta: si rivela, costo 0, apre la catena come una giocata.
        const i=s.isole[a.nascosta];
        i.nascosta=undefined;
        segnale(s,'rivelata',{p,campo:a.nascosta});
        if(bersaglioDichiarato!==undefined)pagaRespingere(s,{p},bersaglioDichiarato);
        if(p!==s.attivo)accoda(s,'GIOCATA_TURNO_AVVERSARIO',fonti(s,p));
        log(s,nomi[p]+' gioca '+carte[a.id].nome+' dalla carta nascosta su '+i.nome+'.');
        innesca(s,p,{fai:'carta',p,id:a.id,pos:-1,nascosta:a.nascosta,bersaglioDichiarato});
        return;
      }
      paga(s,g,spesa,spesa.costoEnergia,c.tipo==='Spell');
      if(bersaglioDichiarato!==undefined)pagaRespingere(s,{p},bersaglioDichiarato);
      const scarto=pagato&&c.costoAggiuntivo.tipo==='SCARTA_CARTE'?Number(a.costo.slice(1)):undefined;
      const scartata=scarto!==undefined?g.mano[scarto]:undefined;
      // Rimuove dalla mano prima l'indice più alto, così l'altro resta valido.
      for(const n of [a.indice,scarto].filter(n=>n!==undefined&&n>=0).sort((x,y)=>y-x))g.mano.splice(n,1);
      if(a.indice<0)g.campione=null;
      if(scarto!==undefined){
        // La carta giocata è già fuori dalla mano: si scarta la carta scelta, cercandone l'indice attuale.
        g.mano.push(scartata);
        scarta(s,p,[g.mano.length-1],null,' come costo aggiuntivo');
      }
      else if(pagato){
        const u=presente(s,a.costo);
        if(c.costoAggiuntivo.tipo==='ESAURISCI_UNITA'){u.pronto=false;log(s,nomi[p]+' esaurisce '+carte[u.id].nome+' come costo aggiuntivo.');}
        else {log(s,nomi[p]+' distrugge '+carte[u.id].nome+' come costo aggiuntivo.');if(distruggi(s,u))accoda(s,'ALLA_MORTE_UNITA',[u]);}
      }
      if(p!==s.attivo)accoda(s,'GIOCATA_TURNO_AVVERSARIO',fonti(s,p));
      log(s,nomi[p]+' mette in catena '+c.nome+(a.pos!==undefined?' su '+s.isole[a.pos].nome:'')+'.');
      innesca(s,p,{fai:'carta',p,id:a.id,pos:a.pos??-1,bersaglioDichiarato,...(a.indice<0?{comando:true}:{}),...(c.costoAggiuntivo?{costoPagato:pagato}:{}),...(a.accelera?{accelera:true}:{})});
    },
    attiva(s,p,m) {
      const {f:fonte,esaurisci}=attivabili(s,p).find(x=>Object.entries(x.rif).every(([k,v])=>m[k]===v));
      const {costo,...a}=carte[m.id].effetti[m.indice], g=s.giocatori[p];
      if(costo)paga(s,g,costo);
      if(m.ricicla!==undefined){
        const id=g.scarti.splice(Number(m.ricicla.slice(1)),1)[0];
        g.mazzo.push(id);
        log(s,nomi[p]+' ricicla '+carte[id].nome+' dagli scarti in fondo al mazzo.');
      }
      if(a.esaurisciFonte)esaurisci();
      if(fonte.uid!==undefined)fonte.attivazioni=(fonte.attivazioni??0)+1;
      log(s,m.copia?carte[fonte.id].nome+' usa l’abilità di '+carte[m.id].nome+'.':nomi[p]+' attiva un’abilità di '+carte[fonte.id].nome+'.');
      innesca(s,p,{fai:'abilita',p,id:fonte.id,f:fonte,a});
    },
    salpa(s,p,a) {
      const u=presente(s,a.uid);
      u.pronto=false;
      log(s,carte[u.id].nome+' si sposta verso '+s.isole[a.pos].nome+'.');
      innesca(s,p,{fai:'scontro',p,uid:a.uid,pos:a.pos});
    },
    passa(s,p) {
      s.passaggi++;
      if(s.passaggi===1){s.priorita=avversario(p);return;}
      const voce=s.catena.pop();
      s.lavori.push(voce);
      if(voce.fai==='carta')segnale(s,'risolta',{p:voce.p,campo:voce.nascosta??voce.pos});
      s.passaggi=0;s.priorita=s.catena.length?s.attivo:null;
    },
    scegli(s,p,a) {
      const {job,validi,giocata}=s.scelta;
      if(giocata){
        s.scelta=null;
        azioni.gioca(s,p,giocata,a.bersaglio);
        return;
      }
      if(s.scelta.selezionati&&a.bersaglio!==undefined){
        const lista=s.scelta.selezionati, indice=lista.indexOf(a.bersaglio);
        if(indice<0)lista.push(a.bersaglio);
        else lista.splice(indice,1);
        return;
      }
      const selezionati=s.scelta.selezionati;
      s.scelta=null;
      if(selezionati&&!selezionati.length)return;
      if(job.a.facoltativo&&job.a.costo)paga(s,s.giocatori[p],job.a.costo);
      applica(s,job,selezionati??(job.a.bersaglio.unCampo?unitaNelCampo(s,job,Number(a.bersaglio.slice(1))):
        job.a.bersaglio.tutti?validi:a.bersaglio));
    },
    conferma(s,p){azioni.scegli(s,p,{});},
    rinuncia(s,p){
      if(s.scelta.job.a.azioni[0].tipo==='VISIONE')log(s,nomi[p]+' lascia la carta guardata in cima al mazzo.','effetto');
      s.scelta=null;
    }
  };
  // Il risultato contiene il nuovo stato immutabile rispetto all’input e gli eventi del comando.
  function applicaAzione(stato,azione,p=giocatoreDiTurno(stato)) {
    const valida=azione&&mosseLegali(stato).some(m=>m.tipo===azione.tipo&&m.costo===azione.costo&&!!m.accelera===!!azione.accelera&&m.pos===azione.pos&&
      Object.entries(m).every(([k,v])=>azione[k]===v));
    if(!valida||p!==giocatoreDiTurno(stato))return {stato,eventi:[],errore:'Mossa non consentita in questa finestra.'};
    const s=structuredClone(stato);
    const effettiVisivi=[];
    s.effettiVisivi=effettiVisivi;
    azioni[azione.tipo](s,p,azione);
    const errore=esegui(s);
    if(errore)return {stato,eventi:[],errore};
    delete s.effettiVisivi;
    return {stato:s,eventi:s.log.slice(stato.log.length),effettiVisivi};
  }
  return {nuovaPartita, applicaAzione, mosseLegali, giocatoreDiTurno, statistiche, controllo, parola};
}
