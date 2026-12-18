/* =============================================================================
   TALEE — caricatore del programma
   -----------------------------------------------------------------------------
   È l'unico file che le due pagine d'ingresso (STUDIO/APRI_STUDIO.html e
   ONLINE/index.html) richiamano. Carica tutti gli altri, nell'ordine giusto.
   Per aggiungere un file nuovo al programma basta scriverlo nell'elenco FILE.
   ============================================================================= */
(function () {
    'use strict';

    // File del programma, in ordine di caricamento (percorsi da questa cartella).
    // Gli indirizzi che iniziano con https:// sono librerie esterne (versioni fisse).
    const FILE = [
        'https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.css',
        '../intro/mosaico.css',
        'talee.css',
        'https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.js',
        '../intro/elenco_foto.js',
        '../intro/mosaico.js',
        'utilita.js',
        'luoghi.js',
        'cartella.js',
        'cestino.js',
        'librerie.js',
        'foto-intro.js',
        'dati-comunali.js',
        'strati.js',
        'scena3d.js',
        'censimento3d.js',
        'ricerca.js',
        'alberi.js',
        'zone.js',
        'voci.js',
        'modelli.js',
        'risalto.js',
        'alberi3d.js',
        'api3d.js',
        'alleggerisci.js',
        'descrizione.js',
        'pannelli.js',
        'modulo-voce.js',
        'pianta.js',
        'selezione.js',
        'interfaccia.js',
        'box-zoom.js',
        'mappa-citta.js',
        'github.js',
        'pubblica.js',
        'intro.js',
        'avvio.js',
    ];

    // Solo Online: i dati dello snapshot, scritti dal pulsante PUBBLICA dello Studio.
    // Sono file .js (non .json) perché il browser li carica anche aprendo index.html
    // con un doppio clic. Prima della prima pubblicazione mancano: la mappa usa il portale.
    const DATI_PUBBLICATI = ['progetto', 'censimento', 'edifici', 'verde', 'confini', 'modelli']
        .map(n => `../dati/${n}.js`);

    // Three.js (da internet, versione fissa), caricato su richiesta da librerie.js.
    const LIBRERIE = {
        three: 'https://unpkg.com/three@0.160.0/build/three.module.js',
        'three/addons/': 'https://unpkg.com/three@0.160.0/examples/jsm/',
    };

    window.TALEE = window.TALEE || {};
    TALEE.STUDIO = TALEE.MODALITA === 'studio';

    // Cartella di questo file: da qui si ricavano gli indirizzi degli altri.
    const base = document.currentScript.src.replace(/carica\.js(\?.*)?$/, '');
    TALEE.BASE_CODICE = base;

    // La "mappa delle importazioni" dice al browser dove trovare Three.js.
    // Deve arrivare prima di qualsiasi altro caricamento di Three.js.
    const mappa = document.createElement('script');
    mappa.type = 'importmap';
    mappa.textContent = JSON.stringify({ imports: LIBRERIE });
    document.head.appendChild(mappa);

    document.documentElement.classList.add(TALEE.STUDIO ? 'studio' : 'pubblica');

    // i dati prima del programma (avvio.js li usa subito)
    const elenco = TALEE.STUDIO ? FILE : FILE.slice(0, -1).concat(DATI_PUBBLICATI, FILE.slice(-1));
    elenco.forEach((nome) => {
        const indirizzo = /^https:\/\//.test(nome) ? nome : base + nome;
        if (nome.endsWith('.css')) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = indirizzo;
            document.head.appendChild(link);
            return;
        }
        const script = document.createElement('script');
        script.src = indirizzo;
        script.async = false;   // rispetta l'ordine dell'elenco
        document.head.appendChild(script);
    });
})();
