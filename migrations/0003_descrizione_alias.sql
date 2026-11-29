-- Descrizione facoltativa di ogni lavoro (una o due frasi, mostrata nella scheda).
ALTER TABLE foto ADD COLUMN descrizione TEXT;

-- Vecchi indirizzi delle foto: quando cambia il titolo o la categoria, l'indirizzo
-- /lavori/{categoria}/{foto} cambia. Quello vecchio resta qui e rimanda al nuovo (301),
-- così i link già condivisi (Facebook, WhatsApp, Google) continuano a funzionare.
CREATE TABLE foto_alias (
  categoria_slug TEXT NOT NULL,
  slug           TEXT NOT NULL,
  foto_id        TEXT NOT NULL REFERENCES foto(id) ON DELETE CASCADE,
  creato_il      TEXT NOT NULL,
  PRIMARY KEY (categoria_slug, slug)
);
