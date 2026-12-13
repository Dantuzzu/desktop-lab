import {economia} from './economia.js';
import {collezioneVuota,copiePossedute,nomiRarita} from './collezione.js';
import {euro,progressioneProfilo,riepilogoProfilo} from './profilo.js';

export function datiSchedaProfilo(profilo,carte,offerte){
  const statistiche=riepilogoProfilo(profilo);
  const collezione=profilo.collezione??collezioneVuota();
  const schede=Object.keys(carte);
  const possedute=schede.filter(id=>copiePossedute(collezione,id)>0).length;
  return {statistiche,progressione:progressioneProfilo(statistiche.vinte),collezione,
    completamento:{possedute,totale:schede.length,percentuale:schede.length?Math.round(possedute*100/schede.length):0},
    mazzi:{posseduti:offerte.filter(o=>profilo.mazzi?.includes(o.id)).length,totale:offerte.length},
    ultimo:profilo.risultati.at(-1)};
}

const segno=valore=>'<span class="icona-incisa" aria-hidden="true">'+valore+'</span>';
const pannello=(titolo,tipo,contenuto)=>'<section class="pannello-araldico '+tipo+'"><h2 class="targa-araldica">'+titolo+'</h2>'+contenuto+'</section>';

export function schedaProfilo(profilo,carte,offerte,errore,esc){
  const {statistiche:r,progressione:xp,collezione,completamento:c,mazzi,ultimo}=datiSchedaProfilo(profilo,carte,offerte);
  const storia=r.avversari.length?'<div class="tabella-profilo"><table><caption>Avversari più affrontati</caption>'+
    '<thead><tr><th scope="col">Avversario</th><th scope="col">Giocate</th><th scope="col">Vinte</th><th scope="col">Perse</th><th scope="col">Vittorie %</th></tr></thead><tbody>'+
    r.avversari.map(a=>'<tr><th scope="row">'+esc(a.avversario)+'</th><td>'+a.giocate+'</td><td>'+a.vinte+'</td><td>'+a.perse+
      '</td><td>'+Math.round(a.vinte*100/a.giocate)+'%</td></tr>').join('')+'</tbody></table></div>':
    '<h3>Avversari più affrontati</h3><p>Il registro si apre con la tua prima partita conclusa.</p>';
  const giornata=ultimo?.giorno?.split('-').reverse().join('/');
  return '<section class="pagina sala-profilo"><header class="testa-profilo">'+
    '<div class="ali-profilo"><h1 class="targa-araldica">Profilo giocatore</h1></div>'+
    '<p>Statistiche, grado e collezione di <strong>'+esc(profilo.nome)+'</strong></p>'+
    '<div class="pulsanti"><button class="comando-araldico" data-comando="account-accedi">Cambia profilo</button>'+
    '<button class="pulsante-bronzo" data-comando="account-nuovo">Crea nuovo profilo</button></div></header>'+
    (errore?'<p role="alert">'+esc(errore)+'</p>':'')+'<div class="griglia-profilo">'+
    pannello('Statistiche di gioco','pietra-statistiche',
      '<div class="fascia-grado"><span class="stemma-grado" aria-hidden="true"><i></i></span>'+
      '<div><small>Grado</small><h3>'+esc(r.grado)+'</h3>'+
      '<progress value="'+xp.percentuale+'" max="100" aria-label="Progressione al grado successivo"></progress>'+
      '<small>'+xp.xp+' XP'+(xp.successivo===null?' · Grado massimo':' / '+xp.successivo+' XP al prossimo grado')+'</small></div></div>'+
      '<div class="esiti-profilo"><dl>'+
      [['⚔','Partite giocate',r.giocate],['✷','Vittorie',r.vinte],['✕','Sconfitte',r.perse]].map(([i,k,v])=>
        '<div><dt>'+segno(i)+k+'</dt><dd>'+v+'</dd></div>').join('')+
      '</dl><div class="percentuale-profilo"><span>Vittorie</span><strong>'+r.percentuale+'%</strong></div></div>'+
      '<div class="ricchezza-profilo"><span class="monete-profilo" aria-hidden="true"><i></i><i></i><i></i></span>'+
      '<div><small>Saldo virtuale</small><strong>'+esc(euro(profilo.saldo))+'</strong><p>'+
      esc(euro(economia.vittoria))+' per vittoria. Prima vittoria del giorno: +'+esc(euro(economia.primaVittoria))+'.</p></div></div>')+
    pannello('Stato collezione e Jolly','pietra-collezione',
      '<div class="completamento-profilo">'+segno('▤')+'<div><small>Carte distinte possedute</small>'+
      '<strong>'+c.possedute+' / '+c.totale+'</strong></div><div class="anello-collezione" style="--completamento:'+c.percentuale+
      '%" aria-label="Collezione completata al '+c.percentuale+' per cento"><strong>'+c.percentuale+'%</strong></div></div>'+
      '<dl class="espositori-jolly">'+Object.entries(nomiRarita).map(([id,nome])=>
        '<div class="jolly-'+id+'"><dt><span class="tavola-jolly" aria-hidden="true"><i></i></span>'+esc(nome)+
        '</dt><dd aria-label="Jolly '+esc(nome)+': '+collezione.jolly[id]+'">'+collezione.jolly[id]+'</dd></div>').join('')+
      '</dl><div class="accesso-collezione"><p>Mazzi sbloccati <strong>'+mazzi.posseduti+' / '+mazzi.totale+
      '</strong></p><a class="pulsante-bronzo" href="#collezione">Vai alla collezione</a></div>')+
    pannello('Avversari affrontati e storico','pietra-storico',
      '<div class="pergamena-profilo">'+storia+
      (ultimo?'<div class="ultimo-incontro"><h3>Ultimo incontro</h3><p><strong>'+esc(ultimo.avversario)+'</strong> · '+
        (ultimo.vinta?'Vittoria':'Sconfitta')+(giornata?' · '+esc(giornata):'')+'</p>'+
        (ultimo.vinta?'<p>Premio: '+esc(euro((ultimo.premio??economia.vittoria)-(ultimo.bonus??0)))+
          (ultimo.bonus?' + '+esc(euro(ultimo.bonus))+' di bonus giornaliero':'')+'</p>':'')+'</div>':'')+'</div>')+
    '</div></section>';
}
