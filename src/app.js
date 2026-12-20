import { tipi, parole, nomiParole, nomiDomini, effettiItaliani } from './cards.js';
import { testoItaliano, spiegazioneParola } from './testo.js';
import { creaMotore, fasi, nomi } from './engine.js';
import { creaBot } from './bot.js';
import { arteCarta, panorama, gestisciImmagini } from './art.js';
import { regolamento } from './regole.js';
import { preparaCatalogoIntegrato } from './catalogo-integrato.js';
import { preparaEffettiVisivi, mostraEffettiVisivi, destinazioniTrascinamento, destinazioniUnita, ritmoBot, cartaVistaNellaScelta, centriPuntamento, disegnaPuntamento, animaCambioTurno, rilevaUnita, animaUnita } from './effetti.js';
import { iniziaTurno } from './flusso-partita.js';
import { creaTutorial, partitaTutorial, mosseTutorial, giocaPassoTutorial } from './tutorial.js';

import {leggiAccount,salvaAccount,accountAttivo,attivaAccount,aggiungiAccount,aggiornaAccount,
  avatarDisponibili,registraEsito,euro,faseAccesso,concludiIntroduzione} from './profilo.js';
import {offertePer,riscattaIniziale,acquistaMazzo} from './negozio.js';
import {ingresso,introduzione,sceltaMazzoIniziale,negozio,badgeProfilo,ritrattoProfilo} from './vetrina.js';
import {importaCodiceMazzo,esportaCodiceMazzo} from './codici-mazzi.js';
import {bozzaMazzo,erroriMazzoPersonale,registraMazzoPersonale} from './editor-mazzi.js';
import {economia} from './economia.js';
import {schedaProfilo} from './scheda-profilo.js';
import {creaAudioGioco,leggiAudio,salvaAudio,suoniDellaMossa} from './audio.js';
import {creaRiproduttoreTracce} from './playlist.js';
import {accreditaMazzi,collezioneVuota,copiePossedute,forgiaCarta,nomiRarita,raritaDi} from './collezione.js';

const app=document.querySelector('#app');
const testata=document.querySelector('.testata');
new ResizeObserver(()=>app.style.setProperty('--altezza-testata',testata.offsetHeight+'px')).observe(testata);
const saldoTestata=document.querySelector('#saldo-testata');
gestisciImmagini(saldoTestata);
const dialogo=document.querySelector('#dialogo');
const dialogoCarta=document.querySelector('#anteprima-dialogo');
const dialogoPile=document.querySelector('#dialogo-pile');
gestisciImmagini(dialogoPile);
let zoneGiocata, ultimoPassaggio, ispezioneAperta=false;

const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
// Testo italiano composto dagli effetti interpretati; il testo originale resta consultabile nell'ispezione.
const testoCarta=c=>testoItaliano(c,carte).join(' ');
// Etichette con spiegazione: parole chiave del catalogo, poi comportamenti incorporati non già coperti da un'etichetta.
function regoleCarta(c) {
  const note=c.noteKeyword.map(n=>({nome:n.nome,testo:n.comportamento?parole[n.comportamento]:spiegazioneParola(n,c,carte)}));
  const coperti=new Set(c.noteKeyword.map(n=>n.comportamento).filter(Boolean));
  for(const k of c.paroleChiave)if(!coperti.has(k.tipo))
    note.push({nome:nomiParole[k.tipo]+(k.valore!==undefined&&k.valore!==1?' '+k.valore:''),testo:parole[k.tipo]});
  if(c.reazione)note.unshift({nome:'Reazione',testo:'Si può giocare anche quando hai la priorità durante la catena.'});
  return note;
}
const descrizione=c=>[testoCarta(c),...regoleCarta(c).map(n=>n.nome+(n.testo?': '+n.testo:''))].filter(Boolean).join(' ');
const nome=c=>c.nome+(c.titolo?' '+c.titolo:'');
const dominiCarta=c=>c.domini.map(d=>nomiDomini[d]).join(' / ')||'Neutra';
const titoloSet=c=>set[c.set]??c.set;
const svg=arteCarta;
gestisciImmagini(app);
gestisciImmagini(dialogoCarta);
let carte=Object.create(null), set=Object.create(null), formato={}, catalogo=null, precostruiti=[];
let nuovaPartita, mosseLegali, applicaAzione, giocatoreDiTurno, statistiche, azioneBot;
const offerte=()=>offertePer(precostruiti,catalogo?.carte??carte);
const precostruitiPosseduti=()=>offerte().filter(o=>profilo?.mazzi.includes(o.id)).map(o=>o.mazzo);
const mazziPersonali=()=>Array.isArray(profilo?.mazziPersonali)?profilo.mazziPersonali:[];
const opzioniMazzi=()=>[...precostruitiPosseduti(),...mazziPersonali().filter(m=>
  !erroriMazzoPersonale(m,catalogo?.carte??carte,catalogo?.formato??formato,profilo.collezione).length)];
let editorMazzo, erroreEditor='', filtroEditor='';
const opzioniRivali=()=>precostruiti;
let mazzoConsultato='0', mazzoScelto='0', rivaleScelto='0', soglia=8, seme=17;
let partita, selezionata, ispezionata, timer, azioni=[];
let messaggioArchivio='', rivaleAutomatico=true;
let contestoCarta={}, trascinamento;
let tutorial, catalogoInAttesa;
let account={versione:2,attivo:null,profili:[]}, profilo, erroreProfilo='', esitoProfilo='', sessionePartita, nomeOspite='';
let avatarScelto=avatarDisponibili[0], sceltaIniziale='', nomeProfilo='', gestioneAccount=false, messaggioNegozio='', messaggioCollezione='';
try{account=leggiAccount(localStorage);profilo=accountAttivo(account);}catch{erroreProfilo='Non è stato possibile leggere il profilo locale.';}
const idLocale=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
let errorePartita='', caricaCatalogo=true;
const etichettaGiocatore=p=>p===0&&!tutorial&&profilo?profilo.nome:rivaleAutomatico?(p===0?'Tu':'Bot'):(nomeOspite||nomi[p]);
const chiaveMazzo=m=>m.id?'personale:'+m.id:JSON.stringify([m.nome,m.legend,m.champion,
  Object.entries(m.main).sort(),Object.entries(m.rune).sort(),[...(m.campi??[])].sort()]);
// Indice in mano (−1 per il campione) della carta con costo aggiuntivo di cui si sta scegliendo come pagarlo.
let giocataInSospeso=null;
const prospettiva=()=>rivaleAutomatico?0:giocatoreDiTurno(partita);
const filtri={collezione:{set:'',dominio:'',tipo:'',costo:'',possesso:''}};
const pagina=()=>['mazzi','collezione','profilo','negozio'].includes(location.hash.slice(1))?location.hash.slice(1):'partita';
const op=(id,v,testo)=>'<option value="'+esc(id)+'"'+(String(id)===String(v)?' selected':'')+'>'+esc(testo)+'</option>';

let preferenzeAudio=leggiAudio(localStorage);
const tracciaAudio=document.querySelector('#traccia-audio');
const audioGioco=creaAudioGioco({iniziali:preferenzeAudio,creaContesto:()=>new AudioContext(),
  creaPlaylist:assente=>creaRiproduttoreTracce({creaElemento:()=>document.querySelector('#musica-gioco'),assente,
    notifica:t=>{tracciaAudio.textContent=t?'Traccia: '+t.titolo+' · '+t.autore:'Musica sintetizzata di riserva';}})});
const interruttoriAudio=[document.querySelector('#audio'),document.querySelector('#audio-impostazioni')];
const impostazioni=document.querySelector('#dialogo-impostazioni');
const statoAudio=impostazioni.querySelector('#stato-audio');

function aggiornaAudio(){
  for(const interruttore of interruttoriAudio){
    interruttore.textContent=preferenzeAudio.attivo?'Audio acceso':'Audio spento';
    interruttore.setAttribute('aria-pressed',String(preferenzeAudio.attivo));
  }
  for(const controllo of impostazioni.querySelectorAll('[data-volume]')){
    controllo.value=preferenzeAudio[controllo.dataset.volume];
    controllo.nextElementSibling.value=controllo.value+'%';
    controllo.setAttribute('aria-valuetext',controllo.value+' per cento');
  }
}
function salvaPreferenzeAudio(cambio){
  preferenzeAudio=audioGioco.imposta(cambio);
  aggiornaAudio();
  try{salvaAudio(localStorage,preferenzeAudio);}
  catch{statoAudio.textContent='Impossibile salvare le preferenze su questo dispositivo.';}
}
async function cambiaAudio(){
  const accende=!preferenzeAudio.attivo;
  statoAudio.textContent='';
  salvaPreferenzeAudio({attivo:accende});
  if(accende){
    if(await audioGioco.sblocca())audioGioco.riproduci('selezione');
    else if(preferenzeAudio.attivo)statoAudio.textContent='Per riprodurre l’audio, interagisci con il gioco.';
  }
}
for(const interruttore of interruttoriAudio)interruttore.onclick=cambiaAudio;
for(const tipo of ['pointerdown','pointerup','keydown'])document.addEventListener(tipo,e=>{
  if(e.isTrusted&&preferenzeAudio.attivo)void audioGioco.sblocca();
},true);
document.addEventListener('click',e=>{
  const bersaglio=e.target.closest('button,a[href^="#"],summary');
  if(!bersaglio||bersaglio.disabled||bersaglio.matches('[data-mossa],#audio,#audio-impostazioni,[data-comando="inizia-turno"]'))return;
  audioGioco.riproduci(bersaglio.matches('[data-carta], [data-unita]')?'selezione':'clic');
},true);
impostazioni.addEventListener('input',e=>{
  const volume=e.target.dataset.volume;
  if(volume)salvaPreferenzeAudio({[volume]:Number(e.target.value)});
});
document.querySelector('#impostazioni').onclick=()=>impostazioni.showModal();
impostazioni.querySelector('a').onclick=()=>impostazioni.close();
aggiornaAudio();
document.querySelector('#regole').onclick=()=>dialogo.showModal();
document.querySelector('#regolamento').innerHTML=regolamento;

const dimensioni=c=>c.forza===undefined?'':c.forza+' ⚔ · '+c.salute+' ♥';
const sigilli={
  Fury:'M13 2c2 6-1 7 3 10 1-2 2-3 2-5 5 7 2 14-6 15-7-1-10-6-7-12l3 4c-1-6 4-8 5-12Z',
  Calm:'M2 9c6-7 11 7 20 0M2 14c6-7 11 7 20 0M4 19c6-5 10 5 16 0',
  Mind:'M12 2l9 10-9 10-9-10Z M12 7l4 5-4 5-4-5Z',
  Body:'M12 3l8 5v8l-8 5-8-5V8Z M4 8l8 5 8-5M12 13v8',
  Order:'M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4Z',
  Chaos:'M12 2l3 6 6-3-3 6 4 3-7 1-1 7-4-6-6 3 3-6-5-3 7-1Z'
};
const segnoDominio=d=>'<svg class="simbolo-dominio" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+sigilli[d]+'"/></svg>';
const tipiSimbolo={Legend:'✦',Champion:'⬟',Unit:'◆',Spell:'✧',Gear:'⬢',Rune:'◇',Battlefield:'▰'};
function medaglioniCarta(c){
  return c.domini.length?'<span class="medaglioni-carta" role="group" aria-label="Domini della carta">'+
    c.domini.map(d=>'<span class="medaglione-dominio '+d+'" role="img" aria-label="'+nomiDomini[d]+'">'+
      segnoDominio(d)+'</span>').join('')+'</span>':'';
}
function badgeTipo(c,etichetta){
  const reazione=c.reazione&&(!etichetta||etichetta==='Reazione');
  const testo=etichetta??(reazione?'Reazione':tipi[c.tipo]);
  return '<span class="badge-tipo'+(reazione?' badge-reazione':'')+'"><span aria-hidden="true">'+
    (reazione?'ϟ':tipiSimbolo[c.tipo])+'</span>'+esc(testo)+'</span>';
}
function gettone(numero,simbolo,etichetta,classe='',mostraTitolo=true){
  return '<span class="gettone '+classe+'" role="img" '+(mostraTitolo?'title="'+esc(etichetta)+'" ':'')+'aria-label="'+esc(etichetta)+'">'+
    '<span aria-hidden="true">'+simbolo+'</span><b aria-hidden="true">'+numero+'</b></span>';
}
function costo(c) {
  return gettone(c.costoEnergia,'ϟ','Costo: '+c.costoEnergia+' energia','energia',false)+
    Object.entries(c.costoPotere).map(([d,n])=>gettone(n,segnoDominio(d),n+' potere di '+nomiDomini[d],'dominio '+d,false)).join('');
}
const raritaNote={common:'Comune',uncommon:'Non comune',rare:'Rara',epic:'Epica',showcase:'Da collezione'};
const classeCarta=c=>{
  const rarita=String(c.rarita??'').toLowerCase();
  return (c.domini[0]??'')+' '+(Object.hasOwn(raritaNote,rarita)?'rarita-'+rarita:'rarita-base');
};
function titoloRarita(c){
  const k=String(c.rarita??'').toLowerCase();
  return Object.hasOwn(raritaNote,k)?raritaNote[k]:'';
}

