/* =============================================================================
   TALEE — 🌱 Pianta una talea (solo Studio)
   -----------------------------------------------------------------------------
   Un pannello in tre passi:
     1 Punto   — clic sulla mappa (città o box aperto) e uno spillo trascinabile.
                 Si pianta solo nell'area della mappa e ad almeno
                 DISTANZA_MINIMA_M da un'altra talea;
     2 Modello — il catalogo con le miniature; il modello scelto compare
                 semitrasparente nel punto vero. In fondo: ＋ Aggiungi modello;
     3 Scheda  — specie e descrizione (un solo testo, impaginato da descrizione.js).
   Al salvataggio la talea entra nella sua zona (se cade in una) oppure, con
   altre talee libere vicine, fa nascere una zona nuova: lo Studio propone il
   nome del luogo e si può cambiare.

   Lo stesso pannello serve a ✏️ modificare una talea (si apre sulla Scheda;
   dai passi in alto si torna a Punto per spostarla o a Modello).
   Qui anche 🗑️ elimina talea e ✏️ rinomina zona.
   Se una zona automatica resta con meno di TALEE_PER_ZONA talee, sparisce.
   ============================================================================= */
(function () {
    'use strict';

    if (!TALEE.STUDIO) { TALEE.pianta = { crea() {}, avvia() {}, modifica() {}, elimina() {}, rinominaZona() {} }; return; }

    const { $, esc, avviso, conferma } = TALEE.u;
    const L = TALEE.luoghi;
    const ic = (nome) => `<span class="icona" aria-hidden="true">${nome}</span>`;
    const LARGO = matchMedia('(min-width: 821px)');
    const ZOOM_PUNTO = 17.2;                 // sulla città, dopo il primo clic ci si avvicina per la precisione
    const MODELLO_LEGGERO = { triangoli: 20000, mb: 2 };
    const FASI = ['punto', 'modello', 'scheda'];

    let el = null;
    let st = null;          // il lavoro in corso: { albero, fase, map, scenaDi, citta, punto, marker, modello, fantasma }
                            // albero: la talea da modificare, oppure null se è nuova
    let nuovo = null;       // modello appena scelto con Aggiungi modello: { glb, scena }

    // ------------------------------------------------------------ pannello
    function crea() {
        el = document.createElement('aside');
        el.id = 'pianta';
        el.className = 'pannello modulo';
        el.hidden = true;
        el.setAttribute('aria-labelledby', 'pianta-titolo');
        el.innerHTML = `
            <button class="chiudi" type="button" aria-label="Annulla">${ic('close')}</button>
            <h2 id="pianta-titolo">Pianta una talea</h2>
            <ol class="passi">${FASI.map((f, i) => `<li data-fase="${f}"><button type="button" data-vai="${f}">${i + 1} · ${f[0].toUpperCase() + f.slice(1)}</button></li>`).join('')}</ol>

            <section data-fase="punto">
                <p class="guida">Clicca sulla mappa dove piantarla. Trascina lo spillo per correggere.</p>
                <p class="pianta-stato" id="p-stato" aria-live="polite"></p>
                <div class="pianta-azioni"><button class="btn" type="button" id="p-avanti-1" disabled>AVANTI</button></div>
            </section>

            <section data-fase="modello" hidden>
                <div class="scelta-modello">
                    <p class="guida">Scegli l'albero: lo vedi già sulla mappa.</p>
                    <div class="catalogo" role="radiogroup" aria-label="Modelli"></div>
                    <div class="pianta-azioni">
                        <button class="btn btn-vuoto" type="button" data-vai="punto">INDIETRO</button>
                        <button class="btn" type="button" id="p-avanti-2" disabled>AVANTI</button>
                    </div>
                </div>
                <div class="nuovo-modello" hidden>
                    <p class="etichetta">Nuovo modello</p>
                    <div class="mini nm-mini"><img id="p-nm-img" alt="" hidden></div>
                    <p class="pianta-stato" id="p-nm-stato" aria-live="polite"></p>
                    <label for="p-nm-nome">Nome del modello</label>
                    <input id="p-nm-nome" type="text" maxlength="40" placeholder="Es. Quercia" autocomplete="off">
                    <div class="pianta-azioni">
                        <button class="btn btn-vuoto" type="button" id="p-nm-annulla">ANNULLA</button>
                        <button class="btn" type="button" id="p-nm-salva" disabled>AGGIUNGI</button>
                    </div>
                </div>
                <input type="file" id="p-file" accept=".glb,.3ds" hidden>
            </section>

            <section data-fase="scheda" hidden>
                <label for="p-specie">Specie</label>
                <input id="p-specie" type="text" maxlength="60" placeholder="Es. Tiglio selvatico" autocomplete="off">
                <label for="p-descr">Descrizione</label>
                <textarea id="p-descr" rows="12" maxlength="8000" placeholder="Chi l'ha piantata, quando, perché."></textarea>
                <details class="p-aiuto">
                    <summary>${ic('help')} Come impaginare</summary>
                    <ul>
                        <li>Una riga tutta in <b>MAIUSCOLO</b> apre una sezione (es. <code>LA PIANTA</code>).</li>
                        <li>In cima, <code>FAMIGLIA: Platanaceae</code> va nel riquadro dei dati; la prima riga è il nome scientifico.</li>
                        <li><code>LEGNO. testo…</code> mette in risalto la parola iniziale.</li>
                    </ul>
                </details>
                <p class="modulo-errore" id="p-errore" role="alert"></p>
                <div class="pianta-azioni">
                    <button class="btn btn-vuoto" type="button" data-vai="modello">INDIETRO</button>
                    <button class="btn" type="button" id="p-salva"></button>
                </div>
            </section>`;
        document.body.appendChild(el);

        el.querySelector('.chiudi').addEventListener('click', () => chiudi(false));
        el.querySelectorAll('[data-vai]').forEach(b => b.addEventListener('click', () => vaiA(b.dataset.vai)));
        $('p-avanti-1').addEventListener('click', () => vaiA('modello'));
        $('p-avanti-2').addEventListener('click', () => vaiA('scheda'));
        $('p-salva').addEventListener('click', salva);
        $('p-file').addEventListener('change', () => { const f = $('p-file').files[0]; $('p-file').value = ''; if (f) scegliFile(f); });
        $('p-nm-annulla').addEventListener('click', () => mostraNuovo(false));
        $('p-nm-salva').addEventListener('click', salvaNuovo);

        creaFinestraZona();

        // Esc annulla (prima di chiudere il box a tutto schermo)
        addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && st && !document.querySelector('dialog[open]')) {
                e.stopImmediatePropagation();
                chiudi(false);
            }
        }, true);
    }

    // ------------------------------------------------------------ avvio e chiusura
    // albero: la talea da modificare; senza, se ne pianta una nuova.
    function inizia(albero) {
        if (st) return;
        if (TALEE.cartella.stato() !== 'collegata') { avviso('Collega prima la cartella TALEE.', 'errore'); return; }
        TALEE.pannelli.chiudi();
        const b = TALEE.box.aperto();
        const map = b ? b.map : TALEE.mappaCitta.mappa();
        st = {
            albero: albero || null,
            fase: 'punto', map, citta: !b,
            scenaDi: () => (b ? b.scena : TALEE.mappaCitta.scena()),
            punto: null, marker: null, modello: albero ? albero.modello : null, fantasma: null,
        };
        $('pianta-titolo').textContent = albero ? 'Modifica la talea' : 'Pianta una talea';
        $('p-salva').innerHTML = albero ? 'SALVA' : `${ic('potted_plant')} PIANTA`;
        el.classList.toggle('modifica', !!albero);
        document.body.classList.add('pianta-attiva');
        map.on('click', clicMappa);
        el.hidden = false;
        stato('p-stato', '');
        if (albero) {
            $('p-specie').value = TALEE.alberi.titolo(albero);
            $('p-descr').value = albero.descrizione || '';
            metti([albero.lng, albero.lat]);
            vaiA('scheda');
        } else {
            vaiA('punto');
            el.querySelector('.chiudi').focus();
        }
    }
    const avvia = () => inizia(null);
    const modifica = (albero) => inizia(albero);

    // fatto: la talea è stata salvata (poi si apre lei, non serve rimettere a posto la vista)
    function chiudi(fatto) {
        if (!st) return;
        const { map, citta, marker, albero } = st;
        map.off('click', clicMappa);
        if (marker) marker.remove();
        togliFantasma();
        st = null;
        mostraNuovo(false);
        el.hidden = true;
        document.body.classList.remove('pianta-attiva');
        ['p-specie', 'p-descr'].forEach(id => { $(id).value = ''; });
        $('p-errore').textContent = '';
        if (fatto) return;
        if (albero) { TALEE.selezione.seleziona(albero); return; }     // modifica annullata: si torna alla talea
        const zero = { left: 0, right: 0, top: 0, bottom: 0 };
        map.easeTo({ padding: citta ? TALEE.mappaCitta.margini() : zero, duration: 600 });
    }

    function vaiA(fase) {
        if (!st) return;
        // senza un punto valido non si va avanti
        if (fase !== 'punto' && (!st.punto || $('p-avanti-1').disabled)) return;
        st.fase = fase;
        const i = FASI.indexOf(fase);
        el.querySelectorAll('.passi li').forEach((li, j) => {
            li.classList.toggle('fatto', j < i);
            if (j === i) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
            // ai passi già fatti si torna con un clic; modificando, a tutti
            li.querySelector('button').disabled = !(j < i || (st.albero && j !== i));
        });
        el.querySelectorAll('section[data-fase]').forEach(s => { s.hidden = s.dataset.fase !== fase; });
        if (st.marker) st.marker.setDraggable(fase === 'punto');
        if (fase === 'modello') disegnaCatalogo();
        if (fase === 'scheda') {
            const voce = catalogoAttuale.find(m => m.id === st.modello);
            if (voce && !$('p-specie').value) $('p-specie').value = voce.nome;
            $('p-specie').focus();
        }
    }

    function stato(id, testo, errore) {
        const p = $(id);
        p.textContent = testo;
        p.classList.toggle('errore', !!errore);
    }

    // ------------------------------------------------------------ 1 · punto
    function clicMappa(e) {
        if (!st || st.fase !== 'punto') return;
        metti(e.lngLat.toArray());
        // sulla città, da lontano, ci si avvicina: lo spillo si mette meglio
        if (st.citta && st.map.getZoom() < ZOOM_PUNTO - 0.7) {
            const padding = LARGO.matches ? { left: 400, right: 0, top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, bottom: innerHeight * 0.45 };
            st.map.flyTo({ center: st.punto, zoom: ZOOM_PUNTO, pitch: 50, padding, duration: 1400, essential: true });
        }
    }

    function metti(punto) {
        st.punto = punto;
        if (!st.marker) {
            st.marker = new maplibregl.Marker({ draggable: true, color: '#BC4749' }).setLngLat(punto).addTo(st.map);
            st.marker.on('dragend', () => { if (st) metti(st.marker.getLngLat().toArray()); });
        } else {
            st.marker.setLngLat(punto);
        }
        controlla();
    }

    // Si può piantare qui? Il risultato si legge sotto la guida.
    function controlla() {
        const p = st.punto;
        let ok = true, testo;
        if (!L.inArea(p)) {
            ok = false;
            testo = 'Qui non si può: è fuori dall\'area della mappa.';
        } else {
            let vicina = null, dMin = Infinity;
            TALEE.alberi.lista().forEach((a) => {
                if (st.albero && a.id === st.albero.id) return;       // modificando: non conta sé stessa
                const d = L.distanza([a.lng, a.lat], p);
                if (d < dMin) { dMin = d; vicina = a; }
            });
            if (vicina && dMin < L.DISTANZA_MINIMA_M) {
                ok = false;
                testo = `Troppo vicina a «${TALEE.alberi.titolo(vicina)}» (${Math.round(dMin)} m): spostala di qualche metro.`;
            } else {
                const z = TALEE.zone.zonaPer(p);
                testo = z ? `Zona: ${z.nome}` : 'Fuori dalle zone: starà sulla mappa della città.';
            }
        }
        stato('p-stato', testo, !ok);
        $('p-avanti-1').disabled = !ok;
        if (st.fantasma) mostraFantasma();
    }

    // ------------------------------------------------------------ 2 · modello
    let catalogoAttuale = [];

    async function disegnaCatalogo() {
        catalogoAttuale = await TALEE.modelli.elenco();
        if (!st) return;
        const box = el.querySelector('.catalogo');
        box.innerHTML = catalogoAttuale.map(m => `
            <button type="button" class="modello" role="radio" aria-checked="false" data-id="${esc(m.id)}">
                <span class="mini"><img alt="" hidden></span><span class="nome">${esc(m.nome)}</span>
            </button>`).join('') + `
            <button type="button" class="modello aggiungi">
                <span class="mini">${ic('add')}</span><span class="nome">Aggiungi modello</span>
            </button>`;
        box.querySelectorAll('.modello[data-id]').forEach(b => b.addEventListener('click', () => scegli(b.dataset.id)));
        box.querySelector('.aggiungi').addEventListener('click', () => $('p-file').click());
        catalogoAttuale.forEach((m) => {
            const img = box.querySelector(`.modello[data-id="${CSS.escape(m.id)}"] img`);
            TALEE.modelli.prendi(m.id)
                .then(r => miniatura(m.id, r.scena))
                .then((url) => { img.src = url; img.hidden = false; })
                .catch(e => console.warn('[miniatura]', m.id, e.message));
        });
        scegli(st.modello || (catalogoAttuale[0] && catalogoAttuale[0].id));
    }

    function scegli(id) {
        if (!st || !id) return;
        st.modello = id;
        el.querySelectorAll('.catalogo .modello[data-id]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.id === id)));
        $('p-avanti-2').disabled = false;
        mostraFantasma();
    }

    // Il modello scelto, semitrasparente, nel punto vero della mappa.
    let giro = 0;
    async function mostraFantasma() {
        const mio = ++giro;
        const scena = st && st.scenaDi();
        if (!scena || !st.modello || !st.punto) return;
        let modello;
        try { modello = (await TALEE.modelli.prendi(st.modello)).scena; } catch (e) { return; }
        if (mio !== giro || !st) return;                          // nel frattempo si è scelto altro
        togliFantasma();
        const f = modello.clone(true);
        f.traverse((o) => {
            if (!o.isMesh) return;
            const lista = [].concat(o.material).map((m) => {
                const c = m.clone();
                c.transparent = true; c.opacity = 0.55; c.depthWrite = false;
                return c;
            });
            o.material = Array.isArray(o.material) ? lista : lista[0];
        });
        const { x, z } = scena.posizione(st.punto[0], st.punto[1]);
        f.scale.setScalar(L.ALTEZZA_ALBERO_M);
        f.position.set(x, 0, z);
        scena.scene.add(f);
        st.fantasma = { scena, f };
        scena.ridisegna();
    }

    function togliFantasma() {
        if (!st || !st.fantasma) return;
        const { scena, f } = st.fantasma;
        scena.scene.remove(f);
        f.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(m => m.dispose()); });
        st.fantasma = null;
        scena.ridisegna();
    }

    // Miniature del catalogo: un solo disegnatore Three.js nascosto, un'immagine per modello.
    let pittore = null;
    const miniature = new Map();
    async function miniatura(id, scenaModello) {
        if (id && miniature.has(id)) return miniature.get(id);
        const { THREE } = await TALEE.librerie;
        if (!pittore) {
            pittore = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
            pittore.setPixelRatio(1);
            pittore.setSize(220, 220);
        }
        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xffffff, 0x74805e, 1.25));
        const sole = new THREE.DirectionalLight(0xfff2dd, 1.05);
        sole.position.set(-3, 5, 4);
        scene.add(sole);
        const m = scenaModello.clone(true);
        scene.add(m);
        const dim = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
        const raggio = 0.55 * Math.max(dim.y, dim.x, dim.z);
        const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
        const distanza = raggio / Math.sin(15 * Math.PI / 180);
        camera.position.set(0, dim.y / 2 + distanza * 0.3, distanza * 0.95);
        camera.lookAt(0, dim.y / 2, 0);
        pittore.render(scene, camera);
        const url = pittore.domElement.toDataURL('image/png');
        if (id) miniature.set(id, url);
        return url;
    }

    // ------------------------------------------------------------ ＋ Aggiungi modello
    function mostraNuovo(si) {
        el.querySelector('.scelta-modello').hidden = si;
        el.querySelector('.nuovo-modello').hidden = !si;
        if (!si) nuovo = null;
    }

    const triangoli = (scena) => {
        let n = 0;
        scena.traverse(o => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
        return Math.round(n);
    };
    const migliaia = (n) => n.toLocaleString('it-IT');

    async function scegliFile(file) {
        mostraNuovo(true);
        $('p-nm-img').hidden = true;
        $('p-nm-salva').disabled = true;
        $('p-nm-nome').value = '';
        if (!/\.(glb|3ds)$/i.test(file.name)) { stato('p-nm-stato', 'Serve un file .glb o .3ds.', true); return; }
        stato('p-nm-stato', 'Leggo il modello…');
        try {
            const buffer = await file.arrayBuffer();
            let glb = buffer, pronto = null, nota = '';
            // un .glb leggero si copia così com'è: colori e texture restano quelli scelti da chi l'ha fatto
            if (/\.glb$/i.test(file.name) && file.size <= MODELLO_LEGGERO.mb * 1024 * 1024) {
                pronto = await TALEE.modelli.prepara(buffer);
                const n = triangoli(pronto.scena);
                if (n > MODELLO_LEGGERO.triangoli) pronto = null;
                else nota = `Modello leggero (${migliaia(n)} triangoli): resta com'è.`;
            }
            if (!pronto) {
                stato('p-nm-stato', 'Il modello è pesante: lo alleggerisco…');
                const r = await TALEE.alleggerisci.converti(buffer, file.name);
                glb = r.glb;
                pronto = await TALEE.modelli.prepara(glb);
                nota = `Alleggerito: da ${migliaia(r.prima)} a ${migliaia(r.dopo)} triangoli.`;
            }
            nuovo = { glb, scena: pronto.scena };
            $('p-nm-img').src = await miniatura(null, pronto.scena);
            $('p-nm-img').hidden = false;
            stato('p-nm-stato', nota);
            const base = file.name.replace(/\.(glb|3ds)$/i, '').replace(/[_-]+/g, ' ').trim();
            $('p-nm-nome').value = base ? base[0].toUpperCase() + base.slice(1) : '';
            $('p-nm-salva').disabled = false;
            $('p-nm-nome').focus();
        } catch (e) {
            console.error(e);
            stato('p-nm-stato', 'Non riesco a leggere questo file.', true);
        }
    }

    async function salvaNuovo() {
        const nome = $('p-nm-nome').value.trim();
        if (!nome) { stato('p-nm-stato', 'Scrivi il nome del modello.', true); $('p-nm-nome').focus(); return; }
        if (!nuovo) return;
        const btn = $('p-nm-salva');
        btn.disabled = true;
        try {
            const voce = await TALEE.modelli.aggiungi(nuovo.glb, nome);
            miniature.set(voce.id, $('p-nm-img').src);
            mostraNuovo(false);
            if (st) st.modello = voce.id;
            await disegnaCatalogo();
            avviso(`«${nome}» aggiunto al catalogo.`);
        } catch (e) {
            console.error(e);
            stato('p-nm-stato', 'Salvataggio non riuscito: la cartella TALEE è collegata?', true);
            btn.disabled = false;
        }
    }

    // ------------------------------------------------------------ 3 · scheda e salvataggio
    async function salva() {
        const specie = $('p-specie').value.trim();
        if (!specie) { $('p-errore').textContent = 'Scrivi la specie.'; $('p-specie').focus(); return; }
        const vecchio = st.albero;
        const campi = {
            specie,
            descrizione: $('p-descr').value.trim(),
            modello: st.modello,
            lng: +st.punto[0].toFixed(6), lat: +st.punto[1].toFixed(6),
        };
        // la zona: quella del punto; modificando senza spostare, resta quella di prima
        const spostata = !vecchio || L.distanza([vecchio.lng, vecchio.lat], [campi.lng, campi.lat]) > 0.5;
        const zona = TALEE.zone.zonaPer([campi.lng, campi.lat]);
        campi.zona = spostata ? (zona ? zona.id : null) : vecchio.zona;

        // spostandola fuori dalla sua zona automatica, la zona potrebbe sparire: si chiede prima
        if (vecchio) {
            const sparisce = TALEE.zone.sparirebbe(vecchio, campi.zona);
            if (sparisce && !await conferma('Spostare la talea?', [
                `La zona «${sparisce.nome}» resterà con ${TALEE.zone.conta(sparisce.id) - 1} talee e sparirà.`,
                'Le sue talee resteranno sulla mappa della città.'], 'SPOSTA')) return;
        }

        const btn = $('p-salva');
        btn.disabled = true;
        try {
            let albero;
            if (vecchio) {
                albero = await TALEE.alberi.modifica(vecchio.id, campi);
            } else {
                albero = { id: 'talea-' + Date.now().toString(36), ...campi, creatoIl: new Date().toISOString() };
                await TALEE.alberi.aggiungi(albero);
            }
            const sparite = await TALEE.zone.sciogliPovere();
            let nata = null;
            const cand = TALEE.zone.candidata(albero);
            if (cand) nata = await TALEE.zone.nasci(cand, await chiediNomeZona(cand));
            chiudi(true);
            avviso([vecchio ? 'Talea aggiornata.' : 'Talea piantata.',
                sparite.length ? `La zona «${sparite[0].nome}» è sparita.` : '',
                nata ? `È nata la zona «${nata.nome}».` : ''].filter(Boolean).join(' '));
            TALEE.selezione.seleziona(albero);                    // si apre: pronta per la prima voce
        } catch (e) {
            console.error(e);
            $('p-errore').textContent = 'Salvataggio non riuscito: la cartella TALEE è collegata?';
        } finally {
            btn.disabled = false;
        }
    }

    // ------------------------------------------------------------ 🗑️ elimina una talea
    async function elimina(albero) {
        if (TALEE.cartella.stato() !== 'collegata') { avviso('Collega prima la cartella TALEE.', 'errore'); return; }
        const n = TALEE.voci.di(albero.id).length;
        const sparisce = TALEE.zone.sparirebbe(albero, null);
        const ok = await conferma('Eliminare la talea?', [
            `«${TALEE.alberi.titolo(albero)}» sparirà dalla mappa e andrà nel cestino.`,
            n ? `${n === 1 ? 'La sua voce andrà' : `Le sue ${n} voci andranno`} nel cestino, con foto e audio.` : '',
            sparisce ? `La zona «${sparisce.nome}» resterà con ${TALEE.zone.conta(sparisce.id) - 1} talee e sparirà.` : '',
        ]);
        if (!ok) return;
        try {
            TALEE.pannelli.chiudi();
            await TALEE.voci.eliminaDi(albero.id);
            await TALEE.alberi.elimina(albero.id);
            const sparite = await TALEE.zone.sciogliPovere();
            avviso(`«${TALEE.alberi.titolo(albero)}» eliminata.` + (sparite.length ? ` La zona «${sparite[0].nome}» è sparita.` : ''));
        } catch (e) {
            console.error(e);
            avviso('Eliminazione non riuscita: la cartella TALEE è collegata?', 'errore');
        }
    }

    // ------------------------------------------------------------ il nome di una zona
    function creaFinestraZona() {
        const d = document.createElement('dialog');
        d.id = 'finestra-zona';
        d.className = 'finestra modulo';
        d.setAttribute('aria-labelledby', 'zona-titolo');
        d.innerHTML = `
            <h2 id="zona-titolo"></h2>
            <p class="modulo-albero" id="z-conta"></p>
            <label for="z-nome">Nome della zona</label>
            <input id="z-nome" type="text" maxlength="40" autocomplete="off">
            <button class="btn" type="button" id="z-salva">SALVA</button>`;
        document.body.appendChild(d);
        $('z-salva').addEventListener('click', () => d.close('si'));
        $('z-nome').addEventListener('keydown', (e) => { if (e.key === 'Enter') d.close('si'); });
    }

    // Apre la finestra e restituisce (promessa) { nome, salvato }.
    // valore: il nome già scritto · proposta: promessa di un nome da proporre (se il campo è vuoto)
    function chiediNome(titolo, testo, valore, proposta) {
        const d = $('finestra-zona'), campo = $('z-nome');
        $('zona-titolo').innerHTML = `${ic('zoom_in')} ${esc(titolo)}`;
        $('z-conta').textContent = testo;
        campo.value = valore || '';
        campo.placeholder = proposta ? 'Cerco il nome del luogo…' : 'Nome della zona';
        d.returnValue = '';
        d.showModal();
        if (proposta) proposta.then((n) => {
            if (!campo.value) { campo.value = n; campo.select(); }
            campo.placeholder = 'Nome della zona';
        });
        else campo.select();
        return new Promise((ok) => d.addEventListener('close',
            () => ok({ nome: campo.value.trim(), salvato: d.returnValue === 'si' }), { once: true }));
    }

    // Nasce una zona: il nome si chiede sempre (chiudendo la finestra resta quello proposto).
    async function chiediNomeZona(cand) {
        const r = await chiediNome('È nata una zona', `${cand.membri.length} talee vicine: da ora hanno un box tutto loro.`, '', proponiNome(cand));
        return r.nome;
    }

    // ✏️ Rinomina una zona automatica (dal suo box).
    async function rinominaZona(zona) {
        const n = TALEE.zone.conta(zona.id);
        const r = await chiediNome('Rinomina la zona', `${n} ${n === 1 ? 'talea' : 'talee'}.`, zona.nome, null);
        if (!r.salvato || !r.nome || r.nome === zona.nome) return;
        try {
            await TALEE.zone.rinomina(zona.id, r.nome);
            avviso('Nome della zona aggiornato.');
        } catch (e) {
            console.error(e);
            avviso('Salvataggio non riuscito: la cartella TALEE è collegata?', 'errore');
        }
    }

    // Il nome del luogo al centro della zona (ricerca inversa di OpenStreetMap):
    // un parco o un giardino se c'è, altrimenti la via o il quartiere.
    async function proponiNome(cand) {
        const riserva = TALEE.zone.nomeDiRiserva();
        try {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 5000);
            const url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=it' +
                `&lat=${cand.lat}&lon=${cand.lng}`;
            const r = await fetch(url, { signal: ctrl.signal });
            clearTimeout(t);
            if (!r.ok) return riserva;
            const j = await r.json();
            const a = j.address || {};
            if (j.name && /leisure|landuse|amenity|park/.test(j.category || '')) return j.name;
            return a.park || a.road || a.pedestrian || a.neighbourhood || a.suburb || j.name || riserva;
        } catch (e) {
            return riserva;
        }
    }

    TALEE.pianta = { crea, avvia, modifica, elimina, rinominaZona };
})();
