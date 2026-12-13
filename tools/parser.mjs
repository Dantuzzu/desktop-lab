import { nomiDomini, parole } from '../src/cards.js';

const normalizza = s => s.trim().normalize('NFC').replace(/[’‘]/g,"'").replace(/\s+/g,' ');
const espandiSimboli = s => s.replace(/:rb_might:/gi,'Might')
  .replace(/:rb_energy_(\d+):/gi,'$1 energy')
  .replace(/:rb_exhaust:/gi,'Exhaust')
  // «:rb_rune_fury:» nel testo delle regole è 1 potere del dominio indicato.
  .replace(/:rb_rune_(fury|calm|mind|body|chaos|order):/gi,'1 $1 power');
const enumera = s => normalizza(s).toUpperCase().replace(/[\s-]+/g,'_');
const aliasParole = new Map([
  ['FIRST_STRIKE','ASSALTO'],['BARRIER','BARRIERA'],['SWIFT','RAPIDO'],
  ['DAMAGE_REDUCTION','DEVIAZIONE'],['MOBILITY','MOBILITA'],['MOBILITÀ','MOBILITA'],
  ['CONQUEST_BOOST','POTENZIA_ALLA_CONQUISTA']
]);
const finestre = new Set(['REAZIONE','REACTION']);
const domini = new Map(Object.entries(nomiDomini).flatMap(([id,nome])=>[[id.toLowerCase(),id],[nome.toLowerCase(),id]]));
const prefissi = [
  // Inneschi dei campi di battaglia: valgono per chi conquista, tiene o difende questo campo.
  ["quando conquisti questo campo|when you conquer here",'CONQUISTA_QUI'],
  ["quando tieni questo campo|when you hold here",'TENUTA_QUI'],
  ["quando difendi su questo campo|when you defend here",'DIFESA_QUI'],
  ["quando giochi una carta nel turno avversario|when you play a card on an opponent['’]s turn",'GIOCATA_TURNO_AVVERSARIO'],
  ["la prima volta in ogni turno che muore un['’]unità alleata|the first time a friendly unit dies each turn",'PRIMA_MORTE_ALLEATA'],
  ["alla giocata|quando (?:questa unità )?entra in gioco|quando viene giocat[ao]|on play|play|when you play me|when (?:this unit )?enters(?: play)?",'ALLA_GIOCATA'],
  ["all'attacco|quando attacca|on attack|when i attack|when (?:this unit )?attacks",'ALL_ATTACCO'],
  ["alla difesa|quando difende|on defend|when (?:this unit )?defends",'ALLA_DIFESA'],
  ["quando conquisti(?: un campo)?|when you conquer(?: a battlefield)?",'ALLA_CONQUISTA_GIOCATORE'],
  ["alla conquista|on conquest|when i conquer(?: a battlefield)?",'ALLA_CONQUISTA_BATTLEFIELD'],
  ["(?:all'inizio del|a inizio) turno se controllato|start of turn if controlled",'INIZIO_TURNO_SE_CONTROLLATO'],
  ["quando mi sposto(?: in un campo)?|when i move(?: to a battlefield)?",'AL_MOVIMENTO'],
  ["alla morte|alla propria distruzione|quando muore|on death|when i die|when (?:this unit )?dies",'ALLA_MORTE_UNITA'],
  ["quando lanci un incantesimo|on spell cast|when you play a spell",'AL_LANCIO_INCANTESIMO'],
  ["quando scarti questa carta|quando questa carta viene scartata|when you discard me|when (?:this|i) (?:is|am) discarded",'ALLO_SCARTO'],
  ["(?:all'inizio della|a inizio) (?:tua )?fase iniziale|(?:at (?:the )?)?start of (?:your |the )?beginning phase",'INIZIO_FASE_INIZIALE'],
  ["(?:all'inizio del|a inizio) (?:tuo )?turno|(?:at the )?start of (?:your |the )?turn",'INIZIO_TURNO'],
  ["(?:alla fine del|a fine) (?:tuo )?turno|(?:at the )?end of (?:your |the )?turn",'FINE_TURNO'],
  ["aura|aura passiva|passive aura",'AURA_PASSIVA']
].map(([p,id])=>[new RegExp('^(?:'+p+')\\s*[:,]\\s*','i'),id]);
const unita = [
  [/^(?:questa unità|se stessa|this unit|itself|me)$/i,'SE_STESSO'],
  [/^(?:(?:un['’]?|una|a|an|target)\s*)?(?:unità alleata|ally unit|allied unit|friendly unit)$/i,'UNITA_ALLEATA'],
  [/^(?:(?:un['’]?|una|a|an|target)\s*)?(?:unità nemica|enemy unit)$/i,'UNITA_NEMICA'],
  [/^(?:un['’]?\s*unità|una unità|un qualsiasi bersaglio unità|unità|a unit|any unit|target unit)$/i,'QUALSIASI_UNITA']
];
function bersaglio(testo) {
  let s=normalizza(testo), pronto, costoMax;
  // «another unit», «un'altra unità alleata»: esclude la fonte dell'effetto.
  const altra=s.match(/^(?:another|un['’]altra)\s+/i);
  if(altra)s=(/^another/i.test(altra[0])?'a ':'')+s.slice(altra[0].length);
  const scontro=s.match(/\s+(?:nello scontro attuale|in (?:this|the current) clash)$/i);
  if(scontro)s=s.slice(0,scontro.index);
  const campo=s.match(/\s+(in un campo che controlli|at a battlefield you control|in un campo controllato dal rivale|at a battlefield your opponent controls)$/i);
  const controlloCampo=campo?(/rivale|opponent/i.test(campo[1])?'NEMICO':'ALLEATO'):undefined;
  if(campo)s=s.slice(0,campo.index);
  // «with 3 Might or less», «con forza 3 o meno»: forza attuale massima.
  let forzaMax;
  const forza=s.match(/\s+(?:with (\d+) might or less|con forza (\d+) o meno)$/i);
  if(forza){forzaMax=Number(forza[1]??forza[2]);s=s.slice(0,forza.index);}
  // Unità su un campo qualsiasi, escluse quelle alla base.
  const zona=s.match(/\s+(?:at|from) a battlefield$|\s+(?:su|in|da) un campo(?: di battaglia)?$/i);
  if(zona)s=s.slice(0,zona.index);
  const costo=s.match(/\s+(?:di costo (?:fino a|al massimo)|with cost (?:up to|at most)|costing up to)\s+(\d+)$/i);
  if(costo){costoMax=Number(costo[1]);s=s.slice(0,costo.index);}
  const stato=s.match(/\b(pront[ao]|esaurit[ao]|ready|exhausted)\b/i);
  if(stato){pronto=/pront|ready/i.test(stato[0]);s=normalizza(s.replace(stato[0],''));}
  const tipo=unita.find(([re])=>re.test(s))?.[1];
  return tipo?{tipo,...(pronto===undefined?{}:{pronto}),...(costoMax===undefined?{}:{costoMax}),...(forzaMax===undefined?{}:{forzaMax}),
    ...(controlloCampo===undefined?{}:{controlloCampo}),...(scontro?{inScontro:true}:{}),...(zona?{inCampo:true}:{}),
    ...(altra&&tipo!=='SE_STESSO'?{altra:true}:{})}:null;
}
// Gruppi di unità: tutte quelle compatibili («friendly units», «le unità alleate») oppure fino a N a scelta.
function gruppoUnita(testo) {
  let s=normalizza(testo);
  const campo=s.match(/\s+(?:at battlefields|sui campi(?: di battaglia)?)$/i);
  if(campo)s=s.slice(0,campo.index);
  const tipoDi=g=>/enemy|nemich/i.test(g)?'UNITA_NEMICA':/friendly|allied|alleat/i.test(g)?'UNITA_ALLEATA':'QUALSIASI_UNITA';
  if(/^(?:all\s+)?(?:enemy |friendly |allied )?units$|^(?:tutte le |le )?unità(?: alleate| nemiche)$|^tutte le unità$/i.test(s))
    return {tipo:tipoDi(s),tutti:true,...(campo?{inCampo:true}:{})};
  const m=s.match(/^up to (\d+|one|two|three|four|five) ((?:enemy |friendly |allied )?units) each$|^fino a (\d+|una|due|tre|quattro|cinque) (unità(?: alleate| nemiche)?)(?: ciascuna)?$/i);
  if(!m||campo)return null;
  const n=(m[1]??m[3]).toLowerCase();
  return {tipo:tipoDi(m[2]??m[4]),finoA:numeri.get(n)??Number(n)};
}
const effetto = (tipo,valore=1,extra={})=>({tipo,valore,...extra});
const senza = (tipo,n,extra)=>({bersaglio:{tipo:'NESSUNO'},azioni:[effetto(tipo,n,extra)]});
const suUnita = (tipo,s,n,extra)=>{
  const t=bersaglio(s);
  return t?{bersaglio:t,azioni:[effetto(tipo,n,extra)]}:null;
};
const numeri=new Map([
  ['a',1],['an',1],['one',1],['two',2],['three',3],['four',4],['five',5],
  ['un',1],['una',1],['uno',1],['due',2],['tre',3],['quattro',4],['cinque',5]
]);
function quantitaIniziale(s){
  return s.replace(/^(pesca|draw|ottieni|guadagna|gain|canalizza|channel|infliggi|deal|crea|create|evoca|schiera|deploy|summon|play|discard|scarta) ([a-z]+)(?=\s)/i,
    (originale,verbo,quantita)=>numeri.has(quantita.toLowerCase())?verbo+' '+numeri.get(quantita.toLowerCase()):originale);
}
// Nome di una pedina senza numero di collezione né faccia posteriore: «Recruit (271) // Buff» → «Recruit».
export const nomePedina=nome=>normalizza(String(nome)).replace(/\s*\/\/.*$/,'').replace(/\s*\(\d+\)$/,'');
export const chiavePedina=(nome,forza)=>nomePedina(nome).toLowerCase()+'|'+forza;
// Frasi permanenti senza innesco, lette solo come aura: «Other friendly units have +1 Might here.», «Other friendly units enter ready.»
function leggiStatico(s) {
  let m=s.match(/^(?:i have|ho) ([+-]\d+) (?:might|forza)$/i);
  if(m){
    const n=Number(m[1]);
    return n?{bersaglio:{tipo:'SE_STESSO'},azioni:[effetto(n>0?'POTENZIA_STATISTICHE':'INDEBOLISCI_STATISTICHE',Math.abs(n),{soloForza:true})]}:null;
  }
  // Campo di battaglia: «Spells and abilities affecting units here each deal 1 Bonus Damage».
  m=s.match(/^(?:spells and abilities affecting units here each deal|incantesimi e abilità che colpiscono unità qui infliggono) (\d+) (?:bonus damage|dann[oi] bonus)$/i);
  if(m)return Number(m[1])?{bersaglio:{tipo:'QUALSIASI_UNITA',tutti:true,qui:true},azioni:[effetto('BONUS_DANNI',Number(m[1]))]}:null;
  if(/^units here have [+-]\d+ might$/i.test(s))s=s.replace(/^units here have ([+-]\d+) might$/i,'units have $1 might here');
  m=s.match(/^(other \s*)?(friendly |allied |enemy )?units have ([+-]\d+) might( here)?$/i)??
    s.match(/^(le altre \s*)?unità( alleate| nemiche)? hanno ([+-]\d+) forza( qui)?$/i);
  if(m){
    const n=Number(m[3]);
    if(!n)return null;
    return {bersaglio:{tipo:/enemy|nemiche/i.test(m[2]??'')?'UNITA_NEMICA':m[2]?'UNITA_ALLEATA':'QUALSIASI_UNITA',tutti:true,
      ...(m[1]?{altra:true}:{}),...(m[4]?{qui:true}:{})},
      azioni:[effetto(n>0?'POTENZIA_STATISTICHE':'INDEBOLISCI_STATISTICHE',Math.abs(n),{soloForza:true})]};
  }
  // «Your spells and abilities deal 1 Bonus Damage» (regole 712-716): aura del giocatore senza bersaglio.
  m=s.match(/^(?:your spells and abilities deal|i tuoi incantesimi e le tue abilità infliggono) (\d+) (?:bonus damage|dann[oi] bonus)$/i);
  if(m)return Number(m[1])?{bersaglio:{tipo:'NESSUNO'},azioni:[effetto('BONUS_DANNI',Number(m[1]))]}:null;
  m=s.match(/^(other )?(?:friendly |allied )?units enter ready$/i)??s.match(/^(le altre )?unità(?: alleate)? entrano pronte$/i);
  if(m)return {bersaglio:{tipo:'UNITA_ALLEATA',tutti:true,...(m[1]?{altra:true}:{})},azioni:[effetto('ENTRANO_PRONTE',1)]};
  return null;
}
function azione(s,ctx={}) {
  s=quantitaIniziale(s);
  let m;
  // In un'aura valgono solo le frasi permanenti e la riduzione del costo degli incantesimi.
  if(ctx.statico){
    const statico=leggiStatico(s);
    if(statico||!/^(?:the energy costs?|il costo in energia)/i.test(s))return statico;
  }
  // «Each player kills one of their units»: chi gioca sceglie per primo, poi l'avversario, ciascuno tra le proprie unità.
  if(/^(?:each player kills one of their units|ogni giocatore distrugge una propria unità)$/i.test(s))
    return {bersaglio:{tipo:'UNITA_ALLEATA'},ogniGiocatore:true,azioni:[{tipo:'DISTRUGGI_UNITA',valore:1}]};
  // «Give a unit at a battlefield or a gear [Temporary]»: il bersaglio ammette anche gli artefatti.
  if((m=s.match(/^(?:give|rendi) (.+?) (?:or|o) (?:a gear|un artefatto) \[?(?:temporary|temporane[oa])\]?$/i))){
    const b=bersaglio(m[1]);
    return b&&b.tipo!=='SE_STESSO'?{bersaglio:{...b,oArtefatto:true},azioni:[{tipo:'TEMPORANEO',valore:1}]}:null;
  }
  if(/^(?:you win the game|vinci la partita)$/i.test(s))return senza('VITTORIA',1);
  if(/^(?:units you play this turn enter ready|le unità che giochi in questo turno entrano pronte)$/i.test(s))
    return senza('ENTRANO_PRONTE',1);
  // «Play a ready 3 might Sprite unit token with [Temporary]»: pedina pronta e temporanea.
  if((m=s.match(/^(?:play|crea|create|schiera)\s+(\d+|an?|una?)\s+(ready\s+|pront[ae]\s+)?(\d+)\s+(?:might|forza)\s+([a-z][a-z' -]*?)\s+(?:unit\s+)?(?:tokens?|pedin[ae])(\s+(?:here|qui)|\s+(?:in your base|nella tua base))?(\s+(?:with \[temporary\]|con \[temporane[ao]\]))?$/i))){
    const chiave=chiavePedina(m[4],m[3]), carta=ctx.pedine?.get(chiave);
    if(!carta){ctx.mancanti?.push(m[4]+' '+m[3]+' Might');return null;}
    return senza('CREA_PEDINA',/^\d+$/.test(m[1])?+m[1]:1,{carta,...(/here|qui/i.test(m[5]??'')?{qui:true}:{}),...(m[2]?{pronta:true}:{}),...(m[6]?{temporanea:true}:{})});
  }
  if((m=s.match(/^(?:discard|scarta)\s+(\d+)(?:\s+(?:cards?|cart[ae]))?$/i)))
    return {bersaglio:{tipo:'CARTA_MANO'},azioni:[effetto('SCARTA_CARTE',+m[1])]};
  if((m=s.match(/^(?:pesca|draw)\s+(\d+)(?:\s+(?:cart[ae]|cards?))?$/i)))return senza('PESCA_CARTE',+m[1]);
  if((m=s.match(/^(?:ottieni|guadagna|gain)\s+(\d+)\s+(energia|energy|punt[oi](?: vittoria)?|(?:victory )?points?)$/i)))
    return senza(/energia|energy/i.test(m[2])?'GUADAGNA_ENERGIA':'GUADAGNA_PUNTI',+m[1]);
  if((m=s.match(/^(?:the energy costs? (?:for|of) (?:the )?spells you play (?:is|are) reduced by|il costo in energia dei (?:tuoi )?incantesimi (?:che giochi )?è ridotto di)\s+(\d+)(?:\s+(?:energy|energia))?(?:,?\s+(?:to a minimum of|fino a un minimo di)\s+(\d+)(?:\s+(?:energy|energia))?)?$/i)))
    return senza('RIDUCI_COSTO_INCANTESIMI',+m[1],m[2]===undefined?{}:{minimo:+m[2]});
  if((m=s.match(/^(?:ottieni|guadagna|gain)\s+(\d+)\s+(?:potere|power)(?:\s+(?:di |of )?(\w+))?$/i))){
    const d=m[2]&&domini.get(m[2].toLowerCase());
    return m[2]&&!d?null:senza('GUADAGNA_POTERE',+m[1],d?{dominio:d}:{});
  }
  if((m=s.match(/^(?:ready|rendi pront[ae])\s+(\d+)\s+(?:run[ae]|runes?)$/i)))
    return senza('RIPRISTINA_RUNE',+m[1]);
  if((m=s.match(/^(?:canalizza|channel)\s+(\d+)\s+(?:run[ae]|runes?)(\s+(?:exhausted|esaurit[ae]))?$/i)))
    return senza('CANALIZZA_RUNE',+m[1],m[2]?{esaurite:true}:{});
  // «…, then an additional +1 Might this turn if it is the only unit you control there»: seconda azione sullo stesso bersaglio.
  if((m=s.match(/^(.+?),?\s+(?:then an additional|poi altri) ([+-]\d+) (?:might|forza)( this turn| fino a fine turno)? (?:if it is the only unit you control there|se è l['’]unica unità che controlli lì)$/i))){
    const base=azione(m[1],ctx), n=Number(m[2]);
    if(!base||base.bersaglio.tipo==='NESSUNO'||base.bersaglio.tutti||base.bersaglio.finoA||!n)return null;
    return {...base,azioni:[...base.azioni,effetto(n>0?'POTENZIA_STATISTICHE':'INDEBOLISCI_STATISTICHE',Math.abs(n),
      {soloForza:true,temporaneo:!!m[3],seSola:true})]};
  }
  // «Deal 3 to all enemy units at a battlefield»: il giocatore sceglie un campo, il danno colpisce tutte le unità lì.
  if((m=s.match(/^(?:infliggi|deal)\s+(\d+)(?:\s+(?:dann[oi]|damage))?\s+(?:a|to)\s+(tutte le unità(?: alleate| nemiche)?|all (?:enemy |allied |friendly )?units)\s+(?:at a battlefield|in un campo(?: a scelta)?)$/i))){
    const tipo=/enemy|nemiche/i.test(m[2])?'UNITA_NEMICA':/allied|friendly|alleate/i.test(m[2])?'UNITA_ALLEATA':'QUALSIASI_UNITA';
    return {bersaglio:{tipo,tutti:true,inCampo:true,unCampo:true},azioni:[effetto('INFLIGGI_DANNI',+m[1])]};
  }
  // «Move up to 2 friendly units to base»: selezione multipla di unità alleate su un campo, riportate alla base.
  if((m=s.match(/^(?:move|sposta) (?:up to|fino a) (\d+|one|two|three|una|due|tre) (?:friendly|allied) units to (?:their |its )?base$|^riporta fino a (\d+|una|due|tre) unità alleate alla base$/i))){
    const n=(m[1]??m[2]).toLowerCase();
    return {bersaglio:{tipo:'UNITA_ALLEATA',finoA:numeri.get(n)??Number(n),inCampo:true},azioni:[effetto('SPOSTA_UNITA',1,{isola:-1})]};
  }
  if((m=s.match(/^(?:infliggi|deal)\s+(\d+)(?:\s+(?:dann[oi]|damage))?\s+(?:a|to)\s+(tutte le unità(?: alleate| nemiche)?|all (?:enemy |allied |friendly )?units)(?:\s+(nello scontro(?: attuale)?|in (?:this|the current) clash|in combat)|\s+(at battlefields|sui campi(?: di battaglia)?))?$/i))){
    const tipo=/enemy|nemiche/i.test(m[2])?'UNITA_NEMICA':/allied|friendly|alleate/i.test(m[2])?'UNITA_ALLEATA':'QUALSIASI_UNITA';
    return {bersaglio:{tipo,tutti:true,...(m[3]?{inScontro:true}:{}),...(m[4]?{inCampo:true}:{})},azioni:[effetto('INFLIGGI_DANNI',+m[1])]};
  }
  if((m=s.match(/^(?:deal (\d+)(?: damage)? to each of up to (\d+|one|two|three|four|five) (units|enemy units|allied units)|scegli fino a (\d+|una|due|tre|quattro|cinque) (unità|unità nemiche|unità alleate), infliggi (\d+) dann[oi] a ciascuna)$/i))){
    const n=(m[2]??m[4]).toLowerCase(), gruppo=m[3]??m[5];
    const tipo=/enemy|nemiche/i.test(gruppo)?'UNITA_NEMICA':/allied|alleate/i.test(gruppo)?'UNITA_ALLEATA':'QUALSIASI_UNITA';
    return {bersaglio:{tipo,finoA:numeri.get(n)??Number(n)},azioni:[effetto('INFLIGGI_DANNI',Number(m[1]??m[6]))]};
  }
  // «Deal 3 to a unit»: la parola «damage» è facoltativa.
  if((m=s.match(/^(?:infliggi|deal)\s+(\d+)(?:\s+(?:danni?[oa]?|damage))?\s+(?:a|to)\s+(.+)$/i)))
    return suUnita('INFLIGGI_DANNI',m[2],+m[1]);
  if((m=s.match(/^(?:cura|heal)\s+(.+)\s+(?:di|per|for|by)\s+(\d+)(?:\s+(?:punti|danni|damage))?$/i)))
    return suUnita('CURA',m[1],+m[2]);
  if((m=s.match(/^(distruggi|destroy|esilia|exile|ripristina|ready|esaurisci|exhaust)\s+(.+)$/i))){
    const azioni={distruggi:'DISTRUGGI_UNITA',destroy:'DISTRUGGI_UNITA',esilia:'ESILIA_UNITA',exile:'ESILIA_UNITA',
      ripristina:'RIPRISTINA_CARTA',ready:'RIPRISTINA_CARTA',esaurisci:'ESAURISCI_CARTA',exhaust:'ESAURISCI_CARTA'};
    return suUnita(azioni[m[1].toLowerCase()],m[2],1);
  }
  // Recupero dagli scarti: «return a unit/spell from your trash to your hand».
  if((m=s.match(/^(?:return|rimanda|riprendi)\s+(?:a|an|un['’]?|una)\s*(unit|spell|unità|incantesimo)\s+(?:from your trash|dai tuoi scarti)\s+(?:to your hand|in mano)$/i)))
    return {bersaglio:{tipo:'CARTA_SCARTI',tipoCarta:/spell|incantesimo/i.test(m[1])?'INCANTESIMO':'UNITA'},azioni:[effetto('RECUPERA_IN_MANO',1)]};
  // Gioco dagli scarti con un costo in potere che sostituisce quello della carta: «pay 1 fury power to play me».
  if((m=s.match(/^(?:pay|paga)\s+(\d+)\s+(?:([a-z]+) power|potere di ([a-z]+))\s+(?:to play me|per giocarmi)$/i))){
    const d=domini.get((m[2]??m[3]).toLowerCase());
    return d?{bersaglio:{tipo:'NESSUNO'},costo:{costoEnergia:0,costoPotere:{[d]:+m[1]}},azioni:[effetto('GIOCA_DAGLI_SCARTI',1)]}:null;
  }
  // «Deal its Energy cost as damage to …»: danni pari al costo in energia della carta appena scartata.
  if((m=s.match(/^(?:deal its energy cost as damage to|infliggi danni pari al costo in energia della carta scartata a)\s+(.+)$/i)))
    return suUnita('INFLIGGI_DANNI',m[1],0,{valoreDa:'COSTO_SCARTATA'});
  if((m=s.match(/^(?:rimanda|return)\s+(.+)\s+(?:in mano|to (?:its owner's |their )?hand)$/i)))
    return suUnita('RIMBALZA_IN_MANO',m[1],1);
  if((m=s.match(/^(?:sposta|move)\s+(.+)\s+(?:al campo (?:di battaglia )?successivo|to the next battlefield)$/i)))
    return suUnita('SPOSTA_UNITA',m[1],1);
  if((m=s.match(/^(?:sposta|move)\s+(.+)\s+(?:al campo(?: di battaglia)?|to battlefield)\s+([1-3])$/i)))
    return suUnita('SPOSTA_UNITA',m[1],1,{isola:+m[2]-1});
  if((m=s.match(/^(?:sposta|move)\s+(.+)\s+(?:alla sua base|alla base|to its owner's base|to its base|to base)$/i)))
    return /\s+(?:here|qui)$/i.test(m[1])?(r=>r&&{...r,bersaglio:{...r.bersaglio,qui:true}})(suUnita('SPOSTA_UNITA',m[1].replace(/\s+(?:here|qui)$/i,''),1,{isola:-1}))
      :suUnita('SPOSTA_UNITA',m[1],1,{isola:-1});
  if((m=s.match(/^(?:dai (?:alle|agli|a)|conferisci (?:alle|agli|a)|give)\s+(.+?)\s+([+-]\d+)\s*\/\s*([+-]\d+)(?:\s+(fino a fine turno|until end of turn))?$/i))){
    const t=bersaglio(m[1])??gruppoUnita(m[1]);
    return t?{bersaglio:t,azioni:[m[2],m[3]].map((v,i)=>effetto(v.startsWith('-')?
      'INDEBOLISCI_STATISTICHE':'POTENZIA_STATISTICHE',Math.abs(Number(v)),
      {[i===0?'soloForza':'soloSalute']:true,temporaneo:!!m[4]}))}:null;
  }
  if((m=s.match(/^(?:dai (?:alle|agli|a)|conferisci (?:alle|agli|a)|give)\s+(.+?)\s+([+-]\d+)\s+(forza|salute|attack|strength|might|health)(?:\s+(fino a fine turno|until end of turn|this turn))?(?:,?\s+(?:to a minimum of|fino a un minimo di)\s+(\d+)(?:\s+(?:might|forza))?)?$/i))){
    const solo=/salute|health/i.test(m[3])?'soloSalute':'soloForza';
    // Il minimo ha senso solo per una riduzione della forza.
    if(m[5]!==undefined&&(solo!=='soloForza'||!m[2].startsWith('-')))return null;
    const t=bersaglio(m[1])??gruppoUnita(m[1]);
    return t?{bersaglio:t,azioni:[effetto(m[2].startsWith('-')?'INDEBOLISCI_STATISTICHE':'POTENZIA_STATISTICHE',
      Math.abs(Number(m[2])),{[solo]:true,temporaneo:!!m[4],...(m[5]===undefined?{}:{minimo:Number(m[5])})})]}:null;
  }
  if((m=s.match(/^(i get|(?:this unit|target unit|an allied unit|an enemy unit) gets)\s+([+-]\d+)\s+might(?:\s+(this turn|until end of turn))?$/i))){
    const destinatario=/^i get$/i.test(m[1])?'me':m[1].slice(0,-5);
    return suUnita(m[2].startsWith('-')?'INDEBOLISCI_STATISTICHE':'POTENZIA_STATISTICHE',destinatario,Math.abs(Number(m[2])),
      {soloForza:true,temporaneo:!!m[3]});
  }
  if((m=s.match(/^(?:crea|create)\s+(\d+)\s+(?:pedin[ae]|tokens?)\s+\[([a-z0-9_.-]+)\](?:\s+(in un campo|at a battlefield)(?:\s+(che controlli|you control))?)?$/i)))
    return {bersaglio:{tipo:m[3]?'BATTLEFIELD':'NESSUNO',...(m[4]?{controlloCampo:'ALLEATO'}:{})},azioni:[effetto('CREA_PEDINA',+m[1],{carta:m[2]})]};
  if((m=s.match(/^(?:evoca|schiera|deploy|summon)\s+(\d+)\s+\[([a-z0-9_.-]+)\]\s+(?:dalla mano|from (?:your )?hand)(?:\s+(in un campo|at a battlefield)(?:\s+(che controlli|you control))?)?$/i)))
    return {bersaglio:{tipo:m[3]?'BATTLEFIELD':'NESSUNO',...(m[4]?{controlloCampo:'ALLEATO'}:{})},azioni:[effetto('EVOCA_UNITA',+m[1],{carta:m[2]})]};
  return null;
}
function leggiKeyword(v,definizioni) {
  const etichetta = typeof v==='string'?v:v?.tipo??v?.type??v?.name??v?.id;
  if(typeof etichetta!=='string')return null;
  const m=normalizza(etichetta).match(/^\[?([^\]\d]+?)(?:\s+(\d+))?\]?$/);
  if(!m)return null;
  const tag=enumera(m[1]);
  const valore=(typeof v==='object'?v.valore??v.value:undefined)??(m[2]===undefined?undefined:Number(m[2]));
  if(finestre.has(tag))return valore===undefined?{reazione:true}:null;
  const tipo=aliasParole.get(tag)??tag;
  if(!Object.hasOwn(parole,tipo)&&!definizioni.has(tipo))return null;
  return {tipo,...(valore===undefined?{}:{valore})};
}
export function separaFrammenti(testo){
  const frammenti=[];
  let inizio=0, profondita=0;
  for(let i=0;i<testo.length;i++){
    const c=testo[i];
    if(c==='(')profondita++;
    if(c===')'&&profondita)profondita--;
    if(profondita||!(c==='\n'||(/[.!?;]/.test(c)&&/\s/.test(testo[i+1]??''))))continue;
    const fine=c==='\n'?i:i+1;
    const pezzo=testo.slice(inizio,fine);
    if(pezzo.trim())frammenti.push(pezzo);
    inizio=fine;
    while(inizio<testo.length&&/\s/.test(testo[inizio]))inizio++;
    i=inizio-1;
  }
  const ultimo=testo.slice(inizio);
  if(ultimo.trim())frammenti.push(ultimo);
  return frammenti;
}
function isolaPromemoria(originale){
  const gruppi=[];
  let profondita=0, inizio=0, prossimo=0, frase='';
  for(let i=0;i<originale.length;i++){
    const c=originale[i];
    if(c==='('){if(profondita++===0)inizio=i;}
    else if(c===')'&&profondita&&--profondita===0){
      frase+=originale.slice(prossimo,inizio)+' ';
      gruppi.push(originale.slice(inizio+1,i));
      prossimo=i+1;
    }
  }
  return {frase:frase+originale.slice(prossimo),gruppi};
}
const ripulisci = s=>espandiSimboli(normalizza(s)).replace(/[.!?;]+$/,'').trim();
const controllo = /^(?:se (controlli|il rivale controlla) (almeno )?|if (you control|your opponent controls) (at least )?)(a|an|un|1|2|3)\s+(?:camp[oi](?: di battaglia)?|battlefields?)\s*,\s*/i;
function leggiCondizione(frase){
  // «If you have 4+ units at that battlefield,»: unità alleate nel luogo della fonte o nel campo dell'innesco.
  const qui=frase.match(/^(?:if you have (\d+)\+ units (?:at that battlefield|here)|se hai almeno (\d+) unità (?:in quel campo|qui))\s*,\s*/i);
  if(qui)return {testo:frase.slice(qui[0].length),condizione:{chi:'ALLEATO',zona:'QUI',minimo:Number(qui[1]??qui[2])}};
  const mano=frase.match(/^(?:if (you have|your opponent has) (?:at most (\d+)|(\d+) or fewer) cards? in hand|se (hai|il rivale ha) (?:al massimo|non più di) (\d+) cart[ae] in mano)\s*,\s*/i);
  if(mano)return {testo:frase.slice(mano[0].length),condizione:{zona:'MANO',chi:/opponent|rivale/i.test(mano[1]??mano[4])?'NEMICO':'ALLEATO',
    massimo:Number(mano[2]??mano[3]??mano[5])}};
  // «If you control a facedown card at a battlefield,»: almeno una propria carta nascosta su un campo.
  const coperta=frase.match(/^(?:if you control a facedown card at a battlefield|se hai una carta nascosta su un campo)\s*,\s*/i);
  if(coperta)return {testo:frase.slice(coperta[0].length),condizione:{chi:'ALLEATO',zona:'NASCOSTE',minimo:1}};
  const m=controllo.exec(frase);
  if(!m||Number(m[5])&&!m[2]&&!m[4])return {testo:frase};
  return {testo:frase.slice(m[0].length),condizione:{chi:/rivale|opponent/i.test(m[1]??m[3])?'NEMICO':'ALLEATO',
    minimo:Number(m[5])||1}};
}
function leggiAttivazione(frase){
  // «Exhaust: …», «Pay 2 energy and exhaust: …», «1 energy, Exhaust: …» (icone già espanse).
  const m=frase.match(/^((?:exhaust|esaurisci|pay|paga|recycle|ricicla|\d+\s+(?:energy|energia))\b[^:]*):\s*/i);
  if(!m)return null;
  let costoEnergia=0, riciclaScarti=0;
  const costoPotere=Object.create(null);
  let esaurisciFonte=false;
  for(const voce of m[1].split(/\s*,\s*|\s+(?:and|e)\s+/i)){
    if(/^(?:exhaust|esaurisci)$/i.test(voce)){esaurisciFonte=true;continue;}
    // «Recycle 1 from your trash»: la carta scelta dagli scarti va in fondo al mazzo (regola 417).
    const r=voce.match(/^(?:recycle|ricicla)\s+(\d+)\s+(?:from your trash|dai tuoi scarti)$/i);
    if(r){riciclaScarti+=Number(r[1]);continue;}
    const e=voce.match(/^(?:(?:pay|paga)\s+)?(\d+)\s+(?:energy|energia)$/i);
    if(e){costoEnergia+=Number(e[1]);continue;}
    const p=voce.match(/^(?:(?:pay|paga)\s+)?(\d+)\s+(?:([a-z]+) power|potere di ([a-z]+))$/i);
    const d=p&&domini.get((p[2]??p[3]).toLowerCase());
    if(!d)return null;
    costoPotere[d]=(costoPotere[d]??0)+Number(p[1]);
  }
  const costo=costoEnergia||riciclaScarti||Object.keys(costoPotere).length?{costoEnergia,costoPotere,...(riciclaScarti?{riciclaScarti}:{})}:undefined;
  if(!costo&&!esaurisciFonte)return null;
  return {testo:frase.slice(m[0].length),esaurisciFonte,costo};
}
function separaMarcatori(frase,definizioni){
  const marcatori=[];
  for(;;){
    const tag=frase.match(/^\[([^\[\]]+)\]\s*(?:[:—–,]\s*)?/)??frase.match(/^([A-Z][A-Za-z-]*(?: \d+)?)\s*[:—–]\s*/);
    if(!tag)break;
    if(prefissi.some(([re])=>re.test(frase))||leggiAttivazione(frase))break;
    const contenuto=tag[1].trim();
    marcatori.push({testo:contenuto,definizione:leggiKeyword(contenuto,definizioni)});
    frase=frase.slice(tag[0].length);
  }
  return {frase,marcatori};
}
// Sinonimi forniti dall'utente: riscrivono la copia di lavoro di una frase prima della grammatica.
// `testo` è letterale, confrontato su parole intere senza distinguere maiuscole; `{n}` indica un numero intero.
// Promemoria sulla destinazione delle pedine create dal frammento precedente.
// Il primo conferma il «qui»; il secondo ammette la base o un campo controllato al posto della sola base.
function destinazionePedine(gruppo,precedenti){
  const testo=normalizza(gruppo).replace(/[.]$/,'');
  const pedine=precedenti.filter(a=>a.azioni?.some(e=>e.tipo==='CREA_PEDINA'));
  if(/^(?:it is also at the battlefield|(?:anche )?(?:lei|essa) è (?:anche )?sul campo)$/i.test(testo))
    return pedine.length>0&&pedine.every(a=>a.azioni.every(e=>e.qui));
  if(/^(?:they can be played to your base or to battlefields you control|possono essere giocate nella tua base o nei campi che controlli)$/i.test(testo)){
    const libere=pedine.filter(a=>a.bersaglio.tipo==='NESSUNO'&&a.azioni.every(e=>e.tipo==='CREA_PEDINA'&&!e.qui));
    if(!libere.length||libere.length!==pedine.length)return false;
    for(const a of libere)a.bersaglio={tipo:'BATTLEFIELD',controlloCampo:'ALLEATO',base:true};
    return true;
  }
  return false;
}
export function compilaSinonimi(lista=[]){
  if(!Array.isArray(lista))throw Error('I sinonimi devono essere una lista.');
  return lista.map((v,i)=>{
    const da=v?.testo??v?.text, a=v?.diventa??v?.becomes;
    if(typeof da!=='string'||typeof a!=='string'||!normalizza(da)||da.length>200||a.length>200)
      throw Error('Sinonimo '+(i+1)+': servono testo e diventa, al massimo 200 caratteri.');
    const segnaposti=s=>(s.match(/\{n\}/g)??[]).length;
    if(segnaposti(a)>segnaposti(da))throw Error('Sinonimo '+(i+1)+': {n} in diventa non presente in testo.');
    const parti=normalizza(da).split('{n}').map(p=>p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
    let n=0;
    return {re:new RegExp('(?<![\\p{L}\\p{N}_])'+parti.join('(\\d+)')+'(?![\\p{L}\\p{N}_])','giu'),
      sostituto:normalizza(a).replace(/\$/g,'$$$$').replace(/\{n\}/g,()=>'$'+ ++n)};
  });
}
const applicaSinonimi=(frase,sinonimi)=>sinonimi.reduce((s,{re,sostituto})=>s.replace(re,sostituto),frase);
const connettivi =/\s*(?:,\s*(?:poi|then)?\s+|\s+(?:e poi|and then|poi|then|e|and)\s+)(?=(?:pesca|draw|ottieni|guadagna|gain|canalizza|channel|infliggi|deal|cura|heal|distruggi|destroy|esilia|exile|ripristina|ready|esaurisci|exhaust|rimanda|return|sposta|move|dai|conferisci|give|crea|create|evoca|schiera|deploy|summon|discard|scarta)\b)/i;
export function interpreta({testo='',keywords=[],effetti,tipo,reazione=false},definizioniOrdinarie=[],promemoriaConsentiti=new Map(),
  {sinonimi=[],inneschiMarcatori=new Map(),pedine=new Map()}={}) {
  const definizioni=new Set(definizioniOrdinarie.map(enumera));
  const regoleSinonimi=Array.isArray(sinonimi)&&sinonimi.every(s=>s?.re instanceof RegExp)?sinonimi:compilaSinonimi(sinonimi);
  const nonMappati=[], paroleChiave=[], abilita=[], marcatori=[];
  let costoAggiuntivo, riduzionePerScarti, campoLibero, copiaAbilitaEsaurimento, sceltaPendente=null;
  const paroleCondizionali=[];
  function aggiungi(v,fonte,originale,k=leggiKeyword(v,definizioni)){
    if(!k){nonMappati.push({campo:fonte,frase:originale??(typeof v==='string'?v:JSON.stringify(v)),motivo:'Parola chiave sconosciuta'});return;}
    if(k.reazione){reazione=true;return;}
    if(!paroleChiave.some(x=>x.tipo===k.tipo&&x.valore===k.valore))paroleChiave.push(k);
  }
  for(const k of keywords)aggiungi(k,'keywords');
  if(effetti!==undefined)return {paroleChiave,effetti,reazione,nonMappati,marcatori};
  const costiAggiuntivi={exhaust:'ESAURISCI_UNITA',esaurire:'ESAURISCI_UNITA',kill:'DISTRUGGI_UNITA',destroy:'DISTRUGGI_UNITA',distruggere:'DISTRUGGI_UNITA'};
  let marcatoriPrecedenti=[], inizioFrammento=0;
  for(const originale of separaFrammenti(testo)){
    const precedenti=abilita.slice(inizioFrammento);
    inizioFrammento=abilita.length;
    const {frase:senzaPromemori,gruppi}=isolaPromemoria(originale);
    let frase=ripulisci(senzaPromemori);
    // Restrizione sull'energia ottenuta dal frammento precedente: non cambia i marcatori di riferimento dei promemoria.
    const restrizione=/^(?:use (?:it )?only to play spells|(?:usala|usa questa energia) solo per giocare incantesimi)$/i.test(frase);
    const altrimenti=frase.match(/^(?:if you can't, draw (\d+)|se non puoi, pesca (\d+)(?: cart[ae])?)$/i);
    const segmenti=frase?separaMarcatori(frase,definizioni):{frase,marcatori:[]};
    // Il promemoria vale per i marcatori del frammento, tra parentesi quadre o in forma di prefisso.
    // Un frammento composto solo da promemoria si riferisce ai marcatori del frammento precedente.
    const propri=[...senzaPromemori.matchAll(/\[([^\[\]]+)\]/g)].map(m=>m[1]).concat(segmenti.marcatori.map(t=>t.testo))
      .map(t=>enumera(t.replace(/\s+\d+$/,'')));
    const associati=frase&&!restrizione&&!altrimenti?propri:marcatoriPrecedenti;
    if(frase&&!restrizione&&!altrimenti)marcatoriPrecedenti=propri;
    for(const gruppo of gruppi){
      // Un promemoria può riunire quelli di più marcatori: «(+1 Might while I'm an attacker. I can move …)».
      const ammesso=fr=>associati.some(k=>promemoriaConsentiti.get(k)?.some(t=>normalizza(t)===fr));
      const frasiPromemoria=normalizza(gruppo).split(/(?<=[.!?])\s+/);
      if(ammesso(normalizza(gruppo))||frasiPromemoria.every(fr=>associati.some(k=>promemoriaConsentiti.get(k)?.some(t=>normalizza(t)===fr))))continue;
      // «(Each instance of damage the spell deals is increased by 1.)» accompagna il bonus ai danni.
      if(/^(?:each instance of damage the spell deals is increased by \d+|ogni istanza di danno dell['’]incantesimo aumenta di \d+)\.?$/i.test(normalizza(gruppo))&&
        (/bonus damage|danni? bonus/i.test(senzaPromemori)||!frase&&precedenti.some(a=>a.azioni?.some(e=>e.tipo==='BONUS_DANNI'))))continue;
      // «(Kill it at the start of its controller's Beginning Phase, before scoring.)» accompagna Temporaneo.
      if(/^(?:kill it at the start of its controller['’]s beginning phase, before scoring|muore all['’]inizio della fase iniziale del suo controllore, prima del punteggio)\.?$/i.test(normalizza(gruppo))&&
        (/\[temporary\]|\[temporane[oa]\]/i.test(senzaPromemori)||!frase&&precedenti.some(a=>a.azioni?.some(e=>e.tipo==='TEMPORANEO'))))continue;
      // Promemoria dei campi: «(This includes attackers.)» dopo un'aura sulle unità qui, «(+2 Might while it's a defender.)» dopo Scudo.
      if(tipo==='Battlefield'&&/^(?:this includes attackers|vale anche per chi attacca)\.?$/i.test(normalizza(gruppo))&&(/units here have|unità qui/i.test(senzaPromemori)||
        !frase&&precedenti.some(a=>a.innesco==='AURA_PASSIVA'&&a.bersaglio.qui&&a.azioni.some(e=>e.tipo==='POTENZIA_STATISTICHE'))))continue;
      if(/^[+]\d+ (?:might|:rb_might:) while it['’]s a defender\.?$/i.test(normalizza(gruppo))&&(/\[shield \d+\]/i.test(senzaPromemori)||
        !frase&&precedenti.some(a=>a.azioni.some(e=>e.fineScontro))))continue;
      // «(Ignore its Power cost.)» accompagna i danni pari al costo in energia della carta scartata.
      if(/^(?:ignore its power cost|ignora il suo costo in potere)\.?$/i.test(normalizza(gruppo))&&
        (/its energy cost|costo in energia della carta scartata/i.test(senzaPromemori)||
        !frase&&precedenti.some(a=>a.azioni?.some(e=>e.valoreDa==='COSTO_SCARTATA'))))continue;
      if(!frase&&destinazionePedine(gruppo,precedenti))continue;
    // Promemoria del richiamo: «(Send it to base. This isn't a move.)».
    if(!frase&&/^(?:send it to base\. this isn['’]t a move|mandala nella base\. non è uno spostamento)\.?$/i.test(normalizza(gruppo))&&
      precedenti.some(a=>a.azioni.some(e=>e.tipo==='RICHIAMO_INVECE_DELLA_MORTE')))continue;
      nonMappati.push({campo:'rules_text',frase:originale,motivo:'Testo tra parentesi non autorizzato'});
    }
    if(altrimenti){
      const canali=precedenti.flatMap(a=>a.azioni).filter(e=>e.tipo==='CANALIZZA_RUNE');
      if(canali.length===1)canali[0].altrimentiPesca=Number(altrimenti[1]??altrimenti[2]);
      else nonMappati.push({campo:'rules_text',frase:originale,motivo:'Alternativa senza una canalizzazione da completare'});
      continue;
    }
    if(restrizione){
      const energia=precedenti.flatMap(a=>a.azioni).filter(e=>e.tipo==='GUADAGNA_ENERGIA');
      if(energia.length)for(const e of energia)e.soloIncantesimi=true;
      else nonMappati.push({campo:'rules_text',frase:originale,motivo:'Restrizione senza energia da limitare'});
      continue;
    }
    if(!frase)continue;
    frase=applicaSinonimi(segmenti.frase,regoleSinonimi);
    // «When this is played, discarded, or killed, …»: lo stesso effetto con tre inneschi.
    const triplo=frase.match(/^(?:when (?:this|i) (?:is|am) played, discarded,? or killed|quando questa carta viene giocata, scartata o distrutta)\s*,\s*/i);
    if(triplo)frase='when you play me, '+frase.slice(triplo[0].length);
    const inizioTriplo=abilita.length;
    const attivazione=leggiAttivazione(frase);
    // Marcatori scritti dopo il costo, come «Exhaust: [Reaction] — …».
    const interni=attivazione?separaMarcatori(attivazione.testo,definizioni):{frase:'',marcatori:[]};
    if(attivazione)attivazione.testo=interni.frase;
    segmenti.marcatori.push(...interni.marcatori);
    const attivazioneRapida=attivazione&&segmenti.marcatori.some(tag=>tag.definizione?.reazione);
    const inneschiTag=new Set();
    for(const tag of segmenti.marcatori){
      marcatori.push({testo:tag.testo,forma:'prefisso',riconosciuto:!!tag.definizione});
      const innescoTag=tag.definizione?.tipo&&inneschiMarcatori.get(tag.definizione.tipo);
      if(innescoTag)inneschiTag.add(innescoTag);
      else if(tag.definizione){
        if(!attivazione||!tag.definizione.reazione)aggiungi(tag.testo,'rules_text',originale,tag.definizione);
      }
      else nonMappati.push({campo:'rules_text',frase:originale,marcatore:tag.testo,motivo:'Marcatore senza definizione'});
    }
    if(inneschiTag.size&&!frase){
      nonMappati.push({campo:'rules_text',frase:originale,motivo:'Marcatore di innesco senza effetto'});
      continue;
    }
    if(!frase)continue;
    // Frasi che valgono per l'intera carta: dopo i marcatori del frammento, che restano registrati.
    // «I cost 1 energy less for each card in your trash»: riduzione calcolata quando si gioca la carta.
    // «You may play me to an open battlefield»: la giocata ammette anche un campo libero (senza unità né controllo).
    if(/^(?:you may play me to an open battlefield|puoi giocarmi su un campo libero)$/i.test(frase)){
      if(campoLibero||!['Unit','Champion'].includes(tipo)){nonMappati.push({campo:'rules_text',frase:originale,motivo:'Giocata su campo libero ripetuta o non su un’unità'});continue;}
      campoLibero=true;
      continue;
    }
    // «I have all Exhaust abilities of all friendly legends, units, and gear»: copia le attivazioni con Esaurisci alleate.
    if(/^(?:i have all exhaust abilities of all friendly legends, units,? and gear|ho tutte le abilità con esaurisci di leggende, unità e artefatti alleati)$/i.test(frase)){
      if(copiaAbilitaEsaurimento||!['Unit','Champion'].includes(tipo)){nonMappati.push({campo:'rules_text',frase:originale,motivo:'Copia delle abilità con Esaurisci ripetuta o non su un’unità'});continue;}
      copiaAbilitaEsaurimento=true;
      continue;
    }
    const perScarti=frase.match(/^(?:i cost (\d+) energy less for each card in your trash|costo (\d+) energia in meno per ogni carta nei tuoi scarti)$/i);
    if(perScarti){
      if(riduzionePerScarti!==undefined||!['Unit','Champion','Spell','Gear'].includes(tipo)){nonMappati.push({campo:'rules_text',frase:originale,motivo:'Riduzione di costo ripetuta o su una carta non giocabile'});continue;}
      riduzionePerScarti=Number(perScarti[1]??perScarti[2]);
      continue;
    }
    // «If you've discarded a card this turn, I have [Assault] and [Ganking]»: parole chiave condizionate.
    const condizionate=['Unit','Champion'].includes(tipo)&&frase.match(/^(?:if you['’]ve discarded a card this turn|se hai scartato una carta in questo turno),\s*(?:i have|ho)\s+(.+)$/i);
    if(condizionate){
      const voci=condizionate[1].split(/\s*,\s*|\s+(?:and|e)\s+/i).map(v=>v.match(/^\[([^\[\]]+)\]$/)?.[1]);
      const lette=voci.map(v=>v&&leggiKeyword(v,definizioni));
      if(!lette.length||lette.some(k=>!k||k.reazione)){nonMappati.push({campo:'rules_text',frase:originale,motivo:'Parola chiave condizionata sconosciuta'});continue;}
      paroleCondizionali.push({condizione:{zona:'SCARTI_TURNO',chi:'ALLEATO',minimo:1},parole:lette});
      for(const v of voci)marcatori.push({testo:v,forma:'inline',riconosciuto:true});
      continue;
    }
    // «Choose an enemy unit.» seguita da una frase che usa quella scelta (duello o richiamo invece della morte).
    const scegli=frase.match(/^(?:then |poi )?(?:choose|scegli) (.+)$/i);
    const sceltaLetta=scegli&&bersaglio(scegli[1]);
    if(sceltaLetta&&!sceltaLetta.tutti){
      if(sceltaPendente)nonMappati.push({campo:'rules_text',frase:sceltaPendente.originale,motivo:'Scelta senza un effetto che la usi'});
      sceltaPendente={bersaglio:sceltaLetta,originale};
      continue;
    }
    if(sceltaPendente){
      const {bersaglio:b,originale:sceltaOriginale}=sceltaPendente;
      const duello=/^(?:they deal damage equal to their mights? to each other|si infliggono a vicenda danni pari alla propria forza)$/i.test(frase);
      // Campo di battaglia: «choose a unit. It gains [Shield 2] this combat» (solo un'unità che difende, dove Scudo ha effetto).
      const scudo=frase.match(/^(?:it gains|ottiene) \[(?:shield|scudo) (\d+)\] (?:this combat|in questo scontro)$/i);
      if(scudo&&sceltaPendente.innesco){
        const {innesco:inn,condizione}=sceltaPendente;
        abilita.push({innesco:inn,...(condizione?{condizione}:{}),bersaglio:{...b,ruolo:'DIFENSORE'},
          azioni:[{tipo:'POTENZIA_STATISTICHE',valore:Number(scudo[1]),soloForza:true,fineScontro:true}]});
        sceltaPendente=null;
        continue;
      }
      const richiamo=/^(?:the next time it dies this turn, recall it exhausted instead|la prossima volta che muore in questo turno, richiamala esaurita)$/i.test(frase);
      sceltaPendente=null;
      if((duello||richiamo)&&tipo==='Spell'){
        abilita.push({innesco:'ALLA_GIOCATA',bersaglio:b,azioni:[{tipo:duello?'DUELLO':'RICHIAMO_INVECE_DELLA_MORTE',valore:1}]});
        continue;
      }
      nonMappati.push({campo:'rules_text',frase:sceltaOriginale,motivo:'Scelta senza un effetto che la usi'});
    }
    // Costo aggiuntivo pagato alla giocata: «As an additional cost to play me, (you may) kill a friendly unit».
    const aggiuntivo=frase.match(/^(?:as an additional cost to play (?:me|this), (you may )?(exhaust|kill|destroy) a friendly unit|come costo aggiuntivo per giocare questa carta, (puoi )?(esaurire|distruggere) un['’]unità alleata)$/i);
    const scartoAggiuntivo=frase.match(/^(?:as you play me, (you may )?discard 1 as an additional cost|come costo aggiuntivo per giocare questa carta, (puoi )?scartare 1 carta)$/i);
    if(aggiuntivo||scartoAggiuntivo){
      if(costoAggiuntivo||tipo==='Legend'||tipo==='Battlefield'){nonMappati.push({campo:'rules_text',frase:originale,motivo:'Costo aggiuntivo ripetuto o su una carta non giocabile'});continue;}
      costoAggiuntivo=aggiuntivo?{tipo:costiAggiuntivi[(aggiuntivo[2]??aggiuntivo[4]).toLowerCase()],facoltativo:!!(aggiuntivo[1]??aggiuntivo[3])}:
        {tipo:'SCARTA_CARTE',facoltativo:!!(scartoAggiuntivo[1]??scartoAggiuntivo[2])};
      continue;
    }
    // «If you do, …» / «Otherwise, …»: effetto legato al costo aggiuntivo facoltativo appena letto.
    const esitoCosto=frase.match(/^(?:(if you do|se lo fai|se lo paghi)|(otherwise|altrimenti)),\s*/i);
    let seCostoPagato;
    if(esitoCosto){
      if(!costoAggiuntivo?.facoltativo){nonMappati.push({campo:'rules_text',frase:originale,motivo:'Esito di un costo aggiuntivo facoltativo assente'});continue;}
      frase=frase.slice(esitoCosto[0].length);
      const riduzione=frase.match(/^(?:reduce my cost by|riduci il mio costo di) (\d+) (?:energy|energia)$/i);
      if(riduzione&&esitoCosto[1]){costoAggiuntivo.riduzione=Number(riduzione[1]);continue;}
      seCostoPagato=!!esitoCosto[1];
    }
    // «Its controller draws 2»: istruzione legata all'effetto precedente su una sola unità; pesca chi la controllava,
    // solo se l'effetto precedente si è applicato (regola 359.3.e.14).
    const alControllore=frase.match(/^(?:its controller draws|il suo controllore pesca) (\d+)(?: cards?| cart[ae])?$/i);
    if(alControllore){
      const prima=abilita.at(-1);
      if(!prima||!['UNITA_ALLEATA','UNITA_NEMICA','QUALSIASI_UNITA'].includes(prima.bersaglio?.tipo)||prima.bersaglio.tutti||prima.bersaglio.finoA){
        nonMappati.push({campo:'rules_text',frase:originale,motivo:'«Il suo controllore pesca» senza un effetto precedente su una sola unità'});continue;
      }
      abilita.push({innesco:prima.innesco,bersaglio:{tipo:'NESSUNO'},azioni:[{tipo:'PESCA_CARTE',valore:Number(alControllore[1]),alControllore:true}]});
      continue;
    }
    // «If this kills it, …»: si applica solo se il bersaglio dell'effetto precedente è morto davvero.
    const uccide=frase.match(/^(?:if this kills it|se questo la uccide|se così muore),\s*/i);
    if(uccide){
      const prima=abilita.at(-1);
      if(!prima||!['SE_STESSO','UNITA_ALLEATA','UNITA_NEMICA','QUALSIASI_UNITA'].includes(prima.bersaglio?.tipo)||prima.bersaglio.tutti||prima.bersaglio.finoA){
        nonMappati.push({campo:'rules_text',frase:originale,motivo:'«Se la uccide» senza un effetto precedente su una sola unità'});continue;
      }
      frase=frase.slice(uccide[0].length);
    }
    const legame={...(seCostoPagato===undefined?{}:{seCostoPagato}),...(uccide?{seUcciso:true}:{})};
    // Controllato dopo i marcatori, così vale anche per «[Marcatore] (promemoria) I enter ready».
    if(['Unit','Champion'].includes(tipo)&&/^(?:i enter ready|entro pront[ao])$/i.test(frase)){
      aggiungi('RAPIDO','rules_text',originale);
      continue;
    }
    const soloKeyword=leggiKeyword(frase,definizioni);
    if(soloKeyword){aggiungi(frase,'rules_text');continue;}
    const soglia=frase.match(/^when you play a spell (?:with a printed cost of|that costs) (\d+) energy or more\s*[:,]\s*/i);
    const costoMin=soglia?{costoMinIncantesimo:Number(soglia[1])}:{};
    const prefisso=prefissi.find(([re])=>re.test(frase));
    const testoPrefisso=prefisso?frase.match(prefisso[0])[0]:'';
    if(inneschiTag.size>1||inneschiTag.size&&(attivazione||soglia||prefisso)){
      nonMappati.push({campo:'rules_text',frase:originale,motivo:'Innesco indicato più volte'});
      continue;
    }
    let innesco=attivazione?'ATTIVAZIONE':soglia?'AL_LANCIO_INCANTESIMO':prefisso?.[1]??[...inneschiTag][0]??(tipo==='Spell'?'ALLA_GIOCATA':null);
    if(attivazione)frase=attivazione.testo;
    else if(soglia)frase=frase.slice(soglia[0].length);
    else if(prefisso)frase=frase.replace(prefisso[0],'');
    const versoCampo=prefisso?.[1]==='AL_MOVIMENTO'&&/battlefield|campo/i.test(testoPrefisso);
    // «While I'm at a battlefield, …» senza altro innesco: aura attiva solo mentre l'unità è su un campo.
    const inCampo=!innesco&&['Unit','Champion'].includes(tipo)&&frase.match(/^(?:while i(?:'m| am) at a battlefield|mentre sono su un campo(?: di battaglia)?)\s*,\s*/i);
    if(inCampo){frase=frase.slice(inCampo[0].length);innesco='AURA_PASSIVA';}
    let filtriStatici, condizioneStatica;
    if(!innesco&&['Unit','Champion','Legend','Gear','Battlefield'].includes(tipo)){
      const sola=['Unit','Champion'].includes(tipo)&&frase.match(/^(?:while i(?:'m| am) (attacking or defending|attacking|defending) alone|mentre (attacco o difendo|attacco|difendo) da sol[ao])\s*,\s*/i);
      const runeMin=frase.match(/^(?:while you have (\d+)\+ runes|mentre hai almeno (\d+) rune)\s*,\s*/i);
      const alleata=frase.match(/^(?:while an? (?:friendly|allied) unit (attacks|defends) alone, it gets|mentre un['’]unità alleata (attacca|difende) da sola, ottiene) ([+-]\d+) (?:might|forza)$/i);
      const ruolo=v=>/^(?:attacking|attacco|attacks|attacca)$/i.test(v)?'ATTACCANTE':/^(?:defending|difendo|defends|difende)$/i.test(v)?'DIFENSORE':undefined;
      if(sola){
        const r=ruolo(sola[1]??sola[2]);
        filtriStatici={...(r?{ruolo:r}:{inScontro:true}),sola:true};
        frase=frase.slice(sola[0].length);
      } else if(runeMin){
        condizioneStatica={chi:'ALLEATO',zona:'RUNE',minimo:Number(runeMin[1]??runeMin[2])};
        frase=frase.slice(runeMin[0].length);
      } else if(alleata){
        filtriStatici={ruolo:ruolo(alleata[1]??alleata[2]),sola:true};
        frase='friendly units have '+alleata[3]+' might';
      }
      if(leggiStatico(frase))innesco='AURA_PASSIVA';
    }
    const sola=frase.match(/^(?:if i am the only allied unit in this clash|se sono l'unica unità alleata nello scontro attuale)\s*,\s*/i);
    const filtroSola={...(sola?{soloInScontro:true}:{}),...(inCampo||versoCampo?{soloInCampo:true}:{})};
    const segmento=leggiCondizione(sola?frase.slice(sola[0].length):frase);
    if(condizioneStatica)segmento.condizione=condizioneStatica;
    const scelta=segmento.testo.match(/^(?:you may|puoi)\s+/i);
    const facoltativo=scelta?{facoltativo:true}:{};
    let testoAzioni=segmento.testo.slice(scelta?.[0].length??0);
    // Condizione in coda: «… if there is a ready enemy unit here».
    const coda=testoAzioni.match(/\s+(?:if there is an? (ready |exhausted )?(enemy|friendly) unit here|se qui c['’]è un['’]unità (nemica|alleata)( pronta| esaurita)?)$/i);
    if(coda){
      if(segmento.condizione){nonMappati.push({campo:'rules_text',frase:originale,motivo:'Condizione indicata più volte'});continue;}
      const stato=coda[1]??coda[4];
      testoAzioni=testoAzioni.slice(0,coda.index);
      segmento.condizione={chi:/enemy|nemica/i.test(coda[2]??coda[3])?'NEMICO':'ALLEATO',zona:'QUI',minimo:1,
        ...(stato?{pronta:/ready|pronta/i.test(stato)}:{})};
    }
    // Condizione sulla mano in coda: «… if you have one or fewer cards in your hand».
    const codaMano=testoAzioni.match(/\s+(?:if you have (\d+|one|two|three|four|five) or fewer cards? in (?:your )?hand|se hai (\d+|una|due|tre|quattro|cinque) o meno carte in mano)$/i);
    if(codaMano){
      if(segmento.condizione){nonMappati.push({campo:'rules_text',frase:originale,motivo:'Condizione indicata più volte'});continue;}
      const n=(codaMano[1]??codaMano[2]).toLowerCase();
      testoAzioni=testoAzioni.slice(0,codaMano.index);
      segmento.condizione={zona:'MANO',chi:'ALLEATO',massimo:numeri.get(n)??Number(n)};
    }
    // Scelta dentro un innesco («When you defend here, choose a unit.»): la usa la frase successiva.
    const sceltaInnesco=innesco&&innesco!=='AURA_PASSIVA'&&testoAzioni.match(/^(?:choose|scegli) (.+)$/i);
    const bersaglioScelto=sceltaInnesco&&bersaglio(sceltaInnesco[1]);
    if(bersaglioScelto&&!bersaglioScelto.tutti){
      if(sceltaPendente)nonMappati.push({campo:'rules_text',frase:sceltaPendente.originale,motivo:'Scelta senza un effetto che la usi'});
      sceltaPendente={bersaglio:bersaglioScelto,originale,innesco,condizione:segmento.condizione};
      continue;
    }
    // «… at the end of this turn»: l'effetto si risolve alla fine del turno.
    const fineTurno=testoAzioni.match(/\s+(?:at the end of this turn|alla fine di questo turno)$/i);
    if(fineTurno)testoAzioni=testoAzioni.slice(0,fineTurno.index);
    const ctx={pedine,mancanti:[],statico:innesco==='AURA_PASSIVA'};
    const singola=azione(testoAzioni,ctx);
    const gruppo=singola?[singola]:testoAzioni.split(connettivi).map(x=>azione(x,ctx));
    if(filtriStatici)for(const e of gruppo)if(e)e.bersaglio={...e.bersaglio,...filtriStatici};
    if(innesco&&ctx.mancanti.length&&gruppo.some(e=>!e)){
      nonMappati.push({campo:'rules_text',frase:originale,motivo:'Pedina non presente nei dati: '+ctx.mancanti[0]});
      continue;
    }
    if(!innesco||gruppo.some(e=>!e)){
      const annotazioni=[...segmento.testo.matchAll(/\[([^\[\]]+)\]/g)].map(m=>m[1]);
      for(const testo of annotazioni)marcatori.push({testo,forma:'inline',riconosciuto:false});
      nonMappati.push({campo:'rules_text',frase:originale,...(annotazioni.length?{annotazioni}:{}),
        motivo:innesco?'Azione o bersaglio fuori grammatica':'Innesco mancante o sconosciuto'});
      continue;
    }
    if(attivazione){
      const {bersaglio}=gruppo[0];
      if(gruppo.some(e=>JSON.stringify(e.bersaglio)!==JSON.stringify(bersaglio))){
        nonMappati.push({campo:'rules_text',frase:originale,motivo:'Attivazione con bersagli diversi'});
        continue;
      }
      abilita.push({innesco,bersaglio,condizione:segmento.condizione,costo:attivazione.costo,
        ...filtroSola,...facoltativo,esaurisciFonte:attivazione.esaurisciFonte,finestra:attivazioneRapida?'REAZIONE':'PRINCIPALE',azioni:gruppo.flatMap(e=>e.azioni)});
      continue;
    }
    if((segmento.condizione||scelta||sola)&&gruppo.length>1){
      const primo=gruppo[0];
      if(gruppo.some(e=>JSON.stringify(e.bersaglio)!==JSON.stringify(primo.bersaglio))){
        nonMappati.push({campo:'rules_text',frase:originale,motivo:'Condizione o scelta condivisa con bersagli diversi'});
        continue;
      }
      abilita.push({innesco,...costoMin,...filtroSola,...legame,condizione:segmento.condizione,...facoltativo,bersaglio:primo.bersaglio,azioni:gruppo.flatMap(e=>e.azioni)});
      continue;
    }
    if(fineTurno)for(const e of gruppo)e.aFineTurno=true;
    for(const e of gruppo)abilita.push({innesco,...costoMin,...filtroSola,...legame,...(segmento.condizione?{condizione:segmento.condizione}:{}),...facoltativo,...e});
    if(triplo)for(const ab of abilita.slice(inizioTriplo))
      abilita.push({...structuredClone(ab),innesco:'ALLO_SCARTO'},{...structuredClone(ab),innesco:'ALLA_MORTE_UNITA'});
  }
  if(sceltaPendente)nonMappati.push({campo:'rules_text',frase:sceltaPendente.originale,motivo:'Scelta senza un effetto che la usi'});
  return {paroleChiave,effetti:abilita,reazione,nonMappati,marcatori,...(costoAggiuntivo?{costoAggiuntivo}:{}),
    ...(riduzionePerScarti!==undefined?{riduzionePerScarti}:{}),...(campoLibero?{campoLibero}:{}),...(copiaAbilitaEsaurimento?{copiaAbilitaEsaurimento}:{}),...(paroleCondizionali.length?{paroleCondizionali}:{})};
}
