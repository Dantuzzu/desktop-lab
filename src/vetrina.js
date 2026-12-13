import {arteCarta} from './art.js';
import {avatarDisponibili,euro,progressioneProfilo,riepilogoProfilo} from './profilo.js';
import {prossimamente,statoOfferta} from './negozio.js';

const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const nomi=['Maestra','Capitana','Guardia','Esploratrice','Sentinella','Scorta'];
const ritratti=avatarDisponibili.map((id,i)=>({id,set:'tutorial',nome:nomi[i],tipo:'Unit',domini:['Order']}));
function ritratto(id){
  const c=ritratti.find(c=>c.id===id)??ritratti[0];
  return '<span class="ritratto-avatar">'+arteCarta(c)+'</span>';
}

export function badgeProfilo(profilo){
  if(!profilo)return '';
  const r=riepilogoProfilo(profilo),xp=progressioneProfilo(r.vinte).xp;
  return '<a class="saldo-testata" href="#profilo">'+ritratto(profilo.avatar)+
    '<span><strong>'+esc(profilo.nome)+'</strong><small>'+esc(r.grado)+' · '+xp+' XP</small>'+
    '<small class="moneta-testata"><span aria-hidden="true">◉</span> Saldo: '+esc(euro(profilo.saldo))+'</small></span></a>';
}

function confezione(offerta,carte){
  const {mazzo}=offerta;
  const leggenda=carte[mazzo.legend],campione=carte[mazzo.champion];
  return '<span class="espositore" aria-hidden="true"><span class="piedistallo"><i>◆</i></span>'+
    '<span class="scatola-mazzo">'+arteCarta(leggenda)+'</span><span class="carta-esposta">'+
    arteCarta(campione)+'<span>'+esc(campione.nome)+'</span></span></span>';
}
function tessere(offerte,carte,profilo,scelta){
  return '<div class="vetrina-griglia">'+offerte.map(o=>{
    const iniziale=scelta!==undefined,stato=iniziale?'':statoOfferta(profilo,o);
    const nome=esc(o.mazzo.nome.replace(/ \(precon\)$/, ''));
    const presentazione=confezione(o,carte)+'<strong class="nome-espositore">'+nome+
      '</strong><span class="tag-espositore">'+esc(o.tag)+'</span>';
    return '<article class="offerta-mazzo'+(scelta===o.id?' espositore-scelto':'')+'" style="--bagliore:'+o.colore+'">'+
      (iniziale?'<button type="button" class="scegli-espositore" data-iniziale="'+o.id+'" aria-pressed="'+(scelta===o.id)+'">'+
        presentazione+'</button>':presentazione)+
      '<p class="sinergia-espositore">'+esc(o.descrizione)+'</p>'+
      (iniziale?'':'<p class="prezzo-espositore">'+esc(euro(o.prezzo))+'</p>'+
        '<button type="button" class="pulsante-bronzo" data-acquista="'+o.id+'" aria-label="'+
        (stato==='posseduto'?'Già posseduto':stato==='disponibile'?'Acquista mazzo':'Fondi insufficienti')+' · '+nome+'" '+
        (stato==='disponibile'?'':'disabled')+'>'+
        (stato==='posseduto'?'Già posseduto':stato==='disponibile'?'Acquista mazzo':'Fondi insufficienti')+'</button>')+'</article>';
  }).join('')+'</div>';
}

export function ingresso({profilo,profili,avatar,nome,errore,gestione}){
  const indice=avatarDisponibili.indexOf(avatar);
  const miniature=[-2,-1,0,1,2].map(n=>{
    const i=(indice+n+ritratti.length)%ritratti.length;
    return '<button type="button" class="scegli-avatar" data-avatar="'+ritratti[i].id+
      '" aria-pressed="'+(n===0)+'" aria-label="'+nomi[i]+'">'+ritratto(ritratti[i].id)+'</button>';
  }).join('');
  return '<section class="sala-vetrina porta-frontiera" aria-labelledby="titolo-ingresso">'+
    '<div class="sigillo-portale" aria-hidden="true"><i></i></div><h1 id="titolo-ingresso" class="targa-araldica" tabindex="-1">Riftbound <small>Tavolo TCG</small></h1>'+
    '<div class="doppio-portale"><section class="cornice-vetrina pannello-account">'+
    '<h2 class="targa-araldica">Crea profilo</h2>'+
    '<form id="crea-account"><label>Nome giocatore<input name="nome" value="'+esc(nome)+'" maxlength="40" required autocomplete="nickname" placeholder="Inserisci il tuo nome"></label>'+
    '<fieldset><legend>Scegli il tuo avatar</legend><div class="carosello-avatar">'+
    '<button type="button" data-comando="avatar-indietro" aria-label="Avatar precedente">‹</button>'+miniature+
    '<button type="button" data-comando="avatar-avanti" aria-label="Avatar successivo">›</button></div></fieldset>'+
    '<button class="pulsante-bronzo" type="submit">Crea account e entra</button></form></section>'+
    '<section class="cornice-vetrina pannello-account"><h2 class="targa-araldica">Accedi al profilo</h2>'+
    '<form id="accedi-account"><label>Seleziona il tuo profilo locale<select name="profilo" required'+(profili.length?'':' disabled')+'>'+
    '<option value="">Scegli un profilo</option>'+profili.map(p=>'<option value="'+esc(p.id)+'"'+(p.id===profilo?.id?' selected':'')+'>'+
      esc(p.nome)+' · '+esc(riepilogoProfilo(p).grado)+' · '+esc(euro(p.saldo))+'</option>').join('')+
    '</select></label>'+(profili.length?'':'<p>Su questo dispositivo non ci sono ancora profili salvati.</p>')+
    '<button class="pulsante-bronzo" type="submit"'+(profili.length?'':' disabled')+'>Entra nel gioco</button></form></section></div>'+
    (errore?'<p role="alert">'+esc(errore)+'</p>':'')+
    '<p class="sottoscritta-portale">Profili salvati su questo dispositivo</p>'+
    (gestione?'<button class="comando-araldico" type="button" data-comando="account-annulla">Torna al profilo</button>':'')+'</section>';
}

