-- "Mi piace" (cuore) sui lavori: niente account, niente cookie.
ALTER TABLE foto ADD COLUMN mi_piace INTEGER NOT NULL DEFAULT 0;

-- Un voto per foto per impronta (IP + giorno, mai l'IP in chiaro): ferma i clic ripetuti.
CREATE TABLE mi_piace_voti (
  foto_id       TEXT NOT NULL REFERENCES foto(id) ON DELETE CASCADE,
  mittente_hash TEXT NOT NULL,
  PRIMARY KEY (foto_id, mittente_hash)
);
