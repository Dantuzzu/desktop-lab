import { createHash } from 'node:crypto';
import { nomiDomini } from '../src/cards.js';
import { preparaDati, preparaMazzi } from '../src/data/carica.js';
import { chiavePedina, compilaSinonimi, interpreta, nomePedina } from './parser.mjs';

const oggetto=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const canonico=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase():v;
const domini=new Map(Object.entries(nomiDomini).flatMap(([id,nome])=>[[canonico(id),id],[canonico(nome),id]]));
const tipi=new Map([
  ['legend','Legend'],['leggenda','Legend'],['champion','Champion'],['campione','Champion'],
  ['champion unit','Champion'],['unit','Unit'],['unità','Unit'],['unita','Unit'],['creature','Unit'],
  ['spell','Spell'],['incantesimo','Spell'],['gear','Gear'],['equipment','Gear'],['artefatto','Gear'],
  ['rune','Rune'],['runa','Rune'],['battlefield','Battlefield'],['campo','Battlefield']
]);
const liste=v=>Array.isArray(v)?v:typeof v==='string'?v.split(/\s*[,|/]\s*/):v;
const dominio=v=>{
  const id=typeof v==='object'&&v!==null?v.id??v.code??v.name:v;
  return domini.get(canonico(id))??id;
};
function dominiCarta(lista){
  if(!Array.isArray(lista))return lista;
  const normalizzati=lista.map(dominio);
  return normalizzati.length===1&&['colorless','colourless','incolore','neutral','neutro'].includes(canonico(normalizzati[0]))?[]:normalizzati;
}
const campoId=v=>{
  const id=oggetto(v)?v.id??v.code??v.name:v;
  return typeof id==='number'&&Number.isSafeInteger(id)?String(id):id;
};
const titoloSet=v=>oggetto(v)?v.label??v.name??v.nome:undefined;
const codiceSet=v=>{
  const id=campoId(oggetto(v)?v.set_id??v.expansion_id??v:v);
  if(typeof id!=='string'||/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(id))return id;
  return 'set-'+createHash('sha256').update(id).digest('hex').slice(0,16);
};
const tipiInput=v=>tipi.get(canonico(oggetto(v)?v.name??v.id:v))??v;
const immagine=v=>oggetto(v)?v.url??v.full??v.image_url:v;
function remappaPotere(p){
  if(!oggetto(p))return p;
  const mappa=Object.create(null);
  for(const [d,n] of Object.entries(p)){
    const canon=dominio(d);
    if(Object.hasOwn(mappa,canon))throw Error('Lo stesso dominio compare due volte nel costo in potere.');
    mappa[canon]=n;
  }
  return mappa;
}