// Con «giocata» il clic apre la scelta del costo aggiuntivo.
function mini(c,etichetta,azione=-1,selezionata,giocata,scarto=0,varianteArte=0,indiceMano) {
  return '<button class="carta-mano faccia-carta '+classeCarta(c)+(azione>=0?' legale':'')+(selezionata?' selezionata':'')+
    '" style="--inclinazione:'+scarto+';--abbassamento:'+Math.abs(scarto)+'" data-carta="'+c.id+'" data-variante-arte="'+varianteArte+'" '+
    (indiceMano!==undefined?'data-indice-mano="'+indiceMano+'" ':'')+
    (indiceMano!==undefined&&azione>=0?'data-trascina="'+indiceMano+'" ':'')+
    (selezionata!==undefined?'aria-pressed="'+selezionata+'" ':'')+
    (azione>=0?(giocata!==undefined?'data-giocata="'+giocata+'" ':'data-mossa="'+azione+'" '):'')+'>'+
    '<span class="arte-mini">'+svg(c,varianteArte)+'</span><span class="carta-costi">'+costo(c)+'</span>'+
    '<span class="piede-mini"><strong>'+esc(c.nome)+'</strong><span class="tipo-mini">'+badgeTipo(c,etichetta)+
    (dimensioni(c)?'<span class="valori-mini">'+c.forza+' / '+c.salute+'</span>':'')+'</span></span>'+medaglioniCarta(c)+'</button>';
}
const nomiSottotipi={basic:'Base',signature:'Firma',bird:'Uccello',dog:'Cane',dragon:'Drago',elite:'Élite',
  fae:'Fatato',mech:'Meccanico',pirate:'Pirata',recruit:'Recluta',spirit:'Spirito',trifarian:'Trifariano',
  'bandle city':'Bandle City',bilgewater:'Bilgewater','mount targon':'Monte Targon','shadow isles':'Isole Ombra'};
const nomeSottotipo=v=>nomiSottotipi[v.toLowerCase()]??v;
const classeStato={'Pronta':'pronta','Esaurita':'esaurita','Temporanea':'temporanea','Nascosta':'coperta','Barriera attiva':'barriera'};
const segnoStato={pronta:'✦',esaurita:'◐',temporanea:'⌛',coperta:'◇',barriera:'⬡'};
function distintivo(v,tag='span'){
  const stato=classeStato[v];
  return '<'+tag+' class="distintivo'+(stato?' stato-'+stato:'')+'">'+
    (stato?'<span aria-hidden="true">'+segnoStato[stato]+'</span> ':'')+esc(v)+'</'+tag+'>';
}

function ispezione(c,contesto={}) {
  if(!c)return '<p>Scegli una carta per ispezionarla.</p>';
  const stati=[];
  let valori=c;
  if(partita&&contesto.uid){
    const unita=partita.giocatori.flatMap((_,p)=>getUnita(p)).find(u=>u.uid===contesto.uid&&u.id===c.id);
    const oggetto=unita??partita.giocatori.flatMap(g=>g.artefatti).find(a=>a.uid===contesto.uid&&a.id===c.id);
    if(oggetto){
      stati.push(oggetto.pronto?'Pronta':'Esaurita');
      if(oggetto.temporaneo)stati.push('Temporanea');
      if(oggetto.barriera)stati.push('Barriera attiva');
      if(unita)valori=statistiche(partita,unita);
    }
  }
  if(partita&&contesto.leggenda!==undefined){
    const g=partita.giocatori[Number(contesto.leggenda)];
    if(g?.legend===c.id)stati.push(g.leggendaPronta?'Pronta':'Esaurita');
  }
  if(partita&&contesto.coperta!==undefined){
    const coperta=partita.isole[Number(contesto.coperta)]?.nascosta;
    if(coperta?.id!==c.id||coperta.p!==prospettiva())return '<p>La carta coperta è riservata al suo proprietario.</p>';
    stati.push('Nascosta',coperta.turno===partita.turno?'Dal prossimo turno':'Giocabile come Reazione');
  }
  const sottotipi=[...(c.pedina?['Pedina']:[]),...(c.sottotipi??[]).map(nomeSottotipo)];
  const regole=regoleCarta(c);
  const righe=testoItaliano(c,carte);
  return '<article class="ispezione faccia-carta '+classeCarta(c)+'"><div class="illustrazione">'+svg(c,Number(contesto.varianteArte)||0)+medaglioniCarta(c)+
    '<div class="carta-costi">'+(c.tipo==='Battlefield'?'':costo(c))+'</div></div>'+
    '<header class="cornice-nome"><h3>'+esc(nome(c))+'</h3></header><div class="dettaglio">'+
    '<div class="tipo-carta">'+badgeTipo(c)+(c.reazione?badgeTipo(c,tipi[c.tipo]):'')+
    sottotipi.map(v=>'<span class="badge-sottotipo">'+esc(v)+'</span>').join('')+'</div>'+
    '<p class="origine-carta">'+esc([dominiCarta(c),titoloRarita(c),titoloSet(c)].filter(Boolean).join(' · '))+'</p>'+
    (stati.length?'<ul class="stati-carta" aria-label="Stati della carta">'+stati.map(v=>distintivo(v,'li')).join('')+'</ul>':'')+
    '<div class="riquadro-regole">'+
    (regole.length?'<dl class="parole-carta">'+regole.map(n=>'<dt>'+esc(n.nome)+'</dt>'+(n.testo?'<dd>'+esc(n.testo)+'</dd>':'<dd></dd>')).join('')+'</dl>':'')+
    '<div class="regole-carta">'+(righe.length?righe.map(r=>'<p>'+esc(r)+'</p>').join(''):regole.length?'':'<p>Nessuna abilità.</p>')+'</div>'+
    (c.testo?'<details class="originale"><summary>Testo originale</summary><p>'+esc(c.testo)+'</p></details>':'')+'</div>'+
    (valori.forza!==undefined?'<div class="statistiche-carta"><span><b>'+valori.forza+'</b> Forza</span><span><b>'+valori.salute+'</b> Salute</span></div>':
      c.puntiCampo!==undefined?'<div class="statistiche-carta"><span><b>'+c.puntiCampo+'</b> PV</span></div>':'')+'</div></article>';
}