export function introduzione(){
  const scene=[
    ['Domina il tavolo','Schiera il tuo campione, gestisci le rune e conquista i campi.',3],
    ['Colleziona e crea','Guadagna euro virtuali, sblocca mazzi e forgia le carte con i Jolly.',1],
    ['Scala il ranking','Gioca contro il bot o in due sullo stesso dispositivo. Vinci e avanza di grado.',4]
  ];
  return '<section class="sala-vetrina benvenuto-frontiera" aria-labelledby="titolo-benvenuto">'+
    '<div class="orbita-portale" aria-hidden="true"><span>◇</span><span>✦</span><span>⬡</span><div class="sigillo-portale"><i></i></div><span>◇</span><span>✧</span></div>'+
    '<h1 id="titolo-benvenuto" class="targa-araldica" tabindex="-1">Benvenuto in Riftbound: Tavolo TCG</h1>'+
    '<div class="scene-benvenuto">'+scene.map(([titolo,testo,i],n)=>
      '<article class="cornice-vetrina scena-benvenuto" style="--ritardo:'+n*90+'ms">'+ritratto(ritratti[i].id)+
      '<div><h2>'+esc(titolo)+'</h2><p>'+esc(testo)+'</p></div></article>').join('')+'</div>'+
    '<button type="button" class="pulsante-bronzo" data-comando="avanti-introduzione">Scegli il tuo mazzo iniziale <span aria-hidden="true">→</span></button></section>';
}

export function sceltaMazzoIniziale({offerte,carte,scelta,errore,messaggio,provvisorio}){
  return '<section class="sala-vetrina scelta-iniziale" aria-labelledby="titolo-mazzo-iniziale">'+
    '<header class="titolo-vetrina cornice-vetrina"><h1 id="titolo-mazzo-iniziale" tabindex="-1">Scegli il tuo mazzo iniziale</h1>'+
    '<p>Il primo precostruito è gratis. Le sue carte entreranno nella tua collezione.</p></header>'+
    (offerte.length?tessere(offerte,carte,undefined,scelta):
      '<p>'+esc(provvisorio?'Caricamento dei precostruiti…':'Importa il catalogo dei precostruiti per vedere le offerte.')+'</p>'+
      '<label class="importa-rapido">Importa catalogo<input id="importa-rapido" type="file" accept=".json,application/json"></label>')+
    (errore?'<p role="alert">'+esc(errore)+'</p>':'')+
    (messaggio?'<p role="status">'+esc(messaggio)+'</p>':'')+
    '<div class="conferma-iniziale"><button class="pulsante-bronzo" type="button" data-comando="conferma-iniziale"'+
    (scelta?'':' disabled')+'>Conferma e inizia la tua avventura</button></div></section>';
}

export function negozio({offerte,profilo,carte,messaggio}){
  return '<section class="sala-vetrina sala-negozio"><header class="titolo-vetrina cornice-vetrina">'+
    '<h1>Negozio mazzi precostruiti</h1><p>Acquista nuovi mazzi con gli euro virtuali guadagnati in battaglia.</p></header>'+
    (messaggio?'<p class="esito-negozio" role="status">'+esc(messaggio)+'</p>':'')+
    (offerte.length?tessere(offerte,carte,profilo):'<p>Il catalogo dei precostruiti non è disponibile.</p>')+
    '<aside class="cornice-vetrina prossimamente"><strong>Prossimamente</strong> · '+prossimamente.join(' · ')+'</aside></section>';
}
