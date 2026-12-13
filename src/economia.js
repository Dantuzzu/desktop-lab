export const economia=Object.freeze({
  vittoria:100,
  primaVittoria:100,
  mazzo:1500,
  bustina:400,
  copieMassime:3
});

export function giornoLocale(data=new Date()){
  return [data.getFullYear(),data.getMonth()+1,data.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
}
