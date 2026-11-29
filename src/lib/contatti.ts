// Modulo contatti: controlli, salvataggio in D1 e invio dell'email a Maria Carla.
//
// L'email parte con Cloudflare Email Routing (binding "send_email" EMAIL):
// - mittente: un indirizzo del dominio (EMAIL_MITTENTE, es. sito@langolodeldecoupage.app);
// - destinatario: EMAIL_DESTINAZIONE, impostato come secret (non nel codice, che è pubblico)
//   e verificato in Email Routing → Destination addresses;
// - "Rispondi" nella posta risponde direttamente a chi ha scritto (Reply-To).

export interface DatiMessaggio {
  nome: string;
  email: string;
  oggetto: string;
  messaggio: string;
  pagina: string | null;
}

export class ErroreModulo extends Error {}

const EMAIL_VALIDA = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;
const unaRiga = (s: string) => s.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Legge e controlla i campi. Restituisce null se è un bot (trappola o invio troppo veloce). */
export function leggiModulo(form: FormData): DatiMessaggio | null {
  const campo = (n: string) => (typeof form.get(n) === 'string' ? (form.get(n) as string) : '');

  if (campo('sito_web').trim() !== '') return null; // campo trappola compilato
  const t = Number(campo('t'));
  if (t && Date.now() - t < 3000) return null;      // compilato in meno di 3 secondi

  const nome = unaRiga(campo('nome')).slice(0, 100);
  const email = unaRiga(campo('email')).slice(0, 200);
  const oggetto = unaRiga(campo('oggetto')).slice(0, 200);
  const messaggio = campo('messaggio').replace(/\r\n?/g, '\n').trim().slice(0, 5000);
  const paginaGrezza = campo('pagina');
  const pagina = paginaGrezza.startsWith('/') ? paginaGrezza.slice(0, 300) : null;

  if (!nome || !email || !oggetto) throw new ErroreModulo('Nome, email e oggetto sono necessari.');
  if (!EMAIL_VALIDA.test(email)) throw new ErroreModulo("L'indirizzo email non sembra corretto.");
  return { nome, email, oggetto, messaggio, pagina };
}

/** Impronta dell'IP del giorno: serve a riconoscere abusi senza conservare l'IP. */
export async function impronta(ip: string): Promise<string> {
  const giorno = new Date().toISOString().slice(0, 10);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${giorno}|${ip}`));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// --- Email (MIME scritto a mano: solo testo, UTF-8)

const b64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};
const intestazione = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const aCapo76 = (s: string) => s.replace(/.{1,76}/g, '$&\r\n');

export function testoEmail(m: DatiMessaggio, sito: string): string {
  return [
    `Nuovo messaggio dal sito ${sito}`,
    '',
    `Nome: ${m.nome}`,
    `Email: ${m.email}`,
    `Oggetto: ${m.oggetto}`,
    m.pagina ? `Inviato dalla pagina: ${new URL(m.pagina, sito).href}` : null,
    '',
    m.messaggio || '(nessun messaggio, solo l\'oggetto)',
    '',
    '—',
    'Per rispondere basta premere "Rispondi": la risposta va direttamente a chi ha scritto.',
  ].filter((r) => r !== null).join('\n');
}

export function emailGrezza(m: DatiMessaggio, mittente: string, destinatario: string, sito: string, id: string): string {
  const dominio = mittente.split('@')[1];
  return [
    `From: ${intestazione("Sito L'Angolo del decoupage")} <${mittente}>`,
    `To: <${destinatario}>`,
    `Reply-To: ${intestazione(m.nome)} <${m.email}>`,
    `Subject: ${intestazione(`Messaggio dal sito: ${m.oggetto}`)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${id}@${dominio}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    aCapo76(b64(testoEmail(m, sito))),
  ].join('\r\n');
}

interface ConfigEmail {
  EMAIL?: { send(messaggio: unknown): Promise<unknown> };
  EMAIL_MITTENTE?: string;
  EMAIL_DESTINAZIONE?: string;
}

/** Invia l'email. Restituisce null se è partita, altrimenti il motivo. */
export async function inviaEmail(env: ConfigEmail, m: DatiMessaggio, sito: string, id: string): Promise<string | null> {
  if (!env.EMAIL || !env.EMAIL_MITTENTE || !env.EMAIL_DESTINAZIONE) return 'invio email non configurato';
  try {
    // "cloudflare:email" esiste solo nel Worker: import dinamico, così il build non lo cerca
    const modulo = 'cloudflare:email';
    const { EmailMessage } = await import(/* @vite-ignore */ modulo);
    const raw = emailGrezza(m, env.EMAIL_MITTENTE, env.EMAIL_DESTINAZIONE, sito, id);
    await env.EMAIL.send(new EmailMessage(env.EMAIL_MITTENTE, env.EMAIL_DESTINAZIONE, raw));
    return null;
  } catch (e) {
    return String((e as Error)?.message ?? e).slice(0, 500);
  }
}
