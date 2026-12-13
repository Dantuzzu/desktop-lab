export function creaBot(carte,{giocatoreDiTurno,mosseLegali,statistiche,parola}) {

  const valoreUnita = (s,u) => {
    const stat=statistiche(s,u);
    return stat.forza+Math.max(0,stat.salute)*0.45+(u.pronto?0.6:0);
  };
  // Campo dello scontro in corso o di quello in arrivo (spostamento in cima alla catena).
  const campoConteso=s=>s.campoScontro??(s.catena.at(-1)?.fai==='scontro'?s.catena.at(-1).pos:null);
  function bersaglio(s,a,p) {
    const {job}=s.scelta;
    const e=job.a.azioni[0];
    if(job.a.bersaglio.tipo==='GIOCATORE') {
      const offensivo=['DISTRUGGI_UNITA','INFLIGGI_DANNI'].includes(e.tipo);
      return a.bersaglio===(offensivo?1-p:p)?8:0;
    }
    // Scarta prima le carte meno costose da perdere e quelle che guadagnano dall'essere scartate.
    // Se il danno dipende dal costo della carta scartata, conviene una carta costosa.
    if(job.a.bersaglio.tipo==='CARTA_MANO'){
      const c=carte[s.giocatori[p].mano[Number(a.bersaglio.slice(1))]];
      const allo=c.effetti.some(x=>x.innesco==='ALLO_SCARTO')?8:0;
      const perDanni=carte[job.f.id]?.effetti.some(x=>x.azioni.some(y=>y.valoreDa==='COSTO_SCARTATA'));
      return 20+allo+(perDanni?c.costoEnergia*1.5:-c.costoEnergia-(c.forza??0)*0.5);
    }
    // Dagli scarti riprende la carta di valore più alto.
    if(job.a.bersaglio.tipo==='CARTA_SCARTI'){
      const c=carte[s.giocatori[p].scarti[Number(a.bersaglio.slice(1))]];
      return c.costoEnergia+(c.forza??0);
    }
    if(job.a.bersaglio.tipo==='BATTLEFIELD'){
      if(a.bersaglio===-1)return 0;
      const i=s.isole[a.bersaglio];
      const nemici=i.unita.filter(u=>u.p!==p).length;
      return i.punti*2+(i.controllo===null?5:i.controllo===p?-2:1)-nemici;
    }
    // Campo a scelta: conviene quello con più unità nemiche di valore e più colpi letali.
    if(job.a.bersaglio.unCampo){
      const campo=s.isole[Number(a.bersaglio.slice(1))];
      return campo.punti+campo.unita.filter(u=>u.p!==p).reduce((n,u)=>n+valoreUnita(s,u)+(statistiche(s,u).salute<=e.valore?10:0),0);
    }
    // Artefatto come bersaglio («g<n>»): conviene renderne temporaneo uno avversario.
    if(typeof a.bersaglio==='string'&&a.bersaglio.startsWith('g')){
      const mio=s.giocatori[p].artefatti.some(x=>x.uid===a.bersaglio);
      return mio?-20:4;
    }
    const i=s.isole.find(i=>i.unita.some(u=>u.uid===a.bersaglio));
    const u=(i?.unita??s.giocatori.flatMap(g=>g.base)).find(u=>u.uid===a.bersaglio);
    const salute=statistiche(s,u).salute;
    // Duello: conviene se l'unità scelta prima uccide il bersaglio senza morire a sua volta.
    if(e.tipo==='DUELLO'){
      const amica=[...s.giocatori.flatMap(g=>g.base),...s.isole.flatMap(i=>i.unita)].find(x=>x.uid===job.f.precedente);
      if(!amica)return 0;
      const a1=statistiche(s,amica), a2=statistiche(s,u);
      return (a1.forza>=a2.salute?10:0)-(a2.forza>=a1.salute?valoreUnita(s,amica):0)+valoreUnita(s,u)*0.5;
    }
    if(e.tipo==='RICHIAMO_INVECE_DELLA_MORTE')return (u.p===p?0:-20)+valoreUnita(s,u)+(i&&s.isole.indexOf(i)===campoConteso(s)?6:0);
    if(e.tipo==='CURA')return Math.min(u.danni,e.valore)*4+(i?2:0);
    // Distruzione obbligata di una propria unità («ogni giocatore»): si sacrifica quella di minor valore.
    if(e.tipo==='DISTRUGGI_UNITA'&&job.a.bersaglio.tipo==='UNITA_ALLEATA')return -valoreUnita(s,u);
    // Ritiro alla base: salva le proprie unità del campo conteso.
    // Ritiro alla base: salva le proprie unità del campo conteso solo se lo scontro è perso.
    if(e.tipo==='SPOSTA_UNITA'&&e.isola===-1&&u.p===p){
      if(!i||s.isole.indexOf(i)!==campoConteso(s))return -1;
      const mie=i.unita.filter(x=>x.p===p), loro=i.unita.filter(x=>x.p!==p);
      const persa=mie.reduce((n,x)=>n+statistiche(s,x).salute,0)<=loro.reduce((n,x)=>n+statistiche(s,x).forza,0)+(s.catena.at(-1)?.fai==='scontro'&&s.catena.at(-1).p!==p?5:0);
      return persa?5+valoreUnita(s,u):-1;
    }
    if(e.tipo==='SPOSTA_UNITA'){
      const dest=s.isole[e.isola??(s.isole.indexOf(i)+1)%s.isole.length];
      const lascia=i?.controllo===p?4:0;
      return dest?(dest.controllo===null?5:0)+dest.punti-lascia:
        (u.p===p?u.danni:valoreUnita(s,u))-lascia;
    }
    const danni=e.valoreDa==='COSTO_SCARTATA'?(job.f.scartata!==undefined?carte[job.f.scartata].costoEnergia:0):e.valore;
    const ostile=['TEMPORANEO','INFLIGGI_DANNI','DISTRUGGI_UNITA','ESILIA_UNITA','RIMBALZA_IN_MANO','INDEBOLISCI_STATISTICHE','ESAURISCI_CARTA'].includes(e.tipo);
    const letale=['INFLIGGI_DANNI','INDEBOLISCI_STATISTICHE'].includes(e.tipo)&&
      (e.tipo!=='INFLIGGI_DANNI'||!u.barriera)&&salute<=danni-(e.tipo==='INFLIGGI_DANNI'?parola(s,u,'DEVIAZIONE'):0);
    const favorevole=['RIPRISTINA_CARTA','POTENZIA_STATISTICHE','CURA'].includes(e.tipo);
    return (ostile&&u.p===p?-20:0)+(favorevole&&u.p!==p?-20:0)+(letale?10:0)+valoreUnita(s,u)+(i?i.punti*2:0);
  }
  // Variazione di punteggio per il costo aggiuntivo scelto: conviene pagarlo con unità o carte di poco valore.
  function costoAggiuntivo(s,a,p) {
    const k=carte[a.id].costoAggiuntivo;
    if(!k||a.costo===undefined)return 0;
    if(k.tipo==='SCARTA_CARTE'){
      const c=carte[s.giocatori[p].mano[Number(a.costo.slice(1))]];
      return (k.riduzione??0)*1.5-2-c.costoEnergia*0.5-(c.forza??0)*0.3;
    }
    const u=[...s.giocatori.flatMap(g=>g.base),...s.isole.flatMap(i=>i.unita)].find(u=>u.uid===a.costo);
    if(k.tipo==='DISTRUGGI_UNITA')return -4-valoreUnita(s,u)*1.2;
    // Esaurire costa poco fuori dal proprio turno o se l'unità non può più attaccare.
    const utile=s.attivo===p&&['ripristino','canalizzazione','principale','combattimento'].includes(s.fase);
    return 3-(utile?valoreUnita(s,u)*0.5:0.2);
  }
  function valuta(s,a,p) {
    const n=valutaBase(s,a,p);
    // Accelera conviene nel proprio turno, prima del combattimento: l'unità può spostarsi subito.
    const accelera=a.accelera?(s.attivo===p&&s.fase==='principale'?1.5:-2):0;
    return a.tipo==='gioca'?n+costoAggiuntivo(s,a,p)+accelera+campoLibero(s,a,p):n;
  }
  // Campo libero: conquista subito i punti del campo, salvo che le unità nemiche nelle basi possano batterla al turno dopo.
  function campoLibero(s,a,p) {
    if(a.pos===undefined)return 0;
    const c=carte[a.id], nemici=s.giocatori[1-p].base.reduce((n,u)=>n+statistiche(s,u).forza,0);
    return 2+s.isole[a.pos].punti*3-(nemici>=c.salute?4:0);
  }
  // Giocata dalla zona coperta (costo 0): i bersagli sono solo sul campo dov'era nascosta.
  // Il bot non legge le carte nascoste dell'avversario.
  function giocataCoperta(s,a,p) {
    const c=carte[a.id], e=c.effetti[0]?.azioni[0], i=s.isole[a.nascosta];
    const loro=i.unita.filter(u=>u.p!==p), conteso=campoConteso(s)===a.nascosta;
    const mioTurno=s.attivo===p&&s.fase==='principale'&&s.priorita===null;
    if(e?.tipo==='DISTRUGGI_UNITA'||e?.tipo==='INFLIGGI_DANNI')return loro.length?10+Math.max(...loro.map(u=>valoreUnita(s,u))):-1;
    if(e?.tipo==='SPOSTA_UNITA')return conteso&&loro.length?9:-1;
    if(e?.tipo==='CREA_PEDINA')return conteso||mioTurno?8:-1;
    if(e?.tipo==='PESCA_CARTE')return s.attivo!==p||s.giocatori[p].mano.length<=1?6:-1;
    return conteso?5:-1;
  }
  function valutaBase(s,a,p) {
    // Visione: ricicla la prima carta se non sarebbe giocabile a breve, altrimenti la tiene.
    if(s.scelta?.job.a.azioni[0].tipo==='VISIONE'&&(a.tipo==='conferma'||a.tipo==='rinuncia')){
      const c=carte[s.giocatori[p].mazzo[0]];
      const lenta=c.tipo==='Battlefield'||c.costoEnergia>s.giocatori[p].canalizzate.length+1;
      return (a.tipo==='conferma')===lenta?1:0;
    }
    if(a.tipo==='scegli'){
      if(s.scelta.selezionati?.includes(a.bersaglio))return -Infinity;
      return bersaglio(s,a,p);
    }
    if(a.tipo==='attiva'){
      const e=carte[a.id].effetti[a.indice];
      if(e.esaurisciFonte&&e.azioni.every(x=>['PESCA_CARTE','GUADAGNA_ENERGIA','GUADAGNA_POTERE','GUADAGNA_PUNTI'].includes(x.tipo)))return 4;
      // Nella propria fase principale: pedine sempre; indebolire solo se un'unità nemica su un campo ha forza oltre 1.
      const mioTurno=s.attivo===p&&s.fase==='principale'&&s.priorita===null;
      if(e.azioni.some(x=>x.tipo==='CREA_PEDINA'))return mioTurno?5:-1;
      if(e.azioni.some(x=>x.tipo==='INDEBOLISCI_STATISTICHE'))
        return mioTurno&&s.isole.some(i=>i.unita.some(u=>u.p!==p&&statistiche(s,u).forza>1))?3:-1;
      // Potenziarsi riciclando dagli scarti: al massimo 2 volte per turno, solo con un attacco in preparazione
      // (unità pronta e unità nemiche sui campi). Ricicla la carta di minor valore.
      if(e.costo?.riciclaScarti&&e.azioni.every(x=>x.tipo==='POTENZIA_STATISTICHE')){
        const u=[...s.giocatori[p].base,...s.isole.flatMap(i=>i.unita)].find(x=>x.uid===a.uid);
        const riciclata=carte[s.giocatori[p].scarti[Number(a.ricicla.slice(1))]];
        const attacco=mioTurno&&u?.pronto&&s.isole.some(i=>i.unita.some(x=>x.p!==p));
        return attacco&&(u.attivazioni??0)<2?3-riciclata.costoEnergia*0.1-(riciclata.effetti.some(x=>x.innesco==='ALLO_SCARTO')?1:0):-1;
      }
      return -1;
    }
    // Nascondere: solo carte che ora non conviene giocare dalla mano; meglio sui campi di valore ben presidiati.
    if(a.tipo==='nascondi'){
      if(mosseLegali(s).some(x=>x.tipo==='gioca'&&x.indice===a.indice&&valutaBase(s,x,p)>=5))return -1;
      const i=s.isole[a.pos];
      return 3+i.punti*0.5+i.unita.filter(u=>u.p===p).length*0.3;
    }
    if(a.tipo==='gioca'&&a.nascosta!==undefined)return giocataCoperta(s,a,p);
    if(a.tipo==='gioca'){
      const c=carte[a.id],e=c.effetti[0]?.azioni[0];
      const mie=[...s.giocatori[p].base,...s.isole.flatMap(i=>i.unita.filter(u=>u.p===p))];
      const nemiche=s.isole.flatMap(i=>i.unita.filter(u=>u.p!==p));
      if(c.tipo==='Spell'){
        if(e.tipo==='CURA')return mie.some(u=>u.danni>=2)?5:-1;
        // Ogni giocatore distrugge una propria unità: conviene se si perde meno dell'avversario.
        if(c.effetti[0].ogniGiocatore){
          const tutte=q=>[...s.giocatori[q].base,...s.isole.flatMap(i=>i.unita.filter(u=>u.p===q))].map(u=>valoreUnita(s,u));
          const loro=tutte(1-p), proprie=tutte(p);
          return loro.length?2+Math.min(...loro)-(proprie.length?Math.min(...proprie):0):-1;
        }
        if(e.tipo==='TEMPORANEO')return nemiche.length||s.giocatori[1-p].artefatti.length?6:-1;
        if(e.tipo==='ESAURISCI_CARTA')return nemiche.some(u=>u.pronto)&&s.attivo!==p?3:-1;
        // Ritiro alla base: solo se nel campo conteso le proprie unità rischiano di perdere lo scontro.
        if(e.tipo==='SPOSTA_UNITA'&&e.isola===-1){
          const campo=campoConteso(s);
          if(campo===null)return -1;
          const qui=s.isole[campo].unita, mie=qui.filter(u=>u.p===p), loro=qui.filter(u=>u.p!==p);
          const forzaLoro=loro.reduce((n,u)=>n+statistiche(s,u).forza,0)+(s.catena.at(-1)?.fai==='scontro'&&s.catena.at(-1).p!==p?5:0);
          return mie.length&&mie.reduce((n,u)=>n+statistiche(s,u).salute,0)<=forzaLoro?9:-1;
        }
        if(e.tipo==='SPOSTA_UNITA')return s.isole.some(i=>i.controllo===null)?7:-1;
        if(e.tipo==='ENTRANO_PRONTE')return s.giocatori[p].mano.some(id=>['Unit','Champion'].includes(carte[id].tipo))?6:1;
        if(e.tipo==='CREA_PEDINA')return s.isole.some(i=>i.controllo===null)?13:3;
        // Il richiamo serve quando una propria unità è in uno scontro; il duello quando c'è un'unità nemica da sfidare.
        if(e.tipo==='RICHIAMO_INVECE_DELLA_MORTE'){
          const campo=campoConteso(s), voce=s.catena.at(-1);
          return campo!==null&&(s.isole[campo].unita.some(u=>u.p===p)||voce?.p===p)?8:-1;
        }
        if(c.effetti.some(x=>x.azioni.some(y=>y.tipo==='DUELLO')))return nemiche.length&&mie.length?8:-1;
        if(e.tipo==='POTENZIA_STATISTICHE')return s.priorita!==null&&mie.length?7:2;
        if(e.tipo==='RIMBALZA_IN_MANO')return nemiche.length?12:-3;
        if(e.tipo==='RECUPERA_IN_MANO')return 6;
        // Scartare per un effetto: serve almeno un'altra carta in mano.
        if(e.tipo==='SCARTA_CARTE')return s.giocatori[p].mano.length>1&&nemiche.length?8:-1;
        // Senza unità nemiche un incantesimo ostile colpirebbe solo le proprie.
        if(['DISTRUGGI_UNITA','INFLIGGI_DANNI'].includes(e.tipo)&&!nemiche.length)return -1;
        return nemiche.length?9+c.costoEnergia:1;
      }
      if(c.tipo==='Gear')return mie.length>=2?8:3;
      return 7+c.forza+c.salute*0.4+(c.paroleChiave.some(k=>k.tipo==='RAPIDO')?2:0);
    }
    if(a.tipo==='salpa'){
      const origine=s.isole.find(i=>i.unita.some(u=>u.uid===a.uid));
      const u=(origine?.unita??s.giocatori[p].base).find(u=>u.uid===a.uid);
      const i=s.isole[a.pos];
      const mie=i.unita.filter(u=>u.p===p);
      const altre=i.unita.filter(u=>u.p!==p);
      const forza=statistiche(s,u).forza+mie.reduce((n,x)=>n+statistiche(s,x).forza,0);
      const difesa=altre.reduce((n,x)=>n+valoreUnita(s,x),0);
      const perdita=origine?.controllo===p&&origine.unita.length===1?6:0;
      if(i.controllo===p)return -2;
      if(!altre.length)return 8+i.punti*3-perdita;
      return 2+i.punti*2+forza-difesa-perdita;
    }
    return 0;
  }
  function azioneBot(s) {
    const p=giocatoreDiTurno(s);
    let migliore,punteggio=-Infinity;
    for(const a of mosseLegali(s)){
      const n=valuta(s,a,p);
      if(n>punteggio){migliore=a;punteggio=n;}
    }
    return migliore;
  }
  return azioneBot;
}
