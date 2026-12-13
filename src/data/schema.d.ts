export type Dominio = 'Fury' | 'Calm' | 'Mind' | 'Body' | 'Order' | 'Chaos';
export type TipoCarta = 'Legend' | 'Champion' | 'Unit' | 'Spell' | 'Gear' | 'Rune' | 'Battlefield';
export type Potere = Partial<Record<Dominio, number>>;
export type ParolaChiave = 'ASSALTO' | 'BARRIERA' | 'RAPIDO' | 'DEVIAZIONE' |
  'MOBILITA' | 'POTENZIA_ALLA_CONQUISTA' | 'PRIMA_LINEA' | 'ACCELERA' | 'RESPINGERE' | 'NASCOSTA' | 'TEMPORANEA';
export type Innesco = 'ATTIVAZIONE' | 'ALLA_GIOCATA' | 'ALL_ATTACCO' | 'ALLA_DIFESA' |
  'ALLA_CONQUISTA_BATTLEFIELD' | 'INIZIO_TURNO_SE_CONTROLLATO' | 'ALLA_MORTE_UNITA' |
  'AL_LANCIO_INCANTESIMO' | 'INIZIO_TURNO' | 'INIZIO_FASE_INIZIALE' | 'FINE_TURNO' | 'AURA_PASSIVA' | 'AL_MOVIMENTO' | 'ALLA_CONQUISTA_GIOCATORE' |
  'ALLO_SCARTO' | 'PRIMA_MORTE_ALLEATA' | 'GIOCATA_TURNO_AVVERSARIO' |
  'CONQUISTA_QUI' | 'TENUTA_QUI' | 'DIFESA_QUI';
export type TipoBersaglio = 'NESSUNO' | 'SE_STESSO' | 'UNITA_ALLEATA' |
  'UNITA_NEMICA' | 'QUALSIASI_UNITA' | 'BATTLEFIELD' | 'GIOCATORE' | 'CARTA_MANO' | 'CARTA_SCARTI';
export type TipoAzione = 'PESCA_CARTE' | 'GUADAGNA_ENERGIA' | 'GUADAGNA_POTERE' |
  'INFLIGGI_DANNI' | 'CURA' | 'POTENZIA_STATISTICHE' | 'INDEBOLISCI_STATISTICHE' |
  'DISTRUGGI_UNITA' | 'RIMBALZA_IN_MANO' | 'SPOSTA_UNITA' | 'RIPRISTINA_CARTA' |
  'ESAURISCI_CARTA' | 'GUADAGNA_PUNTI' | 'CREA_PEDINA' | 'CANALIZZA_RUNE' | 'EVOCA_UNITA' | 'ESILIA_UNITA' |
  'RIDUCI_COSTO_INCANTESIMI' | 'SCARTA_CARTE' | 'ENTRANO_PRONTE' | 'DUELLO' | 'RICHIAMO_INVECE_DELLA_MORTE' |
  'RIPRISTINA_RUNE' | 'RECUPERA_IN_MANO' | 'GIOCA_DAGLI_SCARTI' | 'BONUS_DANNI' |
  'TEMPORANEO' | 'VISIONE' | 'VITTORIA';

export interface AzioneCarta {
  tipo: TipoAzione;
  valore: number;
  dominio?: Dominio;
  temporaneo?: boolean;
  soloForza?: boolean;
  soloSalute?: boolean;
  /** Per INDEBOLISCI_STATISTICHE la forza, per RIDUCI_COSTO_INCANTESIMI il costo, non scendono sotto questo valore. */
  minimo?: number;
  isola?: number;
  carta?: string;
  /** Per GUADAGNA_ENERGIA: energia spendibile solo per giocare incantesimi. */
  soloIncantesimi?: boolean;
  /** Per CREA_PEDINA senza bersaglio: crea le pedine sul campo in cui si trova la fonte, altrimenti nella base. */
  qui?: boolean;
  /** Per CANALIZZA_RUNE: le rune entrano esaurite. */
  esaurite?: boolean;
  /** Per CANALIZZA_RUNE: carte da pescare se non si canalizza alcuna runa. */
  altrimentiPesca?: number;
  /** Applica l'azione solo se il bersaglio è l'unica unità del suo controllore nel proprio luogo. */
  seSola?: boolean;
  valoreDa?: 'COSTO_SCARTATA';
  /** Il potenziamento termina alla chiusura dello scontro. */
  fineScontro?: true;
  /** Stato iniziale della pedina creata. */
  pronta?: true;
  temporanea?: true;
  /** La pesca spetta al controllore del bersaglio dell'effetto precedente. */
  alControllore?: true;
}

export type CondizioneCarta =
  | {chi: 'ALLEATO' | 'NEMICO'; zona?: undefined; minimo: number}
  | {chi: 'ALLEATO' | 'NEMICO'; zona: 'MANO'; massimo: number}
  | {chi: 'ALLEATO' | 'NEMICO'; zona: 'QUI'; minimo: number; pronta?: boolean}
  | {chi: 'ALLEATO' | 'NEMICO'; zona: 'RUNE'; minimo: number}
  | {chi: 'ALLEATO'; zona: 'SCARTI_TURNO' | 'NASCOSTE'; minimo: number};

