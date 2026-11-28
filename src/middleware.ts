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
      : new Response(paginaNonAutorizzata(), { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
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

function paginaNonAutorizzata(): string {
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Area riservata</title>
<style>body{font:18px/1.6 system-ui,sans-serif;background:#F2EEE7;color:#2B2622;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px}
main{max-width:30em;background:#fff;border-radius:20px;padding:32px}a{color:#7E3820}</style></head>
<body><main><h1>Area riservata</h1><p>Per entrare serve l'accesso con la tua email. Apri questa pagina dall'indirizzo
<a href="https://langolodeldecoupage.app/admin">langolodeldecoupage.app/admin</a> e segui le istruzioni.</p>
<p><a href="/">Torna al sito</a></p></main></body></html>`;
}
