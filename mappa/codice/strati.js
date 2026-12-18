/* =============================================================================
   TALEE — strati della mappa (confini, verde, edifici 3D, area a fuoco)
   -----------------------------------------------------------------------------
   Le stesse funzioni servono alla mappa della città e ai box di zoom.
   Ripreso dal progetto precedente.
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi;

    // Colori del verde per famiglia di spazio (gli stessi della legenda).
    const VERDE = { parco: '#386641', giardino: '#5A9450', sport: '#7FA85C', altro: '#6A994E' };
    const perCategoria = ['match', ['get', 'cat'],
        'parco', VERDE.parco, 'giardino', VERDE.giardino, 'sport', VERDE.sport, VERDE.altro];

    // Ordine di disegno, dal basso verso l'alto.
    const ORDINE = ['verde-fuori', 'verde', 'verde-bordo', 'edifici', 'fuori-area', 'bordo-area',
        'confini', 'confini-nomi', 'zone', 'zone-bordo', 'talee-3d'];

    function ordina(map) {
        ORDINE.filter(id => map.getLayer(id)).forEach(id => map.moveLayer(id));
    }

    // Un carattere già presente nello stile di base, per le etichette dei quartieri.
    function carattere(map) {
        for (const l of (map.getStyle().layers || [])) {
            const f = l.layout && l.layout['text-font'];
            if (Array.isArray(f) && f.length) return f;
        }
        return ['Open Sans Regular'];
    }

    function confini(map, fc) {
        if (!fc.features.length || map.getSource('confini')) return;
        map.addSource('confini', { type: 'geojson', data: fc });
        map.addLayer({
            id: 'confini', type: 'line', source: 'confini',
            paint: {
                'line-color': '#386641', 'line-opacity': 0.55, 'line-dasharray': [2, 3],
                'line-width': ['case', ['==', ['get', 'tipo'], 'comune'], 1.4, 0.9],
            },
        });
        map.addLayer({
            id: 'confini-nomi', type: 'symbol', source: 'confini',
            layout: {
                'text-field': ['get', 'nome'], 'text-font': carattere(map), 'text-size': 10.5,
                'text-letter-spacing': 0.18, 'text-transform': 'uppercase', 'text-max-width': 9, 'text-padding': 6,
            },
            paint: { 'text-color': '#22301c', 'text-opacity': 0.72, 'text-halo-color': '#F2E8CF', 'text-halo-width': 1.6 },
        });
        ordina(map);
    }

    function verde(map, fc) {
        if (!fc.features.length || map.getSource('verde')) return;
        map.addSource('verde', { type: 'geojson', data: fc });
        map.addLayer({ id: 'verde-fuori', type: 'fill', source: 'verde',
            filter: ['!=', ['get', 'focus'], true], paint: { 'fill-color': perCategoria, 'fill-opacity': 0.2 } });
        map.addLayer({ id: 'verde', type: 'fill', source: 'verde',
            filter: ['==', ['get', 'focus'], true], paint: { 'fill-color': perCategoria, 'fill-opacity': 0.82 } });
        map.addLayer({ id: 'verde-bordo', type: 'line', source: 'verde',
            filter: ['==', ['get', 'focus'], true], paint: { 'line-color': '#2c4f2f', 'line-width': 1, 'line-opacity': 0.45 } });
        ordina(map);
    }

    function edifici(map, fc) {
        if (!fc.features.length || map.getSource('edifici')) return;
        map.addSource('edifici', { type: 'geojson', data: fc });
        map.addLayer({
            id: 'edifici', type: 'fill-extrusion', source: 'edifici',
            paint: {
                'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'h'],
                    3, '#F7F1E0', 12, '#F2E8CF', 26, '#DDD0AE', 45, '#C3B58F'],
                'fill-extrusion-height': ['get', 'h'],
                'fill-extrusion-base': 0,
                'fill-extrusion-opacity': 0.94,
                'fill-extrusion-vertical-gradient': true,
            },
        });
        ordina(map);
    }

    // Fuori dall'area a fuoco la città resta leggibile ma smorzata.
    // Nei box l'area è la zona di dettaglio (centro e raggio della zona).
    function areaFuoco(map, centro = L.CENTRO, raggio = L.RAGGIO_AREA_M) {
        if (map.getSource('fuori-area')) return;
        const anello = L.cerchio(centro, raggio);
        const mondo = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
        map.addSource('fuori-area', { type: 'geojson', data: {
            type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [mondo, anello] } } });
        map.addLayer({ id: 'fuori-area', type: 'fill', source: 'fuori-area',
            paint: { 'fill-color': '#F2E8CF', 'fill-opacity': 0.58 } });
        map.addSource('bordo-area', { type: 'geojson', data: {
            type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: anello } } });
        map.addLayer({ id: 'bordo-area', type: 'line', source: 'bordo-area',
            paint: { 'line-color': '#386641', 'line-width': 1.2, 'line-opacity': 0.38, 'line-dasharray': [1, 3] } });
        ordina(map);
    }

    // Sulla mappa della città: i cerchi delle zone di dettaglio (fisse e automatiche).
    // I segnalini sul bordo sono in risalto.js: col puntatore sopra, il cerchio si accende
    // (stato «acceso» della zona, letto qui sotto da fondo e bordo).
    function datiZone() {
        return { type: 'FeatureCollection', features: TALEE.zone.tutte().map(z => ({
            type: 'Feature', properties: { id: z.id, nome: z.nome, automatica: z.automatica },
            geometry: { type: 'Polygon', coordinates: [L.cerchio([z.lng, z.lat], L.RAGGIO_BOX_M)] },
        })) };
    }

    function zone(map) {
        if (map.getSource('zone')) return;
        map.addSource('zone', { type: 'geojson', data: datiZone(), promoteId: 'id' });
        const acceso = ['boolean', ['feature-state', 'acceso'], false];
        map.addLayer({ id: 'zone', type: 'fill', source: 'zone',
            paint: {
                'fill-color': ['case', acceso, '#A7C957', '#F2E8CF'],
                'fill-opacity': ['case', acceso, 0.22, 0.12],
            } });
        map.addLayer({ id: 'zone-bordo', type: 'line', source: 'zone',
            paint: {
                'line-color': '#22301c',
                'line-width': ['case', acceso, 3, 2],
                'line-opacity': ['case', acceso, 0.95, 0.75],
            } });
        ordina(map);
    }

    // Quando nasce una zona: si ridisegnano i cerchi.
    function aggiornaZone(map) {
        if (!map.getSource('zone')) return;                     // la mappa non è ancora pronta
        map.getSource('zone').setData(datiZone());
    }

    TALEE.strati = { confini, verde, edifici, areaFuoco, zone, aggiornaZone, ordina, VERDE };
})();
