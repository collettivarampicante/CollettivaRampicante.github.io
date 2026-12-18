/* =============================================================================
   TALEE — box di zoom (una mappa per ogni zona di dettaglio)
   -----------------------------------------------------------------------------
   Zone fisse (Salus Space, Parco dei Cedri): due mappe piccole sopra la mappa
   della città, ciascuna a scala fissa sulla sua zona. Una linea le collega al
   cerchio della zona sulla città e sparisce dietro al box.
   Zone automatiche (nascono con 3 talee vicine, vedi zone.js): niente box
   piccolo; si aprono a tutto schermo dalla barra delle zone o dal cerchio.
     - ci si sposta solo in piano ed entro RAGGIO_BOX_M dal centro della zona;
     - si può ingrandire, ma non allargare oltre ZOOM_BOX;
     - inclinazione e orientamento sono fissi;
     - ⤢ apre il box a tutto schermo (anche cliccando la zona sulla città).
   Sul telefono nessun box sta sulla mappa: si aprono tutti dalla barra in basso.
   Tutte le misure sono in luoghi.js.
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi, S = TALEE.strati, D = TALEE.datiComunali, { esc } = TALEE.u;
    const LARGHEZZA = 420;                                   // px, box sulla mappa (computer)
    const LARGO = matchMedia('(min-width: 821px)');
    const ic = (nome) => `<span class="icona" aria-hidden="true">${nome}</span>`;

    const elenco = [];          // un elemento per zona: { zona, el, map, scena, gruppo }
    let citta = null, svg = null;

    // ------------------------------------------------------------ dati vicini alla zona
    // Ogni box riceve solo ciò che gli sta intorno: meno dati, mappe più leggere.
    const primoPunto = (g) => { let a = g.coordinates; while (Array.isArray(a[0])) a = a[0]; return a; };
    const vicino = (zona, margine) => (lngLat) =>
        L.distanza(lngLat, [zona.lng, zona.lat]) <= L.RAGGIO_BOX_M + margine;
    const filtra = (fc, test) => ({ type: 'FeatureCollection', features: fc.features.filter(f => test(primoPunto(f.geometry))) });

    // ------------------------------------------------------------ la mappa di un box
    function creaMappa(b) {
        if (b.map) return;
        const z = b.zona, centro = [z.lng, z.lat];
        const map = new maplibregl.Map({
            container: b.el.querySelector('.box-mappa'),
            style: L.STILE, center: centro,
            zoom: L.ZOOM_BOX, minZoom: L.ZOOM_BOX, maxZoom: L.ZOOM_BOX_MAX,
            pitch: L.INCLINAZIONE_BOX, bearing: L.ORIENTAMENTO_BOX,
            dragRotate: false, pitchWithRotate: false, touchPitch: false,   // niente rotazioni a mano
            attributionControl: false, antialias: true,
        });
        // promessa mantenuta quando la mappa è pronta (map.loaded() è falso anche mentre si muove)
        b.pronta = new Promise(ok => map.once('load', ok));
        map.touchZoomRotate.disableRotation();
        map.keyboard.disableRotation();
        map.addControl(new maplibregl.ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-left');
        map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

        // Spostamento solo entro il raggio: se il centro esce, lo riporto sul bordo.
        map.on('move', () => {
            if (b.liberoDaVincoli) return;                       // es. durante la rotazione intorno a un albero
            const c = map.getCenter();
            const { est, nord } = L.metri(c.lng, c.lat, centro);
            const d = Math.hypot(est, nord);
            if (d > L.RAGGIO_BOX_M + 0.5) {                     // mezzo metro di tolleranza: senza, l'arrotondamento richiama setCenter all'infinito
                const k = L.RAGGIO_BOX_M / d;
                map.setCenter(L.daMetri(est * k, nord * k, centro));
            }
        });

        map.on('load', async () => {
            S.areaFuoco(map, centro, L.RAGGIO_BOX_M);
            const scenaPronta = TALEE.librerie.then(({ THREE }) => {
                b.scena = TALEE.scena3d.crea(map, THREE);
                if (b.el.classList.contains('intero')) b.scena.fps = 60;
                map.addLayer(b.scena.layer);
                S.ordina(map);
                TALEE.alberi3d.registra(b.scena, a => a.zona === z.id);   // solo gli alberi della zona
                return b.scena;
            });
            D.verde().then(fc => S.verde(map, filtra(fc, vicino(z, 900))));
            D.edifici().then(fc => S.edifici(map, filtra(fc, vicino(z, 400))));
            const [scena, alberi] = await Promise.all([scenaPronta, D.alberi()]);
            const test = vicino(z, 300);
            TALEE.censimento3d.aggiungi(scena, alberi, (lng, lat) => test([lng, lat]));
        });
        TALEE.selezione.collega(map, () => b.scena);
        b.map = map;
    }

    // ------------------------------------------------------------ a tutto schermo
    function apri(id) {
        const b = elenco.find(x => x.zona.id === id);
        if (!b) return;
        // se era aperta una talea sulla città, prima si chiude
        if (document.body.classList.contains('albero-citta')) TALEE.pannelli.chiudi();
        elenco.forEach(x => { if (x !== b) x.el.classList.remove('intero'); });
        creaMappa(b);
        b.el.classList.add('intero');
        document.body.classList.add('box-aperto');
        if (b.scena) b.scena.fps = 60;                            // a tutto schermo, animazioni piene
        b.el.querySelector('.box-torna').focus();
        requestAnimationFrame(() => { b.map.resize(); aggiornaFumetti(); });
    }

    function chiudi() {
        const b = elenco.find(x => x.el.classList.contains('intero'));
        if (!b) return;
        TALEE.pannelli.chiudi();                                  // se un albero era aperto
        b.el.classList.remove('intero');
        document.body.classList.remove('box-aperto');
        if (b.scena) b.scena.fps = 30;
        requestAnimationFrame(() => { b.map.resize(); aggiornaFumetti(); });
    }

    // ------------------------------------------------------------ fumetti
    // Una linea dal centro della zona sulla città al centro del suo box.
    // Il box sta sopra la linea: così la linea sparisce dietro di lui.
    function aggiornaFumetti() {
        if (!citta || !svg) return;
        for (const b of elenco) {
            if (!b.gruppo) continue;                              // zona automatica: nessuna linea
            const visibile = LARGO.matches && !b.el.classList.contains('intero');
            b.gruppo.style.display = visibile ? '' : 'none';
            if (!visibile) continue;
            const p = citta.project([b.zona.lng, b.zona.lat]);
            const r = b.el.getBoundingClientRect();
            const linea = b.gruppo.querySelector('line');
            linea.setAttribute('x1', p.x);
            linea.setAttribute('y1', p.y);
            linea.setAttribute('x2', r.left + r.width / 2);
            linea.setAttribute('y2', r.top + r.height / 2);
            b.gruppo.querySelector('circle').setAttribute('cx', p.x);
            b.gruppo.querySelector('circle').setAttribute('cy', p.y);
        }
    }

    // ------------------------------------------------------------ costruzione
    function html(z) {
        return `
            <div class="box-mappa"></div>
            <header class="box-testa">
                <div class="box-titolo">
                    <h2>${esc(z.nome)}</h2>
                    ${TALEE.STUDIO && z.automatica ? `<button class="box-rinomina" type="button" aria-label="Rinomina la zona" title="Rinomina la zona">${ic('edit')}</button>` : ''}
                </div>
                <button class="box-apri" type="button" aria-label="${esc(z.nome)} a tutto schermo" title="A tutto schermo">${ic('open_in_full')}</button>
                ${TALEE.STUDIO ? `<button class="box-pianta" type="button" title="Pianta una talea in questa zona">${ic('potted_plant')}<span>Pianta una talea</span></button>` : ''}
                <button class="box-torna" type="button">${ic('close_fullscreen')}<span>Torna alla città</span></button>
            </header>`;
    }

    // Il box di una zona. Le zone fisse hanno il box piccolo a destra, con la sua linea;
    // quelle automatiche si aprono solo a tutto schermo (dalla barra o dal cerchio sulla città).
    function aggiungiBox(z) {
        if (elenco.some(b => b.zona.id === z.id)) return;
        const radice = document.getElementById('interfaccia');
        const el = document.createElement('section');
        el.className = 'box' + (z.automatica ? ' box-auto' : '');
        el.id = 'box-' + z.id;
        el.setAttribute('aria-label', 'Zona di dettaglio: ' + z.nome);
        el.innerHTML = html(z);                                   // il nome può averlo scelto chi usa lo Studio: html() lo rende sicuro
        radice.appendChild(el);

        let gruppo = null;
        if (!z.automatica) {
            gruppo = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            gruppo.innerHTML = '<line class="fumetto"></line><circle class="fumetto-punto" r="4"></circle>';
            svg.appendChild(gruppo);
            // puntatore sul box: la sua linea si fa più scura
            el.addEventListener('mouseenter', () => gruppo.classList.add('acceso'));
            el.addEventListener('mouseleave', () => gruppo.classList.remove('acceso'));
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = z.automatica ? 'auto' : '';
        btn.innerHTML = `${ic('zoom_in')}<span class="nome"></span><span class="conta"></span>`;
        btn.querySelector('.nome').textContent = z.nome;
        btn.addEventListener('click', () => apri(z.id));
        barra.appendChild(btn);

        const b = { zona: z, el, map: null, scena: null, gruppo, btn };
        elenco.push(b);
        el.querySelector('.box-apri').addEventListener('click', () => apri(z.id));
        el.querySelector('.box-torna').addEventListener('click', chiudi);
        if (TALEE.STUDIO) el.querySelector('.box-pianta').addEventListener('click', () => TALEE.pianta.avvia());
        const rinomina = el.querySelector('.box-rinomina');
        if (rinomina) rinomina.addEventListener('click', () => TALEE.pianta.rinominaZona(TALEE.zone.trova(z.id) || z));

        // Sul computer le mappe dei box fissi partono subito; le altre solo quando si aprono.
        if (LARGO.matches && !z.automatica) creaMappa(b);
    }

    // Barra delle zone: sul computer mostra solo le zone automatiche (le fisse hanno il box),
    // sul telefono tutte. Accanto al nome, il numero di talee.
    function aggiornaBarra() {
        if (!barra) return;
        elenco.forEach(b => { b.btn.querySelector('.conta').textContent = TALEE.zone.conta(b.zona.id) || ''; });
        barra.classList.toggle('con-auto', elenco.some(b => b.zona.automatica));
        // sul computer la barra si ferma prima dei pulsanti in alto a destra (nello Studio sono di più)
        const comandi = document.getElementById('comandi');
        barra.style.right = LARGO.matches && comandi ? (innerWidth - comandi.getBoundingClientRect().left + 14) + 'px' : '';
    }

    // Una zona automatica è sparita (meno di 3 talee): via il suo box, la sua mappa e il pulsante.
    function togliBox(b) {
        if (b.el.classList.contains('intero')) {                 // era aperto: si torna alla città
            TALEE.pannelli.chiudi();
            document.body.classList.remove('box-aperto');
        }
        if (b.scena) TALEE.alberi3d.dimentica(b.scena);
        if (b.map) { TALEE.selezione.fermaRotazione(); b.map.remove(); }
        b.el.remove();
        b.btn.remove();
        elenco.splice(elenco.indexOf(b), 1);
    }

    // Le zone sono cambiate: box nuovi, box spariti, nomi cambiati.
    function aggiornaZone(zone) {
        zone.forEach(aggiungiBox);
        const ids = new Set(zone.map(z => z.id));
        elenco.filter(b => !ids.has(b.zona.id)).forEach(togliBox);
        elenco.forEach((b) => {
            const z = zone.find(x => x.id === b.zona.id);
            b.zona = z;
            b.el.querySelector('h2').textContent = z.nome;
            b.el.setAttribute('aria-label', 'Zona di dettaglio: ' + z.nome);
            b.el.querySelector('.box-apri').setAttribute('aria-label', z.nome + ' a tutto schermo');
            b.btn.querySelector('.nome').textContent = z.nome;
        });
        aggiornaBarra();
        aggiornaFumetti();
    }

    let barra = null;
    function crea(mappaCitta) {
        citta = mappaCitta;
        const radice = document.getElementById('interfaccia');

        svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.id = 'fumetti';
        svg.setAttribute('aria-hidden', 'true');
        radice.appendChild(svg);

        barra = document.createElement('nav');
        barra.id = 'zone-barra';
        barra.setAttribute('aria-label', 'Zone di dettaglio');
        radice.appendChild(barra);

        // Le zone fisse ci sono subito; le automatiche arrivano con l'archivio (zone.js).
        TALEE.zone.tutte().forEach(aggiungiBox);
        TALEE.zone.quandoCambiano(aggiornaZone);
        TALEE.alberi.quandoCambiano(aggiornaBarra);
        aggiornaBarra();

        const preparaVisibili = () => {
            if (LARGO.matches) elenco.filter(b => !b.zona.automatica).forEach(creaMappa);
            aggiornaFumetti();
        };
        preparaVisibili();
        LARGO.addEventListener('change', () => { preparaVisibili(); elenco.forEach(b => b.map && b.map.resize()); });

        citta.on('move', aggiornaFumetti);
        addEventListener('resize', () => { aggiornaFumetti(); aggiornaBarra(); });

        // Sopra una zona della città il puntatore diventa una lente (il clic lo gestisce selezione.js).
        const tela = citta.getCanvas();
        citta.on('mouseenter', 'zone', () => { tela.dataset.cursore = 'zoom-in'; tela.style.cursor = 'zoom-in'; });
        citta.on('mouseleave', 'zone', () => { tela.dataset.cursore = ''; tela.style.cursor = ''; });

        addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && document.body.classList.contains('box-aperto') && !document.querySelector('dialog[open]')) chiudi();
        });
    }

    TALEE.box = {
        crea, apri, chiudi, LARGHEZZA,
        elenco: () => elenco,
        aperto: () => elenco.find(b => b.el.classList.contains('intero')) || null,
    };
})();
