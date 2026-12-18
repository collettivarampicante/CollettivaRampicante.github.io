/* =============================================================================
   TALEE — alberelli del censimento comunale (sfondo, non cliccabili)
   -----------------------------------------------------------------------------
   Migliaia di alberi disegnati con due "InstancedMesh" (fusto + chioma):
   una sola istruzione grafica per tipo, così la mappa resta fluida.
   Forme volutamente semplici: sono contesto, i protagonisti sono gli alberi
   del progetto. Ripreso da buildTreeMeshes() del progetto precedente.
   ============================================================================= */
(function () {
    'use strict';

    const COLORI = ['#A7C957', '#93B94D'];   // due toni dello stesso verde, alternati
    const FUSTO = 0x5c4a33;

    // lista: [[lng, lat, altezza], …]   filtro: facoltativo, (lng, lat) => true/false
    function aggiungi(scena, lista, filtro) {
        const { THREE, scene } = scena;
        const alberi = filtro ? lista.filter(a => filtro(a[0], a[1])) : lista;
        if (!alberi.length) return;

        const geoFusto = new THREE.CylinderGeometry(0.16, 0.24, 1, 5);
        geoFusto.translate(0, 0.5, 0);                       // base a terra: la scala è l'altezza
        const geoChioma = new THREE.IcosahedronGeometry(1, 0);

        const fusti = new THREE.InstancedMesh(geoFusto, new THREE.MeshLambertMaterial({ color: FUSTO }), alberi.length);
        const chiome = new THREE.InstancedMesh(geoChioma, new THREE.MeshLambertMaterial({ flatShading: true }), alberi.length);
        fusti.frustumCulled = chiome.frustumCulled = false;

        const d = new THREE.Object3D();
        const toni = COLORI.map(c => new THREE.Color(c));
        alberi.forEach(([lng, lat, h], i) => {
            const { x, z } = scena.posizione(lng, lat);
            const hFusto = h * 0.42, r = Math.max(1.4, h * 0.31);

            d.position.set(x, 0, z);
            d.rotation.set(0, 0, 0);
            d.scale.set(1, hFusto, 1);
            d.updateMatrix();
            fusti.setMatrixAt(i, d.matrix);

            d.position.set(x, hFusto + r * 0.75, z);
            d.rotation.set(0, (i * 47 % 360) * Math.PI / 180, 0);
            d.scale.set(r, r * 0.88, r);
            d.updateMatrix();
            chiome.setMatrixAt(i, d.matrix);
            chiome.setColorAt(i, toni[i % 2]);
        });

        scene.add(fusti, chiome);
        scena.ridisegna();
    }

    TALEE.censimento3d = { aggiungi };
})();
