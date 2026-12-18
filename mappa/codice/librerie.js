/* =============================================================================
   TALEE — librerie esterne
   -----------------------------------------------------------------------------
   Three.js (grafica 3D) e il suo lettore di modelli .glb arrivano da internet.
   TALEE.librerie è una "promessa": chi ne ha bisogno aspetta che sia pronta.
   ============================================================================= */
(function () {
    'use strict';

    TALEE.librerie = Promise.all([
        import('three'),
        import('three/addons/loaders/GLTFLoader.js'),
    ]).then(([THREE, gltf]) => ({ THREE, GLTFLoader: gltf.GLTFLoader }));
})();
