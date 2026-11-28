// Verifica dell'accesso alla gestione.
//
// Cloudflare Access protegge /admin e /api/admin sul dominio, ma il Worker risponde
// anche su *.workers.dev, dove Access non c'è: quindi il Worker controlla da sé il
// token firmato (header Cf-Access-Jwt-Assertion) con le chiavi pubbliche di Access.

import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface ConfigAccesso {
  ACCESS_TEAM_DOMAIN?: string; // es. https://angolo.cloudflareaccess.com
  ACCESS_AUD?: string;         // "Application Audience (AUD) Tag" dell'applicazione Access
  ADMIN_SVILUPPO?: string;     // "1" solo in locale (.dev.vars): salta il controllo
}

const chiavi = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/** Restituisce l'email di chi è entrato, oppure null se l'accesso non è valido. */
export async function verificaAccesso(request: Request, env: ConfigAccesso): Promise<string | null> {
  if (env.ADMIN_SVILUPPO === '1') return 'sviluppo@localhost';

  const team = env.ACCESS_TEAM_DOMAIN?.replace(/\/$/, '');
  const aud = env.ACCESS_AUD;
  if (!team || !aud) return null; // Access non ancora configurato: nessuno entra

  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return null;

  let jwks = chiavi.get(team);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${team}/cdn-cgi/access/certs`));
    chiavi.set(team, jwks);
  }

  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: team, audience: aud });
    return typeof payload.email === 'string' ? payload.email : null;
  } catch {
    return null;
  }
}

/** Le richieste che modificano dati devono arrivare dalle pagine del sito stesso. */
export function stessaOrigine(request: Request): boolean {
  const origine = request.headers.get('Origin');
  return !!origine && origine === new URL(request.url).origin;
}