export function estraiCarte(documento) {
  if(Array.isArray(documento))return {carte:documento};
  if(!oggetto(documento))throw Error('Il catalogo deve essere una lista o un oggetto JSON.');
  const carte=documento.cards??documento.carte??documento.items??documento.results??
    (Array.isArray(documento.data)?documento.data:documento.data?.cards)??((documento.id??documento.code)!==undefined?[documento]:undefined);
  if(!Array.isArray(carte))throw Error('Lista carte assente. Usa cards, carte, items, results o data.');
  return {carte,set:documento.set,formato:documento.formato,
    definizioni:carte[0]===documento?undefined:documento.keywords??documento.paroleChiave};
}
function cartaBase(c){
  if(!oggetto(c))throw Error('La scheda deve essere un oggetto.');
  const classificazione=c.classification??c.classificazione;
  const attributi=c.attributes??c.stats??c.statistiche;
  const costo=c.cost??attributi?.cost;
  // Il sottotipo distingue un campione o una pedina da un'unità ordinaria; per le altre schede resta descrittivo.
  const sottotipo=canonico(campoId(c.supertype??c.sottotipo??classificazione?.supertype??classificazione?.sottotipo));
  const tipoBase=tipiInput(c.type??c.card_type??c.tipo??classificazione?.type??classificazione?.tipo);
  const tipo=tipoBase==='Unit'&&['champion','campione'].includes(sottotipo)?'Champion':tipoBase;
  const pedina=tipoBase==='Unit'&&['token','pedina'].includes(sottotipo);
  const listaDomini=liste(c.domains??c.colors??c.factions??c.domini??classificazione?.domains??classificazione?.domain??
    classificazione?.colors??classificazione?.factions??classificazione?.domini);
  const p=c.power??c.costoPotere??(oggetto(costo)?costo.power:undefined)??attributi?.power??attributi?.costoPotere;
  const sorgenteTesto=c.rules_text??c.testo??c.text;
  const testo=oggetto(sorgenteTesto)?sorgenteTesto.plain??sorgenteTesto:sorgenteTesto??'';
  return {
    // Le pedine mostrano il nome della faccia anteriore, senza numero di collezione.
    id:campoId(c.id??c.code),set:codiceSet(c.set??c.expansion),name:pedina&&typeof (c.name??c.nome)==='string'?nomePedina(c.name??c.nome):c.name??c.nome,title:c.title??c.subtitle??c.titolo,type:tipo,
    sottotipi:[...new Set([
      ...(['basic','signature'].includes(sottotipo)?[sottotipo]:[]),
      ...(liste(c.sottotipi??c.subtypes??c.tags??classificazione?.subtypes)??[])
    ])],
    domains:dominiCarta(listaDomini)??(tipo==='Battlefield'?[]:undefined),
    energy:c.energy??c.costoEnergia??(oggetto(costo)?costo.energy:costo)??attributi?.energy??attributi?.costoEnergia,
    power:remappaPotere(p),
    power_domain:dominio(c.power_domain??c.dominioPotere??(oggetto(costo)?costo.power_domain:undefined)??attributi?.power_domain),
    might:c.might??c.power_value??c.strength??c.forza??attributi?.might??attributi?.strength??attributi?.forza,
    health:c.health??c.salute??attributi?.health??attributi?.salute,
    battlefield_points:c.battlefield_points??c.puntiCampo??attributi?.battlefield_points,
    rules_text:testo,
    image_url:immagine(c.artworkUrl??c.image_url??c.image??c.media?.image_url),
    orientamento:c.orientamento??c.orientation,rarita:c.rarita??c.rarity??classificazione?.rarity,
    reaction:c.reaction===true||c.reazione===true,token:c.token===true||c.pedina===true||pedina,
    daCompletare:c.daCompletare,nonAncoraImplementata:c.nonAncoraImplementata
  };
}
const definizioneId=v=>String(v?.id??'').trim().toUpperCase().replace(/[\s-]+/g,'_');

