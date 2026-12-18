/* =============================================================================
   TALEE — api 3D: una per ogni voce di quartiere
   -----------------------------------------------------------------------------
   Ogni voce fa volare un'ape intorno al suo albero (al massimo 30 per albero).
   Giro, altezza, velocità e verso nascono dall'id della voce: ogni ape fa
   sempre lo stesso volo.

   Efficienza: c'è una sola "ape modello" che batte le ali (animazione
   'volo_sul_posto' di modelli/ape.glb). Ogni parte dell'ape è disegnata con
   una InstancedMesh: tutte le api di una mappa in poche istruzioni grafiche.
   Le api si muovono solo dove si vedono; sulla città solo da vicino.
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi;
    const MAX_PER_ALBERO = 30;
    const ZOOM_MIN_CITTA = 15;
    const PIXEL_APE = 12, MIN_M = 3, MAX_M = 9;      // misura sullo schermo e limiti in metri
    const RIDOTTO = matchMedia('(prefers-reduced-motion: reduce)');

    // ------------------------------------------------------------ l'ape modello (una per tutta la pagina)
    let modello = null;
    function caricaModello() {
        modello = modello || (async () => {
            const { THREE, GLTFLoader } = await TALEE.librerie;
            const dati = await TALEE.cartella.leggiPubblico('modelli/ape.glb', 'buffer');
            const gltf = await new GLTFLoader().parseAsync(dati, '');
            const radice = gltf.scene;
            const mixer = new THREE.AnimationMixer(radice);
            const clip = gltf.animations.find(a => a.name === 'volo_sul_posto') || gltf.animations[0];
            if (clip) mixer.clipAction(clip).play();
            mixer.update(0);
            radice.updateMatrixWorld(true);
            // l'animazione sposta il corpo di lato: lo riporto al centro
            const box = new THREE.Box3().setFromObject(radice);
            const c = box.getCenter(new THREE.Vector3());
            const centra = new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z);
            const parti = [];
            radice.traverse(o => { if (o.isMesh) parti.push(o); });
            return { THREE, radice, mixer, parti, centra, ultimo: 0 };
        })();
        // se fallisce (es. nello Studio prima di collegare la cartella) si riproverà
        modello.catch(() => { modello = null; });
        return modello;
    }

    // Le ali avanzano una volta per fotogramma, qualunque sia il numero di mappe.
    function aggiornaAli(m, ora) {
        if (ora === m.ultimo) return;
        const dt = m.ultimo ? Math.min(0.1, (ora - m.ultimo) / 1000) : 0;
        m.ultimo = ora;
        m.mixer.update(dt * (RIDOTTO.matches ? 0.2 : 1));
        m.radice.updateMatrixWorld(true);
    }

    // ------------------------------------------------------------ il volo di ogni ape
    function casuale(testo) {
        let s = 0;
        for (const ch of String(testo)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
        return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    }

    function volo(voce, x, z) {
        const r = casuale(voce.id), H = L.ALTEZZA_ALBERO_M;
        return {
            x, z,
            raggio: H * (0.42 + 0.28 * r()),              // appena fuori dalla chioma
            quota: H * (0.35 + 0.6 * r()),
            velocita: (0.25 + 0.35 * r()) * (r() < 0.5 ? -1 : 1),    // radianti al secondo, verso a caso
            fase: r() * Math.PI * 2,
            su: H * (0.02 + 0.03 * r()), ritmo: 0.8 + r() * 1.2,
        };
    }

    // ------------------------------------------------------------ api in una scena
    const registrate = [];   // { scena, filtro, citta, api: [volo], istanze: [InstancedMesh], togli }

    async function costruisci(voce) {
        const { scena, filtro } = voce;
        if (!TALEE.voci.tutte().length && !voce.istanze.length) return;   // nessuna voce: niente da caricare
        const m = await caricaModello().catch((e) => { console.warn('[api]', e.message); return null; });
        if (!m) return;
        const { THREE } = m;
        if (!voce.togli) voce.togli = scena.ogniFotogramma((ora) => muovi(voce, ora, m));

        voce.istanze.forEach(i => scena.scene.remove(i));      // geometrie e materiali sono condivisi: non si buttano
        voce.api = [];
        for (const a of TALEE.alberi.lista().filter(a => !filtro || filtro(a))) {
            const { x, z } = scena.posizione(a.lng, a.lat);
            TALEE.voci.di(a.id).slice(0, MAX_PER_ALBERO).forEach(v => voce.api.push(volo(v, x, z)));
        }
        voce.istanze = voce.api.length ? m.parti.map(p => {
            const im = new THREE.InstancedMesh(p.geometry, p.material, voce.api.length);
            im.frustumCulled = false;
            im.count = 0;
            scena.scene.add(im);
            return im;
        }) : [];
        attiva(voce);
        scena.ridisegna();
    }

    function vicina(voce) { return !voce.citta || voce.scena.map.getZoom() >= ZOOM_MIN_CITTA; }
    function attiva(voce) { voce.scena.animazione('api', voce.api.length > 0 && vicina(voce)); }

    // a ogni fotogramma: posizione, direzione e misura di ogni ape
    function muovi(voce, ora, m) {
        if (!voce.istanze.length) return;
        if (!vicina(voce)) { voce.istanze.forEach(i => { i.count = 0; }); return; }
        aggiornaAli(m, ora);
        const { THREE } = m, map = voce.scena.map;
        const mpp = 78271.517 * Math.cos(L.CENTRO[1] * Math.PI / 180) / Math.pow(2, map.getZoom());
        const misura = Math.max(MIN_M, Math.min(MAX_M, PIXEL_APE * mpp));
        const t = ora / 1000 * (RIDOTTO.matches ? 0.15 : 1);
        const base = voce._m || (voce._m = { ape: new THREE.Matrix4(), parte: new THREE.Matrix4(),
            p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), asse: new THREE.Vector3(0, 1, 0) });

        voce.api.forEach((a, k) => {
            const ang = a.fase + a.velocita * t;
            base.p.set(a.x + a.raggio * Math.cos(ang), a.quota + a.su * Math.sin(t * a.ritmo * 2 + a.fase), a.z + a.raggio * Math.sin(ang));
            // la testa (asse +X del modello) guarda dove l'ape sta andando
            const vx = -Math.sin(ang) * a.velocita, vz = Math.cos(ang) * a.velocita;
            base.q.setFromAxisAngle(base.asse, Math.atan2(-vz, vx));
            base.s.setScalar(misura);
            base.ape.compose(base.p, base.q, base.s).multiply(m.centra);
            m.parti.forEach((p, i) => {
                base.parte.multiplyMatrices(base.ape, p.matrixWorld);
                voce.istanze[i].setMatrixAt(k, base.parte);
            });
        });
        voce.istanze.forEach(i => { i.count = voce.api.length; i.instanceMatrix.needsUpdate = true; });
    }

    // filtro: come in alberi3d (solo gli alberi della zona del box); senza filtro è la città
    function registra(scena, filtro) {
        const voce = { scena, filtro, citta: !filtro, api: [], istanze: [], togli: null };
        registrate.push(voce);
        if (voce.citta) scena.map.on('zoomend', () => attiva(voce));
        costruisci(voce);
        return voce;
    }

    const ricostruisci = () => registrate.forEach(costruisci);
    TALEE.voci.quandoCambiano(ricostruisci);
    TALEE.alberi.quandoCambiano(ricostruisci);

    function dimentica(scena) {
        const i = registrate.findIndex(v => v.scena === scena);
        if (i < 0) return;
        const voce = registrate[i];
        if (voce.togli) voce.togli();
        scena.animazione('api', false);
        registrate.splice(i, 1);
    }

    TALEE.api3d = { registra, dimentica };
})();
