
import test from 'node:test';
import assert from 'node:assert/strict';
import {destinazioniTrascinamento,destinazioniUnita,ritmoBot,cartaVistaNellaScelta,centriPuntamento} from '../src/effetti.js';
import {arte,arteCarta,immagineSicura} from '../src/art.js';

test('la stessa scheda genera la stessa illustrazione vettoriale locale',()=>{
  const carta={id:'a',nome:'Guardiana',tipo:'Unit',domini:['Order'],sottotipi:['Spirito']};
  const illustrazione=arte(carta);
  assert.equal(arte(structuredClone(carta)),illustrazione);
  assert.match(illustrazione,/^<svg /);
  assert.doesNotMatch(illustrazione,/<image|href=|https?:/);
});

test('nome, dominio, tipo, sottotipi e identificativo variano l’illustrazione',()=>{
  const carta={id:'a',nome:'Guardiana',tipo:'Unit',domini:['Order'],sottotipi:['Spirito']};
  for(const modifica of [{id:'b'},{nome:'Esploratrice'},{tipo:'Champion'},{domini:['Chaos']},{sottotipi:['Fatato']}]){
    assert.notEqual(arte({...carta,...modifica}),arte(carta));
  }
});

test('le composizioni distinguono attacchi, reazioni, ritratti, poro e costrutti',()=>{
  const base={id:'a',nome:'Velo',tipo:'Spell',domini:['Mind']};
  const esempi=[
    [{nome:'Falling Comet'},'meteora'],[{nome:'Firestorm'},'sciame'],[{nome:'Final Spark'},'prisma'],
    [{reazione:true},'intercetto'],[{nome:'Lux - Illuminated',tipo:'Champion'},'incantatrice-santuario'],
    [{tipo:'Unit',sottotipi:['Poro']},'poro-neve'],[{tipo:'Unit',sottotipi:['Mech']},'costrutto-officina']
  ];
  for(const [modifica,composizione] of esempi){
    assert.ok(arte({...base,...modifica}).includes('data-composizione="'+composizione+'"'),composizione);
  }
});

test('le carte Mente del mazzo di Lux hanno inquadrature distinte',()=>{
  const base={id:'a',tipo:'Spell',domini:['Mind']};
  const esempi=[
    [{nome:'Lux - Illuminated',tipo:'Champion'},'ritratto-in-controluce'],
    [{nome:'Lecturing Yordle',tipo:'Unit'},'biblioteca'],
    [{nome:'Daring Poro',tipo:'Unit',sottotipi:['Poro']},'creatura-in-primo-piano'],
    [{nome:'Falling Comet'},'cielo-incendiato'],
    [{nome:'Final Spark'},'raggi-obliqui'],
    [{nome:'Stupefy',reazione:true},'scudo-in-prospettiva']
  ];
  for(const [modifica,inquadratura] of esempi){
    assert.ok(arte({...base,...modifica}).includes('data-inquadratura="'+inquadratura+'"'),inquadratura);
  }
});

test('le immagini accettano solo stampe del catalogo autorizzato o file della cartella locale',()=>{
  const base='https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/abc123-744x1039.png';
  assert.equal(immagineSicura(base+'?accountingTag=RB'),base);
  assert.equal(immagineSicura('/illustrazioni/scout.webp'),'/illustrazioni/scout.webp');
  const rifiutati=['//cmsassets.rgpub.io/a.png','https://cmsassets.rgpub.io.effettivo.invalid/a.png',
    'https://cmsassets.rgpub.io/altro.png','/illustrazioni/../README.md','/illustrazioni/disegno.svg',
    'javascript:alert(1)','data:image/svg+xml,<svg/>',base.replace('https','http'),base.replace('/sanity','/clienti')];
  for(const url of rifiutati)assert.equal(immagineSicura(url),null,url);
  const c={id:'a',nome:'Guardiana',tipo:'Unit',domini:['Order']};
  assert.doesNotMatch(arteCarta({...c,artworkUrl:'https://esempio.invalid/carta.png'}),/<img /);
  const fronte=arteCarta({...c,artworkUrl:base});
  assert.match(fronte,/<svg /);
  assert.match(fronte,/<img .*referrerpolicy="no-referrer"/);
});

