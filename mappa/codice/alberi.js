/* =============================================================================
   TALEE — alberi del progetto (dati)
   -----------------------------------------------------------------------------
   STUDIO: si leggono e si salvano in STUDIO/archivio/alberi.json.
           Al primo avvio l'archivio è vuoto: si crea il tiglio di prova.
   ONLINE: si leggono da dati/alberi.json (lo scrive PUBBLICA).

   Ogni albero: { id, specie, descrizione, modello, lng, lat, zona, creatoIl }
   (le talee più vecchie hanno anche "nome": si mostra con titolo()).
   La descrizione è un solo testo; descrizione.js la impagina in sezioni.
   "zona" è l'id della sua zona di dettaglio (zone.js), oppure null:
   in quel caso la talea sta solo sulla mappa della città.
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi;
    const ARCHIVIO = 'STUDIO/archivio/alberi.json';
    const PUBBLICATO = 'dati/alberi.json';

    // Il tiglio di prova (specifica, sezione 6): a Salus Space.
    const PROVA = () => ({
        id: 'tiglio-di-prova',
        specie: 'Tiglio di prova',
        descrizione: '',
        modello: 'tiglio',
        lng: L.ZONE[0].lng, lat: L.ZONE[0].lat,
        zona: L.ZONE[0].id,
        creatoIl: new Date().toISOString(),
    });

    let lista = [];
    const ascoltatori = [];
    let pronti = null;

    async function carica() {
        if (TALEE.STUDIO) {
            try {
                lista = await TALEE.cartella.leggi(ARCHIVIO, 'json');
            } catch (e) {
                lista = [PROVA()];                               // primo avvio
                await TALEE.cartella.scrivi(ARCHIVIO, lista);
            }
        } else {
            try { lista = await TALEE.cartella.leggiPubblico(PUBBLICATO, 'json'); }
            catch (e) { lista = []; }
        }
        if (!Array.isArray(lista)) lista = [];
        ascoltatori.forEach(fn => fn(lista));
        return lista;
    }

    // Solo Studio: salva l'archivio e avvisa chi disegna gli alberi.
    async function salva() {
        await TALEE.cartella.scrivi(ARCHIVIO, lista);
        ascoltatori.forEach(fn => fn(lista));
    }

    // Solo Studio: una talea nuova (Pianta una talea).
    // Prima si aspetta l'archivio: salvare senza averlo letto lo cancellerebbe.
    async function aggiungi(albero) {
        await (pronti = pronti || carica());
        lista.push(albero);
        await salva();
        return albero;
    }

    // Solo Studio: corregge i dati di una talea (campi: specie, descrizione, modello, lng, lat, zona).
    async function modifica(id, campi) {
        const a = lista.find(x => x.id === id);
        if (!a) return null;
        Object.assign(a, campi, { modificatoIl: new Date().toISOString() });
        await salva();
        return a;
    }

    // Solo Studio: la talea va nel cestino (le sue voci le toglie voci.eliminaDi).
    async function elimina(id) {
        const a = lista.find(x => x.id === id);
        if (!a) return;
        await TALEE.cestino.metti('alberi', a);
        lista = lista.filter(x => x !== a);
        await salva();
    }

    TALEE.alberi = {
        // la prima volta carica, poi restituisce sempre la stessa promessa
        pronti: () => (pronti = pronti || carica()),
        lista: () => lista,
        trova: (id) => lista.find(a => a.id === id) || null,
        salva, aggiungi, modifica, elimina,
        // fn(lista) viene chiamata a ogni caricamento o modifica
        quandoCambiano: (fn) => { ascoltatori.push(fn); if (pronti) fn(lista); },
        // il nome da mostrare: la specie (le talee più vecchie avevano anche un "nome")
        titolo: (albero) => albero.specie || albero.nome || 'Talea',
        // la zona della talea (fissa o automatica), oppure null se sta solo sulla città
        zonaDi: (albero) => (albero.zona && TALEE.zone ? TALEE.zone.trova(albero.zona) : null),
    };
})();