function verificaDefinizione(d){
  const id=definizioneId(d), note=d?.promemoria??d?.reminders;
  if(!id)throw Error('Identificativo della parola chiave mancante.');
  if(note!==undefined&&(!Array.isArray(note)||note.some(t=>typeof t!=='string'||!t.trim())))
    throw Error('Promemoria attesi come lista di stringhe per '+id+'.');
  return id;
}
// Correzioni locali per singola scheda: completano dati che la fonte lascia ambigui, senza toccare il file sorgente.
const campiCorreggibili=new Set(['power_domain']);
export function leggiCorrezioni(lista=[]){
  if(!Array.isArray(lista))throw Error('Le correzioni devono essere una lista.');
  const mappa=new Map();
  for(const [i,v] of lista.entries()){
    const id=campoId(v?.id);
    if(!oggetto(v)||typeof id!=='string'||!id)throw Error('Correzione '+(i+1)+': identificativo mancante.');
    if(mappa.has(id))throw Error('Correzione duplicata per '+id+'.');
    const campi=Object.keys(v).filter(k=>!['id','nota','note'].includes(k));
    const ignoti=campi.filter(k=>!campiCorreggibili.has(k));
    if(ignoti.length||!campi.length)throw Error('Correzione '+id+': campi ammessi '+[...campiCorreggibili].join(', ')+'.');
    mappa.set(id,Object.fromEntries(campi.map(k=>[k,v[k]])));
  }
  return mappa;
}
export function convertiRecordCarte(file,{dizionario=[],sinonimi=[],correzioni=[]}={}) {
  const segnalazioni=[], candidati=[], set=Object.create(null), definizioni=new Map(), locali=new Map();
  const regoleSinonimi=compilaSinonimi(sinonimi), perScheda=leggiCorrezioni(correzioni);
  for(const d of dizionario){
    const id=verificaDefinizione(d);
    if(locali.has(id))throw Error('Definizione locale duplicata: '+id+'.');
    locali.set(id,d);
  }
  let formato;
  for(const {file:nome,dati,errore} of file){
    if(errore){segnalazioni.push({file:nome,motivo:errore});continue;}
    try {
      const sorgente=estraiCarte(dati);
      if(sorgente.formato){
        if(!oggetto(sorgente.formato))throw Error('Formato della partita non valido.');
        for(const [k,v] of Object.entries(sorgente.formato))if(formato&&Object.hasOwn(formato,k)&&JSON.stringify(formato[k])!==JSON.stringify(v))
          throw Error('Configurazione del formato in conflitto per '+k+'.');
        formato={...formato,...sorgente.formato};
      }
      if(sorgente.definizioni!==undefined&&!Array.isArray(sorgente.definizioni))throw Error('Dizionario delle parole chiave non valido.');
      const nuove=new Map();
      for(const d of sorgente.definizioni??[]){
        const id=verificaDefinizione(d);
        if(locali.has(id))continue;
        const prima=nuove.get(id)??definizioni.get(id);
        if(prima&&JSON.stringify(prima)!==JSON.stringify(d))throw Error('Definizioni in conflitto per '+id+'.');
        nuove.set(id,d);
      }
      for(const [id,d] of nuove)definizioni.set(id,d);
      if(oggetto(sorgente.set))Object.assign(set,sorgente.set);
      for(const [indice,record] of sorgente.carte.entries()){
        try {
          const base=cartaBase(record), origineSet=record.set??record.expansion;
          const correzione=perScheda.get(base.id);
          if(correzione?.power_domain!==undefined){
            base.power_domain=dominio(correzione.power_domain);
            if(!Array.isArray(base.domains)||!base.domains.includes(base.power_domain))
              throw Error('Correzione di '+base.id+': il dominio del Potere non è tra quelli della scheda.');
          }
          const nomeSet=titoloSet(origineSet)??(typeof origineSet==='string'&&origineSet!==base.set?origineSet:undefined);
          if(typeof base.set==='string'&&typeof nomeSet==='string'&&!Object.hasOwn(set,base.set))set[base.set]=nomeSet;
          candidati.push({file:nome,riga:indice+1,record,base});
        } catch(e) {segnalazioni.push({file:nome,riga:indice+1,motivo:e.message});}
      }
    } catch(e) {segnalazioni.push({file:nome,motivo:e.message});}
  }
  for(const [id,d] of locali)definizioni.set(id,d);
  const intestazione={set,formato,keywords:[...definizioni.values()]};
  const promemoria=new Map([...definizioni].map(([id,d])=>[id,d.promemoria??d.reminders??[]]));
  const inneschiMarcatori=new Map([...definizioni].flatMap(([id,d])=>{
    const innesco=d.innesco??d.trigger;
    return typeof innesco==='string'?[[id,innesco.trim().toUpperCase()]]:[];
  }));
  // Pedine unità indicizzate per nome e forza: il testo «play a 1 Might Recruit unit token» si risolve sulla prima scheda compatibile.
  const pedine=new Map();
  for(const {base} of candidati)if(base.type==='Unit'&&base.token&&typeof base.name==='string'){
    const chiave=chiavePedina(base.name,base.might);
    if(!pedine.has(chiave))pedine.set(chiave,base.id);
  }
  const conteggi=new Map();
  for(const {base} of candidati)conteggi.set(base.id,(conteggi.get(base.id)??0)+1);
  const esiti=candidati.map(({file,riga,base,record})=>{
    const errori=[];
    let mappata=base;
    try {
      if(conteggi.get(base.id)>1)errori.push({campo:'id',frase:base.id,motivo:'Identificativo duplicato'});
      const parole=liste(record.keywords??record.paroleChiave??[]);
      if(!Array.isArray(parole))throw Error('Parole chiave illeggibili.');
      if(typeof base.rules_text!=='string')throw Error('Il testo delle regole non è una stringa.');
      const r=interpreta({testo:base.rules_text,keywords:parole,effetti:record.effects??record.effetti,
        tipo:base.type,reazione:base.reaction},[...definizioni.keys()],promemoria,{sinonimi:regoleSinonimi,inneschiMarcatori,pedine});
      mappata={...base,keywords:r.paroleChiave,effects:r.effetti,reaction:r.reazione,...(r.costoAggiuntivo?{costoAggiuntivo:r.costoAggiuntivo}:{}),
        ...(r.riduzionePerScarti!==undefined?{riduzionePerScarti:r.riduzionePerScarti}:{}),...(r.campoLibero?{campoLibero:true}:{}),...(r.copiaAbilitaEsaurimento?{copiaAbilitaEsaurimento:true}:{}),...(r.paroleCondizionali?{paroleCondizionali:r.paroleCondizionali}:{})};
      errori.push(...r.nonMappati);
      // Convalida il record indipendentemente dai riferimenti, risolti sul catalogo completo.
      const validata=preparaDati({...intestazione,cards:[mappata]},{controllaRiferimenti:false});
      return {file,riga,mappata,errori,normalizzata:validata.carte[base.id]};
    } catch(e) {
      errori.push({motivo:e.message});
      return {file,riga,mappata,errori};
    }
  });
  const pronte=new Map(esiti.filter(e=>!e.errori.length).map(e=>[e.mappata.id,e]));
  // Una carta dipendente da una scheda in revisione va in revisione a sua volta.
  let cambiate;
  do {
    cambiate=false;
    for(const [id,e] of pronte){
      for(const ab of e.normalizzata.effetti)for(const az of ab.azioni){
        if(!['CREA_PEDINA','EVOCA_UNITA'].includes(az.tipo))continue;
        const t=pronte.get(az.carta)?.normalizzata;
        if(t?.tipo==='Unit'&&t.pedina===(az.tipo==='CREA_PEDINA'))continue;
        e.errori.push({campo:'effects',frase:az.carta,motivo:'Riferimento non giocabile per '+az.tipo});
      }
      if(e.errori.length){pronte.delete(id);cambiate=true;}
    }
  } while(cambiate);
  const review=esiti.filter(e=>e.errori.length);
  for(const e of review)for(const errore of e.errori)
    segnalazioni.push({file:e.file,riga:e.riga,id:e.mappata.id,nome:e.mappata.name,...errore});
  let formatoGiocabile=formato;
  if(Array.isArray(formato?.campi)&&formato.campi.some(id=>pronte.get(id)?.normalizzata.tipo!=='Battlefield')){
    segnalazioni.push({campo:'formato.campi',motivo:'Configurazione non esportata perché almeno un campo non è giocabile; si usano i campi predefiniti.'});
    const {campi,...rimanente}=formato;
    formatoGiocabile=rimanente;
  }
  return {
    catalogo:{...intestazione,formato:formatoGiocabile,cards:[...pronte.values()].map(e=>e.mappata)},
    revisione:{...intestazione,cards:review.map(e=>({...e.mappata,nonAncoraImplementata:true}))},
    report:{lette:candidati.length,giocabili:pronte.size,daRivedere:review.length,segnalazioni}
  };
}