test('il collaudo ha tavole distinte e alterna le copie di unità e reazioni',()=>{
  const base={set:'test',domini:['Fury']};
  const tavola=(tipo,variante)=>arteCarta({...base,tipo},variante).match(/data-tavola="(\d+)"/)?.[1];
  const schede=['Legend','Champion','Unit','Spell','Rune'].map(tipo=>tavola(tipo,0));
  assert.equal(new Set(schede).size,5);
  assert.ok(schede.every(Boolean));
  for(const tipo of ['Unit','Spell']){
    assert.notEqual(tavola(tipo,0),tavola(tipo,1));
    assert.equal(tavola(tipo,0),tavola(tipo,2));
  }
});

test('le nuove schede senza immagini hanno riserve deterministiche e distinte',()=>{
  const tipi=['Unit','Champion','Legend','Gear','Spell','Rune','Battlefield'];
  const future=tipi.flatMap(tipo=>Array.from({length:12},(_,n)=>({
    id:tipo+n,nome:'Scheda futura '+n,tipo,domini:['Calm'],artworkUrl:'https://esempio.invalid/carta.png'
  })));
  const illustrazioni=future.map(arte);
  assert.equal(new Set(illustrazioni).size,future.length);
  assert.ok(new Set(illustrazioni.map(svg=>svg.match(/data-composizione="([^"]+)"/)[1])).size>=7);
  for(const carta of future){
    assert.doesNotMatch(arteCarta(carta),/<img /);
    assert.equal(arte(carta),arte({...carta}));
  }
});

test('il trascinamento conserva le varianti legali e separa base, campi e catena',()=>{
  const base={tipo:'gioca',indice:0};
  const campo={...base,pos:1};
  const nascondi={tipo:'nascondi',indice:0,pos:1};
  const Accelera={...base,accelera:true};
  const estranee=[{...base,indice:2},{tipo:'gioca',nascosta:1},{tipo:'scegli',indice:0}];
  const mosse=[base,campo,nascondi,Accelera,...estranee];
  assert.deepEqual([...destinazioniTrascinamento(mosse,0,'Unit')],[
    ['base',[base,Accelera]],['campo:1',[campo,nascondi]]
  ]);
  assert.deepEqual([...destinazioniTrascinamento([base,...estranee],0,'Spell')],[['catena',[base]]]);
  assert.equal(destinazioniTrascinamento(estranee,0,'Spell').size,0);
});

test('il trascinamento delle unità espone soltanto gli spostamenti autorizzati',()=>{
  const lega={tipo:'salpa',uid:'u1',pos:2};
  assert.deepEqual([...destinazioniUnita([lega,{tipo:'salpa',uid:'u2',pos:0},{tipo:'scegli',uid:'u1',pos:1}],'u1')],[
    ['campo:2',[lega]]
  ]);
});

test('il bot lascia più tempo per leggere gli esiti e la catena',()=>{
  const tavolo={catena:[],scelta:null};
  assert.ok(ritmoBot(tavolo,2)>ritmoBot(tavolo,0));
  assert.ok(ritmoBot({...tavolo,catena:[{}]},2)>ritmoBot(tavolo,2));
});

test('l’anteprima di Visione espone la prima carta soltanto a chi sceglie',()=>{
  const s={giocatori:[{mazzo:['segreta']},{mazzo:['altra']}],scelta:{p:0,job:{a:{azioni:[{tipo:'VISIONE'}]},f:{id:'fonte'}}}};
  assert.equal(cartaVistaNellaScelta(s,0),'segreta');
  assert.equal(cartaVistaNellaScelta(s,1),null);
  assert.equal(cartaVistaNellaScelta({...s,scelta:null},0),null);
});

test('la freccia collega due carte e viene omessa senza una destinazione',()=>{
  const carta=(left,top)=>({getBoundingClientRect:()=>({left,top,width:20,height:30})});
  const a=carta(10,20),b=carta(90,110);
  assert.deepEqual(centriPuntamento(a,b),{a:{x:20,y:35},b:{x:100,y:125}});
  assert.equal(centriPuntamento(a,null),null);
  assert.equal(centriPuntamento(a,a),null);
});
