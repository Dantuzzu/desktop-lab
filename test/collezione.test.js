import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {economia,giornoLocale} from '../src/economia.js';
import {creaProfilo,registraEsito} from '../src/profilo.js';
import {accreditaCarte,accreditaMazzi,collezioneVuota,contenutoMazzo,copiePossedute,forgiaCarta,raritaDi} from '../src/collezione.js';
import {acquistaMazzo,offertePer,riscattaIniziale} from '../src/negozio.js';
import {preparaDati} from '../src/data/carica.js';

test('la prima vittoria per giorno locale vale due euro e la partita conclusa conta una volta',()=>{
  const mattina=new Date(2026,11,13,0,1);
  const sera=new Date(2026,11,13,23,59);
  const domani=new Date(2026,11,14,0,1);
  assert.equal(giornoLocale(mattina),'2026-12-13');
  assert.equal(giornoLocale(sera),'2026-12-13');
  const esito={id:'a',avversario:'Bot',vincitore:0,data:mattina};
  const base=creaProfilo('Ada');
  assert.equal(registraEsito(base,{...esito,tutorial:true}),base);
  assert.equal(registraEsito(base,{...esito,vincitore:null}),base);
  const perso=registraEsito(base,{...esito,id:'persa',vincitore:1});
  assert.equal(perso.saldo,0);
  const prima=registraEsito(perso,esito);
  const riletto=JSON.parse(JSON.stringify(prima));
  const seconda=registraEsito(riletto,{...esito,id:'b',data:sera});
  assert.equal(registraEsito(seconda,{...esito,data:domani}),seconda);
  const nuova=registraEsito(seconda,{...esito,id:'c',data:domani});
  assert.deepEqual(nuova.risultati.map(r=>r.premio),[0,200,100,200]);
  assert.equal(nuova.saldo,500);
});

const carte={
  l:{id:'l',rarita:'Epic'},c:{id:'c',rarita:'Rare'},u:{id:'u',rarita:'Uncommon'},
  r:{id:'r',rarita:'Common'},b:{id:'b',rarita:'Mythic'},n:{id:'n',rarita:'Rare'}
};
const primo={legend:'l',champion:'c',main:{c:2,u:3},rune:{r:12},campi:['b']};
const secondo={legend:'l',champion:'c',main:{u:3},rune:{r:12},campi:['b']};
const offerte=[
  {id:'primo',prezzo:economia.mazzo,contenuto:contenutoMazzo(primo,carte)},
  {id:'secondo',prezzo:economia.mazzo,contenuto:contenutoMazzo(secondo,carte)}
];
const base={saldo:0,mazzi:[],iniziale:null,collezione:collezioneVuota()};

test('riscatto e acquisto accreditano mazzo, Leggenda, Campione, rune e campi con tetto a tre',()=>{
  const gratuito=riscattaIniziale(base,'primo',offerte);
  assert.equal(gratuito.saldo,0);
  assert.deepEqual(gratuito.collezione.copie,{l:1,c:3,u:3,r:3,b:1});
  assert.equal(gratuito.collezione.jolly.comune,9);
  const comprato=acquistaMazzo({...gratuito,saldo:1500},'secondo',offerte);
  assert.equal(comprato.saldo,0);
  assert.deepEqual(comprato.collezione.jolly,{comune:21,nonComune:3,rara:1,epica:0});
  assert.deepEqual(comprato.collezione.mazziAccreditati,['primo','secondo']);
  assert.throws(()=>acquistaMazzo({...gratuito,saldo:1499},'secondo',offerte),/saldo/);
});

test('la collezione assegna i mazzi già posseduti una sola volta e conserva la forgiatura dopo il riavvio',()=>{
  const prima={saldo:500,iniziale:'primo',mazzi:['primo','secondo']};
  const inizializzato=accreditaMazzi(prima,offerte);
  const forgiata=forgiaCarta(inizializzato.collezione,carte.n);
  assert.equal(copiePossedute(forgiata,'n'),1);
  assert.equal(forgiata.jolly.rara,0);
  assert.equal(inizializzato.collezione.jolly.rara,1);
  assert.throws(()=>forgiaCarta(forgiata,carte.n),/Jolly/);
  assert.throws(()=>forgiaCarta(forgiata,carte.c),/tre copie/);
  const riletto=JSON.parse(JSON.stringify({...inizializzato,collezione:forgiata}));
  assert.equal(accreditaMazzi(riletto,offerte),riletto);
  assert.equal(copiePossedute(riletto.collezione,'n'),1);
});

test('l’accredito generico supporta nuove carte e accumula gli eccessi nella rarità corretta',()=>{
  const nuovo={id:'nuova',rarity:'Mitica'};
  const rarita=raritaDi(nuovo);
  assert.equal(rarita,'epica');
  const risultato=accreditaCarte(collezioneVuota(),[{id:nuovo.id,copie:5,rarita}]);
  assert.equal(copiePossedute(risultato,nuovo.id),3);
  assert.equal(risultato.jolly.epica,2);
  assert.equal(raritaDi({}), 'comune');
  assert.equal(economia.bustina,400);
});

const file=new URL('../user-output/precon-completi.json',import.meta.url);
test('tutti i precostruiti reali costano quindici euro e accreditano tutte le copie previste',{skip:!existsSync(file)},()=>{
  const dati=preparaDati(JSON.parse(readFileSync(file,'utf8')));
  const vetrina=offertePer(dati.mazzi,dati.carte);
  assert.equal(vetrina.length,6);
  for(const offerta of vetrina){
    assert.equal(offerta.prezzo,1500);
    const profilo=riscattaIniziale(base,offerta.id,vetrina);
    assert.equal(profilo.collezione.mazziAccreditati.length,1);
    assert.deepEqual(profilo.collezione.jolly,{comune:6,nonComune:0,rara:0,epica:0});
    const somma=Object.values(profilo.collezione.copie).reduce((a,b)=>a+b,0)+
      Object.values(profilo.collezione.jolly).reduce((a,b)=>a+b,0);
    assert.equal(somma,53+offerta.mazzo.campi.length);
  }
});
