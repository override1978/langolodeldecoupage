-- Messaggi dal modulo contatti.
-- Vengono salvati sempre, prima dell'invio dell'email: se l'email non parte, il messaggio non si perde.
CREATE TABLE messaggi (
  id            TEXT PRIMARY KEY,
  ricevuto_il   TEXT NOT NULL,              -- ISO 8601
  nome          TEXT NOT NULL,
  email         TEXT NOT NULL,
  oggetto       TEXT NOT NULL,
  messaggio     TEXT,
  pagina        TEXT,                       -- da dove è partito (es. /lavori/natale/presepe)
  mittente_hash TEXT,                       -- impronta dell'IP (non l'IP), per individuare abusi
  email_inviata INTEGER NOT NULL DEFAULT 0, -- 1 = email partita
  errore_invio  TEXT,
  letto         INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX messaggi_recenti ON messaggi (ricevuto_il DESC);
