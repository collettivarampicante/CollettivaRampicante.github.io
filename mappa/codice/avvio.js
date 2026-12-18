/* =============================================================================
   TALEE — avvio
   -----------------------------------------------------------------------------
   Ordine: (Studio) controllo della cartella → intro → mappa.
   Nello Studio la mappa si apre solo con la cartella TALEE collegata:
   senza, non si potrebbe salvare nulla.
   ============================================================================= */
(function () {
    'use strict';

    const { avviso } = TALEE.u;

    // Nello Studio, a cartella collegata: aggiorna l'elenco delle foto dell'intro.
    async function aggiornaFoto(intro) {
        try {
            const { voci, cambiata } = await TALEE.fotoIntro.aggiorna();
            if (cambiata) intro.usaFoto(voci);
        } catch (e) {
            console.warn('[foto intro]', e);
        }
    }

    // Alberi, zone e voci del progetto (nello Studio servono la cartella collegata).
    // Le zone arrivano prima degli alberi: così ogni talea trova già il suo box.
    async function caricaProgetto() {
        TALEE.voci.pronte();
        await TALEE.zone.pronte();
        TALEE.alberi.pronti();
    }

    async function avvia() {
        // La mappa si prepara subito, sotto l'intro: i dati arrivano mentre si guardano le foto.
        TALEE.interfaccia.crea();
        TALEE.pannelli.crea();
        if (TALEE.STUDIO) { TALEE.moduloVoce.crea(); TALEE.pianta.crea(); }
        TALEE.mappaCitta.crea();

        if (TALEE.STUDIO) await TALEE.cartella.prepara();
        else caricaProgetto();

        // Aperta dall'anteprima del sito (indirizzo con ?mappa): niente intro, si entra subito nella mappa.
        if (!TALEE.STUDIO && new URLSearchParams(location.search).has('mappa')) {
            TALEE.mappaCitta.entra();
            return;
        }

        const intro = TALEE.intro.mostra();
        const collegata = () => TALEE.cartella.stato() === 'collegata';

        if (TALEE.STUDIO) {
            if (collegata()) { aggiornaFoto(intro); caricaProgetto(); }
            else intro.notaCartella(true);
            if (TALEE.cartella.stato() === 'non-supportato') avviso('Lo Studio funziona con Chrome o Edge.', 'errore');
        }

        intro.pulsante.addEventListener('click', async () => {
            if (TALEE.STUDIO && !collegata()) {
                try {
                    await TALEE.cartella.collega();
                    intro.notaCartella(false);
                    aggiornaFoto(intro);
                    caricaProgetto();
                } catch (e) {
                    avviso(e.name === 'AbortError' ? 'Senza la cartella TALEE lo Studio non può salvare.' : e.message, 'errore');
                    return;
                }
            }
            TALEE.mappaCitta.entra();      // la mappa si muove mentre i frammenti si chiudono
            intro.esci();
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avvia);
    else avvia();
})();
