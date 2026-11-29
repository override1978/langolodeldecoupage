-- Testi del sito modificabili dalla Gestione (Home, Chi sono) e foto di Maria Carla.
-- Se una chiave manca, il sito usa il testo predefinito scritto in src/lib/testi.ts.
CREATE TABLE testi (
  chiave        TEXT PRIMARY KEY,
  valore        TEXT NOT NULL,
  aggiornato_il TEXT NOT NULL
);
