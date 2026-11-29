// Schermata "Aggiungi nuovi lavori": categoria → foto → Pubblica.
import { ridimensiona, type Varianti } from './ridimensiona';

type Stato = 'attesa' | 'lavoro' | 'fatta' | 'errore';
interface Voce {
  id: string; file: File; stato: Stato; li: HTMLLIElement; url: string;
  varianti?: Promise<Varianti>; // preparata subito se le proposte automatiche sono attive
  proposta?: Promise<void>;
  descrizione?: string;         // proposta dall'AI (modificabile poi in "I tuoi lavori")
}

// Proposte automatiche (Claude): la pagina le attiva solo se il Worker ha la chiave
const AI = document.querySelector<HTMLElement>('.g-passi')?.dataset.ai === '1';

// Una foto alla volta: ridimensionare molte foto insieme mette in crisi i telefoni
let fila: Promise<unknown> = Promise.resolve();
function inFila<T>(lavoro: () => Promise<T>): Promise<T> {
  const p = fila.then(lavoro, lavoro);
  fila = p.catch(() => undefined);
  return p;
}

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const sceltaCat = $<HTMLDivElement>('#scelta-cat');
const elencoFoto = $<HTMLUListElement>('#anteprime');
const pulsante = $<HTMLButtonElement>('#pubblica');
const nota = $<HTMLParagraphElement>('#nota-pubblica');
const esito = $<HTMLDivElement>('#esito');
const voci: Voce[] = [];
let inCorso = false;

// ---------- 1. Categoria ----------

const CHIAVE_ULTIMA = 'gestione:ultima-categoria';
function leggiUltima(): string | null { try { return localStorage.getItem(CHIAVE_ULTIMA); } catch { return null; } }
function salvaUltima(id: string) { try { localStorage.setItem(CHIAVE_ULTIMA, id); } catch { /* niente */ } }

function radioCategorie() { return [...sceltaCat.querySelectorAll<HTMLInputElement>('input[name="categoria"]')]; }
function categoriaScelta() { return radioCategorie().find((r) => r.checked); }

{
  const radio = radioCategorie();
  const ultima = leggiUltima();
  (radio.find((r) => r.value === ultima) ?? radio[0])?.click();
  sceltaCat.addEventListener('change', () => { const c = categoriaScelta(); if (c) salvaUltima(c.value); aggiorna(); });
}

const apriNuova = $<HTMLButtonElement>('#apri-nuova');
const boxNuova = $<HTMLDivElement>('#nuova-cat');
const nomeCat = $<HTMLInputElement>('#nome-cat');
const erroreCat = $<HTMLParagraphElement>('#errore-cat');

function mostraNuova(si: boolean) {
  boxNuova.hidden = !si;
  apriNuova.setAttribute('aria-expanded', String(si));
  erroreCat.textContent = '';
  if (si) nomeCat.focus(); else { nomeCat.value = ''; apriNuova.focus(); }
}
apriNuova.addEventListener('click', () => mostraNuova(boxNuova.hidden));
$('#annulla-cat').addEventListener('click', () => mostraNuova(false));
nomeCat.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); creaCategoria(); }
  if (e.key === 'Escape') mostraNuova(false);
});
$('#crea-cat').addEventListener('click', creaCategoria);

async function creaCategoria() {
  const nome = nomeCat.value.trim();
  if (!nome) { erroreCat.textContent = 'Scrivi il nome della categoria.'; nomeCat.focus(); return; }
  const btn = $<HTMLButtonElement>('#crea-cat');
  btn.disabled = true;
  try {
    const r = await fetch('/api/admin/categorie', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nome }),
    });
    const dati = await r.json() as { categoria?: { id: string; nome: string; slug: string }; errore?: string };
    if (!r.ok || !dati.categoria) throw new Error(dati.errore ?? 'Non è stato possibile creare la categoria.');
    const c = dati.categoria;

    const label = document.createElement('label');
    label.className = 'chip-radio';
    label.innerHTML = '<input type="radio" name="categoria"><span></span>';
    const input = label.querySelector('input')!;
    input.value = c.id; input.dataset.nome = c.nome; input.dataset.slug = c.slug;
    label.querySelector('span')!.textContent = c.nome;
    sceltaCat.insertBefore(label, apriNuova);

    aggiungiAElenco(c);
    boxNuova.hidden = true; nomeCat.value = ''; apriNuova.setAttribute('aria-expanded', 'false');
    input.click(); input.focus();
  } catch (e) {
    erroreCat.textContent = (e as Error).message;
  } finally {
    btn.disabled = false;
  }
}

function aggiungiAElenco(c: { id: string; nome: string; slug: string }) {
  const li = document.createElement('li');
  li.dataset.id = c.id;
  li.innerHTML = `<span class="segnaposto" aria-hidden="true"></span>
    <span class="g-categorie__nome"><a></a><span class="muted"><span class="conta">0</span> foto</span></span>
    <span class="badge nuove" hidden></span>`;
  const a = li.querySelector('a')!;
  a.href = `/admin/lavori?categoria=${c.slug}`; a.textContent = c.nome;
  $('#elenco-cat').append(li);
}

