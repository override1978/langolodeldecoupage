// POST /api/contatti: riceve il modulo "Contattami".
// Il messaggio viene sempre salvato in D1; poi si prova a mandarlo per email.
import type { APIRoute } from 'astro';
import { stessaOrigine } from '../../lib/accesso';
import { emailGrezza, ErroreModulo, impronta, inviaEmail, leggiModulo } from '../../lib/contatti';

export const prerender = false;

const risposta = (dati: object, status = 200) =>
  new Response(JSON.stringify(dati), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export const POST: APIRoute = async ({ request, locals, site }) => {
  const env = locals.runtime.env;
  if (!stessaOrigine(request)) return risposta({ errore: 'Richiesta non valida.' }, 403);

  let dati;
  try {
    dati = leggiModulo(await request.formData());
  } catch (e) {
    if (e instanceof ErroreModulo) return risposta({ errore: e.message }, 400);
    return risposta({ errore: 'Richiesta non valida.' }, 400);
  }
  if (!dati) return risposta({ ok: true }); // bot: risposta normale, nessun salvataggio

  // Conta solo i messaggi validi: chi corregge un errore di battitura non viene bloccato
  const ip = request.headers.get('CF-Connecting-IP') ?? 'locale';
  if (env.LIMITE_CONTATTI) {
    const { success } = await env.LIMITE_CONTATTI.limit({ key: ip });
    if (!success) return risposta({ errore: 'Troppi messaggi in poco tempo. Riprova tra un minuto.' }, 429);
  }

  const id = crypto.randomUUID();
  const sito = (site ?? new URL(request.url)).origin;
  await env.DB.prepare(
    `INSERT INTO messaggi (id, ricevuto_il, nome, email, oggetto, messaggio, pagina, mittente_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, new Date().toISOString(), dati.nome, dati.email, dati.oggetto, dati.messaggio || null, dati.pagina, await impronta(ip)).run();

  const errore = await inviaEmail(env, dati, sito, id);
  await env.DB.prepare('UPDATE messaggi SET email_inviata = ?, errore_invio = ? WHERE id = ?')
    .bind(errore ? 0 : 1, errore, id).run();
  if (errore) {
    console.error('Contatti: email non inviata', id, errore);
    if (env.ADMIN_SVILUPPO === '1') console.log(emailGrezza(dati, 'sito@localhost', 'destinatario@localhost', sito, id));
  }

  // Il messaggio è salvato in ogni caso: per chi scrive è arrivato.
  return risposta({ ok: true });
};
