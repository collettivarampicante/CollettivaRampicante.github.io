/* =============================================================================
   TALEE — cestino dello Studio
   -----------------------------------------------------------------------------
   Ciò che si elimina non sparisce davvero: finisce in STUDIO/archivio/cestino/.
     - alberi.json, voci.json, zone.json: le schede eliminate, con la data;
     - media/foto, media/audio: i file spostati dall'archivio.
   Per recuperare qualcosa basta copiarlo a mano dal cestino all'archivio.
   ============================================================================= */
(function () {
    'use strict';

    const ARCHIVIO = 'STUDIO/archivio/';
    const CESTINO = ARCHIVIO + 'cestino/';

    // tipo: 'alberi' | 'voci' | 'zone' · scheda: l'oggetto eliminato
    async function metti(tipo, scheda) {
        const percorso = CESTINO + tipo + '.json';
        let lista = [];
        try { lista = await TALEE.cartella.leggi(percorso, 'json'); } catch (e) { /* cestino ancora vuoto */ }
        if (!Array.isArray(lista)) lista = [];
        lista.push({ ...scheda, eliminatoIl: new Date().toISOString() });
        await TALEE.cartella.scrivi(percorso, lista);
    }

    // Sposta un file dell'archivio nel cestino. percorso: es. 'media/foto/v_abc.jpg'
    async function sposta(percorso) {
        if (!percorso) return;
        try {
            const file = await TALEE.cartella.leggi(ARCHIVIO + percorso, 'blob');
            await TALEE.cartella.scrivi(CESTINO + percorso, file);
            await TALEE.cartella.elimina(ARCHIVIO + percorso);
        } catch (e) {
            console.warn('[cestino]', percorso, e.message);          // file già sparito: niente da spostare
        }
    }

    TALEE.cestino = { metti, sposta };
})();
