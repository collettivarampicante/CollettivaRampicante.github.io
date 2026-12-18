/* =============================================================================
   TALEE — Alleggerisci: prepara un modello 3D per la mappa
   -----------------------------------------------------------------------------
   Riceve un file .glb o .3ds e restituisce un .glb leggero e "in ordine":
     - meno triangoli (libreria meshoptimizer), senza rompere le animazioni;
     - le chiome fatte di "foglie" (tanti piccoli rettangoli) vengono diradate
       e colorate con i verdi della palette;
     - le immagini mancanti (texture) diventano colori pieni;
     - il modello è dritto, centrato e alto 1: la mappa lo porta poi alla
       sua altezza (luoghi.js).
   Le librerie si scaricano solo quando lo strumento si usa davvero.
   ============================================================================= */
(function () {
    'use strict';

    const MESHOPT = 'https://unpkg.com/meshoptimizer@0.21.0/meshopt_simplifier.module.js';
    const VERDI = ['#386641', '#4F7F45', '#6A994E', '#7FA85C', '#93B94D', '#A7C957'];
    const CORTECCIA = '#5c4a33';

    let librerie = null;
    function caricaLibrerie() {
        librerie = librerie || Promise.all([
            import('three'),
            import('three/addons/loaders/GLTFLoader.js'),
            import('three/addons/loaders/TDSLoader.js'),
            import('three/addons/exporters/GLTFExporter.js'),
            import('three/addons/utils/BufferGeometryUtils.js'),
            import(MESHOPT),
        ]).then(async ([THREE, g, t, e, u, m]) => {
            await m.MeshoptSimplifier.ready;
            return { THREE, GLTFLoader: g.GLTFLoader, TDSLoader: t.TDSLoader, GLTFExporter: e.GLTFExporter,
                     unisci: u.mergeVertices, semplificatore: m.MeshoptSimplifier };
        });
        return librerie;
    }

    const triangoli = (geo) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;

    // Numeri casuali ma sempre uguali a ogni conversione (stesso file → stesso risultato).
    function casuale(seme) {
        let s = seme >>> 0;
        return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    }

    // Una "chioma a foglie": materiale trasparente e ogni rettangolo con 4 vertici suoi.
    function eChiomaAFoglie(mesh) {
        const m = [].concat(mesh.material)[0];
        const g = mesh.geometry;
        return !!(m && m.transparent) && g.index && Math.abs(triangoli(g) / g.attributes.position.count - 0.5) < 0.02;
    }

    // Tiene una parte delle foglie, un po' più grandi, ognuna con un verde della palette.
    function diradaFoglie(lib, mesh, quota, ingrandisci) {
        const { THREE } = lib;
        const g = mesh.geometry, pos = g.attributes.position, idx = g.index.array;
        const caso = casuale(idx.length);
        const verdi = VERDI.map(c => new THREE.Color(c));
        const nuovePos = [], nuoviColori = [], nuoviIndici = [];
        for (let t = 0; t + 5 < idx.length; t += 6) {              // due triangoli = una foglia
            if (caso() > quota) continue;
            const vertici = [...new Set(Array.from(idx.subarray(t, t + 6)))];
            const c = new THREE.Vector3();
            vertici.forEach(v => c.add(new THREE.Vector3().fromBufferAttribute(pos, v)));
            c.divideScalar(vertici.length);
            const colore = verdi[Math.floor(caso() * verdi.length)];
            const base = nuovePos.length / 3, mappa = new Map();
            vertici.forEach((v, k) => {
                const p = new THREE.Vector3().fromBufferAttribute(pos, v).sub(c).multiplyScalar(ingrandisci).add(c);
                nuovePos.push(p.x, p.y, p.z);
                nuoviColori.push(Math.round(colore.r * 255), Math.round(colore.g * 255), Math.round(colore.b * 255), 255);
                mappa.set(v, base + k);
            });
            for (let k = 0; k < 6; k++) nuoviIndici.push(mappa.get(idx[t + k]));
        }
        // Colori in forma compatta (0–255) e niente normali: per foglie così piccole
        // il programma le ombreggia da solo, a facce piatte. Il file pesa la metà.
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(nuovePos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(nuoviColori), 4, true));
        geo.setIndex(new THREE.BufferAttribute(nuovePos.length / 3 < 65536 ? new Uint16Array(nuoviIndici) : new Uint32Array(nuoviIndici), 1));
        mesh.geometry = geo;
        mesh.material = new THREE.MeshStandardMaterial({
            name: 'foglie', vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0, flatShading: true,
        });
    }

    // Riduce i triangoli tenendo tutti gli altri dati dei vertici (anche quelli delle animazioni).
    function semplifica(lib, mesh, quota) {
        let g = mesh.geometry;
        if (quota >= 1) return;
        if (!mesh.isSkinnedMesh && g.attributes.uv && !haImmagine(mesh)) g.deleteAttribute('uv');
        if (!mesh.isSkinnedMesh) { g.deleteAttribute('normal'); }
        g = lib.unisci(g);                                         // unisce i vertici doppi
        const indici = new Uint32Array(g.index.array);
        const obiettivo = Math.max(3, Math.floor(indici.length * quota / 3) * 3);
        // errore massimo 1% della misura del modello e bordi bloccati: così tronco e rami
        // sottili non spariscono (si tengono più triangoli, se serve)
        const [ridotti] = lib.semplificatore.simplify(indici, g.attributes.position.array, 3, obiettivo, 0.01, ['LockBorder']);
        g = compatta(lib, g, ridotti);
        if (!g.attributes.normal) g.computeVertexNormals();
        mesh.geometry = g;
    }

    // Tiene solo i vertici ancora usati dai triangoli rimasti (tutti i loro dati).
    function compatta(lib, g, indici) {
        const nuovo = new Map();
        const nuoviIndici = new Uint32Array(indici.length);
        for (let i = 0; i < indici.length; i++) {
            let n = nuovo.get(indici[i]);
            if (n === undefined) { n = nuovo.size; nuovo.set(indici[i], n); }
            nuoviIndici[i] = n;
        }
        const vecchi = Array.from(nuovo.keys());
        const geo = new lib.THREE.BufferGeometry();
        for (const [nome, attr] of Object.entries(g.attributes)) {
            const k = attr.itemSize;
            const dati = new attr.array.constructor(vecchi.length * k);
            vecchi.forEach((v, i) => { for (let c = 0; c < k; c++) dati[i * k + c] = attr.array[v * k + c]; });
            geo.setAttribute(nome, new lib.THREE.BufferAttribute(dati, k, attr.normalized));
        }
        geo.setIndex(new lib.THREE.BufferAttribute(vecchi.length < 65536 ? new Uint16Array(nuoviIndici) : nuoviIndici, 1));
        geo.groups = g.groups;
        return geo;
    }

    function haImmagine(mesh) {
        return [].concat(mesh.material).some(m => m && m.map && m.map.image && (m.map.image.width || m.map.image.naturalWidth));
    }

    // Le immagini mancanti (es. il .3ds del tiglio) diventano colori pieni.
    // I materiali che non hanno mai avuto un'immagine (es. i colori dell'ape) restano com'erano.
    function sistemaMateriali(lib, mesh) {
        const lista = [].concat(mesh.material).map(m => {
            const immaginePersa = m && m.map && !(m.map.image && (m.map.image.width || m.map.image.naturalWidth));
            if (!immaginePersa) return m;
            return new lib.THREE.MeshStandardMaterial({
                name: m.name || 'materiale', roughness: 0.95, metalness: 0, color: new lib.THREE.Color(CORTECCIA),
            });
        });
        mesh.material = Array.isArray(mesh.material) ? lista : lista[0];
    }

    /* buffer: il contenuto del file · nome: es. 'Tilleul.3ds'
       opzioni: { triangoli: obiettivo complessivo, foglie: quota tenuta, ingrandisci }
       Restituisce { glb, prima, dopo, animazioni } */
    async function converti(buffer, nome, opzioni = {}) {
        const o = Object.assign({ triangoli: 15000, foglie: 0.3, ingrandisci: 1.5 }, opzioni);
        const lib = await caricaLibrerie();
        const { THREE } = lib;
        const tds = /\.3ds$/i.test(nome);

        let radice, animazioni = [];
        if (tds) {
            radice = new lib.TDSLoader().parse(buffer, '');
            radice.rotation.x = -Math.PI / 2;                      // nei .3ds l'alto è l'asse Z
        } else {
            const gltf = await new lib.GLTFLoader().parseAsync(buffer, '');
            radice = gltf.scene;
            animazioni = gltf.animations || [];
        }

        const maglie = [];
        radice.traverse(x => { if (x.isMesh) maglie.push(x); });
        const prima = maglie.reduce((s, m) => s + triangoli(m.geometry), 0);

        // prima le foglie, poi il resto con i triangoli che avanzano
        const foglie = maglie.filter(eChiomaAFoglie), altre = maglie.filter(m => !foglie.includes(m));
        foglie.forEach(m => diradaFoglie(lib, m, o.foglie, o.ingrandisci));
        const usati = foglie.reduce((s, m) => s + triangoli(m.geometry), 0);
        const restanti = altre.reduce((s, m) => s + triangoli(m.geometry), 0);
        const quota = restanti ? Math.min(1, Math.max(0.02, (o.triangoli - usati) / restanti)) : 1;
        altre.forEach(m => { semplifica(lib, m, quota); sistemaMateriali(lib, m); });
        const dopo = maglie.reduce((s, m) => s + triangoli(m.geometry), 0);

        // dritto, centrato, con la base a terra e alto 1
        const contenitore = new THREE.Group();
        contenitore.name = 'modello';
        contenitore.add(radice);
        contenitore.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(radice);
        const alto = box.max.y - box.min.y || 1;
        const centro = box.getCenter(new THREE.Vector3());
        radice.position.sub(new THREE.Vector3(centro.x, box.min.y, centro.z));
        const scala = new THREE.Group();
        scala.name = 'scala';
        scala.scale.setScalar(1 / alto);
        scala.add(radice);
        contenitore.add(scala);

        const glb = await new lib.GLTFExporter().parseAsync(contenitore, {
            binary: true, maxTextureSize: 1024, animations: animazioni,
        });
        return { glb, prima: Math.round(prima), dopo: Math.round(dopo), animazioni: animazioni.length };
    }

    TALEE.alleggerisci = { converti };
})();