const sezioni = new Map([
  ['legend','legend'],['leggenda','legend'],['champion','champion'],['campione','champion'],
  ['chosen champion','champion'],['campione scelto','champion'],['main','main'],['main deck','main'],
  ['mazzo principale','main'],['rune','rune'],['rune deck','rune'],['mazzo rune','rune'],['mazzo delle rune','rune']
]);
export function leggiLista(testo,nome='Mazzo importato') {
  const risultato={name:nome,main:[],rune:[]};
  let sezione;
  for(const [i,raw] of testo.split(/\r?\n/).entries()){
    const s=raw.trim();
    if(!s||s.startsWith('#')||s.startsWith('//'))continue;
    const intestazione=s.match(/^\[([^\]]+)\]$|^([^:]+):\s*(.*)$/);
    if(intestazione){
      const etichetta=canonico(intestazione[1]??intestazione[2]);
      const valore=intestazione[3];
      if(etichetta==='nome'||etichetta==='name'){risultato.name=valore||nome;continue;}
      sezione=sezioni.get(etichetta);
      if(!sezione)throw Error('Riga '+(i+1)+' · Sezione sconosciuta: '+etichetta);
      if(!valore)continue;
      if(sezione==='legend'||sezione==='champion'){risultato[sezione]=valore;continue;}
      throw Error('Riga '+(i+1)+' · Scrivi le quantità in righe separate.');
    }
    if(!sezione)throw Error('Riga '+(i+1)+' · Manca un’intestazione di sezione.');
    if(sezione==='legend'||sezione==='champion'){
      if(risultato[sezione])throw Error('Riga '+(i+1)+' · Voce duplicata.');
      risultato[sezione]=s;
      continue;
    }
    const match=s.match(/^(\d+)\s*(?:[x×]\s*)?\s+(.+)$|^(\d+)[x×]\s*(.+)$/i);
    if(!match)throw Error('Riga '+(i+1)+' · Usa la sintassi quantità e ID.');
    risultato[sezione].push({id:match[2]??match[4],quantity:Number(match[1]??match[3])});
  }
  return risultato;
}
function estraiMazzi(d){
  if(Array.isArray(d))return d;
  if(oggetto(d)){
    const liste=d.decks??d.mazzi??d.items??d.data;
    if(Array.isArray(liste))return liste;
    if(d.legend!==undefined||d.leggenda!==undefined)return [d];
  }
  throw Error('Nessuna lista di mazzi leggibile.');
}
export function convertiRecordMazzi(file,catalogo) {
  const {carte,formato}=preparaDati(catalogo);
  const nomi=new Map();
  for(const c of Object.values(carte)) {
    for(const n of new Set([c.nome,...(c.titolo?[c.nome+' '+c.titolo,c.nome+', '+c.titolo]:[])])){
      const k=canonico(n);
      nomi.set(k,[...(nomi.get(k)??[]),c.id]);
    }
  }
  const mazzi=[], segnalazioni=[];
  for(const f of file){
    if(f.errore){segnalazioni.push({file:f.file,motivo:f.errore});continue;}
    let voci;
    try {voci=f.testo===undefined?estraiMazzi(f.dati):[leggiLista(f.testo,f.file.replace(/\.[^.]+$/,''))];}
    catch(e){segnalazioni.push({file:f.file,motivo:e.message});continue;}
    for(const [i,d] of voci.entries()){
      const nome=d?.name??d?.nome??'Mazzo '+(i+1);
      const errori=[];
      function identifica(ref,sezione){
        const id=campoId(oggetto(ref)?ref.id??ref.code??ref.card??ref.name:ref);
        if(typeof id==='string'&&Object.hasOwn(carte,id))return id;
        const alternative=nomi.get(canonico(id))??[];
        if(alternative.length===1)return alternative[0];
        errori.push({sezione,carta:id,motivo:alternative.length?'Nome ambiguo':'Carta assente dal catalogo giocabile'});
      }
      function lista(v,sezione){
        const out=Object.create(null);
        if(!Array.isArray(v)&&!oggetto(v)){errori.push({sezione,motivo:'Lista mancante'});return out;}
        const righe=Array.isArray(v)?v.map(r=>[r,r?.quantity??r?.count??r?.qty??r?.quantita??1]):Object.entries(v);
        for(const [ref,n] of righe){
          const id=identifica(ref,sezione);
          if(!Number.isSafeInteger(n)||n<1){errori.push({sezione,carta:campoId(ref),motivo:'Quantità non valida'});continue;}
          if(id)out[id]=(out[id]??0)+n;
        }
        return out;
      }
      const m={nome,legend:identifica(d?.legend??d?.leggenda,'Leggenda'),
        champion:identifica(d?.chosen_champion??d?.chosenChampion??d?.champion??d?.campione,'Campione'),
        main:lista(d?.main_deck??d?.mainDeck??d?.main??d?.mazzoPrincipale,'Mazzo principale'),
        rune:lista(d?.rune_deck??d?.runeDeck??d?.rune??d?.mazzoRune,'Mazzo rune')};
      const campiMazzo=d?.battlefields??d?.campi;
      if(campiMazzo!==undefined){
        const ids=Array.isArray(campiMazzo)?campiMazzo.map(ref=>identifica(ref,'Campi di battaglia')):[];
        if(!Array.isArray(campiMazzo))errori.push({sezione:'Campi di battaglia',motivo:'Lista non valida'});
        else if(ids.every(Boolean))m.campi=ids;
      }
      if(!errori.length){
        try {mazzi.push(preparaMazzi([m],carte,formato)[0]);}
        catch(e){errori.push({motivo:e.message});}
      }
      segnalazioni.push(...errori.map(e=>({file:f.file,mazzo:nome,...e})));
    }
  }
  return {mazzi,report:{giocabili:mazzi.length,segnalazioni}};
}
