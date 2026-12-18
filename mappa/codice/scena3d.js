/* =============================================================================
   TALEE — scena 3D dentro una mappa
   -----------------------------------------------------------------------------
   Three.js disegna nello stesso spazio della mappa (un "custom layer" di
   MapLibre). Ogni mappa (città e box) ha la sua scena: alberelli del
   censimento, alberi del progetto e api si aggiungono qui.

   Coordinate della scena, in metri dal centro della mappa (luoghi.js):
     x = verso est, y = in alto, z = verso nord.
   Ripreso dal layer 'talee-3d' del progetto precedente.
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi;

    function crea(map, THREE) {
        const scene = new THREE.Scene();
        scene.rotateX(Math.PI / 2);
        scene.scale.multiply(new THREE.Vector3(1, 1, -1));
        scene.add(new THREE.HemisphereLight(0xffffff, 0x74805e, 1.25));
        const sole = new THREE.DirectionalLight(0xfff2dd, 1.05);
        sole.position.set(-70, 110, 50);
        scene.add(sole);

        const camera = new THREE.Camera();
        const matrice = new THREE.Matrix4();          // proiezione completa dell'ultimo fotogramma
        const modello = new THREE.Matrix4();
        const origine = maplibregl.MercatorCoordinate.fromLngLat(L.CENTRO, 0);
        const scala = origine.meterInMercatorCoordinateUnits();
        modello.makeTranslation(origine.x, origine.y, origine.z)
            .scale(new THREE.Vector3(scala, -scala, scala));

        let renderer = null;
        const primaDelDisegno = [];                    // funzioni chiamate a ogni fotogramma (animazioni)

        const layer = {
            id: 'talee-3d', type: 'custom', renderingMode: '3d',
            onAdd(m, gl) {
                renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
                renderer.autoClear = false;
            },
            render(gl, args) {
                const arr = Array.isArray(args) || ArrayBuffer.isView(args) ? args
                    : (args && args.defaultProjectionData && args.defaultProjectionData.mainMatrix) || args;
                matrice.fromArray(arr).multiply(modello);
                camera.projectionMatrix = matrice;
                const ora = performance.now();
                primaDelDisegno.forEach(fn => fn(ora));
                renderer.resetState();
                renderer.render(scene, camera);
            },
        };

        // Animazioni (anello che pulsa, api): finché ce n'è almeno una attiva la mappa si
        // ridisegna a ogni fotogramma, ma solo se si vede e se la scheda del browser è davanti.
        // Al massimo `fps` ridisegni al secondo (30 basta per le api; 60 a tutto schermo).
        const animazioni = new Set();
        let raf = 0, ultimoRidisegno = 0;
        const visibile = () => !document.hidden && map.getContainer().offsetParent !== null;
        const ciclo = (ora) => {
            raf = 0;
            if (!animazioni.size) return;
            if (visibile() && ora - ultimoRidisegno >= 1000 / oggetto.fps - 2) {
                ultimoRidisegno = ora;
                map.triggerRepaint();
            }
            raf = requestAnimationFrame(ciclo);
        };

        const oggetto = {
            fps: 30,
            map, THREE, scene, layer, matrice,
            // chiave: un nome qualsiasi (es. 'api'); attiva: true/false
            animazione: (chiave, attiva) => {
                if (attiva) animazioni.add(chiave); else animazioni.delete(chiave);
                if (animazioni.size && !raf) raf = requestAnimationFrame(ciclo);
            },
            // posizione nella scena di un punto [lng, lat]
            posizione: (lng, lat) => {
                const { est, nord } = L.metri(lng, lat);
                return { x: est, z: nord };
            },
            ridisegna: () => map.triggerRepaint(),
            // fn(ora) prima di ogni disegno; restituisce la funzione per toglierla
            ogniFotogramma: (fn) => {
                primaDelDisegno.push(fn);
                return () => { const i = primaDelDisegno.indexOf(fn); if (i >= 0) primaDelDisegno.splice(i, 1); };
            },
        };
        return oggetto;
    }

    TALEE.scena3d = { crea };
})();
