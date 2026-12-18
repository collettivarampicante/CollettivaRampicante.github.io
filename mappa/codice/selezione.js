/* =============================================================================
   TALEE — clic sugli alberi e rotazione intorno all'albero
   -----------------------------------------------------------------------------
   Clic su un albero (nella città o in un box): si apre il box della sua zona
   a tutto schermo (o, se la talea non ha zona, si resta sulla città), la vista
   si porta sull'albero e comincia a girargli intorno; si aprono Scheda e Voci.
   Se si trascina o si usa la rotella, la rotazione si ferma: comanda chi guarda.
   Alla chiusura il box torna a inclinazione e orientamento fissi.
   La rotazione riprende startOrbit() del progetto precedente.
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi;
    const GRADI_AL_SECONDO = 9;
    const ZOOM_ALBERO = 17.3;
    const LARGO = matchMedia('(min-width: 821px)');

    // ------------------------------------------------------------ rotazione
    let giro = null;    // { map, raf, ultimo }

    function fermaRotazione() {
        if (!giro) return;
        cancelAnimationFrame(giro.raf);
        clearTimeout(giro.attesa);
        giro = null;
    }

    function ruotaIntorno(map, lngLat) {
        fermaRotazione();
        // i menu coprono i lati (sul telefono il basso): l'albero resta nello spazio libero
        const padding = LARGO.matches ? { left: 380, right: 440, top: 60, bottom: 0 } : { bottom: innerHeight * 0.5, top: 0, left: 0, right: 0 };
        map.flyTo({ center: lngLat, zoom: ZOOM_ALBERO, pitch: 62, bearing: map.getBearing() + 25, padding, duration: 1200, essential: true });
        const g = giro = { map, raf: 0, ultimo: 0 };
        g.attesa = setTimeout(() => {
            if (giro !== g) return;
            g.ultimo = performance.now();
            const passo = (ora) => {
                if (giro !== g) return;
                map.setBearing((map.getBearing() + GRADI_AL_SECONDO * (ora - g.ultimo) / 1000) % 360);
                g.ultimo = ora;
                g.raf = requestAnimationFrame(passo);
            };
            g.raf = requestAnimationFrame(passo);
        }, 1250);
    }

    // ------------------------------------------------------------ selezione
    // Una talea con zona si apre nel box della zona, a tutto schermo.
    // Una talea senza zona si apre direttamente sulla mappa della città:
    // intanto i box piccoli, le linee, la barra e la legenda si nascondono.
    async function seleziona(albero) {
        const zona = TALEE.alberi.zonaDi(albero);
        let map;
        if (zona) {
            TALEE.box.apri(zona.id);
            const b = TALEE.box.elenco().find(x => x.zona.id === zona.id);
            map = b.map;
            await b.pronta;                                          // la prima volta, aspetta che la mappa sia pronta
        } else {
            TALEE.box.chiudi();                                     // se un box era a tutto schermo
            map = TALEE.mappaCitta.mappa();
        }

        TALEE.alberi3d.segnaAperto(albero.id);                      // l'anello comincia a pulsare
        TALEE.pannelli.apri(albero, () => {
            fermaRotazione();
            TALEE.alberi3d.segnaAperto(null);
            if (zona) {
                map.easeTo({ pitch: L.INCLINAZIONE_BOX, bearing: L.ORIENTAMENTO_BOX, zoom: Math.max(L.ZOOM_BOX, Math.min(map.getZoom(), 16.5)),
                    padding: { left: 0, right: 0, top: 0, bottom: 0 }, duration: 900 });
            } else {
                document.body.classList.remove('albero-citta');
                map.easeTo({ pitch: 48, bearing: 0, zoom: Math.min(map.getZoom(), 15.8), padding: TALEE.mappaCitta.margini(), duration: 900 });
            }
        });
        if (!zona) document.body.classList.add('albero-citta');   // dopo apri(): una chiusura precedente non la toglie
        ruotaIntorno(map, [albero.lng, albero.lat]);
    }

    // ------------------------------------------------------------ eventi di una mappa
    // Clic e puntatore su una mappa con alberi; dopoClic: cosa fare se non si è colpito un albero.
    function collega(map, scenaDi, dopoClic) {
        const piantando = () => document.body.classList.contains('pianta-attiva');   // il clic serve a Pianta una talea
        map.on('click', (e) => {
            if (piantando()) return;
            const scena = scenaDi();
            const id = scena && TALEE.alberi3d.sottoIlPunto(scena, e.point);
            if (id) { seleziona(TALEE.alberi.trova(id)); return; }
            if (dopoClic) dopoClic(e);
        });
        let ultimo = 0;
        map.on('mousemove', (e) => {
            const ora = performance.now();
            if (ora - ultimo < 120) return;                        // basta qualche controllo al secondo
            ultimo = ora;
            const scena = scenaDi();
            const sopra = !piantando() && scena && TALEE.alberi3d.sottoIlPunto(scena, e.point);
            map.getCanvas().style.cursor = piantando() ? 'crosshair' : sopra ? 'pointer' : (map.getCanvas().dataset.cursore || '');
            if (scena) TALEE.alberi3d.evidenzia(scena, sopra);         // l'anello si accende
        });
        ['dragstart', 'wheel', 'touchstart'].forEach(ev => map.on(ev, () => { if (giro && giro.map === map) fermaRotazione(); }));
    }

    TALEE.selezione = { collega, seleziona, fermaRotazione };
})();
