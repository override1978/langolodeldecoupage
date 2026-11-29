// Modello dati (vedi hand-off, "Modello dati e architettura")

export interface Categoria {
  id: string;
  slug: string;              // unico, per l'URL /lavori/{slug}
  nome: string;
  descrizione?: string;      // una riga
  copertinaFotoId?: string;  // se vuoto: la foto più recente
  ordine: number;            // posizione in Home
  visibile: boolean;
  primoPianoFino?: string;   // AAAA-MM-GG incluso: fino a quel giorno la categoria è in primo piano in Home
  primoPianoMessaggio?: string; // testo della fascia in Home (facoltativo)
}

export type Disponibilita = 'disponibile' | 'su-richiesta';

export interface VariantiFoto {
  s400: string;
  s1200: string;
  s2400: string;
}

export interface Foto {
  id: string;
  categoriaId: string | null;    // null = "Senza categoria"
  categoriaSlug: string | null;  // letti insieme alla foto (JOIN), per link e testi alternativi
  categoriaNome: string | null;
  slug: string;              // unico nella categoria: /lavori/{categoria}/{slug}
  titolo?: string;           // usato anche come testo alternativo
  descrizione?: string;      // una o due frasi, nella scheda del lavoro
  disponibilita?: Disponibilita; // assente = solo vetrina
  varianti: VariantiFoto;
  larghezza: number;
  altezza: number;
  inEvidenza: boolean;       // candidata al collage della Home
  miPiace: number;           // cuori ricevuti
  ordine: number;
  pubblicataIl: string;      // ISO 8601
}

export interface CategoriaConCopertina extends Categoria {
  copertina?: Foto;
  numeroFoto: number;
  inPrimoPiano: boolean;
}