export interface CostoEffetto {
  costoEnergia?: number;
  costoPotere?: Potere;
  riciclaScarti?: 0 | 1;
}

export interface EffettoCarta {
  innesco: Innesco;
  bersaglio: {
    tipo: TipoBersaglio;
    costoMax?: number;
    /** Forza attuale massima dell'unità bersaglio («3 Might or less»). */
    forzaMax?: number;
    dominio?: Dominio;
    pronto?: boolean;
    controlloCampo?: 'ALLEATO' | 'NEMICO' | 'LIBERO';
    tutti?: boolean;
    finoA?: number;
    inScontro?: boolean;
    /** Solo unità su un campo, escluse quelle alla base. */
    inCampo?: boolean;
    /** Per BATTLEFIELD con CREA_PEDINA: ammette anche la base del controllore (valore -1). */
    base?: boolean;
    /** Esclude la fonte dell'effetto («un'altra unità»). */
    altra?: boolean;
    /** Solo unità nel luogo della fonte, o nel campo indicato dall'innesco di conquista. */
    qui?: boolean;
    /** Solo l'attaccante o il difensore dello scontro in corso. */
    ruolo?: 'ATTACCANTE' | 'DIFENSORE';
    /** Solo unità senza altre unità alleate nel proprio luogo. */
    sola?: boolean;
    /** Filtro per una carta nei propri scarti. */
    tipoCarta?: 'UNITA' | 'INCANTESIMO';
    /** Limita l'effetto collettivo a un singolo campo scelto. */
    unCampo?: boolean;
    /** Per Temporaneo, estende la scelta agli artefatti. */
    oArtefatto?: boolean;
  };
  condizione?: CondizioneCarta;
  facoltativo?: boolean;
  costoMinIncantesimo?: number;
  soloInScontro?: boolean;
  /** L'effetto vale solo mentre la fonte è su un campo. */
  soloInCampo?: boolean;
  esaurisciFonte?: boolean;
  finestra?: 'PRINCIPALE' | 'REAZIONE';
  costo?: CostoEffetto;
  /** Solo per incantesimi con costo aggiuntivo facoltativo: l'effetto vale se il costo è stato pagato (true) o no (false). */
  seCostoPagato?: boolean;
  seUcciso?: boolean;
  ogniGiocatore?: boolean;
  aFineTurno?: boolean;
  daParola?: string;
  azioni: AzioneCarta[];
}

interface CartaBase {
  id: string;
  set: string;
  nome: string;
  titolo?: string;
  sottotipi?: string[];
  domini: Dominio[];
  costoEnergia: number;
  costoPotere: Potere;
  paroleChiave: {tipo: ParolaChiave; valore?: number}[];
  effetti: EffettoCarta[];
  testo: string;
  artworkUrl?: string;
  orientamento?: string;
  rarita?: string;
  varianteGrafica?: string;
  stile?: string;
  reazione?: boolean;
  pedina?: boolean;
  puntiCampo?: number;
  /** Costo pagato al momento della giocata: esaurire o distruggere un'unità alleata, oppure scartare 1 carta. Con «riduzione» il costo in energia scende se lo si paga. */
  costoAggiuntivo?: {tipo: 'ESAURISCI_UNITA' | 'DISTRUGGI_UNITA' | 'SCARTA_CARTE'; facoltativo: boolean; riduzione?: number};
  riduzionePerScarti?: number;
  campoLibero?: true;
  copiaAbilitaEsaurimento?: true;
  paroleDinamiche?: {tipo: ParolaChiave; valore?: number; condizione: CondizioneCarta; etichetta?: string}[];
  paroleCondizionate?: {condizione: CondizioneCarta; nomi: string[]}[];
  etichetteKeyword?: string[];
  noteKeyword?: {nome: string; descrizione?: string; comportamento?: ParolaChiave}[];
  daCompletare?: boolean;
  nonAncoraImplementata?: boolean;
}

export type Carta = CartaBase & (
  | {tipo: 'Unit' | 'Champion'; forza: number; salute: number}
  | {tipo: Exclude<TipoCarta, 'Unit' | 'Champion'>; forza?: never; salute?: never}
);

export interface Mazzo {
  nome: string;
  legend: string;
  champion: string;
  main: Record<string, number>;
  rune: Record<string, number>;
  /** Da uno a tre campi distinti, separati dal mazzo principale. */
  campi?: [string] | [string, string] | [string, string, string];
}

export interface Prodotto extends Mazzo {
  id: string;
  set: string;
  riferimento: string;
}

export interface Formato {
  copieMassime: number;
  /** Tre campi distinti configurati per il tavolo. */
  campi?: [string, string, string];
}

/** Dati normalizzati restituiti da preparaDati. */
export interface DatiPreparati {
  carte: Record<string, Carta>;
  set: Record<string, string>;
  formato: Formato;
  mazzi: Mazzo[];
}

export interface Catalogo {
  carte: Carta[];
  prodotti?: Prodotto[];
  mazzi?: Mazzo[];
  formato?: Partial<Formato>;
}
