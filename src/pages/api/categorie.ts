// GET /api/categorie – categorie visibili con copertina, in ordine (quella in primo piano per prima)
import type { APIRoute } from 'astro';
import { creaDati } from '../../lib/dati';
import { json } from '../../lib/api';

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => json(await creaDati(locals.runtime.env.DB).categorie());
