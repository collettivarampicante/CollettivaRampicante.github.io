/* =============================================================================
   TALEE — luoghi e misure della mappa
   -----------------------------------------------------------------------------
   Qui stanno tutte le coordinate e le distanze: per spostare o allargare
   qualcosa basta cambiare un numero in questo file.
   ============================================================================= */
(function () {
    'use strict';

    const L = {
        // Mappa di base (CARTO Voyager)
        STILE: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',

        // Centro della mappa: a metà tra le due zone di dettaglio. [longitudine, latitudine]
        CENTRO: [11.40034, 44.477475],

        // Raggio dell'area "a fuoco" (metri): qui ci sono edifici e alberi in 3D.
        RAGGIO_AREA_M: 2500,

        // La vista non esce mai da questo riquadro (Bologna e San Lazzaro).
        LIMITI: [[11.20, 44.38], [11.55, 44.57]],

        // Altezza degli alberi del progetto sulla mappa (metri): volutamente fuori scala,
        // circa tre volte un tiglio vero, perché siano i protagonisti.
        ALTEZZA_ALBERO_M: 45,

        // Zone di dettaglio (box di zoom).
        ZONE: [
            { id: 'salus', nome: 'Salus Space', lng: 11.401681, lat: 44.483677 },
            { id: 'cedri', nome: 'Parco dei Cedri', lng: 11.398999, lat: 44.471273 },
        ],
        // [DA DEFINIRE] raggio delle zone: 500 m è una prova (500 m – 1 km, o poligono).
        // Nel box ci si sposta solo entro questo raggio dal centro della zona.
        RAGGIO_BOX_M: 500,
        // Scala fissa dei box: è lo zoom minimo (non si allarga oltre) e quello di partenza.
        // Più alto = più dettaglio. 15.6 ≈ 650 m di larghezza in un box di 400 px.
        ZOOM_BOX: 15.6,
        ZOOM_BOX_MAX: 19.5,
        // Una zona nuova (con il suo box) nasce quando almeno queste talee
        // stanno entro RAGGIO_BOX_M l'una dall'altra.
        TALEE_PER_ZONA: 3,
        // Due talee non possono stare più vicine di così (la chioma è larga circa 22 m).
        DISTANZA_MINIMA_M: 30,
        INCLINAZIONE_BOX: 50,       // gradi, fissa
        ORIENTAMENTO_BOX: 0,        // gradi, fisso (0 = nord in alto)
    };

    // Metri per grado alla latitudine del centro: bastano per distanze di quartiere.
    const M_LAT = 110540;
    const M_LNG = 111320 * Math.cos(L.CENTRO[1] * Math.PI / 180);

    // Spostamento in metri (est, nord) di un punto rispetto a un'origine.
    L.metri = (lng, lat, origine = L.CENTRO) => ({
        est: (lng - origine[0]) * M_LNG,
        nord: (lat - origine[1]) * M_LAT,
    });

    // Il contrario: dai metri (est, nord) rispetto all'origine a [lng, lat].
    L.daMetri = (est, nord, origine = L.CENTRO) => [origine[0] + est / M_LNG, origine[1] + nord / M_LAT];

    L.distanza = (a, b) => {
        const { est, nord } = L.metri(a[0], a[1], b);
        return Math.hypot(est, nord);
    };

    L.inArea = (lngLat) => L.distanza(lngLat, L.CENTRO) <= L.RAGGIO_AREA_M;

    // Cerchio come elenco di punti, per maschere e bordi.
    L.cerchio = (centro, raggioM, passi = 128) => {
        const anello = [];
        for (let i = 0; i <= passi; i++) {
            const a = (i / passi) * Math.PI * 2;
            anello.push([centro[0] + Math.cos(a) * raggioM / M_LNG, centro[1] + Math.sin(a) * raggioM / M_LAT]);
        }
        return anello;
    };

    TALEE.luoghi = L;
})();
