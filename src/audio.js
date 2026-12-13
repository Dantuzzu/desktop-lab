const chiaveAudio='tavolo-tcg.audio.v1';
export const impostazioniAudioPredefinite=Object.freeze({attivo:false,master:75,musica:26,effetti:65});

function normalizza(valori){
  const volume=nome=>Number.isFinite(valori?.[nome])?Math.round(Math.max(0,Math.min(100,valori[nome]))):impostazioniAudioPredefinite[nome];
  return {attivo:valori?.attivo===true,master:volume('master'),musica:volume('musica'),effetti:volume('effetti')};
}
export function leggiAudio(archivio){
  try{return normalizza(JSON.parse(archivio.getItem(chiaveAudio)));}catch{return {...impostazioniAudioPredefinite};}
}
export function salvaAudio(archivio,valori){
  archivio.setItem(chiaveAudio,JSON.stringify(normalizza(valori)));
}

const timbri={
  clic:[[0,470,380,.075,.09,'sine']],
  selezione:[[0,450,630,.09,.085,'triangle'],[.035,770,790,.11,.027,'sine']],
  trascina:[[0,190,360,.15,.075,'triangle']],
  bersaglio:[[0,620,740,.09,.09,'sine'],[.045,960,1030,.13,.048,'triangle']],
  carta:[[0,188,300,.13,.15,'triangle'],[.04,393,523,.16,.068,'sine']],
  risorsa:[[0,392,494,.12,.068,'sine'],[.055,587,740,.16,.055,'sine']],
  artefatto:[[0,183,116,.19,.15,'triangle'],[.04,713,451,.15,.055,'sine']],
  attacco:[[0,160,52,.21,.18,'triangle'],[.028,420,150,.13,.065,'triangle']],
  danno:[[0,128,49,.15,.14,'triangle']],
  barriera:[[0,600,868,.13,.08,'sine'],[.03,960,1174,.22,.043,'triangle']],
  fase:[[0,329,369,.14,.08,'sine'],[.08,494,494,.2,.06,'triangle']],
  turno:[[0,262,262,.24,.1,'triangle'],[.11,392,392,.2,.072,'sine'],[.23,523,523,.22,.046,'sine']],
  conquista:[[0,262,262,.25,.13,'triangle'],[.085,392,392,.26,.09,'sine'],[.17,523,523,.31,.073,'triangle']],
  pesca:[[0,350,490,.1,.047,'sine']],
  vittoria:[[0,392,392,.38,.11,'triangle'],[.125,494,494,.4,.1,'sine'],[.25,587,587,.46,.085,'triangle'],[.4,784,784,.7,.095,'sine']],
  sconfitta:[[0,330,330,.3,.085,'sine'],[.15,262,262,.45,.085,'triangle'],[.32,165,146,.61,.09,'sine']]
};

// Otto battute di arpeggio originale in metro lento, ripetute con bordone e accordi tenuti.
const battute=[
  [[45,52,60],[64,69,72,69]],[[41,48,57],[65,69,72,76]],[[48,55,64],[67,72,76,74]],
  [[43,50,59],[67,71,74,null]],[[45,52,60],[64,67,72,76]],[[41,48,57],[72,69,65,69]],
  [[38,45,53],[62,65,69,72]],[[40,47,55],[64,67,71,null]]
];
const durataBattuta=3.2;
const frequenza=n=>440*2**((n-69)/12);

function nota(contesto,uscita,iniziata,inizio,fine,durata,volume,forma,attacco){
  const o=contesto.createOscillator(),v=contesto.createGain();
  o.type=forma;
  o.frequency.setValueAtTime(inizio,iniziata);
  o.frequency.exponentialRampToValueAtTime(fine,iniziata+durata);
  v.gain.setValueAtTime(.0001,iniziata);
  v.gain.exponentialRampToValueAtTime(volume,iniziata+attacco);
  v.gain.exponentialRampToValueAtTime(.0001,iniziata+durata);
  o.connect(v);v.connect(uscita);
  o.onended=()=>{o.disconnect();v.disconnect();};
  o.start(iniziata);o.stop(iniziata+durata+.01);
}

