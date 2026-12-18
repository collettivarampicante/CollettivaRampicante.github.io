/* =============================================================================
   MOSAICO TALEE — schermata d'ingresso
   (copia di MOSAICO_INTRO/mosaico.js del progetto precedente)
   -----------------------------------------------------------------------------
   Uso: lo avvia codice/intro.js con
     const mosaico = MosaicoTalee.crea({ velo: '#intro', cartella: '…/intro/foto/' });
     mosaico.esci().then(() => { … apri la mappa … });

   Le foto arrivano da window.MOSAICO_FOTO, scritto in intro/elenco_foto.js.
   L'elenco lo aggiorna da solo lo Studio leggendo la cartella intro/foto/.
   Ogni voce: { file, didascalia, fuoco: "x% y%" } più, facoltativi,
   autore e licenza per le foto non proprie.

   La logica "pennello": una foto alla volta è quella corrente. Quando il cursore
   entra in una cella che non la mostra ancora, la cella passa alla foto corrente;
   quando entra in una cella che la mostra già, parte la foto successiva.
   ============================================================================= */
(function () {
    'use strict';

    const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
    const EASE_EXIT = 'cubic-bezier(0.55, 0.055, 0.675, 0.19)';
    const DA = {
        sinistra: 'inset(0 100% 0 0)', destra: 'inset(0 0 0 100%)',
        alto: 'inset(0 0 100% 0)', basso: 'inset(100% 0 0 0)',
    };

    const PREDEFINITI = {
        cartella: 'FOTO_x_mosaico/',
        foto: null,               // se null usa window.MOSAICO_FOTO
        cella: [240, 300],        // misura indicativa della cella sul desktop (≈ 4:5)
        durata: 520,              // ms, apertura di una cella
        autopilota: 1800,         // ms, solo su schermi touch quando nessuno tocca
        minimo: 3,                // sotto questo numero di foto resta il pannello sul campo pieno
        precarico: 6,             // foto caricate subito; le altre arrivano in background
        massimo: 40,
        grigio: false,            // trattamento unico in bianco e nero
    };

    function crea(opzioni) {
        const o = Object.assign({}, PREDEFINITI, opzioni);
        const velo = typeof o.velo === 'string' ? document.querySelector(o.velo) : o.velo;
        if (!velo) throw new Error('MosaicoTalee: contenitore non trovato');
        velo.classList.add('mt-velo');
        velo.classList.toggle('mt-grigio', !!o.grigio);
        const mosaico = velo.querySelector('.mt-mosaico');
        const pannello = velo.querySelector('.mt-pannello');
        const didascalia = velo.querySelector('.mt-didascalia');
        const pulsante = velo.querySelector('.mt-entra');
        const suggerimento = velo.querySelector('.mt-suggerimento');

        const RM = matchMedia('(prefers-reduced-motion: reduce)');
        const TOUCH = matchMedia('(hover: none)');
        if (TOUCH.matches && suggerimento) suggerimento.textContent = 'Trascina il dito sulle foto per ricomporle.';

        let foto = [], geo = [];
        let W = 0, H = 0, cols = 0, rows = 0, xs = [], ys = [];
        const celle = new Map();
        let strato = 0, attivo = false, prec = null, ultimoGesto = 0, generazione = 0, lotto = 0;

        // ------------------------------------------------------------ foto
        function fuocoDa(s) {
            const p = String(s || '').trim().split(/\s+/);
            const x = parseFloat(p[0]), y = parseFloat(p[1]);
            return [isNaN(x) ? 0.5 : x / 100, isNaN(y) ? 0.5 : y / 100];
        }
        function voci(lista) {
            return (lista || []).filter((d) => d && (d.src || d.file)).slice(0, o.massimo).map((d) => {
                const src = d.src || (o.cartella + String(d.file).split('/').map(encodeURIComponent).join('/'));
                const [fx, fy] = fuocoDa(d.fuoco);
                return Object.assign({}, d, { src, fx, fy });
            });
        }
        function carica(lista) {
            return Promise.all(lista.map((d) => new Promise((ok) => {
                const img = new Image();
                // basta onload: decode() in alcuni browser non risponde mai e bloccherebbe il mosaico
                img.onload = () => ok(Object.assign(d, { w: img.naturalWidth, h: img.naturalHeight, img }));
                img.onerror = () => { console.warn('MosaicoTalee: foto non leggibile', d.src); ok(null); };
                img.src = d.src;
            }))).then((r) => r.filter(Boolean));
        }
        function geometria() {
            geo = foto.map((f) => {
                const s = Math.max(W / f.w, H / f.h);
                const dw = f.w * s, dh = f.h * s;
                return { dw, dh, ox: (W - dw) * f.fx, oy: (H - dh) * f.fy };
            });
        }
        function dipingi(layer, cl, i) {
            const f = foto[i], g = geo[i];
            layer.style.backgroundImage = 'url("' + f.src.replace(/"/g, '%22') + '")';
            layer.style.backgroundSize = g.dw + 'px ' + g.dh + 'px';
            layer.style.backgroundPosition = (g.ox - cl.x) + 'px ' + (g.oy - cl.y) + 'px';
        }

        // ------------------------------------------------------------ griglia e pannello
        function griglia() {
            W = velo.clientWidth || innerWidth; H = velo.clientHeight || innerHeight;
            cols = Math.max(2, Math.round(W / o.cella[0]));
            // desktop: celle verticali; tablet e telefono: quasi quadrate, così resta spazio al mosaico
            const compatto = cols < 4;
            rows = compatto ? Math.max(3, Math.round(H / (W / cols))) : Math.max(3, Math.round(H / o.cella[1]));
            xs = Array.from({ length: cols + 1 }, (_, i) => Math.round(i * W / cols));
            ys = Array.from({ length: rows + 1 }, (_, i) => Math.round(i * H / rows));

            // il pannello prende 2 colonne sul desktop, tutta la larghezza sotto le 4 colonne,
            // e le righe che servono al suo contenuto
            const span = compatto ? cols : 2;
            const pw = xs[span];
            pannello.classList.toggle('mt-compatto', compatto);
            pannello.style.width = pw + 'px';
            pannello.style.top = 'auto';
            pannello.style.height = 'auto';
            const cs = getComputedStyle(pannello);
            const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
            pannello.style.setProperty('--mt-h1', (compatto ? Math.min(88, (pw - pad) / 6.4) : Math.min(124, (pw - pad) / 3.7)) + 'px');
            const serve = pannello.offsetHeight;
            let k = 1;
            while (k < rows && H - ys[rows - k] < serve) k++;
            pannello.style.top = ys[rows - k] + 'px';
            pannello.style.height = (H - ys[rows - k]) + 'px';
            return { c1: span, r0: rows - k };
        }

        function costruisci(conEntrata) {
            const gen = ++generazione;
            mosaico.replaceChildren();
            celle.clear();
            prec = null;
            const area = griglia();
            geometria();
            if (foto.length < o.minimo) { strato = 0; aggiornaDidascalia(); attivo = false; return; }

            const tutte = [];
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    if (c < area.c1 && r >= area.r0) continue;          // sotto il pannello
                    const el = document.createElement('div');
                    el.className = 'mt-cella';
                    const x = xs[c], y = ys[r], w = xs[c + 1] - x, h = ys[r + 1] - y;
                    el.style.left = x + 'px'; el.style.top = y + 'px';
                    el.style.width = w + 'px'; el.style.height = h + 'px';
                    const a = document.createElement('div'), b = document.createElement('div');
                    a.className = b.className = 'mt-strato';
                    el.append(a, b);
                    mosaico.append(el);
                    const cl = { c, r, x, y, w, h, el, a, b, front: a, idx: -1, busy: false, target: 0 };
                    celle.set(c + ',' + r, cl);
                    tutte.push(cl);
                }
            }

            // patchwork iniziale: mai la stessa foto del vicino di sinistra o di sopra,
            // e mai la foto che il cursore ricomporrà per prima
            strato = Math.floor(Math.random() * foto.length);
            const indici = foto.map((_, i) => i);
            for (const cl of tutte) {
                const sx = celle.get((cl.c - 1) + ',' + cl.r), su = celle.get(cl.c + ',' + (cl.r - 1));
                let libere = indici.filter((i) => i !== strato && i !== (sx && sx.target) && i !== (su && su.target));
                if (!libere.length) libere = indici.filter((i) => i !== strato);
                cl.target = libere[Math.floor(Math.random() * libere.length)];
            }
            aggiornaDidascalia();

            if (conEntrata) {
                const ordine = tutte.slice().sort(() => Math.random() - 0.5);
                ordine.forEach((cl, n) => setTimeout(() => {
                    if (gen === generazione && cl.idx === -1) transizione(cl, cl.target, 'basso');
                }, Math.min(650, n * 28)));
            } else {
                for (const cl of tutte) { dipingi(cl.a, cl, cl.target); cl.idx = cl.target; }
            }
            attivo = true;
        }

        // ------------------------------------------------------------ pennello
        function transizione(cl, i, lato) {
            cl.busy = true;
            cl.idx = i;
            const dietro = cl.front === cl.a ? cl.b : cl.a;
            dipingi(dietro, cl, i);
            dietro.style.zIndex = 2;
            cl.front.style.zIndex = 1;
            const anim = RM.matches
                ? dietro.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease' })
                : dietro.animate([{ clipPath: DA[lato] }, { clipPath: 'inset(0 0 0 0)' }], { duration: o.durata, easing: EASE_OUT });
            anim.onfinish = anim.oncancel = () => { cl.front = dietro; cl.busy = false; };
        }
        function entra(cl, lato) {
            if (!attivo || !cl || cl.busy) return;
            if (cl.idx === strato) {
                strato = (strato + 1) % foto.length;            // area già ricomposta: foto successiva
                aggiornaDidascalia();
            }
            transizione(cl, strato, lato);
        }

        // ------------------------------------------------------------ puntatore
        const colonna = (x) => Math.min(cols - 1, Math.max(0, Math.floor(x * cols / W)));
        const riga = (y) => Math.min(rows - 1, Math.max(0, Math.floor(y * rows / H)));
        function latoVicino(x, y, c, r) {
            const d = { sinistra: x - xs[c], destra: xs[c + 1] - x, alto: y - ys[r], basso: ys[r + 1] - y };
            return Object.keys(d).reduce((m, k) => (d[k] < d[m] ? k : m));
        }
        function muovi(e) {
            if (!attivo || !celle.size) return;
            if (e.target && e.target.closest && (e.target.closest('.mt-pannello') || !velo.contains(e.target) && e.target !== document.documentElement)) {
                prec = null; return;
            }
            const box = velo.getBoundingClientRect();
            const px = e.clientX - box.left, py = e.clientY - box.top;
            const c = colonna(px), r = riga(py);
            ultimoGesto = performance.now();
            if (prec && prec.c === c && prec.r === r) return;
            if (!prec) {
                entra(celle.get(c + ',' + r), latoVicino(px, py, c, r));
            } else {
                // movimenti veloci: si attraversano anche le celle saltate tra un evento e l'altro
                let pc = prec.c, pr = prec.r;
                while (pc !== c || pr !== r) {
                    const dc = c - pc, dr = r - pr;
                    let lato;
                    if (Math.abs(dc) >= Math.abs(dr)) { pc += Math.sign(dc); lato = dc > 0 ? 'sinistra' : 'destra'; }
                    else { pr += Math.sign(dr); lato = dr > 0 ? 'alto' : 'basso'; }
                    entra(celle.get(pc + ',' + pr), lato);
                }
            }
            prec = { c, r };
        }
        const giu = (e) => { if (e.pointerType !== 'mouse') { prec = null; muovi(e); } };
        const su = (e) => { if (e.pointerType !== 'mouse') prec = null; };
        const fuori = () => { prec = null; };
        addEventListener('pointermove', muovi, { passive: true });
        addEventListener('pointerdown', giu, { passive: true });
        addEventListener('pointerup', su);
        document.documentElement.addEventListener('pointerleave', fuori);

        const timerAuto = setInterval(() => {
            if (!attivo || document.hidden || RM.matches || !TOUCH.matches || !celle.size) return;
            if (performance.now() - ultimoGesto < 2500) return;
            const lista = Array.from(celle.values());
            entra(lista[Math.floor(Math.random() * lista.length)], Object.keys(DA)[Math.floor(Math.random() * 4)]);
        }, o.autopilota);

        // ------------------------------------------------------------ didascalia
        const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
        function aggiornaDidascalia() {
            if (!didascalia) return;
            const f = foto.length >= o.minimo ? foto[strato] : null;
            let testo = '';
            if (f) {
                if (f.didascalia) testo += '<em>' + esc(f.didascalia) + '</em>';
                if (f.autore) testo += esc(f.autore) + (f.licenza ? ', ' + esc(f.licenza) : '');
            }
            if (RM.matches) { didascalia.innerHTML = testo; return; }
            didascalia.classList.add('mt-cambia');
            setTimeout(() => { didascalia.innerHTML = testo; didascalia.classList.remove('mt-cambia'); }, 180);
        }

        // ------------------------------------------------------------ ENTRA: chiusura a cascata
        function esci() {
            attivo = false;
            return new Promise((fatto) => {
                const fine = () => { velo.classList.add('mt-chiuso'); fatto(); };
                if (RM.matches || !celle.size) {
                    velo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease', fill: 'forwards' }).onfinish = fine;
                    return;
                }
                velo.classList.add('mt-in-uscita');
                const vb = velo.getBoundingClientRect();
                const b = (pulsante || pannello).getBoundingClientRect();
                const bx = b.left - vb.left + b.width / 2, by = b.top - vb.top + b.height / 2;
                const dMax = Math.hypot(W, H);
                let ultimo = 380;
                pannello.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(100% 0 0 0)' }], { duration: 380, easing: EASE_EXIT, fill: 'forwards' });
                celle.forEach((cl) => {
                    const cx = cl.x + cl.w / 2, cy = cl.y + cl.h / 2, dx = cx - bx, dy = cy - by;
                    const verso = Math.abs(dx) > Math.abs(dy)
                        ? (dx > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)')
                        : (dy > 0 ? 'inset(100% 0 0 0)' : 'inset(0 0 100% 0)');
                    const ritardo = 80 + Math.hypot(dx, dy) / dMax * 440;
                    cl.el.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: verso }], { duration: 380, delay: ritardo, easing: EASE_EXIT, fill: 'forwards' });
                    ultimo = Math.max(ultimo, ritardo + 380);
                });
                setTimeout(fine, ultimo + 40);
            });
        }

        function ricomincia() {
            pannello.getAnimations().forEach((a) => a.cancel());
            velo.getAnimations().forEach((a) => a.cancel());
            velo.classList.remove('mt-chiuso', 'mt-in-uscita');
            costruisci(true);
        }

        // ------------------------------------------------------------ cambio di foto (anteprima, test)
        function usaFoto(lista) {
            const tutte = voci(lista);
            const subito = tutte.slice(0, o.precarico), dopo = tutte.slice(o.precarico);
            const mio = ++lotto;
            return carica(subito).then((pronte) => {
                // se le prime non bastano, aspetta anche le altre
                if (pronte.length < o.minimo && dopo.length) {
                    return carica(dopo).then((altre) => [pronte.concat(altre), []]);
                }
                return [pronte, dopo];
            }).then(([pronte, resto]) => {
                if (mio !== lotto) return foto.length;      // nel frattempo è arrivato un altro elenco
                foto = pronte;
                if (!velo.classList.contains('mt-chiuso')) costruisci(true);
                if (resto.length) {
                    carica(resto).then((altre) => {
                        if (mio !== lotto) return;
                        foto = foto.concat(altre);
                        geometria();
                    });
                }
                return foto.length + resto.length;
            });
        }

        // ------------------------------------------------------------ avvio e ridimensionamento
        let attesa = 0, misura = '';
        const osservatore = new ResizeObserver(() => {
            const ora = velo.clientWidth + 'x' + velo.clientHeight;
            if (ora === misura) return;
            misura = ora;
            clearTimeout(attesa);
            attesa = setTimeout(() => { if (!velo.classList.contains('mt-chiuso')) costruisci(false); }, 150);
        });
        osservatore.observe(velo);

        function distruggi() {
            attivo = false;
            clearInterval(timerAuto);
            osservatore.disconnect();
            removeEventListener('pointermove', muovi);
            removeEventListener('pointerdown', giu);
            removeEventListener('pointerup', su);
            document.documentElement.removeEventListener('pointerleave', fuori);
            mosaico.replaceChildren();
        }

        griglia();   // il pannello è al suo posto dal primo frame

        // si aspettano i caratteri per misurare bene il pannello, ma al massimo 700 ms:
        // se Google Fonts è lento o bloccato il mosaico parte lo stesso
        const caratteri = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
        const pronto = Promise.race([caratteri, new Promise((ok) => setTimeout(ok, 700))])
            .then(() => usaFoto(o.foto || window.MOSAICO_FOTO || []));
        // quando i caratteri arrivano in ritardo, si rifà la griglia solo se il pannello cambia di righe
        caratteri.then(() => {
            if (velo.classList.contains('mt-chiuso')) return;
            const prima = pannello.style.top;
            griglia();
            if (celle.size && pannello.style.top !== prima) costruisci(false);
        });

        return {
            esci, ricomincia, usaFoto, distruggi,
            pronto,                                       // Promise: numero di foto trovate
            grigio: (on) => velo.classList.toggle('mt-grigio', on),
            get foto() { return foto.slice(); },
        };
    }

    window.MosaicoTalee = { crea };
})();
