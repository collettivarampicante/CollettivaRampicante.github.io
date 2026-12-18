/* =============================================================================
   TALEE — mappa della città
   -----------------------------------------------------------------------------
   Mappa di base CARTO Voyager, con edifici 3D, verde, confini e alberelli
   del censimento entro l'area a fuoco. Si prepara già durante l'intro, così
   a VISUALIZZA LA MAPPA è pronta.
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi, S = TALEE.strati, D = TALEE.datiComunali;

    let map = null, scena = null;

    async function caricaDati() {
        TALEE.interfaccia.caricamento(true);
        S.areaFuoco(map);
        S.zone(map);
        TALEE.box.crea(map);

        const scenaPronta = TALEE.librerie.then(({ THREE }) => {
            scena = TALEE.scena3d.crea(map, THREE);
            map.addLayer(scena.layer);
            S.ordina(map);
            TALEE.alberi3d.registra(scena);                       // sulla città tutti gli alberi
            return scena;
        });

        // Clic: su un albero si apre la sua zona; altrimenti, su una zona, il suo box.
        TALEE.selezione.collega(map, () => scena, (e) => {
            const zona = map.queryRenderedFeatures(e.point, { layers: ['zone'] })[0];
            if (zona) TALEE.box.apri(zona.properties.id);
        });

        // I quattro insiemi non dipendono l'uno dall'altro: partono insieme.
        const esiti = await Promise.allSettled([
            D.confini().then(fc => { S.confini(map, fc); return fc.features.length; }),
            D.verde().then(fc => { S.verde(map, fc); return fc.features.length; }),
            D.edifici().then(fc => { S.edifici(map, fc); return fc.features.length; }),
            Promise.all([scenaPronta, D.alberi()]).then(([s, lista]) => { TALEE.censimento3d.aggiungi(s, lista); return lista.length; }),
        ]);
        TALEE.interfaccia.caricamento(false);

        const [, verde, edifici, alberi] = esiti.map(e => (e.status === 'fulfilled' ? e.value : 0));
        if (!verde && !edifici && !alberi) TALEE.u.avviso('Dati del Comune non disponibili: riprova più tardi.', 'errore');
        console.info(`[TALEE] ${alberi} alberi del Comune, ${edifici} edifici, ${verde} aree verdi`);
    }

    function crea() {
        map = new maplibregl.Map({
            container: 'mappa',
            style: L.STILE,
            center: L.CENTRO,
            zoom: 13.2, pitch: 50, bearing: -15,
            maxPitch: 78, minZoom: 11.5,
            maxBounds: L.LIMITI,               // la vista non esce da Bologna e San Lazzaro
            antialias: true,
            attributionControl: false,
        });
        map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-left');
        map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-right');
        map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
        map.on('load', caricaDati);
        // un segnalino fisso per zona (albero e numero di talee): cambia quando arriva una talea
        TALEE.alberi.quandoCambiano(() => TALEE.risalto.segnalini(map));
        // cerchi e segnalini delle zone: cambiano quando nasce o sparisce una zona
        TALEE.zone.quandoCambiano(() => { S.aggiornaZone(map); TALEE.risalto.segnalini(map); });
        TALEE.ricerca.crea(document.getElementById('campo-ricerca'), map);
        return map;
    }

    // Lo spazio da lasciare libero a destra per i box di zoom (sul telefono i box non stanno sulla mappa).
    function margini() {
        const largo = matchMedia('(min-width: 821px)').matches;
        return largo ? { right: TALEE.box.LARGHEZZA + 40, left: 0, top: 0, bottom: 0 } : { right: 0, left: 0, top: 0, bottom: 0 };
    }

    // All'uscita dall'intro: la mappa si porta sulla città.
    function entra() {
        map.resize();
        const largo = matchMedia('(min-width: 821px)').matches;
        map.easeTo({ zoom: largo ? 13.5 : 13, pitch: 48, bearing: 0, duration: 3200, essential: true, padding: margini() });
        TALEE.risalto.entra();                 // i segnalini spuntano sul bordo dei cerchi
    }

    TALEE.mappaCitta = { crea, entra, margini, mappa: () => map, scena: () => scena };
})();
