/* =============================================================================
   TALEE — far emergere gli alberi del progetto
   -----------------------------------------------------------------------------
   Sotto ogni albero, a terra:
     - un'ombra morbida, che lo appoggia sul terreno e gli dà volume;
     - un'aiuola luminosa: alone chiaro e anello rosso (il colore delle voci).
       L'anello ha tre stati: a riposo · sotto il puntatore (si accende) ·
       albero aperto (pulsa piano).
   Sulla mappa della città ogni zona ha un solo segnalino fisso, sul bordo
   del suo cerchio: albero e numero di talee (vedi «segnalini sulla città»).
   Le sfumature si disegnano al volo: nessuna immagine da gestire.
   ============================================================================= */
(function () {
    'use strict';

    const L = TALEE.luoghi;
    const ROSSO = '#BC4749';
    const RIDOTTO = matchMedia('(prefers-reduced-motion: reduce)');
    const ic = (nome) => `<span class="icona" aria-hidden="true">${nome}</span>`;

    // ------------------------------------------------------------ sfumature (una volta sola)
    const trame = new Map();
    function sfumatura(THREE, nome, colore, opacita) {
        if (trame.has(nome)) return trame.get(nome);
        const tela = document.createElement('canvas');
        tela.width = tela.height = 128;
        const g = tela.getContext('2d');
        const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        r.addColorStop(0, `rgba(${colore},${opacita})`);
        r.addColorStop(0.55, `rgba(${colore},${opacita * 0.55})`);
        r.addColorStop(1, `rgba(${colore},0)`);
        g.fillStyle = r;
        g.fillRect(0, 0, 128, 128);
        const t = new THREE.CanvasTexture(tela);
        t.colorSpace = THREE.SRGBColorSpace;
        trame.set(nome, t);
        return t;
    }

    // Un disco steso a terra (nella scena l'alto è y).
    function disco(THREE, raggio, materiale, quota) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(raggio * 2, raggio * 2), materiale);
        m.rotation.x = -Math.PI / 2;
        m.position.y = quota;
        m.renderOrder = 1;
        return m;
    }

    // ------------------------------------------------------------ aiuola di un albero
    // Restituisce { gruppo, stato(s) } con s = 'riposo' | 'sopra' | 'aperto'
    function aiuola(scena, x, z) {
        const { THREE } = scena;
        const R = L.ALTEZZA_ALBERO_M * 0.5;                    // circa la larghezza della chioma
        const gruppo = new THREE.Group();
        gruppo.position.set(x, 0, z);
        const trasparente = { transparent: true, depthWrite: false };

        gruppo.add(disco(THREE, R * 1.3, new THREE.MeshBasicMaterial({ ...trasparente,
            map: sfumatura(THREE, 'ombra', '31,45,26', 0.55) }), 0.15));
        const alone = disco(THREE, R * 1.15, new THREE.MeshBasicMaterial({ ...trasparente,
            map: sfumatura(THREE, 'alone', '255,248,225', 0.85) }), 0.3);
        gruppo.add(alone);

        // anello: uno sottile sempre visibile e uno largo, più tenue, per "accenderlo"
        const anello = new THREE.Mesh(new THREE.RingGeometry(R * 0.9, R, 64),
            new THREE.MeshBasicMaterial({ ...trasparente, color: ROSSO, opacity: 0.95, side: THREE.DoubleSide }));
        const acceso = new THREE.Mesh(new THREE.RingGeometry(R * 0.82, R * 1.1, 64),
            new THREE.MeshBasicMaterial({ ...trasparente, color: ROSSO, opacity: 0, side: THREE.DoubleSide }));
        [anello, acceso].forEach(m => { m.rotation.x = -Math.PI / 2; m.position.y = 0.45; m.renderOrder = 2; gruppo.add(m); });

        let stato = 'riposo';
        const chiave = 'aiuola-' + x.toFixed(1) + ',' + z.toFixed(1);
        const pulsa = (ora) => {
            if (stato !== 'aperto') return;
            const k = RIDOTTO.matches ? 0.5 : 0.5 + 0.5 * Math.sin(ora / 2000 * Math.PI * 2);
            acceso.material.opacity = 0.25 + 0.45 * k;
            acceso.scale.setScalar(1 + 0.08 * k);
        };
        const togli = scena.ogniFotogramma(pulsa);

        return {
            gruppo,
            stato(nuovo) {
                if (nuovo === stato) return;
                stato = nuovo;
                acceso.scale.setScalar(1);
                acceso.material.opacity = nuovo === 'sopra' ? 0.55 : nuovo === 'aperto' ? 0.5 : 0;
                scena.animazione(chiave, nuovo === 'aperto' && !RIDOTTO.matches);
                scena.ridisegna();
            },
            elimina() { togli(); scena.animazione(chiave, false); },
        };
    }

    // ------------------------------------------------------------ segnalini sulla città
    // Un solo segnalino, sempre uguale e fisso a ogni zoom:
    //   - per ogni zona (fissa o automatica), sul punto nord del bordo del suo cerchio:
    //     albero e numero di talee della zona; un clic apre la zona a tutto schermo;
    //   - per ogni talea fuori da ogni zona, lo stesso segnalino («1») con una punta,
    //     appoggiato sulla talea; un clic la apre.
    // Al passaggio del puntatore si apre il nome e il cerchio della zona si accende
    // (e al contrario: sopra il cerchio si accende il segnalino).
    // I segnalini si aggiornano senza ricrearli: così il numero può scorrere quando cambia.
    let citta = null;
    let entrata = false;                 // la mappa è già scesa sulla città (fine dell'intro)?
    let accesa = null;                   // id della zona accesa dal puntatore
    const segnalini = new Map();         // 'z:<zona>' o 't:<talea>' → { el, marker, n, zonaId, apri }

    function crea(conPunta) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'segnalino' + (conPunta ? ' con-punta' : '');
        el.innerHTML = `<span class="segnalino-corpo">${ic('park')}<span class="segnalino-n"></span>`
            + `<span class="segnalino-nome"><span><span class="nome"></span>${conPunta ? '' : ic('open_in_full')}</span></span></span>`;
        const s = { el, n: undefined, zonaId: null, apri: null };
        // la punta indica la talea; il segnalino di una zona sta a cavallo del bordo del cerchio
        s.marker = new maplibregl.Marker({ element: el, anchor: conPunta ? 'bottom' : 'center', offset: conPunta ? [0, -9] : [0, 0] });
        el.addEventListener('click', (e) => { e.stopPropagation(); s.apri(); });
        const su = () => (s.zonaId ? accendi(s.zonaId) : el.classList.add('acceso'));
        const giu = () => (s.zonaId ? accendi(null) : el.classList.remove('acceso'));
        el.addEventListener('mouseenter', su);
        el.addEventListener('mouseleave', giu);
        el.addEventListener('focus', su);
        el.addEventListener('blur', giu);
        return s;
    }

    // Accende una zona: il suo cerchio sulla mappa e il suo segnalino. null = spegne.
    function accendi(zonaId) {
        if (accesa === zonaId) return;
        const stato = (id, acceso) => {
            try { if (citta.getSource('zone')) citta.setFeatureState({ source: 'zone', id }, { acceso }); } catch (e) { /* zona appena tolta */ }
            const s = segnalini.get('z:' + id);
            if (s) s.el.classList.toggle('acceso', acceso);
        };
        if (accesa) stato(accesa, false);
        accesa = zonaId;
        if (zonaId) stato(zonaId, true);
    }

    // Il numero: la prima volta si scrive e basta; poi la cifra vecchia esce in alto,
    // la nuova sale dal basso e dal segnalino parte un anello (conferma che è cambiato).
    function scriviNumero(s, n) {
        if (s.n === n) return;
        const prima = s.n;
        s.n = n;
        const box = s.el.querySelector('.segnalino-n');
        const nuovo = document.createElement('span');
        nuovo.textContent = n;
        if (prima === undefined || !entrata || RIDOTTO.matches) {
            box.replaceChildren(nuovo);
            if (prima !== undefined && entrata) squilla(s);
            return;
        }
        box.querySelectorAll('span').forEach((v) => {
            v.className = 'esce';
            v.addEventListener('animationend', () => v.remove(), { once: true });
        });
        nuovo.className = 'entra';
        box.appendChild(nuovo);
        squilla(s);
    }

    function squilla(s) {
        s.el.classList.remove('squillo');
        void s.el.offsetWidth;               // riparte l'animazione anche se era già partita
        s.el.classList.add('squillo');
    }

    // Il segnalino «spunta» dal bordo del cerchio: una volta sola, all'entrata o quando nasce.
    function spunta(s, ritardo) {
        s.el.style.setProperty('--ritardo', ritardo + 'ms');
        s.el.classList.add('spunta');
        setTimeout(() => s.el.classList.remove('spunta'), ritardo + 900);
    }

    // Ridisegna i segnalini a partire da zone e talee.
    function aggiorna() {
        const voluti = TALEE.zone.tutte().map(z => ({
            chiave: 'z:' + z.id, zonaId: z.id, nome: z.nome, n: TALEE.zone.conta(z.id),
            lngLat: L.daMetri(0, L.RAGGIO_BOX_M, [z.lng, z.lat]),
            apri: () => TALEE.box.apri(z.id),
        }));
        TALEE.alberi.lista().filter(a => !a.zona).forEach(a => voluti.push({
            chiave: 't:' + a.id, zonaId: null, nome: TALEE.alberi.titolo(a), n: 1,
            lngLat: [a.lng, a.lat],
            apri: () => TALEE.selezione.seleziona(a),
        }));

        const tenuti = new Set();
        voluti.forEach((v) => {
            tenuti.add(v.chiave);
            let s = segnalini.get(v.chiave);
            const nuovo = !s;
            if (nuovo) { s = crea(!v.zonaId); segnalini.set(v.chiave, s); }
            s.zonaId = v.zonaId;
            s.apri = v.apri;
            s.el.querySelector('.nome').textContent = v.nome;
            s.el.setAttribute('aria-label', v.zonaId
                ? `${v.nome}: ${v.n} ${v.n === 1 ? 'talea' : 'talee'}. Apri la zona`
                : `Apri ${v.nome}`);
            s.marker.setLngLat(v.lngLat);
            scriviNumero(s, v.n);
            if (nuovo) {
                s.marker.addTo(citta);
                if (entrata) spunta(s, 0);
            }
        });
        segnalini.forEach((s, k) => {
            if (tenuti.has(k)) return;
            if (s.zonaId && accesa === s.zonaId) accesa = null;
            s.marker.remove();
            segnalini.delete(k);
        });
    }

    // Da chiamare quando cambiano le talee o le zone.
    function segnaliniCitta(map) {
        if (!citta) {
            citta = map;
            // puntatore sopra un cerchio: si accende anche il suo segnalino
            map.on('mousemove', 'zone', (e) => { const f = e.features && e.features[0]; if (f) accendi(f.properties.id); });
            map.on('mouseleave', 'zone', () => accendi(null));
        }
        aggiorna();
    }

    // All'uscita dall'intro: i segnalini spuntano uno dopo l'altro, mentre il mosaico si chiude.
    function entra() {
        if (entrata) return;
        entrata = true;
        [...segnalini.values()].forEach((s, i) => spunta(s, 700 + Math.min(i, 5) * 90));
    }

    TALEE.risalto = { aiuola, segnalini: segnaliniCitta, entra };
})();
