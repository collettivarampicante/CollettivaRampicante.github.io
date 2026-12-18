/* =============================================================================
   TALEE — dati del Comune di Bologna (Open Data) e confini
   -----------------------------------------------------------------------------
   STUDIO: li scarica ogni volta dal portale Open Data, così sono aggiornati.
   ONLINE: legge la copia salvata da PUBBLICA in ONLINE/dati/ (veloce, e
   funziona anche se il portale è fermo); se la copia manca, ripiega sul portale.

   Ogni insieme si scarica una volta sola e serve a tutte le mappe
   (città e box): TALEE.datiComunali.<nome>() restituisce sempre la stessa promessa.
   Riprende il client Open Data del progetto precedente.
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi;
    const ODS = 'https://opendata.comune.bologna.it';
    const DATASET = {
        alberi: 'alberi-manutenzioni',
        edifici: 'c_a944ctc_edifici_pl',   // Carta Tecnica Comunale: quota di gronda e al piede
        verde: 'un_gest',                  // unità gestionali del verde pubblico
        quartieri: 'quartieri-di-bologna',
    };
    // Nomi dei file della copia in ONLINE/dati/ (li scrive PUBBLICA).
    const FILE = {
        alberi: 'censimento.json',
        edifici: 'edifici.geojson',
        verde: 'verde.geojson',
        confini: 'confini.geojson',
    };
    const VUOTO = () => ({ type: 'FeatureCollection', features: [] });

    // ------------------------------------------------------------ portale Open Data
    const filtroArea = () =>
        `within_distance(geo_point_2d, geom'POINT(${L.CENTRO[0]} ${L.CENTRO[1]})', ${L.RAGGIO_AREA_M}m)`;

    // L'export GeoJSON restituisce tutto in una chiamata sola, senza paginare.
    async function esporta(dataset, conArea) {
        const q = conArea ? `?where=${encodeURIComponent(filtroArea())}` : '';
        const r = await fetch(`${ODS}/api/explore/v2.1/catalog/datasets/${dataset}/exports/geojson${q}`);
        if (!r.ok) throw new Error(`${dataset}: HTTP ${r.status}`);
        const j = await r.json();
        if (!j || !Array.isArray(j.features)) throw new Error(`${dataset}: risposta senza dati`);
        return j.features;
    }

    // I nomi dei campi variano tra dataset e versioni: li cerco per somiglianza.
    function campo(props, modelli) {
        const chiavi = Object.keys(props || {});
        for (const m of modelli) {
            const k = chiavi.find(k => m.test(k));
            if (k && props[k] !== null && props[k] !== '' && props[k] !== undefined) return props[k];
        }
        return null;
    }
    const numero = (v) => (v === null || v === undefined) ? NaN : parseFloat(String(v).replace(',', '.'));

    // ------------------------------------------------------------ copia salvata (solo online)
    async function daCopia(nome) {
        if (TALEE.STUDIO) return null;
        try { return await TALEE.cartella.leggiPubblico('dati/' + FILE[nome], 'json'); }
        catch (e) { return null; }
    }

    // ------------------------------------------------------------ alberi del censimento
    // Per lo sfondo servono solo posizione e altezza: [lng, lat, altezza in metri].
    function altezzaDaClasse(v, lng, lat) {
        const n = (String(v || '').match(/\d+([.,]\d+)?/g) || []).map(x => parseFloat(x.replace(',', '.')));
        if (n.length >= 2) return (n[0] + n[1]) / 2;
        if (n.length === 1) return n[0];
        return 7 + (Math.abs(Math.round(lng * 1e6 + lat * 1e6)) % 500) / 100;   // stabile per esemplare
    }

    async function caricaAlberi() {
        const copia = await daCopia('alberi');
        if (copia && copia.length) return copia;
        const feats = await esporta(DATASET.alberi, true);
        const lista = [];
        for (const f of feats) {
            const c = f.geometry && f.geometry.coordinates;
            if (!c) continue;
            const h = altezzaDaClasse(campo(f.properties, [/^cl_h$/i, /classe.*alt/i, /^altezza/i]), c[0], c[1]);
            lista.push([+c[0].toFixed(6), +c[1].toFixed(6), Math.max(3, Math.min(28, +h.toFixed(1)))]);
        }
        return lista;
    }

    // ------------------------------------------------------------ edifici con altezza reale
    function altezzaEdificio(p) {
        const gronda = numero(campo(p, [/gronda/i, /q_gro/i, /quota_g/i]));
        const piede = numero(campo(p, [/piede/i, /q_pie/i, /quota_p/i, /^quota_base/i]));
        if (!isNaN(gronda) && !isNaN(piede) && gronda > piede) return Math.max(2.5, Math.min(140, gronda - piede));
        const alt = numero(campo(p, [/^altezza/i, /^alt(_|$)/i, /^h_/i, /height/i]));
        if (!isNaN(alt) && alt > 1.5 && alt < 140) return alt;
        const piani = numero(campo(p, [/piani/i, /levels/i]));
        if (!isNaN(piani) && piani > 0) return piani * 3.1;
        return 8.5;
    }

    async function caricaEdifici() {
        const copia = await daCopia('edifici');
        if (copia && copia.features && copia.features.length) return copia;
        const fc = VUOTO();
        for (const f of await esporta(DATASET.edifici, true)) {
            if (!f.geometry || !/Polygon/.test(f.geometry.type)) continue;
            fc.features.push({ type: 'Feature', geometry: f.geometry, properties: { h: +altezzaEdificio(f.properties).toFixed(1) } });
        }
        return fc;
    }

    // ------------------------------------------------------------ aree verdi
    function categoriaVerde(classe, nome) {
        const s = `${classe} ${nome}`.toUpperCase();
        if (/PARCO|BOSCO|COLLINA|GIARDINO STORICO/.test(s)) return 'parco';
        if (/SPORT|IMPIANT|CAMPO|PISCINA|STADIO/.test(s)) return 'sport';
        if (/GIARDIN|AIUOL|SCUOL|SCOLAST|NIDO|QUARTIERE/.test(s)) return 'giardino';
        return 'altro';
    }

    // Centro del rettangolo che contiene il poligono: basta per dire se è nell'area.
    function centroIngombro(geom) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        const giro = (a) => {
            if (typeof a[0] === 'number') {
                if (a[0] < x0) x0 = a[0]; if (a[0] > x1) x1 = a[0];
                if (a[1] < y0) y0 = a[1]; if (a[1] > y1) y1 = a[1];
            } else a.forEach(giro);
        };
        giro(geom.coordinates);
        return [(x0 + x1) / 2, (y0 + y1) / 2];
    }

    async function caricaVerde() {
        const copia = await daCopia('verde');
        if (copia && copia.features && copia.features.length) return copia;
        const fc = VUOTO();
        for (const f of await esporta(DATASET.verde, false)) {
            if (!f.geometry || !/Polygon/.test(f.geometry.type)) continue;
            const classe = String(campo(f.properties, [/classe/i, /tipo/i, /categoria/i]) || '');
            const nome = String(campo(f.properties, [/denominazione/i, /^nome/i, /descrizione/i]) || '');
            fc.features.push({ type: 'Feature', geometry: f.geometry, properties: {
                cat: categoriaVerde(classe, nome), focus: L.inArea(centroIngombro(f.geometry)),
            } });
        }
        return fc;
    }

    // ------------------------------------------------------------ confini
    // Quartieri di Bologna (Open Data) più il comune di San Lazzaro di Savena,
    // che non è nei dati bolognesi: lo prendo da OpenStreetMap.
    async function caricaConfini() {
        const copia = await daCopia('confini');
        if (copia && copia.features && copia.features.length) return copia;
        const fc = VUOTO();
        try {
            for (const f of await esporta(DATASET.quartieri, false)) {
                if (!f.geometry) continue;
                const n = campo(f.properties, [/nome_quartiere/i, /^quartiere$/i, /denominazione/i, /^nome/i, /quartiere/i]);
                fc.features.push({ type: 'Feature', geometry: f.geometry,
                    properties: { nome: String(n || 'Quartiere').replace(/^quartiere\s+/i, '').trim(), tipo: 'quartiere' } });
            }
        } catch (e) { console.warn('[quartieri]', e.message); }
        try {
            const r = await fetch('https://nominatim.openstreetmap.org/search?format=geojson&polygon_geojson=1&limit=1&q=' +
                encodeURIComponent('San Lazzaro di Savena, Bologna, Italia'));
            const f = ((await r.json()).features || [])[0];
            if (f && f.geometry) fc.features.push({ type: 'Feature', geometry: f.geometry,
                properties: { nome: 'San Lazzaro di Savena', tipo: 'comune' } });
        } catch (e) { console.warn('[San Lazzaro]', e.message); }
        return fc;
    }

    // ------------------------------------------------------------ una sola volta per insieme
    const promesse = {};
    const una = (nome, fn) => () => (promesse[nome] = promesse[nome] || fn().catch((e) => {
        console.warn(`[dati ${nome}]`, e.message);
        return nome === 'alberi' ? [] : VUOTO();
    }));

    TALEE.datiComunali = {
        alberi: una('alberi', caricaAlberi),
        edifici: una('edifici', caricaEdifici),
        verde: una('verde', caricaVerde),
        confini: una('confini', caricaConfini),
        FILE,
    };
})();
