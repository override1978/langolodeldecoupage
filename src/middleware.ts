// Protegge la gestione: /admin e /api/admin/*
import { defineMiddleware } from 'astro:middleware';
import { verificaAccesso, stessaOrigine } from './lib/accesso';

const AREA = /^\/(admin|api\/admin)(\/|$)/;

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  if (!AREA.test(pathname)) return next();

  const env = context.locals.runtime.env;
  const email = await verificaAccesso(context.request, env);
  const api = pathname.startsWith('/api/');

  if (!email) {
    return api
      ? Response.json({ errore: 'Accesso non autorizzato' }, { status: 401 })
      : new Response(paginaNonAutorizzata(motivo(context.request, env)), { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }

  if (api && context.request.method !== 'GET' && !stessaOrigine(context.request)) {
    return Response.json({ errore: 'Richiesta non valida' }, { status: 403 });
  }

  context.locals.utente = email;
  const risposta = await next();
  risposta.headers.set('Cache-Control', 'no-store');
  risposta.headers.set('X-Robots-Tag', 'noindex');
  return risposta;
});

type Motivo = 'non-configurato' | 'altro-indirizzo' | 'non-autorizzato';

function motivo(request: Request, env: { ACCESS_TEAM_DOMAIN?: string; ACCESS_AUD?: string }): Motivo {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return 'non-configurato';
  if (!request.headers.get('Cf-Access-Jwt-Assertion')) return 'altro-indirizzo';
  return 'non-autorizzato';
}

const TESTI: Record<Motivo, string> = {
  'non-configurato': `<p>L'accesso con l'email non è ancora attivo: manca la configurazione di Cloudflare Access.</p>
<p>Appena sarà pronta, aprendo questa pagina ti verrà chiesta l'email e ti arriverà un codice per entrare.</p>`,
  'altro-indirizzo': `<p>La gestione si apre solo dall'indirizzo del sito:</p>
<p><a href="https://langolodeldecoupage.app/admin">langolodeldecoupage.app/admin</a></p>`,
  'non-autorizzato': `<p>Questa email non risulta tra quelle autorizzate, oppure l'accesso è scaduto.</p>
<p><a href="/cdn-cgi/access/logout">Esci e riprova con un'altra email</a></p>`,
};

function paginaNonAutorizzata(m: Motivo): string {
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Area riservata</title>
<style>body{font:18px/1.6 system-ui,sans-serif;background:#F2EEE7;color:#2B2622;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px}
main{max-width:30em;background:#fff;border-radius:20px;padding:32px}a{color:#7E3820}</style></head>
<body><main><h1>Area riservata</h1>${TESTI[m]}
<p><a href="/">Torna al sito</a></p></main></body></html>`;
}
