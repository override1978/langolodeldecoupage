// Dati di contatto e testi fissi del sito.
// I campi a null non vengono mostrati finché non si compilano.

export const sito = {
  // true = chiede a Google di non indicizzare il sito (meta noindex). Lanciato il 29/11/2026: false.
  preLancio: false,
  nome: "L'Angolo del decoupage",
  autrice: 'Maria Carla Vallino',
  luogo: 'Saluggia (VC)',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Saluggia%20VC',
  telefono: '328 6615269',
  // Inoltrato da Cloudflare Email Routing alla casella verificata di Maria Carla.
  email: 'mariacarlavallino@langolodeldecoupage.app' as string | null,
  facebookUrl: null as string | null, // DA COMPILARE
  flickrUrl: null as string | null,   // DA COMPILARE (o togliere, decide Maria Carla)
};