// ---------- 2. Foto ----------

for (const id of ['#scegli', '#scatta', '#galleria']) {
  const input = $<HTMLInputElement>(id);
  input.addEventListener('change', () => { aggiungiFile(input.files); input.value = ''; });
}

const zona = $<HTMLDivElement>('#zona');
zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('sopra'); });
zona.addEventListener('dragleave', () => zona.classList.remove('sopra'));
zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('sopra'); aggiungiFile(e.dataTransfer?.files ?? null); });

function eImmagine(f: File) { return f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name); }

function aggiungiFile(files: FileList | null) {
  if (!files) return;
  const scartate = [...files].filter((f) => !eImmagine(f)).length;
  for (const file of [...files].filter(eImmagine)) {
    const id = crypto.randomUUID();
    const url = URL.createObjectURL(file);
    const li = document.createElement('li');
    li.className = 'anteprima';
    li.dataset.stato = 'attesa';
    li.innerHTML = `<img class="anteprima__img" alt="">
      <button type="button" class="anteprima__togli" aria-label="Togli questa foto">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <input class="anteprima__titolo" type="text" maxlength="120" placeholder="Titolo (facoltativo)" aria-label="Titolo della foto (facoltativo)">
      <span class="anteprima__stato" aria-live="polite"></span>`;
    const img = li.querySelector('img')!;
    img.src = url;
    img.onerror = () => { img.removeAttribute('src'); }; // es. HEIC su browser che non lo mostrano: verrà comunque provato
    li.querySelector('.anteprima__togli')!.addEventListener('click', () => togli(id));
    elencoFoto.append(li);
    const voce: Voce = { id, file, stato: 'attesa', li, url };
    voci.push(voce);
    if (AI) avviaProposta(voce);
  }
  if (scartate) mostraEsito(`${scartate === 1 ? 'Un file non è una foto ed è stato saltato' : `${scartate} file non sono foto e sono stati saltati`}.`, true);
  aggiorna();
}

/** Prepara la foto e chiede a Claude titolo e descrizione; riempie il titolo solo se è ancora vuoto. */
function avviaProposta(v: Voce) {
  const campo = v.li.querySelector<HTMLInputElement>('.anteprima__titolo')!;
  campo.placeholder = 'Sto pensando a un titolo…';
  v.varianti = inFila(() => ridimensiona(v.file));
  v.proposta = v.varianti.then(async (r) => {
    const dati = new FormData();
    dati.set('immagine', r.s1200);
    const cat = categoriaScelta();
    if (cat) dati.set('categoriaId', cat.value);
    const risposta = await fetch('/api/admin/proponi', { method: 'POST', body: dati });
    if (!risposta.ok) throw new Error();
    const p = (await risposta.json()) as { titolo: string; descrizione: string };
    if (!campo.value.trim()) campo.value = p.titolo;
    v.descrizione = p.descrizione;
  }).catch(() => undefined).finally(() => { campo.placeholder = 'Titolo (facoltativo)'; });
}

/** Aspetta una promessa al massimo per `ms` millisecondi. */
const alMassimo = (p: Promise<unknown> | undefined, ms: number) =>
  Promise.race([p ?? Promise.resolve(), new Promise((ok) => setTimeout(ok, ms))]);

function togli(id: string) {
  const i = voci.findIndex((v) => v.id === id);
  if (i < 0 || voci[i].stato === 'lavoro') return;
  const [v] = voci.splice(i, 1);
  URL.revokeObjectURL(v.url);
  const prossimo = voci[i]?.li.querySelector<HTMLButtonElement>('.anteprima__togli') ?? pulsante;
  v.li.remove();
  prossimo.focus();
  aggiorna();
}

function impostaStato(v: Voce, stato: Stato, testo: string) {
  v.stato = stato;
  v.li.dataset.stato = stato;
  v.li.querySelector('.anteprima__stato')!.textContent = testo;
  const togliBtn = v.li.querySelector<HTMLButtonElement>('.anteprima__togli')!;
  togliBtn.hidden = stato === 'lavoro';
  v.li.querySelector('.anteprima__riprova')?.remove();
  if (stato === 'errore') {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'anteprima__riprova'; b.textContent = 'Riprova';
    b.addEventListener('click', () => { impostaStato(v, 'attesa', ''); aggiorna(); pubblica(); });
    v.li.append(b);
  }
}

// ---------- 3. Pubblica ----------

function daPubblicare() { return voci.filter((v) => v.stato === 'attesa' || v.stato === 'errore'); }

function aggiorna() {
  const n = daPubblicare().length;
  const cat = categoriaScelta();
  pulsante.disabled = inCorso || n === 0 || !cat;
  pulsante.textContent = inCorso ? 'Pubblicazione in corso…' : n === 0 ? 'Pubblica' : `Pubblica ${n} ${n === 1 ? 'foto' : 'foto'}`;
  nota.textContent = inCorso ? 'Non chiudere questa pagina.'
    : !cat ? 'Scegli una categoria.'
    : n === 0 ? 'Aggiungi almeno una foto.'
    : `Andranno in ${cat.dataset.nome}.`;
}

