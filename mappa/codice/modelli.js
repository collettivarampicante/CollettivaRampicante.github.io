/* =============================================================================
   TALEE — modelli 3D del catalogo
   -----------------------------------------------------------------------------
   Il catalogo è ONLINE/modelli/catalogo.json: [{ id, nome, file }].
   Ogni modello si legge una volta sola e si riusa per tutti gli alberi uguali,
   in tutte le mappe. Appena letto si mette "in ordine": dritto, centrato,
   con la base a terra e alto 1 (la mappa lo porta poi alla sua altezza).
   Così anche un .glb copiato tale e quale (Aggiungi modello) è subito giusto.
   ============================================================================= */
(function () {
    'use strict';

    const CATALOGO = 'modelli/catalogo.json';
    let catalogo = null;
    const letti = new Map();

    function elenco() {
        catalogo = catalogo || TALEE.cartella.leggiPubblico(CATALOGO, 'json')
            .then(l => (Array.isArray(l) ? l : []))
            .catch((e) => { console.warn('[catalogo]', e.message); return []; });
        return catalogo;
    }

    // Base a terra, centrato e alto 1.
    function inOrdine(THREE, radice) {
        const box = new THREE.Box3().setFromObject(radice);
        const alto = (box.max.y - box.min.y) || 1;
        const centro = box.getCenter(new THREE.Vector3());
        radice.position.sub(new THREE.Vector3(centro.x, box.min.y, centro.z));
        const scala = new THREE.Group();
        scala.scale.setScalar(1 / alto);
        scala.add(radice);
        const contenitore = new THREE.Group();
        contenitore.add(scala);
        return contenitore;
    }

    // Legge e prepara un .glb (anche per le anteprime di Aggiungi modello).
    async function prepara(dati) {
        const { THREE, GLTFLoader } = await TALEE.librerie;
        const gltf = await new GLTFLoader().parseAsync(dati, '');
        return { scena: inOrdine(THREE, gltf.scene), animazioni: gltf.animations || [] };
    }

    // Restituisce { scena, animazioni } del modello (da clonare prima di usarlo).
    function prendi(id) {
        if (!letti.has(id)) {
            letti.set(id, (async () => {
                const voce = (await elenco()).find(m => m.id === id);
                if (!voce) throw new Error(`Modello «${id}» non nel catalogo`);
                return prepara(await TALEE.cartella.leggiPubblico('modelli/' + voce.file, 'buffer'));
            })());
        }
        return letti.get(id);
    }

    // Solo Studio: copia il modello in ONLINE/modelli/ e lo aggiunge al catalogo.
    // glb: ArrayBuffer · nome: es. "Quercia". Restituisce la voce del catalogo.
    async function aggiungi(glb, nome) {
        const lista = (await elenco()).slice();
        const base = nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modello';
        let id = base, n = 2;
        while (lista.some(m => m.id === id)) id = `${base}-${n++}`;
        const voce = { id, nome, file: id + '.glb' };
        await TALEE.cartella.scrivi('ONLINE/modelli/' + voce.file, new Blob([glb]));
        lista.push(voce);
        await TALEE.cartella.scrivi('ONLINE/' + CATALOGO, lista);
        catalogo = Promise.resolve(lista);
        return voce;
    }

    TALEE.modelli = { elenco, prendi, prepara, aggiungi };
})();
