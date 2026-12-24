/** Il telefono è senza rete in questo momento? (Per una schermata che deve seguirla nel tempo: `useOnline`.) */
export const senzaRete = () => typeof navigator !== 'undefined' && !navigator.onLine