const anteprima=()=>ispezione(carte[ispezionata],contestoCarta);
function aggiornaIspezione(elemento) {
  const {carta,uid,leggenda,coperta,varianteArte}=elemento.dataset;
  if(!carte[carta])return;
  if(ispezionata===carta&&contestoCarta.uid===uid&&contestoCarta.leggenda===leggenda&&contestoCarta.coperta===coperta&&contestoCarta.varianteArte===varianteArte)return;
  ispezionata=carta;
  contestoCarta={uid,leggenda,coperta,varianteArte};
  const box=app.querySelector('#ispezione');
  if(box)box.innerHTML=anteprima();
}
function mossa(tipo,test=()=>true) {
  return azioni.findIndex(a=>a.tipo===tipo&&test(a));
}
const mossaAttr=i=>i>=0?'data-mossa="'+i+'"':'';
function ritrattoMazzo(mazzo){
  const leggenda=carte[mazzo?.legend];
  return leggenda?svg(leggenda):'';
}
function salaMenu(contenuto,vista){
  return '<section class="sala-iniziale'+(vista==='partita'?'':' sala-archivio')+'" aria-label="Sala principale">'+
    '<aside class="ala-menu"><a class="stemma-menu" href="#partita" aria-label="Tavolo TCG">'+
    '<img src="/src/grafica/icona-tavolo.png" width="72" height="72" alt=""><span>Tavolo TCG</span></a>'+
    '<nav aria-label="Navigazione della sala">'+[
      ['partita','⚔','Partita'],['mazzi','▤','Mazzi'],['collezione','✦','Collezione'],
      ['negozio','◇','Negozio'],['profilo','◎','Profilo']
    ].map(([id,simbolo,titolo])=>'<a href="#'+id+'"'+(id===vista?' aria-current="page"':'')+
      '><span aria-hidden="true">'+simbolo+'</span>'+titolo+'</a>').join('')+
    '<button type="button" data-comando="regolamento-menu"><span aria-hidden="true">▧</span>Regolamento</button></nav>'+
    badgeProfilo(profilo)+'<button type="button" class="impostazioni-menu" data-comando="impostazioni-scena">Impostazioni</button></aside>'+
    '<div class="soglia-menu">'+contenuto+'</div></section>';
}
function prepara() {
  const opzioni=opzioniMazzi();
  if(!opzioni[Number(mazzoScelto)])mazzoScelto='0';
  const rivali=opzioniRivali();
  if(!rivali[Number(rivaleScelto)])rivaleScelto=String(rivali.length>1?1:0);
  const disabilitato=opzioni.length?'':' disabled';
  const selettore=(campo,testo,scelto,mazzi)=>{
    const nomeMazzo=esc(mazzi[Number(scelto)]?.nome??'');
    const freccia=(direzione,segno)=>'<button type="button" data-scorri-mazzo="'+campo+'" data-direzione="'+direzione+
      '" aria-label="'+esc(testo+' · '+(direzione<0?'mazzo precedente':'mazzo successivo'))+'"'+(mazzi.length<2?' disabled':'')+'>'+segno+'</button>';
    return '<div class="scelta-duellante" data-numero-mazzi="'+mazzi.length+'"><div class="ritratto-mazzo" data-ritratto="'+campo+
      '">'+ritrattoMazzo(mazzi[Number(scelto)])+'</div><input type="hidden" name="'+campo+'" value="'+esc(scelto)+'">'+
      '<div class="selettore-illustrato">'+freccia(-1,'‹')+'<div><small>'+testo+'</small><strong data-nome-mazzo="'+campo+
      '" aria-live="polite">'+nomeMazzo+'</strong></div>'+freccia(1,'›')+'</div></div>';
  };
  return '<section class="sfida"><div class="intestazione-sfida"><h1>Nuova partita</h1></div><form id="avvia">'+
    (opzioni.length?'<div class="sfida-mazzi">'+selettore('mazzo','Il tuo mazzo',mazzoScelto,opzioni)+
      '<span class="sfida-segno" aria-hidden="true">⚔</span>'+selettore('rivale','Mazzo del bot',rivaleScelto,rivali)+'</div>':
      '<p>'+(caricaCatalogo?'Caricamento dei mazzi locali…':'I mazzi inclusi non sono disponibili.')+'</p>')+
    '<div class="sfida-comandi"><button class="primario" type="submit" value="ia"'+disabilitato+'>Gioca contro il bot</button>'+
    '<button type="button" data-comando="tutorial">Tutorial</button>'+
    '</div>'+
    (messaggioArchivio?'<p class="messaggio-importazione" role="status">'+esc(messaggioArchivio)+'</p>':'')+
    '<details class="impostazioni"><summary><span aria-hidden="true">⚙</span> Impostazioni partita</summary>'+
    '<div class="config-campi"><label>Punti per vincere<input name="soglia" type="number" min="1" max="30" value="'+soglia+'" required></label>'+
    '<label>Seme della partita<input name="seme" type="number" min="0" max="4294967295" value="'+seme+'" required></label></div>'+
    '<label>Nome del secondo giocatore<input name="ospite" maxlength="40" value="'+esc(nomeOspite)+'" placeholder="Giocatore 2"></label>'+
    '<label>Mazzo del secondo giocatore<select name="mazzoOspite">'+precostruitiPosseduti().map(m=>
      op(rivali.indexOf(m),rivaleScelto,m.nome)).join('')+'</select></label>'+
    '<button type="submit" value="locale"'+disabilitato+' title="Usa i due mazzi selezionati per giocare sullo stesso dispositivo">Due giocatori locali</button>'+
    '</details></form></section>';
}
const statoControllo=i=>i.controllo==='contesa'?'Contesa':i.controllo===null?'Libera':'Controllo · '+etichettaGiocatore(i.controllo);
// Energia spendibile ora: riserva più rune pronte. Potere: riserva più rune del dominio, che si possono riciclare.
function risorse(p) {
  const pronte=p.canalizzate.filter(r=>r.pronta).length;
  const perDominio=d=>p.canalizzate.filter(r=>carte[r.id].domini[0]===d).length;
  const energia=p.energia+pronte;
  return gettone(energia,'ϟ',energia+' energia disponibile','energia')+
    (p.energiaIncantesimi?gettone(p.energiaIncantesimi,'✶',p.energiaIncantesimi+' energia per incantesimi','incantesimi'):'')+
    Object.entries(p.potere).flatMap(([d,n])=>{
      const totale=n+perDominio(d);
      return totale?[gettone(totale,segnoDominio(d),totale+' potere di '+nomiDomini[d],'dominio '+d)]:[];
    }).join('');
}
const miniatura=c=>'<span class="miniatura-voce">'+svg(c)+'</span>';
function campoRune(g,n) {
  return '<div class="campo-rune" data-rune="'+n+'" aria-label="Rune · '+esc(etichettaGiocatore(n))+'">'+
    g.canalizzate.map(r=>{
      const c=carte[r.id], d=c.domini[0], stato=r.pronta?'Pronta':'Esaurita';
      return '<button class="runa-sul-tavolo '+d+(r.pronta?' gemma-accesa':' gemma-spenta')+
        '" data-carta="'+c.id+'" title="'+esc(c.nome+' · '+stato)+'" aria-label="'+
        esc(c.nome+' · '+stato)+'"><span class="segno-runa">'+segnoDominio(d)+'</span></button>';
    }).join('')+'</div>';
}
function getUnita(p) {
  return [...partita.giocatori[p].base,...partita.isole.flatMap(i=>i.unita.filter(u=>u.p===p))];
}
function getStime(i,u) {
  const stat=statistiche(partita,u);
  const a=i.unita.filter(v=>v.p===u.p).reduce((n,v)=>n+statistiche(partita,v).forza,stat.forza);
  const b=i.unita.filter(v=>v.p!==u.p).reduce((n,v)=>n+statistiche(partita,v).forza,0);
  return 'Forza '+a+' contro '+b;
}
// Parole chiave condizionate attive ora: per esempio dopo aver scartato una carta in questo turno.
function condizionateAttive(u) {
  const g=partita.giocatori[u.p];
  const attive=(carte[u.id].paroleCondizionate??[]).filter(({condizione:q})=>q.zona==='SCARTI_TURNO'&&g.scartateNelTurno>=q.minimo)
    .flatMap(b=>b.nomi);
  return attive.length?' · '+attive.join(' · '):'';
}
function unita(u) {
  const c=carte[u.id], stat=statistiche(partita,u);
  const i=mossa('scegli',a=>a.bersaglio===u.uid);
  const spostabile=mossa('salpa',a=>a.uid===u.uid)>=0;
  const multipla=partita.scelta?.selezionati;
  const selezionataOra=selezionata===u.uid||multipla?.includes(u.uid);
  const mod=u.mod.map(m=>(m.forza>=0?'+':'')+m.forza+' forza / '+(m.salute>=0?'+':'')+m.salute+' salute'+(m.temporaneo?' fino a fine turno':''));
  if(stat.forza!==c.forza||stat.salute!==c.salute)mod.unshift('Base '+c.forza+' forza / '+c.salute+' salute');
  const stati=[u.pronto?'Pronta':'Esaurita',...(u.barriera?['Barriera attiva']:[]),...(u.temporaneo?['Temporanea']:[])];
  const varianteArte=Number(u.uid.slice(1))||0;
  const nomeAccessibile=[c.nome,stat.forza+' forza',stat.salute+' salute',...stati,
    ...(i>=0?['Bersaglio valido']:[])].join(' · ');
  return '<button class="unita faccia-carta '+classeCarta(c)+(u.pronto?' unita-pronta':' unita-esaurita')+
    (i>=0?' bersaglio-valido':'')+(i>=0||spostabile?' legale':'')+(selezionataOra?' selezionata':'')+
    '" aria-label="'+esc(nomeAccessibile)+'" '+
    (multipla&&i>=0?'aria-pressed="'+Boolean(selezionataOra)+'" ':'')+
    'data-carta="'+u.id+'" data-variante-arte="'+varianteArte+'" data-uid="'+u.uid+'" '+mossaAttr(i)+(spostabile?' data-unita="'+u.uid+'"':'')+
    ' title="'+esc(nomeAccessibile+' · '+descrizione(c)+' '+mod.join(' · ')+condizionateAttive(u))+'">'+
    '<span class="arte-unita">'+svg(c,varianteArte)+'</span><strong>'+esc(c.nome)+'</strong><span class="piede-unita"><span class="stati-unita" aria-hidden="true">'+stati.map(v=>
      '<span class="distintivo stato-'+classeStato[v]+'">'+segnoStato[classeStato[v]]+'</span>').join('')+'</span>'+
    '<span class="valori-mini" aria-hidden="true">'+stat.forza+' / '+stat.salute+'</span></span></button>';
}
function isola(i,n) {
  const nomeCampo=i.id?i.nome:'Incrocio della Frontiera';
  const b=partita.scelta?.job.a.bersaglio;
  const bersaglio=b?.unCampo?'c'+n:b?.tipo==='BATTLEFIELD'?n:undefined;
  const sceltaCampo=bersaglio===undefined?-1:mossa('scegli',a=>a.bersaglio===bersaglio);
  const destinazione=mossa('salpa',a=>a.pos===n&&a.uid===selezionata);
  const giocabili=giocataInSospeso===null?[]:azioni.flatMap((a,k)=>
    (!zoneGiocata||zoneGiocata.includes(a))&&a.indice===giocataInSospeso&&a.pos===n&&['gioca','nascondi'].includes(a.tipo)?[k]:[]);
  const schieramento=giocabili.length===1?giocabili[0]:-1;
  const p=prospettiva(), u=getUnita(p).find(u=>u.uid===selezionata);
  const colore=typeof i.controllo==='number'?(i.controllo===p?0:1):(i.controllo??'libera');
  const attivo=partita.campoScontro===n||partita.catena.at(-1)?.pos===n||partita.catena.at(-1)?.nascosta===n;
  const inScontro=partita.campoScontro===n;
  const istruzione=sceltaCampo>=0?'Scegli campo':destinazione>=0?getStime(i,u)+' · Sposta qui':
    schieramento>=0?azioni[schieramento].tipo==='nascondi'?'Nascondi qui':'Schiera qui':'';
  const azione=sceltaCampo>=0?sceltaCampo:destinazione>=0?destinazione:schieramento;
  const fila=lato=>{
    const etichetta=inScontro?(lato===partita.attaccante?'Attacco':'Difesa'):etichettaGiocatore(lato);
    const carteInFila=i.unita.filter(u=>u.p===lato);
    return '<div class="fila-unita '+(lato===p?'corsia-propria':'corsia-rivale')+
      (azione>=0&&lato===p?' corsia-destinazione':'')+'" role="group" aria-label="'+esc(etichetta)+'">'+
      (inScontro?'<small class="etichetta-corsia">'+esc(etichetta)+'</small>':'')+'<div class="unita-schierate">'+
      carteInFila.map(unita).join('')+'</div></div>';
  };
  const scenario=!i.id?'vetta':/peak|picco/i.test(i.nome)?'vetta':/plaza|piazza/i.test(i.nome)?'piazza':
    /void|rovine|portale/i.test(i.nome)?'rovine':'';
  return '<article data-campo="'+n+'" class="isola controllo-'+colore+(attivo?' campo-attivo':'')+(inScontro?' campo-in-scontro':'')+'"><div class="isola-arte'+
    (scenario?' scenario-'+scenario:'')+'">'+
    (i.id&&carte[i.id]?svg(carte[i.id]):panorama(n))+'</div>'+
    '<span class="sigillo-campo" aria-hidden="true"><span>◆</span></span>'+
    '<div class="isola-titolo"><span class="controllo" role="img" title="'+esc(statoControllo(i))+'" aria-label="'+esc(statoControllo(i))+'">◆</span>'+
    '<h3'+(i.id&&carte[i.id]?' tabindex="0" data-carta="'+i.id+'" title="'+esc(descrizione(carte[i.id]))+'"':'')+'>'+esc(nomeCampo)+'</h3>'+
    '<b class="valore" aria-label="'+i.punti+' punti alla conquista" title="Punti alla conquista">'+i.punti+'</b>'+
    (i.controllo!==null?'<small class="stato-campo">'+esc(statoControllo(i))+'</small>':'')+'</div>'+
    '<div class="presidio">'+fila(1-p)+fila(p)+'</div>'+
    (i.nascosta?'<div class="zona-coperta">'+coperta(i,n,p)+'</div>':'')+
    (azione>=0?'<button class="destinazione legale" '+mossaAttr(azione)+' aria-label="'+
      esc(istruzione+' · '+nomeCampo)+'">'+esc(istruzione)+'</button>':'')+'</article>';
}
// Carta nascosta su un campo: il nome lo vede solo chi l'ha nascosta (riservatezza solo nell'interfaccia).
function coperta(i,n,p) {
  const x=i.nascosta;
  if(!x)return '';
  const dorso='<span class="dorso-nascosta" aria-hidden="true"><span>◇</span></span>';
  if(x.p!==p)return '<div class="nascosta"><span class="carta-coperta">'+dorso+
    '<span><strong>Carta nascosta</strong><small>'+etichettaGiocatore(x.p)+'</small></span></span></div>';
  const k=mossa('gioca',a=>a.nascosta===n);
  return '<div class="nascosta"><button class="carta-coperta" data-carta="'+x.id+'" data-coperta="'+n+
    '" title="'+esc(descrizione(carte[x.id]))+'">'+dorso+'<span><small>Nascosta</small><strong>'+esc(carte[x.id].nome)+'</strong></span></button>'+
    (k>=0?'<button class="legale" '+mossaAttr(k)+' data-carta="'+x.id+'" data-coperta="'+n+'">Gioca '+esc(carte[x.id].nome)+' dalla carta nascosta (0)</button>':
      x.turno===partita.turno?'<small>Giocabile dal prossimo turno</small>':'')+'</div>';
}
function zonaPila(etichetta,classe,ids,n){
  const nomePila=esc(etichetta+' · '+ids.length+' carte');
  return '<button type="button" class="pila-scena pila-pubblica '+classe+(ids.length?'':' pila-vuota')+
    '" data-pila="'+classe+'" data-lato="'+n+'" aria-haspopup="dialog" aria-label="'+nomePila+'" title="'+nomePila+'">'+
    (ids.length?svg(carte[ids.at(-1)]):'<span class="dorso-pila" aria-hidden="true"></span>')+
    '<span class="sigla-pila" aria-hidden="true">'+(classe==='scarti'?'↓':'✕')+' '+etichetta+'</span><b>'+ids.length+'</b></button>';
}
function apriPila(pila,n){
  if(!['scarti','esilio'].includes(pila)||!partita?.giocatori[n])return;
  clearTimeout(timer);
  const ids=partita.giocatori[n][pila].toReversed();
  dialogoPile.querySelector('h2').textContent=(pila==='scarti'?'Scarti':'Esilio')+' · '+etichettaGiocatore(n)+' ('+ids.length+')';
  dialogoPile.querySelector('.lista-pile').innerHTML=ids.map((id,i)=>
    '<button type="button" data-voce-pila="'+i+'" aria-pressed="'+(i===0)+'">'+miniatura(carte[id])+
    '<span>'+esc(nome(carte[id]))+'</span></button>').join('')||'<p>La pila è vuota.</p>';
  const mostra=i=>{dialogoPile.querySelector('.scheda-pila').innerHTML=ids[i]?ispezione(carte[ids[i]]):'';};
  dialogoPile.querySelector('.lista-pile').onclick=e=>{
    const voce=e.target.closest('[data-voce-pila]');
    if(!voce)return;
    dialogoPile.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
    voce.setAttribute('aria-pressed','true');
    mostra(Number(voce.dataset.vocePila));
  };
  mostra(0);
  dialogoPile.showModal();
}
dialogoPile.addEventListener('close',programmaBot);
function ritrattoAlTavolo(n){
  const g=partita.giocatori[n], leggenda=carte[g.legend];
  const nomeGiocatore=n===1&&rivaleAutomatico?'Bot · '+leggenda.nome.split(' - ')[0]:etichettaGiocatore(n);
  const ritratto=n===0&&profilo&&!tutorial?ritrattoProfilo(profilo.avatar):svg(leggenda);
  return '<div class="ritratto-scena'+(n===partita.attivo?' ritratto-attivo':'')+'">'+
    '<span class="volto-scena">'+ritratto+'</span><div><strong>'+esc(nomeGiocatore)+'</strong>'+
    '<span class="pv-scena">'+g.punti+' <small>PV</small></span><div class="risorse" aria-label="Risorse">'+
    risorse(g)+'</div></div></div>';
}
function flotta(n) {
  const g=partita.giocatori[n], propria=n===prospettiva();
  const comando=propria&&g.campione?mossa('gioca',a=>a.indice===-1):-1;
  const leggenda=carte[g.legend], campione=carte[g.campione??g.campioneScelto];
  const cartaLaterale=(c,classe,informazioni,attributi)=>'<button type="button" class="carta-laterale '+classe+
    '" data-carta="'+c.id+'" '+attributi+' aria-label="'+esc(informazioni+' · '+nome(c))+'" title="'+
    esc(informazioni+' · '+nome(c))+'">'+svg(c)+'<strong>'+esc(nome(c))+'</strong></button>';
  const pila=(classe,etichetta,numero,segno,attr='')=>'<span class="pila-scena '+classe+'" '+attr+
    ' title="'+etichetta+': '+numero+'" aria-label="'+etichetta+': '+numero+'"><span class="dorso-pila" aria-hidden="true"></span>'+
    '<span class="sigla-pila" aria-hidden="true">'+segno+'</span><b>'+numero+'</b></span>';
  return '<section data-base="'+n+'" class="flotta '+(propria?'flotta-propria':'flotta-rivale')+'" aria-label="Lato di '+esc(etichettaGiocatore(n))+'">'+
    '<div class="carte-comando">'+(campione?cartaLaterale(campione,'comando-campione'+(comando>=0?' legale':'')+
      (!g.campione?' comando-vuoto':''),g.campione?'Campione in comando':'Campione schierato',
      comando>=0&&conVarianti(campione)?'data-giocata="-1"':mossaAttr(comando)):'')+
      cartaLaterale(leggenda,'leggenda',(g.leggendaPronta?'Leggenda pronta':'Leggenda esaurita'),'data-leggenda="'+n+'"')+'</div>'+
    '<div class="porti" role="group" aria-label="Base">'+g.base.map(unita).join('')+
    g.artefatti.map(a=>{const k=a.uid?mossa('scegli',m=>m.bersaglio===a.uid):-1;
      return '<button class="comando'+(k>=0?' legale':'')+'" data-carta="'+a.id+'" data-uid="'+a.uid+'" '+mossaAttr(k)+'>'+
        miniatura(carte[a.id])+esc(carte[a.id].nome)+(a.pronto?'':' · esaurito')+(a.temporaneo?' · temporaneo':'')+'</button>';}).join('')+'</div>'+
    campoRune(g,n)+'<div class="zone" aria-label="Pile di carte">'+
      pila('pila-mazzo','Mazzo principale',g.mazzo.length,'◈ Mazzo','data-mazzo="'+n+'"')+
      pila('mazzo-rune','Mazzo delle rune',g.rune.length,'✦ Rune')+
      zonaPila('Scarti','scarti',g.scarti,n)+zonaPila('Esilio','esilio',g.esilio,n)+'</div></section>';
}
function tavolo() {
  const s=partita, p=prospettiva(), bot=rivaleAutomatico&&giocatoreDiTurno(s)===1, mano=s.giocatori[p].mano;
  const risoluzione=s.catena.at(-1), scelta=s.scelta;
  const visione=scelta?.job.a.azioni[0].tipo==='VISIONE';
  const cartaScelta=carte[cartaVistaNellaScelta(s,p)];
  const schedaScelta=cartaScelta?'<section class="scheda-scelta" data-fonte-scelta aria-label="Anteprima della scelta"><h3>'+
    (visione?'Visione · In cima al tuo mazzo':'Carta o abilità in risoluzione')+'</h3>'+ispezione(cartaScelta)+'</section>':'';
  const scartoInCorso=s.scelta?.job.a.bersaglio.tipo==='CARTA_MANO'&&s.scelta.p===p;
  const guida=s.vincitore!==null?(rivaleAutomatico?(s.vincitore===0?'Hai vinto.':'Il bot ha vinto.'):nomi[s.vincitore]+' vince la partita.'):
    tutorial?.completato?'Passaggio completato. Premi Avanti per proseguire.':
    tutorial&&!tutorial.passo.azione?'Esplora il tavolo e prosegui quando vuoi.':
    bot?'Il bot sta decidendo…':giocataInSospeso!==null&&!s.scelta?'Scegli come giocare la carta, oppure annulla.':
    s.scelta?.giocata?'Scegli il bersaglio prima di giocare '+carte[s.scelta.job.f.id].nome+'.':
    s.scelta&&s.scelta.job.a.bersaglio.unCampo?'Scegli il campo per '+carte[s.scelta.job.f.id].nome+': colpisce tutte le unità bersaglio lì.':
    s.scelta&&s.scelta.job.a.bersaglio.tipo==='CARTA_SCARTI'?'Scegli la carta da riprendere in mano dagli scarti.':
    // Visione: solo il proprietario legge il nome della prima carta del mazzo.
    s.scelta&&s.scelta.job.a.azioni[0].tipo==='VISIONE'?(s.scelta.p===prospettiva()?'Visione: la prima carta del tuo mazzo è '+
      carte[s.giocatori[s.scelta.p].mazzo[0]].nome+'. Riciclala in fondo al mazzo o lasciala in cima.':'Il rivale guarda la prima carta del proprio mazzo.'):
    s.scelta&&s.scelta.job.a.azioni[0].tipo==='GIOCA_DAGLI_SCARTI'?'Puoi pagare il costo per giocare '+carte[s.scelta.job.f.id].nome+' dagli scarti, oppure rinunciare.':
    s.scelta&&s.scelta.job.a.azioni[0].tipo==='TEMPORANEO'?'Scegli l’unità su un campo o l’artefatto da rendere temporaneo.':
    s.scelta&&s.scelta.job.a.bersaglio.tipo==='UNITA_ALLEATA'&&s.scelta.job.a.azioni[0].tipo==='DISTRUGGI_UNITA'&&carte[s.scelta.job.f.id].effetti.some(x=>x.ogniGiocatore)?
      'Scegli una tua unità da distruggere.':
    s.scelta&&!s.scelta.selezionati&&s.scelta.job.a.azioni[0].tipo==='DUELLO'?'Scegli l’unità nemica per il duello.':
    s.scelta&&!s.scelta.selezionati&&s.scelta.job.a.azioni[0].tipo==='RICHIAMO_INVECE_DELLA_MORTE'?'Scegli l’unità alleata da proteggere.':s.scelta?.esatti?'Scegli '+s.scelta.esatti+' carte da scartare e conferma ('+s.scelta.selezionati.length+' selezionate).':
    s.scelta?.selezionati?'Scegli fino a '+s.scelta.job.a.bersaglio.finoA+
      ' bersagli e conferma ('+s.scelta.selezionati.length+' selezionati).':s.scelta?.job.a.facoltativo?'Puoi risolvere l’effetto o rinunciare.':s.scelta?'Scegli un bersaglio evidenziato.':
    s.priorita!==null?'Puoi giocare una reazione o passare la priorità.':
    s.fase==='combattimento'?'Scegli un’unità pronta, poi un campo.':s.fase==='principale'?'Puoi schierare le carte evidenziate.':'Prosegui alla fase successiva.';
  const i=mossa('passa'), j=mossa('avanza');
  const conferma=mossa('conferma'), rinuncia=mossa('rinuncia');
  const avanti={ripristino:'Inizia turno',canalizzazione:'Canalizza e pesca',principale:'Vai al combattimento',combattimento:'Vai a fine turno',finale:'Passa turno'};
  const catena=s.catena.toReversed().map((x,n)=>{
    const unita=x.fai==='scontro'?getUnita(x.p).find(u=>u.uid===x.uid):null;
    const c=carte[x.id??unita?.id];
    const testo=x.fai==='scontro'?'Spostamento verso '+s.isole[x.pos].nome:
      (x.fai==='abilita'?'Abilità · ':'')+(c?.nome??'Carta');
    const uid=unita?.uid??(x.f?.id===c?.id?x.f?.uid:undefined);
    return '<li'+(n===0?' class="prossima"':'')+'><span class="ordine-catena">'+(n===0?'Prossima a risolversi':'In attesa · '+(n+1))+'</span>'+(c?'<button type="button" class="carta-catena" data-carta="'+c.id+'" '+
      (uid?'data-uid="'+uid+'" ':'')+'><span class="arte-catena">'+svg(c)+'</span><span>'+esc(testo)+'</span></button>':esc(testo))+'</li>';
  });
  const attivabili=azioni.map((a,n)=>{
    if(a.tipo!=='attiva')return '';
    const c=carte[a.id], abilita=c.effetti[a.indice];
    const descrizione=abilita.azioni.map(e=>e.tipo==='INDEBOLISCI_STATISTICHE'&&e.soloForza?'Riduci forza':effettiItaliani[e.tipo]).join(' · ');
    const costi=[...(abilita.esaurisciFonte?['Esaurisci']:[]),
      ...(abilita.costo?.costoEnergia?[abilita.costo.costoEnergia+' Energia']:[]),
      ...Object.entries(abilita.costo?.costoPotere??{}).map(([d,v])=>v+' '+nomiDomini[d]),
      ...(a.ricicla!==undefined?['Ricicla '+carte[s.giocatori[giocatoreDiTurno(s)].scarti[Number(a.ricicla.slice(1))]].nome+' dagli scarti']:[])];
    return '<button class="legale" '+mossaAttr(n)+' data-carta="'+a.id+'">'+(a.copia?esc(carte[[...s.giocatori[giocatoreDiTurno(s)].base,...s.isole.flatMap(i=>i.unita)].find(u=>u.uid===a.uid).id].nome)+': usa l’abilità di '+esc(c.nome):'Attiva '+esc(c.nome))+
      ' · '+esc(descrizione)+' <small>('+esc(costi.join(', '))+')</small></button>';
  }).join('');
  const avanzaFase=(j>=0?'<button class="primario avanza-turno" '+(s.fase==='ripristino'?'data-comando="inizia-turno"':mossaAttr(j))+'>'+
      (s.fase==='principale'?'<svg class="icona-combattimento" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 4l14 15M19 4L5 19M14 18l4-4M6 14l4 4"/></svg>':'')+
      '<span>'+avanti[s.fase]+'</span></button>':'');
  const uscita=s.vincitore===null&&!tutorial?'<button type="button" class="icona-scena" data-comando="uscita" aria-label="Esci dalla partita" title="Esci dalla partita">×</button>':'';
  const strumenti='<div class="strumenti-scena">'+uscita+
    '<button type="button" class="icona-scena" data-comando="impostazioni-scena" aria-label="Impostazioni" title="Impostazioni">⚙</button>'+
    '<button type="button" class="icona-scena apri-anteprima" data-comando="anteprima" aria-label="Ispeziona carta" title="Ispeziona carta">◉</button>'+
    (tutorial?'<button type="button" class="icona-scena" data-comando="tutorial-guida" aria-label="Istruzioni" title="Istruzioni">?</button>':'')+'</div>';
  const manoVisibile='<section data-mano="'+p+'" class="mano" aria-label="Mano · '+mano.length+' carte">'+
    '<div class="carte-mano" style="--carte-mano:'+Math.max(1,mano.length)+'">'+mano.map((id,n)=>scartoInCorso?
      mini(carte[id],'Da scartare?',mossa('scegli',a=>a.bersaglio==='m'+n),s.scelta.selezionati.includes('m'+n),undefined,0,mano.slice(0,n).filter(carta=>carta===id).length):
      mini(carte[id],carte[id].reazione?'Reazione':undefined,Math.max(mossa('gioca',a=>a.indice===n&&a.nascosta===undefined),mossa('nascondi',a=>a.indice===n)),
        giocataInSospeso===n||s.scelta?.giocata?.indice===n||undefined,conVarianti(carte[id])?n:undefined,Math.max(-4,Math.min(4,n-(mano.length-1)/2)),mano.slice(0,n).filter(carta=>carta===id).length,n)).join('')+
    (mano.length?'':'<p>La mano è vuota.</p>')+'</div></section>';
  const quantitaRivale=s.giocatori[1-p].mano.length;
  const manoRivale='<section class="mano-rivale" data-mano="'+(1-p)+'" aria-label="'+
    esc('Mano di '+etichettaGiocatore(1-p)+': '+quantitaRivale+' carte coperte')+'"><div class="dorsi-rivali" aria-hidden="true">'+
    Array.from({length:quantitaRivale},(_,i)=>'<span class="dorso-pila" style="--dorso-angolo:'+Math.max(-5,Math.min(5,i-(quantitaRivale-1)/2))+'">◆</span>').join('')+'</div></section>';
  const priorita='<section class="pannello priorita '+(s.vincitore!==null?'esito-partita':risoluzione||s.scelta?'azione-in-corso':'priorita-riposo')+'"><h2>'+(s.vincitore!==null?'Esito':s.scelta?'Bersagli':risoluzione?'Catena':'Priorità')+'</h2>'+
    '<p role="status"'+(s.scelta||s.priorita!==null||s.vincitore!==null||tutorial?'':' class="solo-lettori"')+'>'+(s.priorita!==null&&s.vincitore===null?
      '<strong class="turno-priorita">Priorità · '+esc(etichettaGiocatore(giocatoreDiTurno(s)))+'</strong> ':'')+esc(guida)+'</p>'+
    (s.vincitore!==null?'<div class="pulsanti"><button class="primario" data-comando="rivincita">Rivincita</button><button data-comando="uscita">Cambia mazzi</button></div>':'')+
    (!tutorial&&s.vincitore!==null&&(erroreProfilo||esitoProfilo)?'<p role="status">'+esc(erroreProfilo||esitoProfilo)+'</p>':'')+
    (errorePartita?'<p role="alert">'+esc(errorePartita)+'</p>':'')+
    (i>=0?'<button class="primario" '+mossaAttr(i)+'>Passa priorità</button>':'')+
    (s.scelta&&azioni.some(a=>a.tipo==='scegli'&&a.bersaglio!==undefined)?
      '<button type="button" class="trascina-effetto" data-trascina-effetto>Trascina sui bersagli</button>':'')+
    attivabili+giocateConCosto(s,p)+
    (conferma>=0?'<button class="legale" '+mossaAttr(conferma)+'>'+(s.scelta?.job.a.azioni[0].tipo==='GIOCA_DAGLI_SCARTI'?'Paga e gioca dagli scarti':
      s.scelta?.job.a.azioni[0].tipo==='VISIONE'?'Ricicla in fondo al mazzo':'Risolvi effetto')+'</button>':'')+
    (rinuncia>=0?'<button '+mossaAttr(rinuncia)+'>'+(s.scelta?.job.a.azioni[0].tipo==='VISIONE'?'Lasciala in cima':'Rinuncia')+'</button>':'')+
    (s.scelta?.job.a.bersaglio.tipo==='BATTLEFIELD'?azioni.map((a,n)=>a.tipo==='scegli'&&a.bersaglio===-1?'<button class="legale" '+mossaAttr(n)+'>Nella base</button>':'').join(''):'')+
    (s.scelta?.job.a.bersaglio.tipo==='CARTA_SCARTI'?azioni.map((a,n)=>a.tipo==='scegli'?'<button class="legale" '+mossaAttr(n)+' data-carta="'+
      s.giocatori[s.scelta.p].scarti[Number(a.bersaglio.slice(1))]+'">Riprendi '+esc(carte[s.giocatori[s.scelta.p].scarti[Number(a.bersaglio.slice(1))]].nome)+'</button>':'').join(''):'')+
    (s.scelta?.job.a.bersaglio.tipo==='GIOCATORE'?azioni.map((a,n)=>a.tipo==='scegli'?'<button class="legale" '+mossaAttr(n)+'>'+nomi[a.bersaglio]+'</button>':'').join(''):'')+
    '</section>';
  const fonteEffetto=scelta?.p===p&&!visione&&carte[scelta.job.f.id]?
    '<button type="button" class="fonte-effetto" data-carta="'+scelta.job.f.id+'" title="Fonte dell’effetto">'+
    miniatura(carte[scelta.job.f.id])+'<span>'+esc(nome(carte[scelta.job.f.id]))+'</span></button>':'';
  const zonaCatena='<section class="zona-catena" aria-label="Catena delle azioni">'+
    (catena.length?'<ol aria-label="Ordine di risoluzione della catena">'+catena.join('')+'</ol>':'')+'</section>';
  const azioniContestuali=s.vincitore===null?'<div class="comandi-tavolo'+
    (risoluzione||s.scelta||attivabili||giocataInSospeso!==null||errorePartita?' con-azioni':'')+'">'+zonaCatena+fonteEffetto+priorita+'</div>':'';
  const cronaca='<details class="cronaca"><summary>Cronaca</summary><ol>'+
    (ultimoPassaggio?'<li class="ultimazione">'+esc(ultimoPassaggio.titolo)+'</li>':'')+
    s.log.slice(-45).reverse().map(e=>'<li class="'+e.tipo+'">'+esc(e.m)+'</li>').join('')+'</ol></details>';
  return (s.vincitore!==null?priorita:'')+
    '<div class="layout-partita scena-partita"><section class="tavolo" aria-label="Tavolo di gioco">'+
    '<div class="cornice-scena" aria-hidden="true"></div><div class="superficie-scena">'+
    '<header class="testa-scena">'+ritrattoAlTavolo(1-p)+'<span class="obiettivo-scena" title="'+esc(fasi[s.fase])+
    '">Turno '+s.turno+' · '+s.soglia+' PV</span>'+strumenti+'</header>'+manoRivale+flotta(1-p)+
    '<section class="arena" aria-label="Campi di battaglia"><div class="isole">'+s.isole.map(isola).join('')+'</div></section>'+
    flotta(p)+'</div><footer class="piede-scena">'+ritrattoAlTavolo(p)+manoVisibile+
    '<div class="azione-scena">'+cronaca+avanzaFase+'</div></footer></section>'+
    '<aside class="lato lato-partita" aria-label="Azioni e ispezione">'+azioniContestuali+schedaScelta+
    '<div class="leggio"'+(ispezioneAperta?'':' hidden')+'><div id="ispezione" tabindex="0" aria-label="Anteprima della carta">'+
    anteprima()+'</div><button data-comando="chiudi-ispezione" class="icona-scena chiudi-ispezione" aria-label="Chiudi l’ispezione" title="Chiudi l’ispezione">×</button></div>'+
    '</aside></div>';
}
// Pulsanti per giocare la carta scelta pagando o no il costo aggiuntivo.
// Carte con più modi di giocarle: costo aggiuntivo oppure Accelera.
const accelerabile=c=>['Unit','Champion'].includes(c.tipo)&&c.paroleChiave.some(k=>k.tipo==='ACCELERA');
const nascondibile=c=>c.paroleChiave.some(k=>k.tipo==='NASCOSTA');
const conVarianti=c=>!!c.costoAggiuntivo||accelerabile(c)||!!c.campoLibero||nascondibile(c);
function giocateConCosto(s,p) {
  if(giocataInSospeso===null)return '';
  const g=s.giocatori[p], id=giocataInSospeso<0?g.campione:g.mano[giocataInSospeso], c=carte[id];
  if(!c||!conVarianti(c))return '';
  const verbo={ESAURISCI_UNITA:'esaurendo',DISTRUGGI_UNITA:'distruggendo',SCARTA_CARTE:'scartando'}[c.costoAggiuntivo?.tipo];
  const nomeCosto=k=>k.startsWith('m')?carte[g.mano[Number(k.slice(1))]].nome:
    carte[[...g.base,...s.isole.flatMap(i=>i.unita)].find(u=>u.uid===k).id].nome;
  const pulsanti=azioni.map((a,n)=>zoneGiocata&&!zoneGiocata.includes(a)?'':a.tipo==='nascondi'&&a.indice===giocataInSospeso?
    '<button class="legale" '+mossaAttr(n)+' data-carta="'+id+'" title="Coperta su un campo che controlli: dal prossimo turno la giochi come Reazione a costo 0, con bersagli solo su quel campo.">Nascondi su '+esc(s.isole[a.pos].nome)+' (1 potere)</button>':
    a.tipo!=='gioca'||a.indice!==giocataInSospeso||a.nascosta!==undefined?'':
    '<button class="legale" '+mossaAttr(n)+' data-carta="'+id+'">Gioca '+esc(c.nome)+' · '+[
      ...(c.costoAggiuntivo?[a.costo===undefined?'senza costo aggiuntivo':verbo+' '+esc(nomeCosto(a.costo))]:[]),
      ...(c.campoLibero?[a.pos===undefined?'nella base':'su '+esc(s.isole[a.pos].nome)+' (campo libero)']:[]),
      ...(nascondibile(c)?['dalla mano a costo pieno']:[]),
      ...(accelerabile(c)?[a.accelera?'con Accelera (+1 energia e 1 '+nomiDomini[c.domini[0]]+', entra pronta)':'senza Accelera']:[])
    ].join(' · ')+'</button>').join('');
  return '<p>Come vuoi giocare '+esc(c.nome)+'?</p>'+pulsanti+'<button data-comando="annulla-giocata">Annulla</button>';
}
function filtra(vista,lista) {
  const f=filtri[vista];
  return lista.filter(c=>(!f.set||c.set===f.set)&&(!f.dominio||c.domini.includes(f.dominio))&&
    (!f.tipo||c.tipo===f.tipo)&&(!f.costo||c.costoEnergia===Number(f.costo)));
}
function filtriUI(vista) {
  const f=filtri[vista];
  const costi=[...new Set(Object.values(carte).map(c=>c.costoEnergia))].sort((a,b)=>a-b);
  return '<div class="filtri">'+[
    ['set','Espansione',Object.entries(set)],['dominio','Dominio',Object.entries(nomiDomini)],
    ['tipo','Tipo',Object.entries(tipi)],['costo','Costo energia',costi.map(n=>[n,n])],
    ['possesso','Possesso',[['solo','Solo possedute']]]
  ].map(([k,label,options])=>'<label>'+label+'<select data-filtro="'+k+'">'+op('',f[k],'Tutti')+
    options.map(([v,t])=>op(v,f[k],t)).join('')+'</select></label>').join('')+'</div>';
}
function collezione() {
  if(!catalogo)return '<section class="pagina"><h1>Collezione</h1><p>Catalogo integrato non disponibile.</p></section>';

  const posseduti=offerte().filter(o=>profilo?.mazzi.includes(o.id));
  const inventario=profilo?.collezione??collezioneVuota();
  const lista=filtra('collezione',Object.values(carte)).filter(c=>
    !filtri.collezione.possesso||copiePossedute(inventario,c.id)>0);
  const tetto=economia.copieMassime;
  return '<section class="pagina archivio-collezione"><h1>Collezione</h1>'+
    '<p><strong>I tuoi precostruiti</strong> · '+(posseduti.map(o=>esc(o.mazzo.nome)).join(', ')||'Nessuno')+'</p>'+
    '<dl class="statistiche-profilo jolly-collezione" aria-label="Jolly disponibili">'+Object.entries(nomiRarita).map(([id,nome])=>
      '<div><dt>Jolly '+esc(nome)+'</dt><dd>'+inventario.jolly[id]+'</dd></div>').join('')+'</dl>'+
    (messaggioCollezione?'<p role="status">'+esc(messaggioCollezione)+'</p>':'')+filtriUI('collezione')+
    '<p>'+lista.length+' carte · Ogni copia oltre il limite di '+tetto+', comprese le rune, diventa un Jolly della stessa rarità.</p><div class="griglia-carte">'+lista.map(c=>{
      const copie=copiePossedute(inventario,c.id), rarita=raritaDi(c);
      const esaurita=copie>=tetto, puoForgiare=!esaurita&&inventario.jolly[rarita]>0;
      return '<div class="scheda-collezione">'+ispezione(c)+'<div class="azioni-collezione">'+
        '<strong aria-label="'+copie+' copie possedute su '+tetto+'">'+copie+'/'+tetto+'</strong><span>Jolly '+esc(nomiRarita[rarita])+'</span>'+
        '<button type="button" data-forgia="'+c.id+'" aria-label="Forgia '+esc(c.nome)+' · Jolly '+esc(nomiRarita[rarita])+'"'+
        (puoForgiare?'':' disabled')+'>'+(esaurita?'Completa':puoForgiare?'Forgia 1 copia':'Jolly esauriti')+'</button></div></div>';
    }).join('')+'</div></section>';
}
let testoCodiceMazzo='', esitoCodiceMazzo='', erroreCodiceMazzo=false;
function editorDeiMazzi(){
  const m=editorMazzo, possesso=id=>copiePossedute(profilo.collezione,id);
  const compatibile=c=>c.domini.every(d=>carte[m.legend]?.domini.includes(d));
  const inventario=Object.values(carte).filter(c=>!c.pedina&&(possesso(c.id)>0||m.main[c.id]||m.rune[c.id]||m.campi?.includes(c.id)||c.id===m.legend||c.id===m.champion));
  const scegli=(id,titolo,lista,valore)=>'<label>'+titolo+'<select id="'+id+'">'+op('',valore,'Scegli')+
    lista.map(c=>op(c.id,valore,nome(c))).join('')+'</select></label>';
  const opzioniLegenda=inventario.filter(c=>c.tipo==='Legend');
  const opzioniCampione=inventario.filter(c=>c.tipo==='Champion'&&compatibile(c));
  const totale=lista=>Object.values(lista).reduce((n,c)=>n+c,0);
  const righe=inventario.filter(c=>c.tipo!=='Legend'&&
    (c.tipo==='Battlefield'||compatibile(c)||m.main[c.id]||m.rune[c.id])&&
    (!filtroEditor||c.tipo===filtroEditor)).map(c=>{
    const zona=c.tipo==='Rune'?'rune':c.tipo==='Battlefield'?'campi':'main';
    const inLista=zona==='campi'?Number((m.campi??[]).includes(c.id)):m[zona][c.id]??0;
    const occupate=inLista+Number(zona==='main'&&c.id===m.champion);
    const limite=zona==='campi'?1:zona==='rune'?12:Math.min(possesso(c.id),formato.copieMassime??4);
    const pieno=zona==='campi'?(m.campi??[]).length>=3:zona==='rune'?totale(m.rune)>=12:totale(m.main)+Number(!!m.champion)>=60;
    const abbina=zona==='campi'||compatibile(c);
    const modifica=(delta,segno,disabilitato)=>'<button type="button" data-editor-carta="'+c.id+'" data-delta="'+delta+
      '" aria-label="'+esc((delta>0?'Aggiungi ':'Rimuovi ')+nome(c))+'"'+(disabilitato?' disabled':'')+'>'+segno+'</button>';
    return '<div class="riga-editor"><button type="button" data-carta="'+c.id+'">'+miniatura(c)+
      '<span>'+esc(nome(c))+'<small>'+esc(tipi[c.tipo])+'</small></span></button>'+
      modifica(-1,'−',inLista===0)+'<strong aria-label="Copie nella lista">'+inLista+'</strong>'+
      modifica(1,'+',pieno||occupate>=limite||!abbina)+'</div>';
  }).join('');
  const errori=erroriMazzoPersonale(m,carte,formato,profilo.collezione);
  return '<section class="pagina archivio-mazzi editor-mazzi"><h1>'+(
    mazziPersonali().some(x=>x.id===m.id)?'Modifica mazzo':'Crea mazzo')+'</h1>'+
    '<div class="testa-editor"><label>Nome del mazzo<input id="editor-nome" maxlength="60" value="'+esc(m.nome)+'"></label>'+
    scegli('editor-leggenda','Leggenda',opzioniLegenda,m.legend)+scegli('editor-campione','Campione',opzioniCampione,m.champion)+
    '<div class="contatori-editor"><b>'+(totale(m.main)+Number(!!m.champion))+' / 40–60</b> Principali <b>'+totale(m.rune)+
    ' / 12</b> Rune <b>'+(m.campi??[]).length+' / 3</b> Campi</div></div>'+
    '<section class="pannello codici-editor"><h2>Codice mazzo Piltover Archive</h2>'+
    '<label for="editor-codice">Incolla o seleziona un codice mazzo</label>'+
    '<input id="editor-codice" maxlength="2054" autocomplete="off" spellcheck="false" value="'+esc(testoCodiceMazzo)+'">'+
    '<div class="pulsanti"><button type="button" data-comando="importa-codice">Importa in una nuova bozza</button>'+
    '<button type="button" data-comando="esporta-codice">Genera codice</button>'+
    '<button type="button" data-comando="copia-codice">Copia codice</button></div>'+
    (esitoCodiceMazzo?'<p role="'+(erroreCodiceMazzo?'alert':'status')+'">'+esc(esitoCodiceMazzo)+'</p>':'')+'</section>'+
    '<div class="layout mazzi"><section class="pannello costruttore"><label>Tipo di carta<select id="editor-tipo">'+
    op('',filtroEditor,'Tutti i tipi')+Object.entries(tipi).filter(([id])=>id!=='Legend').map(([id,t])=>op(id,filtroEditor,t)).join('')+
    '</select></label><p class="nota-editor">Una runa posseduta consente di usare fino a 12 copie del suo tipo nel mazzo.</p>'+
    '<div class="lista-editor">'+(righe||'<p>Scegli una Leggenda o cambia il filtro.</p>')+'</div></section>'+
    '<aside class="lato"><section class="pannello verifica-editor"><h2>Validazione</h2>'+
    (errori.length?'<ul>'+errori.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>':'<p>Mazzo valido</p>')+
    (erroreEditor?'<p role="alert">'+esc(erroreEditor)+'</p>':'')+
    '<div class="pulsanti"><button class="primario" data-comando="salva-editor">Salva mazzo</button>'+
    '<button data-comando="esci-editor">Torna ai mazzi</button></div></section>'+
    '<div id="ispezione">'+ispezione(carte[ispezionata])+'</div></aside></div></section>';
}
function mazzi() {
  if(editorMazzo)return editorDeiMazzi();
  const m=precostruiti[Number(mazzoConsultato)];
  if(!m)return '<section class="pagina"><h1>Mazzi</h1><p>Catalogo integrato non disponibile.</p></section>';
  const lista=(titolo,voci)=>'<h3>'+titolo+'</h3>'+voci.map(([id,n])=>{
    const c=carte[id];
    return '<div class="riga-carta"><button data-carta="'+id+'">'+miniatura(c)+'<strong>'+
      esc(nome(c))+'</strong></button><span>'+n+' ×</span></div>';
  }).join('');
  return '<section class="pagina archivio-mazzi"><h1>Mazzi</h1><div class="pulsanti">'+
    '<button class="primario" data-comando="nuovo-editor">Crea mazzo</button>'+
    (precostruitiPosseduti().includes(m)?'<button data-comando="copia-editor">Personalizza una copia</button>':'')+'</div>'+
    (mazziPersonali().length?'<section class="mazzi-personali"><h2>Mazzi personali</h2>'+mazziPersonali().map(x=>
      '<button type="button" data-personale="'+esc(x.id)+'">'+(carte[x.legend]?ritrattoMazzo(x):'')+
      '<strong>'+esc(x.nome)+'</strong></button>').join('')+'</section>':'')+
    '<h2>Precostruiti</h2><div class="galleria-mazzi" role="group" aria-label="Scegli un mazzo da consultare">'+
    precostruiti.map((mazzo,i)=>'<button type="button" data-mazzo-archivio="'+i+'" aria-pressed="'+(mazzo===m)+'">'+
      ritrattoMazzo(mazzo)+'<strong>'+esc(mazzo.nome)+'</strong></button>').join('')+'</div><div class="layout mazzi">'+
    '<div class="pannello costruttore"><h2>'+esc(m.nome)+'</h2>'+
    '<p>'+(opzioniMazzi().includes(m)?'Disponibile per giocare':'Da sbloccare nel Negozio')+'</p>'+
    lista('Leggenda',[[m.legend,1]])+lista('Campione scelto',[[m.champion,1]])+
    lista('Mazzo principale',Object.entries(m.main))+lista('Rune',Object.entries(m.rune))+
    lista('Campi di battaglia',(m.campi??[]).map(id=>[id,1]))+'</div>'+
    '<aside class="lato"><div id="ispezione">'+ispezione(carte[ispezionata])+'</div></aside></div></section>';
}
function render() {
  const vista=pagina();
  const cronacaAperta=app.querySelector('.scena-partita .cronaca')?.open;
  const posizioneTavolo=app.querySelector('.superficie-scena')?.scrollTop??0;
  if(tutorial&&vista!=='partita')chiudiTutorial();
  if(partita&&contestoCarta.coperta!==undefined){
    const coperta=partita.isole[Number(contestoCarta.coperta)]?.nascosta;
    if(coperta?.id!==ispezionata||coperta.p!==prospettiva()){
      ispezionata=partita.giocatori[prospettiva()].legend;
      contestoCarta={leggenda:String(prospettiva())};
    }
  }
  pulisciTrascinamento();
  const focus=document.activeElement;
  const chiave=focus?.dataset.filtro;
  for(const a of document.querySelectorAll('nav a')){
    if(a.hash==='#'+vista)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  azioni=vista==='partita'&&partita&&(!rivaleAutomatico||giocatoreDiTurno(partita)===0)?mosseLegali(partita):[];
  if(tutorial)azioni=mosseTutorial(azioni,tutorial.passo,tutorial.completato);
  saldoTestata.innerHTML=badgeProfilo(profilo);
  const vetrina=offerte();
  const accesso=faseAccesso(profilo,gestioneAccount);
  const ingressoAttivo=accesso!=='gioco';
  document.body.dataset.accesso=accesso;
  if(!vetrina.some(o=>o.id===sceltaIniziale))sceltaIniziale=vetrina[0]?.id??'';
  const contenuto=accesso==='accesso'?ingresso({profilo,profili:account.profili,avatar:avatarScelto,nome:nomeProfilo,
    errore:erroreProfilo,gestione:gestioneAccount}):
    accesso==='introduzione'?introduzione():
    accesso==='mazzo'?sceltaMazzoIniziale({offerte:vetrina,carte,scelta:sceltaIniziale,errore:erroreProfilo,
      messaggio:messaggioArchivio,provvisorio:caricaCatalogo}):
    vista==='negozio'?negozio({offerte:vetrina,profilo,carte,messaggio:messaggioNegozio}):
    vista==='profilo'?schedaProfilo(profilo,carte,vetrina,erroreProfilo,esc):vista==='mazzi'?mazzi():vista==='collezione'?collezione():partita?
    (tutorial?guidaTutorial():'')+tavolo():prepara();
  const inSala=!ingressoAttivo&&(vista!=='partita'||!partita);
  app.innerHTML=inSala?salaMenu(contenuto,vista):contenuto;
  if(tutorial&&!tutorial.completato){
    for(const zona of app.querySelectorAll(tutorial.passo.zona))zona.classList.add('zona-tutorial');
  }
  disegnaPuntamento(null);
  if(vista==='partita'&&!ingressoAttivo){
    attivaBersagli();
    const cronaca=app.querySelector('.scena-partita .cronaca');
    if(cronaca&&cronacaAperta)cronaca.open=true;
    const superficie=app.querySelector('.superficie-scena');
    if(superficie)superficie.scrollTop=posizioneTavolo;
  }
  const sulTavolo=vista==='partita'&&!!partita&&!ingressoAttivo;
  app.classList.toggle('partita-aperta',sulTavolo);
  document.body.classList.toggle('partita-in-corso',sulTavolo);
  document.body.classList.toggle('sala-iniziale-aperta',inSala);
  if(chiave)app.querySelector('[data-filtro="'+chiave+'"]')?.focus();
  programmaBot();
}
function programmaBot(){
  clearTimeout(timer);
  if(dialogoPile.open||pagina()!=='partita'||faseAccesso(profilo,gestioneAccount)!=='gioco'||tutorial||
    !rivaleAutomatico||errorePartita||partita?.vincitore!==null||giocatoreDiTurno(partita)!==1)return;
  timer=setTimeout(()=>{
    const a=azioneBot(partita);
    if(a)esegui(a,1);
  },ritmoBot(partita,ultimoPassaggio?.eventi.length??0));
}
function mostraEsito(r,azione,puntamento){
  const suoni=suoniDellaMossa(partita,r,azione,carte);
  const unitaPrima=rilevaUnita(app);
  const risoluzione=partita?.catena.at(-1), nuovoTurno=partita?.turno!==r.stato.turno;
  const transito=risoluzione?.fai==='carta'&&r.stato.catena.length<partita.catena.length?
    {id:risoluzione.id,rettangolo:app.querySelector('.zona-catena .prossima .carta-catena')?.getBoundingClientRect()}:null;
  const giocata=azione?.tipo==='gioca'?azione:partita?.scelta?.giocata;
  const indice=giocata?.indice;
  const partenza=indice>=0&&giocata.nascosta===undefined&&giocatoreDiTurno(partita)===prospettiva()?
    app.querySelector('[data-mano="'+prospettiva()+'"] [data-indice-mano="'+indice+'"]')?.getBoundingClientRect():null;
  const effetti=preparaEffettiVisivi(app,r.effettiVisivi);
  const nuovoScontro=r.stato.campoScontro!==null&&r.stato.campoScontro!==partita?.campoScontro;
  if(!tutorial&&sessionePartita&&r.stato.vincitore!==null&&!r.errore){
    try{
      const dati=leggiAccount(localStorage);
      const precedente=dati.profili.find(p=>p.id===sessionePartita.profilo)??profilo;
      const aggiornato=registraEsito(precedente,{...sessionePartita,vincitore:r.stato.vincitore,data:new Date()});
      if(aggiornato!==precedente){
        persistiAccount(aggiornaAccount(dati,aggiornato));
        const ricompensa=aggiornato.risultati.at(-1);
        esitoProfilo=r.stato.vincitore===0?'Accreditati '+euro(ricompensa.premio)+' virtuali'+
          (ricompensa.bonus?' · Prima vittoria del giorno':'')+'.':'Esito registrato nel profilo.';
      }
      if(profilo.id===aggiornato.id)profilo=aggiornato;
      erroreProfilo='';
    }catch{erroreProfilo='Impossibile salvare il risultato nel profilo locale.';}
  }
  if(!r.errore&&partita&&(azione||r.eventi?.length)){
    const attore=etichettaGiocatore(giocatoreDiTurno(partita));
    const risolta=r.effettiVisivi?.some(e=>e.tipo==='risolta');
    const titolo=risolta?'Risoluzione della catena':azione?.tipo==='passa'?attore+' · passa la priorità':
      r.stato.turno!==partita.turno?'Turno '+r.stato.turno+' · '+etichettaGiocatore(r.stato.attivo):
      r.stato.fase!==partita.fase?attore+' · '+fasi[r.stato.fase]:
      attore+' · '+({gioca:'gioca una carta',salpa:'muove un’unità',attiva:'attiva un’abilità',scegli:'sceglie',nascondi:'nasconde una carta'}[azione?.tipo]??'azione risolta');
    ultimoPassaggio={titolo,eventi:(r.eventi??[]).slice(-3)};
  }
  partita=r.stato;errorePartita=r.errore??'';
  selezionata=null;giocataInSospeso=null;zoneGiocata=undefined;
  suoni.forEach((nome,i)=>audioGioco.riproduci(nome,i*.075));
  render();
  if(nuovoScontro)app.querySelector('.campo-in-scontro')?.classList.add('apertura-scontro');
  animaUnita(app,unitaPrima,transito,effetti);
  if(partenza&&effetti.some(e=>e.tipo==='catena')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const voce=app.querySelector('.zona-catena .prossima .carta-catena');
    if(voce){
      const arrivo=voce.getBoundingClientRect(),x=partenza.left-arrivo.left,y=partenza.top-arrivo.top;
      voce.animate([{transform:'translate('+x+'px,'+y+'px) scale(1.3)',opacity:.43},
        {transform:'none',opacity:1}],{duration:380,easing:'cubic-bezier(.15,.83,.3,1)'});
    }
  }
  if(nuovoTurno&&!r.errore)animaCambioTurno(partita.turno,etichettaGiocatore(partita.attivo));
  mostraEffettiVisivi(app,effetti);
  if(puntamento&&!r.errore)disegnaPuntamento(puntamento,true);
  else if(!r.errore){
    const voce=partita.catena.at(-1), uid=voce?.bersaglioDichiarato;
    const arrivo=uid?[...app.querySelectorAll('[data-uid]')].find(e=>e.dataset.uid===uid):null;
    const traccia=centriPuntamento(app.querySelector('.zona-catena .prossima'),arrivo);
    if(traccia)disegnaPuntamento(traccia,true);
  }
}
function esegui(a,p) {
  if(tutorial){
    if(!a||!mosseTutorial([a],tutorial.passo,tutorial.completato).length)return;
    const esito=giocaPassoTutorial(partita,tutorial.passo,a,tutorial.dati.motore);
    tutorial.completato=!esito.errore;
    mostraEsito(esito,a);
    if(tutorial.completato)app.querySelector('[data-comando="tutorial-avanti"]')?.focus();
    return;
  }
  const puntamento=coordinateBersaglio(a);
  mostraEsito(applicaAzione(partita,a,p),a,puntamento);
}
function iniziaTurnoUmano(){
  if(tutorial){esegui(azioni.find(a=>a.tipo==='avanza'),0);return;}
  const p=giocatoreDiTurno(partita);
  if(partita.fase!=='ripristino'||mossa('avanza')<0)return;
  mostraEsito(iniziaTurno(partita,p,{applicaAzione,mosseLegali,giocatoreDiTurno}));
}
function coordinateBersaglio(a,destinazione){
  if(a?.tipo!=='scegli'||a.bersaglio===undefined||!partita?.scelta)return null;
  const {job,giocata,p}=partita.scelta, uid=job.f.uid;
  const cartaInMano=giocata?.nascosta===undefined&&giocata?.indice>=0&&p===prospettiva()?
    app.querySelector('[data-mano="'+p+'"] [data-indice-mano="'+giocata.indice+'"]'):null;
  const presenti=[...app.querySelectorAll('.unita[data-uid],.comando[data-uid]')];
  const fontiUnita=uid?[uid]:getUnita(job.f.p).filter(u=>u.id===job.f.id).map(u=>u.uid);
  const fonteSulTavolo=fontiUnita.length===1?presenti.find(e=>e.dataset.uid===fontiUnita[0]):null;
  const fonte=cartaInMano||fonteSulTavolo||
    (job.f.campo!==undefined&&app.querySelector('[data-campo="'+job.f.campo+'"]'))||
    app.querySelector('.fonte-effetto')||app.querySelector('[data-fonte-scelta] h3')||
    app.querySelector('.azione-in-corso');
  const indice=azioni.indexOf(a);
  const obiettivo=destinazione??(indice>=0?app.querySelector('[data-mossa="'+indice+'"]'):null)??
    [...app.querySelectorAll('.unita[data-uid],.comando[data-uid]')].find(e=>e.dataset.uid===a.bersaglio);
  return centriPuntamento(fonte,obiettivo);
}
function attivaBersagli(){
  if(!partita?.scelta)return;
  for(const b of app.querySelectorAll('[data-mossa]')){
    const a=azioni[Number(b.dataset.mossa)];
    if(a?.tipo==='scegli'&&a.bersaglio!==undefined)b.classList.add('bersaglio-valido');
  }
}
function anteprimaBersaglio(e){
  const b=e.target.closest('.bersaglio-valido');
  const scelta=partita?.scelta;
  const scheda=app.querySelector('.scheda-scelta .ispezione');
  const c=b&&carte[b.dataset.carta];
  if(scheda&&c&&scelta&&scelta.p===prospettiva()&&scelta.job.a.azioni[0].tipo!=='VISIONE')
    scheda.outerHTML=ispezione(c,{uid:b.dataset.uid});
  if(b)disegnaPuntamento(coordinateBersaglio(azioni[Number(b.dataset.mossa)],b));
}
app.addEventListener('pointerout',e=>{
  if(e.target.closest('.bersaglio-valido')!==e.relatedTarget?.closest?.('.bersaglio-valido'))disegnaPuntamento(null);
});
app.addEventListener('focusout',()=>disegnaPuntamento(null));
app.addEventListener('pointerover',e=>{
  anteprimaBersaglio(e);
  const c=e.target.closest('[data-carta]');
  if(c)aggiornaIspezione(c);
});
app.addEventListener('focusin',e=>{
  anteprimaBersaglio(e);
  const c=e.target.closest('[data-carta]');
  if(c)aggiornaIspezione(c);
});
function apriAnteprima(){
  dialogoCarta.querySelector('#anteprima-carta').innerHTML=anteprima();
  dialogoCarta.showModal();
}
app.addEventListener('keydown',e=>{
  if(e.key.toLowerCase()!=='i'||e.altKey||e.ctrlKey||e.metaKey||!partita||pagina()!=='partita')return;
  const c=e.target.closest('[data-carta]');
  if(!c)return;
  e.preventDefault();
  aggiornaIspezione(c);
  apriAnteprima();
});
function guidaTutorial(){
  const {indice,dati,passo,completato}=tutorial;
  const ultimo=indice===dati.passi.length-1;
  return '<section class="guida-tutorial" aria-labelledby="titolo-tutorial"><div aria-live="polite">'+
    '<p class="soprattitolo">Tutorial · Passaggio '+(indice+1)+' di '+dati.passi.length+'</p>'+
    '<h2 id="titolo-tutorial" tabindex="-1">'+esc(passo.titolo)+'</h2><p>'+esc(passo.testo)+'</p>'+
    (completato?'<p class="tutorial-completato">Passaggio completato. Puoi osservare il risultato o proseguire.</p>':'')+
    '</div><div class="pulsanti">'+
    '<button data-comando="tutorial-zona">Mostra sul tavolo</button>'+
    '<button data-comando="tutorial-indietro" '+(indice===0?'disabled':'')+'>Indietro</button>'+
    (ultimo?'':'<button class="primario" data-comando="tutorial-avanti">Avanti</button>'+
      (passo.azione&&!completato?'<button data-comando="tutorial-salta">Salta passaggio</button>':''))+
    '<button data-comando="tutorial-esci">'+(ultimo?'Torna a Nuova partita':'Esci dal tutorial')+'</button></div></section>';
}

function vaiAlPassoTutorial(indice){
  if(indice<0||indice>=tutorial.dati.passi.length)return;
  const {passo,stato}=partitaTutorial(tutorial.dati,indice);
  Object.assign(tutorial,{indice,passo,completato:false});
  partita=stato;
  errorePartita='';selezionata=null;giocataInSospeso=null;
  ispezionata=partita.giocatori[0].legend;contestoCarta={leggenda:'0'};
  render();
  app.querySelector('#titolo-tutorial')?.focus();
}

function avviaTutorial(){
  const dati=creaTutorial();
  tutorial={dati,prima:{carte,formato,partita,rivaleAutomatico,nuovaPartita,mosseLegali,applicaAzione,giocatoreDiTurno,
    statistiche,ispezionata,contestoCarta,errorePartita}};
  ({carte,formato}=dati);
  ({nuovaPartita,mosseLegali,applicaAzione,giocatoreDiTurno,statistiche}=dati.motore);
  rivaleAutomatico=true;
  vaiAlPassoTutorial(0);
}

function chiudiTutorial(){
  ({carte,formato,partita,rivaleAutomatico,nuovaPartita,mosseLegali,applicaAzione,giocatoreDiTurno,
    statistiche,ispezionata,contestoCarta,errorePartita}=tutorial.prima);
  tutorial=undefined;
  selezionata=null;giocataInSospeso=null;
  if(catalogoInAttesa){impostaCatalogo(catalogoInAttesa);catalogoInAttesa=undefined;}
}

function avviaPartita() {
  const mazzi=[opzioniMazzi()[Number(mazzoScelto)],opzioniRivali()[Number(rivaleScelto)]];
  ultimoPassaggio=undefined;zoneGiocata=undefined;ispezioneAperta=false;
  partita=nuovaPartita(mazzi,{soglia,seme});
  sessionePartita={id:idLocale(),profilo:profilo.id,
    avversario:rivaleAutomatico?'Bot':nomeOspite||'Giocatore 2'};
  esitoProfilo='';
  errorePartita='';selezionata=null;giocataInSospeso=null;
  ispezionata=partita.giocatori[0].legend;contestoCarta={leggenda:'0'};
  window.scrollTo(0,0);
  render();
  if(rivaleAutomatico&&giocatoreDiTurno(partita)===0)iniziaTurnoUmano();
}
function selezioniPartita(form) {
  const dati=new FormData(form);
  mazzoScelto=dati.get('mazzo')??mazzoScelto;
  rivaleScelto=dati.get('rivale')??rivaleScelto;
  if(form.elements.soglia.validity.valid)soglia=Number(dati.get('soglia'));
  if(form.elements.seme.validity.valid)seme=Number(dati.get('seme'));
}
app.addEventListener('submit',e=>{
  if(e.target.id==='crea-account'||e.target.id==='accedi-account'){
    e.preventDefault();
    if(partita?.vincitore===null&&!confirm('Terminare la partita per cambiare profilo?'))return;
    const valori=new FormData(e.target);
    try{
      let dati=leggiAccount(localStorage);
      if(e.target.id==='accedi-account')dati=attivaAccount(dati,valori.get('profilo'));
      else{
        dati=aggiungiAccount(dati,{id:idLocale(),nome:valori.get('nome'),avatar:avatarScelto});
      }
      persistiAccount(dati);
      ripartiDaProfilo();
    }catch(e){erroreProfilo=e.message;render();}
    return;
  }
  if(e.target.id!=='avvia')return;
  e.preventDefault();
  if(!opzioniMazzi().length)return;
  selezioniPartita(e.target);
  rivaleAutomatico=e.submitter?.value!=='locale';
  if(!rivaleAutomatico)rivaleScelto=new FormData(e.target).get('mazzoOspite')??rivaleScelto;
  nomeOspite=String(new FormData(e.target).get('ospite')??'').trim().slice(0,40);
  try {
    localStorage.setItem(chiaveSalvataggio+'.abbinamento',
      JSON.stringify([chiaveMazzo(opzioniMazzi()[Number(mazzoScelto)]),chiaveMazzo(opzioniRivali()[Number(rivaleScelto)])]));
  } catch {}
  avviaPartita();
});
function ripristinaAbbinamento() {
  const opzioni=opzioniMazzi();
  let ultimo=[];
  try {
    const dati=JSON.parse(localStorage.getItem(chiaveSalvataggio+'.abbinamento')??'[]');
    if(Array.isArray(dati))ultimo=dati;
  } catch {}
  const trova=(lista,i,ripiego)=>{
    const indice=lista.findIndex(m=>chiaveMazzo(m)===ultimo[i]);
    return String(indice<0?ripiego:indice);
  };
  mazzoScelto=trova(opzioni,0,0);
  rivaleScelto=trova(opzioniRivali(),1,opzioniRivali().length>1?1:0);
}
function impostaCatalogo(dati) {
  catalogo=dati;
  ({carte,set,formato,mazzi:precostruiti}=catalogo);
  const motore=creaMotore(carte,formato);
  ({nuovaPartita,applicaAzione,mosseLegali,giocatoreDiTurno,statistiche}=motore);
  azioneBot=creaBot(carte,motore);
  caricaMazziProfilo();
  partita=null;selezionata=null;
  messaggioArchivio=Object.keys(carte).length+' carte e '+precostruiti.length+
    (precostruiti.length===1?' mazzo caricato.':' mazzi caricati.');
}
function caricaMazziProfilo(){
  if(profilo){
    try{
      const dati=leggiAccount(localStorage);
      const aggiornato=accreditaMazzi(profilo,offerte());
      if(aggiornato!==profilo)persistiAccount(aggiornaAccount(dati,aggiornato));
    }catch{erroreProfilo='Impossibile aggiornare la collezione locale.';}
  }
  ispezionata=opzioniMazzi()[0]?.legend??precostruiti[0]?.legend;
  ripristinaAbbinamento();
}

function persistiAccount(dati){
  if(dati.attivo!==profilo?.id){editorMazzo=null;erroreEditor='';}
  salvaAccount(localStorage,dati);
  account=dati;
  profilo=accountAttivo(dati);
}
function ripartiDaProfilo(){
  partita=null;sessionePartita=null;selezionata=null;giocataInSospeso=null;
  gestioneAccount=false;erroreProfilo='';esitoProfilo='';messaggioNegozio='';messaggioCollezione='';nomeProfilo='';
  if(catalogo)caricaMazziProfilo();
  if(location.hash!=='#partita')history.replaceState(null,'','#partita');
  cambiaSchermata();
}

async function apriCatalogoLocale() {
  try {
    const [risposta,immagini]=await Promise.all([
      fetch('/catalogo-locale.json'),
      fetch('/riot-locale.json').then(r=>r.ok?r.json():[]).catch(()=>[])
    ]);
    if(!risposta.ok||risposta.status===204)throw Error('Il catalogo locale non è disponibile.');
    const dati=preparaCatalogoIntegrato(await risposta.json(),immagini);
    if(tutorial)catalogoInAttesa=dati;
    else impostaCatalogo(dati);
  } catch(e) {
    messaggioArchivio=e.message;
  } finally {
    caricaCatalogo=false;
    render();
  }
}

app.addEventListener('change',e=>{
  const el=e.target;
  if(el.form?.id==='avvia')selezioniPartita(el.form);
  if(editorMazzo&&['editor-leggenda','editor-campione','editor-tipo'].includes(el.id)){
    if(el.id==='editor-tipo')filtroEditor=el.value;
    else if(el.id==='editor-campione')editorMazzo.champion=el.value;
    else{
      editorMazzo.legend=el.value;
      if(!carte[editorMazzo.champion]?.domini.every(d=>carte[el.value]?.domini.includes(d)))editorMazzo.champion='';
    }
    erroreEditor='';
    render();
    app.querySelector('#'+el.id)?.focus({preventScroll:true});
    return;
  }
  if(!el.dataset.filtro)return;
  filtri[pagina()][el.dataset.filtro]=el.value;
  render();
});
app.addEventListener('input',e=>{
  if(editorMazzo&&e.target.id==='editor-codice')testoCodiceMazzo=e.target.value;
  if(editorMazzo&&e.target.id==='editor-nome')editorMazzo.nome=e.target.value;
  if(e.target.form?.id==='crea-account'&&e.target.name==='nome')nomeProfilo=e.target.value;
});
function pulisciTrascinamento(){
  trascinamento?.fantasma?.remove();
  if(trascinamento)disegnaPuntamento(null);
  app.querySelector('.origine-trascinata')?.classList.remove('origine-trascinata');
  for(const zona of app.querySelectorAll('.rilascio-valido,.rilascio-attivo')){
    zona.classList.remove('rilascio-valido','rilascio-attivo');
    delete zona.dataset.rilascio;
  }
  trascinamento=undefined;
}
function avviaTrascinamento(origine){
  const carta=origine.closest('[data-trascina]');
  const uid=origine.dataset.unita;
  if(origine.closest('[data-trascina-effetto]')){
    const bersagli=new Map();
    for(const elemento of app.querySelectorAll('[data-mossa]')){
      const mossa=azioni[Number(elemento.dataset.mossa)];
      if(mossa?.tipo!=='scegli'||mossa.bersaglio===undefined)continue;
      const zona='bersaglio:'+bersagli.size;
      bersagli.set(zona,[mossa]);
      elemento.classList.add('rilascio-valido');
      elemento.dataset.rilascio=zona;
    }
    if(!bersagli.size)return;
    trascinamento={stato:partita,destinazioni:bersagli};
    return;
  }
  if(!carta&&!uid)return;
  const indice=carta?Number(carta.dataset.trascina):undefined;
  const destinazioni=uid?destinazioniUnita(azioni,uid):destinazioniTrascinamento(azioni,indice,carte[carta.dataset.carta].tipo);
  if(!destinazioni.size)return;
  trascinamento={indice,stato:partita,destinazioni};
  for(const zona of destinazioni.keys()){
    const elemento=zona==='base'?app.querySelector('.flotta-propria .porti'):
      zona==='catena'?app.querySelector('.zona-catena'):app.querySelector('[data-campo="'+zona.split(':')[1]+'"]');
    if(!elemento)continue;
    elemento.classList.add('rilascio-valido');
    elemento.dataset.rilascio=zona;
  }
}

let gestoMouse, ignoraClic;
const zonaSottoPuntatore=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-rilascio]');
app.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='mouse'||e.button!==0)return;
  const origine=e.target.closest('[data-trascina],[data-trascina-effetto],[data-unita]');
  if(origine)gestoMouse={origine,id:e.pointerId,x:e.clientX,y:e.clientY};
});
window.addEventListener('pointermove',e=>{
  const gesto=gestoMouse;
  if(!gesto||e.pointerId!==gesto.id)return;
  if(!e.buttons||!gesto.origine.isConnected){gestoMouse=undefined;pulisciTrascinamento();return;}
  if(!trascinamento&&Math.hypot(e.clientX-gesto.x,e.clientY-gesto.y)<7)return;
  if(!trascinamento){
    avviaTrascinamento(gesto.origine);
    if(trascinamento)audioGioco.riproduci('trascina');
  }
  if(!trascinamento)return;
  e.preventDefault();
  if(!trascinamento.fantasma){
    const fantasma=document.createElement('span');
    fantasma.className='carta-trascinata';
    fantasma.setAttribute('aria-hidden','true');
    const c=carte[gesto.origine.dataset.carta];
    fantasma.innerHTML=c?svg(c)+'<strong>'+esc(nome(c))+'</strong>':'<strong>Effetto in risoluzione</strong>';
    gestisciImmagini(fantasma);
    gesto.origine.classList.add('origine-trascinata');
    app.append(fantasma);
    trascinamento.fantasma=fantasma;
  }
  trascinamento.fantasma.style.left=Math.min(e.clientX+12,innerWidth-160)+'px';
  trascinamento.fantasma.style.top=Math.max(2,Math.min(e.clientY+12,innerHeight-135))+'px';
  app.querySelector('.rilascio-attivo')?.classList.remove('rilascio-attivo');
  const zona=zonaSottoPuntatore(e);
  zona?.classList.add('rilascio-attivo');
  if(trascinamento.indice===undefined)
    disegnaPuntamento(coordinateBersaglio(trascinamento.destinazioni.get(zona?.dataset.rilascio)?.[0],zona));
});
app.addEventListener('dragstart',e=>{
  if(e.target.closest('[data-trascina],[data-trascina-effetto],[data-unita]'))e.preventDefault();
});
function annullaTrascinamento(){
  gestoMouse=undefined;
  pulisciTrascinamento();
}
window.addEventListener('pointercancel',annullaTrascinamento);
window.addEventListener('blur',annullaTrascinamento);
window.addEventListener('keydown',e=>{if(e.key==='Escape')annullaTrascinamento();});
window.addEventListener('pointerup',e=>{
  if(e.pointerId!==gestoMouse?.id)return;
  gestoMouse=undefined;
  const dati=trascinamento;
  if(!dati)return;
  const zona=zonaSottoPuntatore(e)?.dataset.rilascio;
  const opzioni=dati.stato===partita?dati.destinazioni.get(zona):undefined;
  pulisciTrascinamento();
  ignoraClic=true;
  setTimeout(()=>{ignoraClic=false;},0);
  if(!opzioni?.length)return;
  if(opzioni.length===1){esegui(opzioni[0],prospettiva());return;}
  zoneGiocata=opzioni;
  giocataInSospeso=dati.indice;
  render();
});

