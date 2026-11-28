// Ridimensionamento delle foto nel browser, prima del caricamento.
//
// - Il browser decodifica la foto (JPG, PNG, WebP; HEIC dove il browser lo sa leggere, es. Safari su iPhone)
//   e la disegna già ruotata secondo i dati EXIF.
// - Ne escono tre versioni: lato lungo 400, 1200 e 2400px (mai ingrandite).
// - La nuova codifica non porta con sé nessun dato EXIF, posizione GPS compresa.
// - WebP dove il browser sa produrlo, altrimenti JPEG (Safari non codifica WebP).

export interface Varianti {
  s400: Blob;
  s1200: Blob;
  s2400: Blob;
  larghezza: number; // della versione più grande
  altezza: number;
}

const LATI = { s400: 400, s1200: 1200, s2400: 2400 } as const;
const QUALITA = 0.85;

async function decodifica(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error('Questa foto non si riesce ad aprire. Prova a sceglierla di nuovo o a usare un JPG.');
  } finally {
    // l'immagine resta disegnabile anche dopo la revoca
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function codifica(canvas: HTMLCanvasElement, tipo: string): Promise<Blob | null> {
  return new Promise((ok) => canvas.toBlob(ok, tipo, QUALITA));
}

let tipoScelto: string | undefined;

async function inBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  if (tipoScelto !== 'image/jpeg') {
    const webp = await codifica(canvas, 'image/webp');
    if (webp && webp.type === 'image/webp') { tipoScelto = 'image/webp'; return webp; }
    tipoScelto = 'image/jpeg'; // il browser ha restituito PNG o niente: d'ora in poi JPEG
  }
  const jpeg = await codifica(canvas, 'image/jpeg');
  if (!jpeg) throw new Error('Il browser non è riuscito a preparare la foto.');
  return jpeg;
}

export async function ridimensiona(file: File): Promise<Varianti> {
  const img = await decodifica(file);
  const w0 = img.naturalWidth, h0 = img.naturalHeight;
  if (!w0 || !h0) throw new Error('Questa foto sembra vuota.');

  const risultato = {} as Varianti;
  for (const [nome, lato] of Object.entries(LATI) as [keyof typeof LATI, number][]) {
    const scala = Math.min(1, lato / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scala));
    const h = Math.max(1, Math.round(h0 * scala));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    risultato[nome] = await inBlob(canvas);
    if (nome === 's2400') { risultato.larghezza = w; risultato.altezza = h; }
    canvas.width = canvas.height = 0; // libera memoria (importante sui telefoni)
  }
  return risultato;
}