export function creaAudioGioco({iniziali,creaContesto,creaPlaylist,pianifica=setInterval,annulla=clearInterval}){
  let preferenze=normalizza(iniziali),contesto,master,musica,effetti,sblocco,timer,playlist,prossima=0,battuta=0;
  let ultimoClic=-Infinity;
  function mix(){
    if(!contesto)return;
    const t=contesto.currentTime;
    master.gain.setTargetAtTime(preferenze.attivo?preferenze.master/100:0,t,.024);
    musica.gain.setTargetAtTime(preferenze.musica/100*(playlist ? .42 : 1),t,.06);
    effetti.gain.setTargetAtTime(preferenze.effetti/100,t,.03);
  }
  function programma(){
    if(contesto.state!=='running')return;
    const t=contesto.currentTime;
    if(prossima<t)prossima=t+.045;
    if(prossima>t+.65)return;
    const [accordo,melodia]=battute[battuta];
    for(const n of accordo)nota(contesto,musica,prossima,frequenza(n),frequenza(n),3.14,.044,'sine',.44);
    for(const [i,n] of melodia.entries())if(n!==null)
      nota(contesto,musica,prossima+i*.78,frequenza(n),frequenza(n),1.02,.067,'triangle',.055);
    prossima+=durataBattuta;
    battuta=(battuta+1)%battute.length;
  }
  function aggiornaLoop(){
    const disponibile=contesto?.state==='running'&&preferenze.attivo&&preferenze.master>0&&preferenze.musica>0;
    if(playlist){playlist.imposta(disponibile);return;}
    if(!disponibile&&timer!==undefined){annulla(timer);timer=undefined;}
    if(disponibile&&timer===undefined){programma();timer=pianifica(programma,400);}
  }
  function imposta(valori){
    preferenze=normalizza({...preferenze,...valori});
    mix();aggiornaLoop();
    return {...preferenze};
  }
  async function sblocca(){
    if(!preferenze.attivo)return false;
    if(contesto?.state==='running'){aggiornaLoop();return true;}
    if(sblocco)return sblocco;
    try{
      if(!contesto){
        contesto=creaContesto();
        master=contesto.createGain();
        musica=contesto.createGain();
        effetti=contesto.createGain();
        master.gain.value=0;
        musica.connect(master);effetti.connect(master);master.connect(contesto.destination);
        if(creaPlaylist){
          playlist=creaPlaylist(()=>{
            playlist=undefined;
            mix();aggiornaLoop();
          });
          contesto.createMediaElementSource(playlist.elemento).connect(musica);
        }
        mix();
      }
      sblocco=Promise.resolve(contesto.resume()).then(()=>{
        aggiornaLoop();
        return contesto.state==='running';
      }).catch(()=>false).finally(()=>{sblocco=undefined;});
      return sblocco;
    }catch{return false;}
  }
  function riproduci(nome,ritardo=0){
    if(!preferenze.attivo||!preferenze.master||!preferenze.effetti||contesto?.state!=='running'||!timbri[nome])return;
    const t=contesto.currentTime;
    if(nome==='clic'){
      if(t-ultimoClic<.075)return;
      ultimoClic=t;
    }
    for(const [offset,inizio,fine,durata,volume,forma] of timbri[nome])
      nota(contesto,effetti,t+ritardo+offset+.005,inizio,fine,durata,volume,forma,.012);
  }
  return {imposta,sblocca,riproduci};
}

export function suoniDellaMossa(prima,esito,azione,carte){
  if(esito.errore)return [];
  const dopo=esito.stato;
  if(prima.vincitore===null&&dopo.vincitore!==null)return [dopo.vincitore===0?'vittoria':'sconfitta'];
  const eventi=new Set(esito.effettiVisivi?.map(e=>e.tipo));
  const suoni=new Set();
  if(dopo.turno!==prima.turno)suoni.add('turno');
  else if(dopo.fase!==prima.fase)suoni.add('fase');
  if(azione?.tipo==='scegli')suoni.add('bersaglio');
  if(azione?.tipo==='salpa')suoni.add('attacco');
  if(azione?.tipo==='attiva')suoni.add(carte[azione.id]?.tipo==='Gear'?'artefatto':'carta');
  if(azione?.tipo==='gioca'||azione?.tipo==='nascondi')suoni.add(dopo.scelta?.giocata?'selezione':'carta');
  if(eventi.has('conquista'))suoni.add('conquista');
  if(eventi.has('barriera'))suoni.add('barriera');
  if(eventi.has('danno'))suoni.add('danno');
  if(dopo.giocatori.some((g,i)=>g.artefatti.length>prima.giocatori[i].artefatti.length))suoni.add('artefatto');
  if(esito.eventi?.some(e=>e.tipo==='turno')&&!suoni.has('turno')){suoni.delete('fase');suoni.add('turno');}
  const rune=g=>g.canalizzate.map(r=>r.id+':'+r.pronta).join('|');
  if(dopo.giocatori.some((g,i)=>rune(g)!==rune(prima.giocatori[i])))suoni.add('risorsa');
  if(!suoni.size&&eventi.has('pesca'))suoni.add('pesca');
  if(!suoni.size&&azione?.tipo==='passa')suoni.add('clic');
  const ordine=['vittoria','sconfitta','turno','conquista','attacco','bersaglio','barriera','danno','artefatto','carta','fase','risorsa','selezione','pesca','clic'];
  return ordine.filter(n=>suoni.has(n)).slice(0,3);
}
