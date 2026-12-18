/* =============================================================================
   TALEE — zone di dettaglio (fisse e automatiche)
   -----------------------------------------------------------------------------
   Le zone fisse (Salus Space, Parco dei Cedri) stanno in luoghi.js e ci sono
   sempre. Le altre nascono da sole: quando almeno TALEE_PER_ZONA talee senza
   zona stanno entro RAGGIO_BOX_M l'una dall'altra, diventano una zona nuova,
   con il suo box.
   STUDIO: le zone automatiche si salvano in STUDIO/archivio/zone.json.
   ONLINE: si leggono da dati/zone.json (lo scrive PUBBLICA).

   Ogni zona: { id, nome, lng, lat, automatica, creataIl }
   Le talee indicano la loro zona nel campo "zona" (alberi.js).
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi;
    const ARCHIVIO = 'STUDIO/archivio/zone.json';
    const PUBBLICATO = 'dati/zone.json';

    const FISSE = L.ZONE.map(z => ({ ...z, automatica: false }));
    let automatiche = [];
    const ascoltatori = [];
    let pronte = null;

    const avvisa = () => ascoltatori.forEach(fn => fn(tutte()));

    async function carica() {
        try {
            automatiche = TALEE.STUDIO
                ? await TALEE.cartella.leggi(ARCHIVIO, 'json')
                : await TALEE.cartella.leggiPubblico(PUBBLICATO, 'json');
        } catch (e) {
            automatiche = [];                                    // nessuna zona automatica, per ora
        }
        if (!Array.isArray(automatiche)) automatiche = [];
        automatiche.forEach(z => { z.automatica = true; });
        avvisa();
        return tutte();
    }

    function tutte() { return FISSE.concat(automatiche); }
    function trova(id) { return tutte().find(z => z.id === id) || null; }
    const centro = (z) => [z.lng, z.lat];
    const punto = (a) => [a.lng, a.lat];

    // La zona che contiene il punto (la più vicina, se più di una), oppure null.
    function zonaPer(lngLat) {
        let migliore = null, dMin = Infinity;
        for (const z of tutte()) {
            const d = L.distanza(lngLat, centro(z));
            if (d <= L.RAGGIO_BOX_M && d < dMin) { migliore = z; dMin = d; }
        }
        return migliore;
    }

    // Quante talee ha una zona.
    const conta = (id) => TALEE.alberi.lista().filter(a => a.zona === id).length;

    // Con questa talea può nascere una zona? Restituisce { lng, lat, membri } oppure null.
    // Si contano solo le talee senza zona: quelle già in una zona la tengono.
    function candidata(albero) {
        if (!albero || albero.zona) return null;
        const R = L.RAGGIO_BOX_M, N = L.TALEE_PER_ZONA;
        const libere = TALEE.alberi.lista().filter(a => !a.zona);
        const vicine = libere.filter(a => L.distanza(punto(a), punto(albero)) <= R);
        if (vicine.length < N) return null;

        // il centro sta nel mezzo del gruppo; se così qualcuna resta fuori, si centra sulla talea nuova
        let c = [vicine.reduce((s, a) => s + a.lng, 0) / vicine.length,
                 vicine.reduce((s, a) => s + a.lat, 0) / vicine.length];
        let membri = libere.filter(a => L.distanza(punto(a), c) <= R);
        if (membri.length < N) { c = punto(albero); membri = vicine; }
        return { lng: c[0], lat: c[1], membri };
    }

    // Fa nascere la zona (solo Studio): salva la zona e la zona di ogni talea del gruppo.
    async function nasci(cand, nome) {
        await (pronte = pronte || carica());                     // mai salvare senza aver letto l'archivio
        const zona = {
            id: 'zona-' + Date.now().toString(36),
            nome: (nome || '').trim() || nomeDiRiserva(),
            lng: +cand.lng.toFixed(6), lat: +cand.lat.toFixed(6),
            automatica: true,
            creataIl: new Date().toISOString(),
        };
        automatiche.push(zona);
        await TALEE.cartella.scrivi(ARCHIVIO, automatiche);
        avvisa();                                                 // prima nascono i box...
        cand.membri.forEach(a => { a.zona = zona.id; });
        await TALEE.alberi.salva();                               // ...poi le talee ci entrano
        return zona;
    }

    // Solo Studio: nuovo nome per una zona automatica (le fisse hanno il nome della specifica).
    async function rinomina(id, nome) {
        const z = automatiche.find(x => x.id === id);
        if (!z || !nome.trim()) return null;
        z.nome = nome.trim();
        await TALEE.cartella.scrivi(ARCHIVIO, automatiche);
        avvisa();
        return z;
    }

    // Se una talea lascia la sua zona (eliminata o spostata altrove), la zona sparisce?
    // Restituisce la zona che sparirebbe, oppure null. Le zone fisse non spariscono mai.
    function sparirebbe(albero, nuovaZonaId) {
        const z = albero.zona ? trova(albero.zona) : null;
        if (!z || !z.automatica || nuovaZonaId === z.id) return null;
        return conta(z.id) - 1 < L.TALEE_PER_ZONA ? z : null;
    }

    // Solo Studio: le zone automatiche rimaste con meno di TALEE_PER_ZONA talee spariscono
    // (vanno nel cestino); le loro talee restano sulla città. Restituisce le zone sparite.
    async function sciogliPovere() {
        const povere = automatiche.filter(z => conta(z.id) < L.TALEE_PER_ZONA);
        if (!povere.length) return [];
        const ids = new Set(povere.map(z => z.id));
        TALEE.alberi.lista().forEach(a => { if (ids.has(a.zona)) a.zona = null; });
        await TALEE.alberi.salva();
        for (const z of povere) await TALEE.cestino.metti('zone', z);
        automatiche = automatiche.filter(z => !ids.has(z.id));
        await TALEE.cartella.scrivi(ARCHIVIO, automatiche);
        avvisa();
        return povere;
    }

    // Se manca un nome: «Zona 3», «Zona 4»…
    function nomeDiRiserva() { return 'Zona ' + (tutte().length + 1); }

    TALEE.zone = {
        // la prima volta carica, poi restituisce sempre la stessa promessa
        pronte: () => (pronte = pronte || carica()),
        tutte, trova, zonaPer, conta, candidata, nasci, nomeDiRiserva, rinomina, sparirebbe, sciogliPovere,
        // fn(zone) viene chiamata a ogni caricamento o nascita
        quandoCambiano: (fn) => { ascoltatori.push(fn); if (pronte) fn(tutte()); },
    };
})();
