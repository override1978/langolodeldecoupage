-- Schema iniziale: Categoria e Foto (vedi hand-off, "Modello dati")

CREATE TABLE categorie (
  id                    TEXT PRIMARY KEY,
  slug                  TEXT NOT NULL UNIQUE,          -- per l'URL /lavori/{slug}
  nome                  TEXT NOT NULL,
  descrizione           TEXT,                          -- una riga
  copertina_foto_id     TEXT,                          -- se vuoto: la foto più recente
  ordine                INTEGER NOT NULL DEFAULT 0,    -- posizione in Home
  visibile              INTEGER NOT NULL DEFAULT 1,    -- 0 = nascosta senza cancellarla
  primo_piano_fino      TEXT,                          -- AAAA-MM-GG incluso
  primo_piano_messaggio TEXT
);

CREATE TABLE foto (
  id             TEXT PRIMARY KEY,
  categoria_id   TEXT REFERENCES categorie(id) ON DELETE SET NULL, -- NULL = "Senza categoria"
  slug           TEXT NOT NULL,                        -- /lavori/{categoria}/{slug}
  titolo         TEXT,                                 -- usato anche come testo alternativo
  disponibilita  TEXT CHECK (disponibilita IN ('disponibile', 'su-richiesta')),
  chiave_400     TEXT NOT NULL,                        -- chiavi degli oggetti su R2
  chiave_1200    TEXT NOT NULL,
  chiave_2400    TEXT NOT NULL,
  larghezza      INTEGER NOT NULL,
  altezza        INTEGER NOT NULL,
  in_evidenza    INTEGER NOT NULL DEFAULT 0,           -- candidata al collage della Home
  ordine         INTEGER NOT NULL DEFAULT 0,           -- ordine in galleria
  pubblicata_il  TEXT NOT NULL,                        -- ISO 8601, per "Appena aggiunti"
  UNIQUE (categoria_id, slug)
);

CREATE INDEX foto_categoria ON foto (categoria_id, ordine);
CREATE INDEX foto_recenti ON foto (pubblicata_il DESC);