app.addEventListener('click',e=>{
  if(ignoraClic)return;
  const b=e.target.closest('button');
  if(!b)return;
  const {carta,mossa,comando,id,unita,giocata}=b.dataset;
  if(b.dataset.pila){apriPila(b.dataset.pila,Number(b.dataset.lato));return;}
  if(carta)aggiornaIspezione(b);
  if(editorMazzo&&['importa-codice','esporta-codice','copia-codice'].includes(comando)){
    if(comando==='copia-codice'){
      const input=app.querySelector('#editor-codice');
      input.focus();
      input.select();
      if(testoCodiceMazzo)navigator.clipboard?.writeText(testoCodiceMazzo).catch(()=>{});
      return;
    }
    erroreCodiceMazzo=false;
    try{
      if(comando==='importa-codice'){
        editorMazzo=importaCodiceMazzo(testoCodiceMazzo,idLocale(),carte);
        filtroEditor='';erroreEditor='';
        esitoCodiceMazzo='Codice importato in una nuova bozza. Verifica la lista prima di salvarla.';
      }else{
        testoCodiceMazzo=esportaCodiceMazzo(editorMazzo,carte,formato,profilo.collezione);
        esitoCodiceMazzo='Codice generato. Puoi copiarlo dal campo qui sopra.';
      }
    }catch(e){erroreCodiceMazzo=true;esitoCodiceMazzo=e.message;}
    render();
    app.querySelector('[data-comando="'+comando+'"]')?.focus({preventScroll:true});
    return;
  }
  if(['nuovo-editor','copia-editor','esci-editor','salva-editor'].includes(comando)||b.dataset.personale!==undefined||b.dataset.editorCarta){
    if(comando==='nuovo-editor'||comando==='copia-editor'||b.dataset.personale!==undefined){
      const salvato=mazziPersonali().find(m=>m.id===b.dataset.personale);
      editorMazzo=salvato?structuredClone(salvato):bozzaMazzo(idLocale(),comando==='copia-editor'?precostruiti[Number(mazzoConsultato)]:null);
      filtroEditor='';erroreEditor='';testoCodiceMazzo='';esitoCodiceMazzo='';
    }else if(comando==='esci-editor'){
      editorMazzo=null;
    }else if(comando==='salva-editor'){
      try{
        const dati=leggiAccount(localStorage);
        const aggiornato=registraMazzoPersonale(accountAttivo(dati),editorMazzo,carte,formato);
        persistiAccount(aggiornaAccount(dati,aggiornato));
        mazzoScelto=String(opzioniMazzi().findIndex(m=>m.id===editorMazzo.id));
        editorMazzo=null;
      }catch(e){erroreEditor=e.message;}
    }else if(editorMazzo&&!b.disabled){
      const id=b.dataset.editorCarta,c=carte[id],delta=Number(b.dataset.delta);
      if(c.tipo==='Battlefield'){
        const campi=editorMazzo.campi??[];
        editorMazzo.campi=delta>0?[...campi,id]:campi.filter(x=>x!==id);
      }else{
        const zona=editorMazzo[c.tipo==='Rune'?'rune':'main'];
        const n=(zona[id]??0)+delta;
        if(n>0)zona[id]=n;else delete zona[id];
      }
      erroreEditor='';
    }
    render();
    if(b.dataset.editorCarta){
      const riga=[...app.querySelectorAll('.riga-editor')].find(r=>r.querySelector('[data-carta]').dataset.carta===b.dataset.editorCarta);
      (riga?.querySelector('[data-delta="'+b.dataset.delta+'"]:not(:disabled)')??riga?.querySelector('button'))?.focus({preventScroll:true});
    }
    return;
  }
  if(b.dataset.scorriMazzo){
    const campo=b.dataset.scorriMazzo, form=b.form;
    const mazzi=campo==='rivale'?opzioniRivali():opzioniMazzi();
    if(mazzi.length<2)return;
    const input=form.elements[campo];
    const indice=(Number(input.value)+Number(b.dataset.direzione)+mazzi.length)%mazzi.length;
    input.value=String(indice);
    selezioniPartita(form);
    form.querySelector('[data-ritratto="'+campo+'"]').innerHTML=ritrattoMazzo(mazzi[indice]);
    form.querySelector('[data-nome-mazzo="'+campo+'"]').textContent=mazzi[indice].nome;
    return;
  }
  if(b.dataset.mazzoArchivio!==undefined){
    const mazzo=precostruiti[Number(b.dataset.mazzoArchivio)];
    if(!mazzo)return;
    mazzoConsultato=b.dataset.mazzoArchivio;
    ispezionata=mazzo.legend;
    contestoCarta={};
    render();
    app.querySelector('[data-mazzo-archivio="'+mazzoConsultato+'"]')?.focus({preventScroll:true});
    return;
  }
  if(b.dataset.avatar||comando==='avatar-indietro'||comando==='avatar-avanti'){
    const indice=avatarDisponibili.indexOf(avatarScelto);
    const scarto=comando==='avatar-indietro'?-1:1;
    avatarScelto=b.dataset.avatar??avatarDisponibili[(indice+scarto+avatarDisponibili.length)%avatarDisponibili.length];
    render();
    app.querySelector('[data-avatar="'+avatarScelto+'"]')?.focus({preventScroll:true});
    return;
  }
  if(b.dataset.iniziale){sceltaIniziale=b.dataset.iniziale;render();app.querySelector('[data-iniziale="'+sceltaIniziale+'"]')?.focus({preventScroll:true});return;}
  if(comando==='account-nuovo'||comando==='account-accedi'||comando==='account-annulla'){
    gestioneAccount=comando!=='account-annulla';
    erroreProfilo='';
    cambiaSchermata(comando==='account-accedi'?'#accedi-account select':comando==='account-nuovo'?'#crea-account input':undefined);
    return;
  }
  if(b.dataset.forgia){
    const c=carte[b.dataset.forgia];
    try{
      const dati=leggiAccount(localStorage);
      const precedente=accreditaMazzi(dati.profili.find(p=>p.id===profilo.id),offerte());
      persistiAccount(aggiornaAccount(dati,{...precedente,collezione:forgiaCarta(precedente.collezione,c)}));
      messaggioCollezione='Hai forgiato una copia di '+c.nome+'.';
    }catch(e){messaggioCollezione=e.message;}
    render();
    const pulsante=app.querySelector('[data-forgia="'+b.dataset.forgia+'"]');
    if(pulsante?.disabled){
      const scheda=pulsante.closest('.scheda-collezione');
      scheda.tabIndex=-1;
      scheda.focus({preventScroll:true});
    }else pulsante?.focus({preventScroll:true});
    return;
  }
  if(comando==='avanti-introduzione'){
    try{
      const dati=leggiAccount(localStorage);
      const precedente=dati.profili.find(p=>p.id===profilo.id);
      persistiAccount(aggiornaAccount(dati,concludiIntroduzione(precedente)));
      cambiaSchermata();
    }catch(e){erroreProfilo=e.message;render();}
    return;
  }
  if(comando==='conferma-iniziale'||b.dataset.acquista){
    try{
      const dati=leggiAccount(localStorage);
      const precedente=dati.profili.find(p=>p.id===profilo.id);
      if(comando==='conferma-iniziale'){
        if(faseAccesso(precedente)!=='mazzo')return;
        persistiAccount(aggiornaAccount(dati,riscattaIniziale(precedente,sceltaIniziale,offerte())));
        ripartiDaProfilo();
      }else{
        const aggiornato=acquistaMazzo(precedente,b.dataset.acquista,offerte());
        const selezione=opzioniMazzi()[Number(mazzoScelto)];
        persistiAccount(aggiornaAccount(dati,aggiornato));
        mazzoScelto=String(Math.max(0,opzioniMazzi().indexOf(selezione)));
        messaggioNegozio='Mazzo sbloccato. Lo trovi nella collezione e nella scelta partita.';
        render();
      }
    }catch(e){
      if(b.dataset.acquista)messaggioNegozio=e.message;
      else erroreProfilo=e.message;
      render();
    }
    return;
  }
  if(comando==='tutorial'){avviaTutorial();return;}
  if(comando==='tutorial-esci'){
    chiudiTutorial();
    render();
    app.querySelector('[data-comando="tutorial"]')?.focus();
    return;
  }
  if(comando==='tutorial-guida'){app.querySelector('#titolo-tutorial')?.focus();return;}
  if(comando==='tutorial-zona'){
    const zone=[...app.querySelectorAll(tutorial.passo.zona)];
    const controlli='button[data-mossa],button[data-trascina],button[data-unita],button[data-comando="inizia-turno"]';
    const zona=zone.find(z=>z.matches(controlli))??zone.map(z=>z.querySelector(controlli)).find(Boolean)??zone[0];
    if(zona){
      if(!zona.matches('button,[tabindex]'))zona.tabIndex=-1;
      zona.focus();
      zona.scrollIntoView({block:'center',inline:'nearest'});
    }
    return;
  }
  if(comando==='tutorial-indietro'){vaiAlPassoTutorial(tutorial.indice-1);return;}
  if(comando==='tutorial-avanti'||comando==='tutorial-salta'){vaiAlPassoTutorial(tutorial.indice+1);return;}
  if(comando==='regolamento-menu'){document.querySelector('#regole').click();return;}
  if(comando==='impostazioni-scena'){document.querySelector('#impostazioni').click();return;}
  if(comando==='chiudi-ispezione'){
    ispezioneAperta=false;
    app.querySelector('.scena-partita .leggio').hidden=true;
    app.querySelector('[data-comando="anteprima"]')?.focus({preventScroll:true});
    return;
  }
  if(comando==='anteprima'){
    const leggio=app.querySelector('.scena-partita .leggio');
    if(leggio&&matchMedia('(min-width: 760px)').matches){ispezioneAperta=true;leggio.hidden=false;}
    else apriAnteprima();
    return;
  }
  if(comando==='inizia-turno'){iniziaTurnoUmano();return;}
  if(mossa!==undefined){esegui(azioni[Number(mossa)],prospettiva());return;}
  if(unita){selezionata=selezionata===unita?null:unita;render();return;}
  if(giocata!==undefined){zoneGiocata=undefined;giocataInSospeso=Number(giocata);render();return;}
  if(comando==='annulla-giocata'){zoneGiocata=undefined;giocataInSospeso=null;render();return;}
  if(comando==='rivincita'&&partita?.vincitore!=null){
    seme=(seme+1)>>>0;
    avviaPartita();
    return;
  }
  if(comando==='uscita'){
    if(partita.vincitore===null&&!confirm('Terminare la partita in corso?'))return;
    partita=null;selezionata=null;render();
  }
});
function cambiaSchermata(fuoco){
  const mostra=()=>{
    render();
    const titolo=app.querySelector(fuoco??'h1[tabindex="-1"]');
    titolo?.focus();
  };
  if(matchMedia('(prefers-reduced-motion: reduce)').matches||!document.startViewTransition){mostra();return;}
  document.startViewTransition(mostra);
}
window.addEventListener('hashchange',()=>cambiaSchermata());
render();
apriCatalogoLocale();