pulsante.addEventListener('click', pubblica);
window.addEventListener('beforeunload', (e) => { if (inCorso) { e.preventDefault(); e.returnValue = ''; } });

function carica(dati: FormData, v: Voce): Promise<{ foto?: { url: string }; errore?: string; status: number }> {
  return new Promise((ok) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/foto');
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) impostaStato(v, 'lavoro', `Carico… ${Math.round((e.loaded / e.total) * 100)}%`);
    };
    xhr.onload = () => ok({ ...(xhr.response ?? {}), status: xhr.status });
    xhr.onerror = () => ok({ errore: 'Connessione assente o interrotta.', status: 0 });
    xhr.send(dati);
  });
}

async function pubblica() {
  const cat = categoriaScelta();
  const coda = daPubblicare();
  if (inCorso || !cat || coda.length === 0) return;
  inCorso = true;
  esito.hidden = true;
  aggiorna();

  let riuscite = 0;
  for (const v of coda) {
    try {
      impostaStato(v, 'lavoro', 'Preparo la foto…');
      const r = await (v.varianti ?? ridimensiona(v.file)).catch(() => ridimensiona(v.file));
      // se la proposta del titolo sta arrivando, la aspetto un poco
      if (!v.li.querySelector<HTMLInputElement>('.anteprima__titolo')!.value.trim()) await alMassimo(v.proposta, 20_000);
      const dati = new FormData();
      dati.set('categoriaId', cat.value);
      dati.set('titolo', v.li.querySelector<HTMLInputElement>('.anteprima__titolo')!.value);
      if (v.descrizione) dati.set('descrizione', v.descrizione);
      dati.set('larghezza', String(r.larghezza));
      dati.set('altezza', String(r.altezza));
      dati.set('s400', r.s400);
      dati.set('s1200', r.s1200);
      dati.set('s2400', r.s2400);
      impostaStato(v, 'lavoro', 'Carico…');
      const risposta = await carica(dati, v);
      if (risposta.status === 401) throw new Error('Accesso scaduto: ricarica la pagina ed entra di nuovo.');
      if (risposta.status !== 201) throw new Error(risposta.errore ?? 'Non riuscita.');
      impostaStato(v, 'fatta', 'Pubblicata');
      riuscite++;
    } catch (e) {
      impostaStato(v, 'errore', (e as Error).message);
    }
  }

  inCorso = false;
  // le foto pubblicate escono dall'elenco; quelle non riuscite restano con "Riprova"
  for (const v of voci.filter((x) => x.stato === 'fatta')) {
    URL.revokeObjectURL(v.url);
    v.li.remove();
  }
  voci.splice(0, voci.length, ...voci.filter((x) => x.stato !== 'fatta'));
  aggiorna();

  const fallite = voci.filter((v) => v.stato === 'errore').length;
  if (riuscite > 0) {
    aggiornaConteggio(cat.value, riuscite);
    const pagina = `${location.origin}/lavori/${cat.dataset.slug}`;
    mostraEsito(
      `Fatto! ${riuscite} ${riuscite === 1 ? 'foto pubblicata' : 'foto pubblicate'} in ${cat.dataset.nome}.` +
        (fallite ? ` ${fallite} non ${fallite === 1 ? 'è riuscita' : 'sono riuscite'}: puoi riprovare.` : ''),
      false,
      pagina,
    );
  } else if (fallite) {
    mostraEsito('Nessuna foto pubblicata. Controlla i messaggi sotto le foto e premi Riprova.', true);
  }
}

function aggiornaConteggio(categoriaId: string, quante: number) {
  const li = document.querySelector<HTMLLIElement>(`#elenco-cat li[data-id="${CSS.escape(categoriaId)}"]`);
  if (!li) return;
  const conta = li.querySelector('.conta')!;
  conta.textContent = String(Number(conta.textContent) + quante);
  const badge = li.querySelector<HTMLSpanElement>('.nuove')!;
  badge.textContent = `+${Number(badge.textContent?.replace('+', '') || 0) + quante}`;
  badge.hidden = false;
}

function mostraEsito(testo: string, errore: boolean, pagina?: string) {
  esito.className = `g-esito${errore ? ' errore-esito' : ''}`;
  esito.innerHTML = '<p></p>';
  esito.querySelector('p')!.textContent = testo;
  if (pagina) {
    const riga = document.createElement('div');
    riga.className = 'btn-row';
    const vedi = document.createElement('a');
    vedi.className = 'btn btn--primary'; vedi.href = pagina; vedi.target = '_blank'; vedi.rel = 'noopener';
    vedi.textContent = 'Guarda la pagina';
    const fb = document.createElement('a');
    fb.className = 'btn btn--secondary'; fb.target = '_blank'; fb.rel = 'noopener';
    fb.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pagina)}`;
    fb.textContent = 'Condividi su Facebook';
    riga.append(vedi, fb);
    esito.append(riga);
  }
  esito.hidden = false;
  esito.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

aggiorna();
