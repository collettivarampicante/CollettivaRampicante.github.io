/* =============================================================================
   TALEE — alberi del progetto in 3D (città e box)
   -----------------------------------------------------------------------------
   Ogni mappa "registra" la sua scena; quando gli alberi arrivano o cambiano,
   in ogni scena si ricostruisce il gruppo degli alberi.
   Per il clic non si interroga il modello (migliaia di foglie) ma un cilindro
   invisibile grande quanto l'albero: più veloce e più facile da centrare.
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi;
    const registrate = [];      // { scena, filtro, gruppo, bersagli, risalti, sopra }
    let aperto = null;          // id dell'albero con i menu aperti

    // Un angolo stabile per albero, così non sembrano tutti fotocopiati.
    function angolo(id) {
        let h = 0;
        for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0;
        return (Math.abs(h) % 360) * Math.PI / 180;
    }

    async function costruisci(voce) {
        const { scena, filtro } = voce;
        const { THREE } = scena;
        if (voce.gruppo) { scena.scene.remove(voce.gruppo); }
        voce.risalti.forEach(r => r.elimina());
        voce.risalti = new Map();
        const gruppo = new THREE.Group();
        gruppo.name = 'alberi-progetto';
        voce.gruppo = gruppo;
        voce.bersagli = [];

        const H = L.ALTEZZA_ALBERO_M;
        const alberi = TALEE.alberi.lista().filter(a => !filtro || filtro(a));
        for (const a of alberi) {
            let modello;
            try { modello = (await TALEE.modelli.prendi(a.modello)).scena; }
            catch (e) { console.warn('[albero]', a.id, e.message); continue; }
            if (voce.gruppo !== gruppo) return;                  // nel frattempo è ripartita

            const { x, z } = scena.posizione(a.lng, a.lat);
            const aiuola = TALEE.risalto.aiuola(scena, x, z);        // ombra, alone e anello a terra
            if (a.id === aperto) aiuola.stato('aperto');
            gruppo.add(aiuola.gruppo);
            voce.risalti.set(a.id, aiuola);

            const albero = modello.clone(true);
            albero.scale.setScalar(H);
            albero.position.set(x, 0, z);
            albero.rotation.y = angolo(a.id);
            gruppo.add(albero);

            const bersaglio = new THREE.Mesh(
                new THREE.CylinderGeometry(H * 0.45, H * 0.45, H * 1.1, 10),   // un po' più largo: si prende al volo
                new THREE.MeshBasicMaterial());
            bersaglio.position.set(x, H * 0.55, z);
            bersaglio.visible = false;
            bersaglio.userData.alberoId = a.id;
            gruppo.add(bersaglio);
            voce.bersagli.push(bersaglio);
        }
        scena.scene.add(gruppo);
        scena.ridisegna();
    }

    // filtro: facoltativo, (albero) => true/false (es. solo gli alberi della zona del box)
    function registra(scena, filtro) {
        const voce = { scena, filtro, gruppo: null, bersagli: [], risalti: new Map(), sopra: null };
        registrate.push(voce);
        if (TALEE.alberi.lista().length) costruisci(voce);
        TALEE.api3d.registra(scena, filtro);                      // le api degli stessi alberi
        return voce;
    }

    TALEE.alberi.quandoCambiano(() => registrate.forEach(costruisci));

    // Quando un box sparisce (la sua zona non c'è più) la sua scena non va più aggiornata.
    function dimentica(scena) {
        const i = registrate.findIndex(v => v.scena === scena);
        if (i < 0) return;
        registrate[i].risalti.forEach(r => r.elimina());
        registrate.splice(i, 1);
        TALEE.api3d.dimentica(scena);
    }

    // Quale albero c'è sotto il punto (pixel) della mappa? Restituisce l'id o null.
    const raggio = { r: null };
    function sottoIlPunto(scena, punto) {
        const voce = registrate.find(v => v.scena === scena);
        if (!voce || !voce.bersagli.length) return null;
        const { THREE, map, matrice } = scena;
        raggio.r = raggio.r || new THREE.Raycaster();
        const tela = map.getCanvas();
        const x = (punto.x / tela.clientWidth) * 2 - 1, y = -((punto.y / tela.clientHeight) * 2 - 1);
        // Il raggio va dal punto dello schermo "dentro" la scena. La rotazione della
        // scena è già nelle posizioni degli oggetti (matrixWorld): non va tolta di nuovo.
        const inv = matrice.clone().invert();
        const a = new THREE.Vector3(x, y, -1).applyMatrix4(inv);
        const b = new THREE.Vector3(x, y, 1).applyMatrix4(inv);
        scena.scene.updateMatrixWorld(true);
        raggio.r.set(a, b.sub(a).normalize());
        const colpi = raggio.r.intersectObjects(voce.bersagli, false);
        return colpi.length ? colpi[0].object.userData.alberoId : null;
    }

    // Stato dell'anello: l'albero sotto il puntatore (per scena) e quello aperto (ovunque).
    function statoDi(voce, id) { return id === aperto ? 'aperto' : id === voce.sopra ? 'sopra' : 'riposo'; }
    function aggiornaStati(voce) { voce.risalti.forEach((r, id) => r.stato(statoDi(voce, id))); }

    function evidenzia(scena, id) {
        const voce = registrate.find(v => v.scena === scena);
        if (!voce || voce.sopra === id) return;
        voce.sopra = id;
        aggiornaStati(voce);
    }
    function segnaAperto(id) {
        aperto = id;
        registrate.forEach(aggiornaStati);
    }

    TALEE.alberi3d = { registra, dimentica, sottoIlPunto, evidenzia, segnaAperto };
})();
