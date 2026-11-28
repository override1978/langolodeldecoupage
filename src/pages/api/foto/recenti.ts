// GET /api/foto/recenti – ultime 4 foto pubblicate
import type { APIRoute } from 'astro';
import { creaDati } from '../../../lib/dati';
import { json } from '../../../lib/api';

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => json(await creaDati(locals.runtime.env.DB).recenti(4));
