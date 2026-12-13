
/** Esegue le fasi automatiche del motore fino alla prima decisione del giocatore. */
export function iniziaTurno(stato,p,{applicaAzione,mosseLegali,giocatoreDiTurno}){
  const prima=applicaAzione(stato,{tipo:'avanza'},p);
  const s=prima.stato;
  if(prima.errore||s.vincitore!==null||s.turno!==stato.turno||s.fase!=='canalizzazione'||
      s.scelta||s.priorita!==null||giocatoreDiTurno(s)!==p||!mosseLegali(s).some(m=>m.tipo==='avanza'))return prima;
  const seconda=applicaAzione(s,{tipo:'avanza'},p);
  return {...seconda,eventi:[...prima.eventi,...seconda.eventi],
    effettiVisivi:[...prima.effettiVisivi??[],...seconda.effettiVisivi??[]]};
}
