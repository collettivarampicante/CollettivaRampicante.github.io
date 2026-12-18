/* =============================================================================
   TALEE — Cerca nella mappa
   -----------------------------------------------------------------------------
   Un campo di ricerca con elenco di risultati. Le "fonti" dei risultati sono
   funzioni: per ora gli indirizzi (Nominatim / OpenStreetMap, solo dentro
   Bologna e San Lazzaro); al passo 9 si aggiungono gli alberi del progetto.
   Ogni fonte restituisce [{ titolo, dettaglio, icona, vai() }].
   ============================================================================= */
(function () {
    'use strict';

    const { esc } = TALEE.u;
    const L = TALEE.luoghi;
    const fonti = [];
    let mappa = null, segno = null;

    // ------------------------------------------------------------ fonte: indirizzi
    async function indirizzi(testo) {
        const [[x0, y0], [x1, y1]] = L.LIMITI;
        const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&bounded=1' +
            `&accept-language=it&viewbox=${x0},${y1},${x1},${y0}&q=${encodeURIComponent(testo)}`;
        const r = await fetch(url);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return (await r.json()).map(v => {
            const parti = String(v.display_name || '').split(',').map(s => s.trim());
            return {
                titolo: parti[0],
                dettaglio: parti.slice(1, 3).join(', '),
                icona: 'location_on',
                vai: () => vaiA([+v.lon, +v.lat]),
            };
        });
    }

    // Vola sul punto e lo segna per qualche secondo.
    function vaiA(lngLat, zoom = 17) {
        if (!mappa) return;
        mappa.flyTo({ center: lngLat, zoom, essential: true });
        if (segno) segno.remove();
        const el = document.createElement('div');
        el.className = 'segno-ricerca';
        segno = new maplibregl.Marker({ element: el }).setLngLat(lngLat).addTo(mappa);
        const questo = segno;
        setTimeout(() => { if (segno === questo) { segno.remove(); segno = null; } }, 6000);
    }

    // ------------------------------------------------------------ campo di ricerca
    function crea(contenitore, map) {
        mappa = map;
        contenitore.innerHTML = `
            <div class="ricerca" role="search">
                <span class="icona" aria-hidden="true">search</span>
                <input type="search" placeholder="Cerca nella mappa" aria-label="Cerca nella mappa"
                       autocomplete="off" spellcheck="false" aria-controls="ricerca-risultati" aria-expanded="false">
                <ul id="ricerca-risultati" class="ricerca-risultati" role="listbox" hidden></ul>
            </div>`;
        const campo = contenitore.querySelector('input');
        const lista = contenitore.querySelector('ul');
        let risultati = [], scelto = -1, attesa = 0, giro = 0;

        const mostra = (html) => {
            lista.innerHTML = html;
            lista.hidden = !html;
            campo.setAttribute('aria-expanded', String(!!html));
        };
        const evidenzia = (i) => {
            scelto = i;
            lista.querySelectorAll('[role=option]').forEach((li, k) => li.setAttribute('aria-selected', String(k === i)));
        };
        const scegli = (i) => {
            const r = risultati[i];
            if (!r) return;
            campo.value = r.titolo;
            mostra('');
            campo.blur();
            r.vai();
        };

        async function cerca(testo) {
            const mio = ++giro;
            mostra('<li class="ricerca-stato">Cerco…</li>');
            const esiti = await Promise.allSettled(fonti.map(f => f(testo)));
            if (mio !== giro) return;                        // nel frattempo si è scritto altro
            risultati = esiti.flatMap(e => (e.status === 'fulfilled' ? e.value : []));
            if (!risultati.length) {
                const tuttiErrori = esiti.every(e => e.status === 'rejected');
                mostra(`<li class="ricerca-stato">${tuttiErrori ? 'Ricerca non disponibile.' : 'Nessun risultato.'}</li>`);
                return;
            }
            mostra(risultati.map((r, i) => `
                <li role="option" id="ris-${i}" data-i="${i}" aria-selected="false">
                    <span class="icona" aria-hidden="true">${esc(r.icona)}</span>
                    <span><strong>${esc(r.titolo)}</strong>${r.dettaglio ? `<small>${esc(r.dettaglio)}</small>` : ''}</span>
                </li>`).join(''));
            scelto = -1;
        }

        campo.addEventListener('input', () => {
            clearTimeout(attesa);
            const t = campo.value.trim();
            if (t.length < 3) { giro++; mostra(''); return; }
            attesa = setTimeout(() => cerca(t), 350);       // Nominatim chiede al massimo una ricerca al secondo
        });
        campo.addEventListener('keydown', (e) => {
            const n = risultati.length;
            if (e.key === 'ArrowDown' && n) { e.preventDefault(); evidenzia((scelto + 1) % n); }
            else if (e.key === 'ArrowUp' && n) { e.preventDefault(); evidenzia((scelto - 1 + n) % n); }
            else if (e.key === 'Enter') { e.preventDefault(); scegli(scelto >= 0 ? scelto : 0); }
            else if (e.key === 'Escape') { mostra(''); }
        });
        lista.addEventListener('mousedown', (e) => {
            const li = e.target.closest('[data-i]');
            if (li) { e.preventDefault(); scegli(+li.dataset.i); }
        });
        campo.addEventListener('blur', () => setTimeout(() => mostra(''), 150));
    }

    fonti.push(indirizzi);

    TALEE.ricerca = { crea, vaiA, aggiungiFonte: (f) => fonti.unshift(f) };
})();
