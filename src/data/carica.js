import { domini, parole, nomiParole, inneschiItaliani, validaMazzo } from '../cards.js';
import { controllaCarta } from './importa.js';

const oggetto=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const idValido=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(v);
const codice=v=>typeof v==='string'?v.trim().toUpperCase().replace(/[\s-]+/g,'_'):v;
const traduciDominio=v=>typeof v==='string'?domini.find(d=>d.toLowerCase()===v.trim().toLowerCase())??v:v;
const tipi=new Map(['Legend','Champion','Unit','Spell','Gear','Rune','Battlefield'].map(t=>[t.toLowerCase(),t]));
const lista=(v,nome)=>{
  if(!Array.isArray(v))throw new Error(nome+' deve essere una lista.');
  return v;
};

function azione(a) {
  if(!oggetto(a))throw new Error('Azione non strutturata.');
  return {...a,tipo:codice(a.tipo??a.type),valore:a.valore??a.value,dominio:traduciDominio(a.dominio??a.domain),
    temporaneo:a.temporaneo??a.temporary,carta:a.carta??a.card,minimo:a.minimo??a.minimum,
    soloIncantesimi:a.soloIncantesimi??a.spellsOnly,qui:a.qui??a.here,fineScontro:a.fineScontro??a.thisCombat,
    pronta:a.pronta??a.ready,temporanea:a.temporanea??a.temporaryToken,alControllore:a.alControllore??a.targetController};
}
function effetto(e) {
  if(!oggetto(e))throw new Error('Ogni effetto richiede innesco, bersaglio e azioni.');
  const t=e.bersaglio??e.target??'NESSUNO';
  const b=typeof t==='string'?{tipo:t}:t;
  if(!oggetto(b))throw new Error('Bersaglio illeggibile.');
  return {innesco:codice(e.innesco??e.trigger),bersaglio:{
    tipo:codice(b.tipo??b.type),costoMax:b.costoMax??b.maxCost,forzaMax:b.forzaMax??b.maxMight,dominio:traduciDominio(b.dominio??b.domain),pronto:b.pronto??b.ready,
    controlloCampo:codice(b.controlloCampo??b.battlefieldControl),tutti:b.tutti??b.all,
    finoA:b.finoA??b.upTo,inScontro:b.inScontro??b.inClash,inCampo:b.inCampo??b.atBattlefield,base:b.base,
    tipoCarta:codice(b.tipoCarta??b.cardType),unCampo:b.unCampo??b.oneBattlefield,oArtefatto:b.oArtefatto??b.orGear,altra:b.altra??b.another,qui:b.qui??b.here,ruolo:codice(b.ruolo??b.combatRole),sola:b.sola??b.alone
  },condizione:e.condizione,facoltativo:e.facoltativo??e.optional,costoMinIncantesimo:e.costoMinIncantesimo??e.minimumSpellEnergy,
  soloInScontro:e.soloInScontro??e.aloneInClash,soloInCampo:e.soloInCampo??e.atBattlefield,
  costo:e.costo??e.cost,seCostoPagato:e.seCostoPagato??e.ifAdditionalCostPaid,seUcciso:e.seUcciso??e.ifKilled,ogniGiocatore:e.ogniGiocatore??e.eachPlayer,aFineTurno:e.aFineTurno??e.atEndOfTurn,esaurisciFonte:e.esaurisciFonte??e.exhaustSource,
  finestra:codice(e.finestra??e.window),azioni:lista(e.azioni??e.actions,'Azioni').map(azione)};
}
function costoAggiuntivo(v) {
  if(v===undefined)return undefined;
  if(!oggetto(v))throw new Error('Costo aggiuntivo illeggibile.');
  const riduzione=v.riduzione??v.reduction;
  return {tipo:codice(v.tipo??v.type),facoltativo:v.facoltativo??v.optional??false,...(riduzione!==undefined?{riduzione}:{})};
}
function keyword(v) {
  if(typeof v==='string')return {tipo:codice(v)};
  if(!oggetto(v))throw new Error('Parola chiave illeggibile.');
  return {tipo:codice(v.tipo??v.type??v.id),valore:v.valore??v.value};
}
function potere(p,identita,dominioEsplicito) {
  if(p===0)return {};
  if(typeof p==='number'){
    const dominio=traduciDominio(dominioEsplicito??(identita.length===1?identita[0]:undefined));
    if(!domini.includes(dominio))throw new Error('Il potere numerico richiede un dominio univoco.');
    return {[dominio]:p};
  }
  if(!oggetto(p))throw new Error('Costo in potere illeggibile.');
  const mappa=Object.create(null);
  for(const [d,n] of Object.entries(p)){
    const canonico=traduciDominio(d);
    if(!domini.includes(canonico)||Object.hasOwn(mappa,canonico))throw new Error('Dominio di potere sconosciuto o duplicato.');
    mappa[canonico]=n;
  }
  return mappa;
}
function costo(c,identita) {
  if(!oggetto(c))throw new Error('Costo illeggibile.');
  const ricicla=c.riciclaScarti??c.recycleFromTrash;
  return {costoEnergia:c.costoEnergia??c.energy??0,
    costoPotere:potere(c.costoPotere??c.power??{},identita,c.dominioPotere??c.power_domain),
    ...(ricicla!==undefined?{riciclaScarti:ricicla}:{})};
}
function normalizza(c,dizionario) {
  if(!oggetto(c)||!idValido(c.id))throw new Error('ID di carta assente o non valido.');
  const tipoOriginale=c.tipo??c.type;
  const tipo=typeof tipoOriginale==='string'?tipi.get(tipoOriginale.toLowerCase()):undefined;
  const identita=lista(c.domini??c.domains,'Domini').map(traduciDominio);
  const paroleChiave=[], etichetteKeyword=[], noteKeyword=[];
  const effetti=lista(c.effetti??c.effects??[],'Effetti').map(effetto);
  for(const k of lista(c.paroleChiave??c.keywords??[],'Parole chiave').map(keyword)){
    if(Object.hasOwn(parole,k.tipo)){paroleChiave.push(k);continue;}
    const voce=dizionario[k.tipo];
    if(!voce)throw new Error('Parola chiave sconosciuta: '+k.tipo+'.');
    if(voce.mappa)paroleChiave.push({tipo:voce.mappa,valore:k.valore??voce.valore});
    else if(k.valore!==undefined&&!voce.parametrico)
      throw new Error('La parola chiave '+k.tipo+(voce.descrittivo||voce.innesco?' è descrittiva e non accetta valori.':' definisce azioni a valore fisso.'));
    const valore=k.valore??voce.valore;
    const etichetta=voce.nome+(voce.parametrico&&k.valore!==undefined?' '+k.valore:'');
    // daParola: effetto derivato da una parola chiave, descritto accanto alla sua etichetta.
    effetti.push(...(voce.parametrico&&valore!==undefined?voce.effetti.map(e=>({...e,azioni:e.azioni.map(a=>({...a,valore}))})):voce.effetti)
      .map(e=>({...e,daParola:etichetta})));
    etichetteKeyword.push(etichetta);
    noteKeyword.push({nome:etichetta,...(voce.descrizione?{descrizione:voce.descrizione}:{}),...(voce.mappa?{comportamento:voce.mappa}:{})});
  }
  // Parole chiave condizionate: le integrate (o mappate) diventano dinamiche, quelle con effetti
  // aggiungono gli stessi effetti con la condizione del blocco.
  const paroleDinamiche=[], paroleCondizionate=[];
  for(const blocco of lista(c.paroleCondizionali??c.conditionalKeywords??[],'Parole chiave condizionate')){
    if(!oggetto(blocco)||!oggetto(blocco.condizione??blocco.condition))throw new Error('Parola chiave condizionata senza condizione.');
    const condizione=blocco.condizione??blocco.condition, nomiBlocco=[];
    paroleCondizionate.push({condizione,nomi:nomiBlocco});
    for(const k of lista(blocco.parole??blocco.keywords,'Parole chiave condizionate').map(keyword)){
      if(Object.hasOwn(parole,k.tipo)){paroleDinamiche.push({...k,condizione});nomiBlocco.push(nomiParole[k.tipo]+(k.valore!==undefined?' '+k.valore:''));continue;}
      const voce=dizionario[k.tipo];
      if(!voce)throw new Error('Parola chiave sconosciuta: '+k.tipo+'.');
      const valore=k.valore??voce.valore;
      const etichetta=voce.nome+(voce.parametrico&&k.valore!==undefined?' '+k.valore:'');
      nomiBlocco.push(etichetta);
      if(voce.mappa)paroleDinamiche.push({tipo:voce.mappa,valore,condizione,etichetta});
      if(voce.effetti.some(e=>e.condizione))throw new Error('La parola chiave '+k.tipo+' ha già una condizione propria.');
      effetti.push(...(voce.parametrico&&valore!==undefined?voce.effetti.map(e=>({...e,azioni:e.azioni.map(a=>({...a,valore}))})):voce.effetti)
        .map(e=>({...e,condizione,daParola:etichetta+' (condizionata)'})));
      const descrizione=voce.descrizione??(voce.mappa?'Ha '+nomiParole[voce.mappa]+' solo mentre la condizione è soddisfatta.':undefined);
      noteKeyword.push({nome:etichetta+' (condizionata)',...(descrizione?{descrizione}:{}),...(voce.mappa?{comportamento:voce.mappa}:{})});
    }
  }
  const effettiConCosti=effetti.map(e=>e.costo===undefined?e:{...e,costo:costo(e.costo,identita)});
  return {id:c.id,set:c.set,nome:c.nome??c.name,titolo:c.titolo??c.title,tipo,domini:identita,...costo(c,identita),
    sottotipi:lista(c.sottotipi??c.subtypes??[], 'Sottotipi'),
    artworkUrl:c.artworkUrl??c.image_url??c.media?.image_url,
    orientamento:c.orientamento??c.orientation,rarita:c.rarita??c.rarity??c.classification?.rarity,
    puntiCampo:c.puntiCampo??c.battlefield_points,costoAggiuntivo:costoAggiuntivo(c.costoAggiuntivo??c.additionalCost),
    riduzionePerScarti:c.riduzionePerScarti??c.reductionPerTrashCard,campoLibero:c.campoLibero??c.openBattlefield,copiaAbilitaEsaurimento:c.copiaAbilitaEsaurimento??c.copyExhaustAbilities,paroleDinamiche,paroleCondizionate,
    forza:c.forza??c.might,salute:c.salute??c.health??c.might,
    paroleChiave,effetti:effettiConCosti,etichetteKeyword,noteKeyword,testo:c.testo??c.rules_text??'',reazione:c.reazione===true||c.reaction===true,
    pedina:c.pedina===true||c.token===true,daCompletare:c.daCompletare,nonAncoraImplementata:c.nonAncoraImplementata};
}
function dizionarioParole(voci) {
  const dizionario=Object.create(null);
  for(const voce of lista(voci,'Dizionario delle parole chiave')){
    const id=codice(voce?.id), nome=voce?.nome??voce?.name;
    if(!idValido(id)||Object.hasOwn(dizionario,id)||Object.hasOwn(parole,id)||typeof nome!=='string'||!nome.trim())
      throw new Error('Definizione di parola chiave invalida o duplicata.');
    const mappa=codice(voce.mappa??voce.maps_to);
    if(mappa!==undefined&&!Object.hasOwn(parole,mappa))throw new Error('Comportamento sconosciuto: '+mappa+'.');
    const effetti=lista(voce.effetti??voce.effects??[],'Effetti della parola chiave').map(effetto);
    // Un marcatore descrittivo è riconosciuto ma non ha effetti nel simulatore: va dichiarato in modo esplicito.
    const descrittivo=voce.descrittivo===true||voce.descriptive===true;
    if(descrittivo&&(mappa||effetti.length))throw new Error('La parola chiave descrittiva '+id+' non può avere un comportamento.');
    // Un marcatore di innesco introduce la frase che lo segue; il parser lo trasforma nell'innesco dell'effetto.
    const innesco=codice(voce.innesco??voce.trigger);
    if(innesco!==undefined&&(!Object.hasOwn(inneschiItaliani,innesco)||innesco==='ATTIVAZIONE'||mappa||effetti.length||descrittivo))
      throw new Error('Innesco del marcatore '+id+' non valido o combinato con un comportamento.');
    // Un marcatore parametrico applica alle proprie azioni il valore scritto sulla carta, per esempio [Nome 2].
    const parametrico=voce.parametrico===true||voce.parametric===true;
    if(parametrico&&(mappa||!effetti.length))throw new Error('La parola chiave parametrica '+id+' richiede effetti propri.');
    if(!descrittivo&&!innesco&&!mappa&&!effetti.length)throw new Error('La parola chiave '+id+' non ha un comportamento.');
    // Spiegazione facoltativa mostrata nell'interfaccia accanto all'etichetta.
    const descrizione=voce.descrizione??voce.description;
    if(descrizione!==undefined&&(typeof descrizione!=='string'||!descrizione.trim()||descrizione.length>300))
      throw new Error('Descrizione della parola chiave '+id+' non valida.');
    dizionario[id]={nome,mappa,valore:voce.valore??voce.value,effetti,descrittivo,innesco,parametrico,descrizione};
  }
  return dizionario;
}
const mazzo=(m,i)=>({
  nome:typeof (m?.nome??m?.name)==='string'?(m.nome??m.name).slice(0,100):'Mazzo '+(i+1),
  legend:m?.legend,champion:m?.champion??m?.chosen_champion,main:m?.main??m?.main_deck,rune:m?.rune??m?.rune_deck,
  ...((m?.campi??m?.battlefields)!==undefined?{campi:m.campi??m.battlefields}:{})
});
export function preparaDati(fonte,{controllaRiferimenti=true}={}) {
  if(!oggetto(fonte))throw new Error('Il file deve contenere un oggetto JSON.');
  const carte=Object.create(null), set=Object.create(null);
  const dizionario=dizionarioParole(fonte.paroleChiave??fonte.keywords??[]);
  const copieMassime=fonte.formato?.copieMassime??4;
  if(!Number.isInteger(copieMassime)||copieMassime<1||copieMassime>60)throw new Error('copieMassime deve essere tra 1 e 60.');
  const campi=fonte.formato?.campi;
  if(campi!==undefined&&(!Array.isArray(campi)||campi.length!==3||new Set(campi).size!==3||!campi.every(idValido)))
    throw new Error('formato.campi richiede tre ID di campo distinti.');
  const formato={copieMassime,...(campi?{campi:campi.slice()}:{})};
  const elenco=lista(fonte.carte??fonte.cards??[],'Carte');
  if(!elenco.length)throw new Error('Il file non contiene carte.');
  for(const originale of elenco) {
    try {
      const c=normalizza(originale,dizionario);
      if(Object.hasOwn(carte,c.id))throw new Error('ID duplicato.');
      const esito=controllaCarta(c);
      const errori=[...esito.campi,...esito.regole];
      if(c.tipo==='Spell'&&!c.effetti.some(e=>e.innesco==='ALLA_GIOCATA'))errori.push('Incantesimo senza effetto alla giocata');
      if(!idValido(c.set))errori.push('ID di espansione non valido');
      if(c.pedina&&c.tipo!=='Unit')errori.push('Solo un’unità può essere una pedina');
      if(errori.length)throw new Error(errori.join(', ')+'.');
      carte[c.id]=c;
      const etichetta=Object.hasOwn(fonte.set??{},c.set)?fonte.set[c.set]:c.set;
      set[c.set]=typeof etichetta==='string'?etichetta:c.set;
    } catch (e) {throw new Error((originale?.id??'Carta senza ID')+' · '+e.message);}
  }
  if(controllaRiferimenti)for(const c of Object.values(carte))for(const e of c.effetti)for(const a of e.azioni){
    if(a.tipo==='CREA_PEDINA'&&!carte[a.carta]?.pedina)throw new Error(c.id+' · CREA_PEDINA richiede l’ID di una pedina presente nel catalogo.');
    if(a.tipo==='EVOCA_UNITA'&&(carte[a.carta]?.tipo!=='Unit'||carte[a.carta].pedina))
      throw new Error(c.id+' · EVOCA_UNITA richiede l’ID di un’unità del catalogo.');
  }
  if(controllaRiferimenti&&campi?.some(id=>carte[id]?.tipo!=='Battlefield'))
    throw new Error('formato.campi contiene un ID assente o di tipo diverso da Battlefield.');
  return {carte,set,formato,mazzi:preparaMazzi(fonte,carte,formato)};
}
export function preparaMazzi(fonte,carte,formato) {
  const input=Array.isArray(fonte)?fonte:fonte?.mazzi??fonte?.decks??(fonte?.legend?[fonte]:[]);
  return lista(input,'Mazzi').map((v,i)=>{
    const m=mazzo(v,i), errori=validaMazzo(m,carte,formato);
    if(errori.length)throw new Error(m.nome+' · '+errori.join(' '));
    return m;
  });
}
