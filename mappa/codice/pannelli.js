/* =============================================================================
   TALEE — i due menu di un albero: Scheda e Voci di quartiere
   -----------------------------------------------------------------------------
   Si aprono al clic su un albero, sopra il box a tutto schermo:
   la Scheda a sinistra, le Voci a destra (sul telefono, uno sotto l'altro
   in un pannello dal basso). Nello Studio, in fondo alle voci, "Aggiungi una voce";
   e ✏️ 🗑️ per la talea (in fondo alla Scheda) e per ogni voce.
   ============================================================================= */
(function () {
    'use strict';

    const { $, esc } = TALEE.u;
    const ic = (nome) => `<span class="icona" aria-hidden="true">${nome}</span>`;
    let aperto = null, allaChiusura = null;

    function crea() {
        const el = document.createElement('div');
        el.id = 'selezione';
        el.hidden = true;
        el.innerHTML = `
            <aside id="scheda" class="pannello" aria-labelledby="scheda-nome">
                <button class="chiudi" type="button" aria-label="Chiudi">${ic('close')}</button>
                <h2 id="scheda-nome"></h2>
                <p class="scheda-luogo" hidden>${ic('location_on')}<span class="luogo-nome"></span></p>
                <div class="scheda-descr"></div>
                <dl class="scheda-dati"></dl>
                ${TALEE.STUDIO ? `<div class="scheda-azioni">
                    <button class="btn-azione" type="button" id="btn-modifica-albero">${ic('edit')}<span>Modifica</span></button>
                    <button class="btn-azione pericolo" type="button" id="btn-elimina-albero">${ic('delete')}<span>Elimina</span></button>
                </div>` : ''}
            </aside>
            <aside id="voci" class="pannello" aria-labelledby="voci-titolo">
                <header class="voci-testa">
                    <h2 id="voci-titolo">Voci di quartiere</h2>
                    <span class="conta" aria-label="numero di voci">0</span>
                </header>
                <div class="voci-elenco"></div>
                ${TALEE.STUDIO ? `<div class="voci-piede">
                    <button class="btn" type="button" id="btn-aggiungi-voce">${ic('add')} Aggiungi una voce</button>
                </div>` : ''}
            </aside>`;
        document.body.appendChild(el);
        el.querySelector('#scheda .chiudi').addEventListener('click', () => chiudi());
        if (TALEE.STUDIO) {
            $('btn-aggiungi-voce').addEventListener('click', () => aperto && TALEE.moduloVoce.apri(aperto));
            $('btn-modifica-albero').addEventListener('click', () => aperto && TALEE.pianta.modifica(aperto));
            $('btn-elimina-albero').addEventListener('click', () => aperto && TALEE.pianta.elimina(aperto));
            // ✏️ e 🗑️ su ogni voce
            el.querySelector('.voci-elenco').addEventListener('click', (e) => {
                const b = e.target.closest('[data-azione]');
                const voce = b && TALEE.voci.trova(b.closest('.voce').dataset.id);
                if (!voce || !aperto) return;
                if (b.dataset.azione === 'modifica') TALEE.moduloVoce.apri(aperto, voce);
                else TALEE.moduloVoce.elimina(voce);
            });
        }

        // foto ingrandita: con due foto (fronte e retro) si sfogliano con le frecce o con ← →
        const lente = document.createElement('dialog');
        lente.id = 'finestra-foto';
        lente.innerHTML = `<button class="chiudi" type="button" aria-label="Chiudi">${ic('close')}</button><img alt="">
            <button class="lente-freccia prec" type="button" aria-label="Foto precedente">${ic('chevron_left')}</button>
            <button class="lente-freccia succ" type="button" aria-label="Foto successiva">${ic('chevron_right')}</button>
            <p class="lente-conta" aria-live="polite"></p>`;
        document.body.appendChild(lente);
        let galleria = [], indice = 0;
        const mostra = (i) => {
            indice = (i + galleria.length) % galleria.length;
            const img = lente.querySelector('img');
            img.src = galleria[indice].src;
            img.alt = galleria[indice].alt;
            lente.classList.toggle('piu-foto', galleria.length > 1);
            lente.querySelector('.lente-conta').textContent = galleria.length > 1 ? `${indice + 1} / ${galleria.length}` : '';
        };
        lente.addEventListener('click', (e) => {
            const freccia = e.target.closest('.lente-freccia');
            if (freccia) mostra(indice + (freccia.classList.contains('succ') ? 1 : -1));
            else lente.close();                                   // clic sulla foto o fuori: si chiude
        });
        lente.addEventListener('keydown', (e) => {
            if (galleria.length < 2 || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
            e.preventDefault();
            mostra(indice + (e.key === 'ArrowRight' ? 1 : -1));
        });
        el.querySelector('.voci-elenco').addEventListener('click', (e) => {
            const b = e.target.closest('.voce-foto');
            const v = b && TALEE.voci.trova(b.closest('.voce').dataset.id);
            if (!v) return;
            const tutte = TALEE.voci.foto(v);
            galleria = tutte.map((f, i) => ({ src: f.src, alt: `Foto ${tutte.length > 1 ? `${i + 1} di ${tutte.length} ` : ''}di ${v.nome}` }));
            mostra(+b.dataset.i || 0);
            lente.showModal();
        });

        // l'elenco si aggiorna quando si aggiunge una voce
        TALEE.voci.quandoCambiano(() => { if (aperto) disegnaVoci(aperto); });

        // Esc chiude prima i menu, poi (un secondo Esc) il box a tutto schermo
        addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && aperto && !document.querySelector('dialog[open]')) {
                e.stopImmediatePropagation();
                chiudi();
            }
        }, true);
    }

    // Elenco delle voci di un albero, dalla più recente.
    function disegnaVoci(albero) {
        const voci = TALEE.voci.di(albero.id);
        document.querySelector('#voci .conta').textContent = voci.length;
        document.querySelector('#voci .voci-elenco').innerHTML = voci.length ? voci.map((v) => {
            const src = TALEE.voci.indirizzo(v);
            // una o due foto (fronte e retro): due stanno affiancate
            const elenco = (v.tipo === 'foto' || v.tipo === 'testo+foto') ? TALEE.voci.foto(v) : [];
            const n = elenco.length;
            const foto = n ? `<div class="voce-foto-elenco${n > 1 ? ' due' : ''}">${elenco.map((f, i) => `
                <button class="voce-foto" type="button" data-i="${i}" aria-label="Ingrandisci la foto${n > 1 ? ` ${i + 1} di ${n}` : ''}">
                    <img src="${esc(f.src)}" alt="Foto ${n > 1 ? `${i + 1} di ${n} ` : ''}di ${esc(v.nome)}" loading="lazy"></button>`).join('')}
            </div>` : '';
            const suono = v.tipo === 'audio' && src ? `<audio controls preload="none" src="${esc(src)}"></audio>` : '';
            const lab = v.laboratorio ? `<p class="voce-lab">${ic('groups')}<span>${esc(v.laboratorio)}</span></p>` : '';
            const azioni = TALEE.STUDIO ? `<span class="voce-azioni">
                <button type="button" data-azione="modifica" aria-label="Modifica la voce di ${esc(v.nome)}" title="Modifica">${ic('edit')}</button>
                <button type="button" data-azione="elimina" aria-label="Elimina la voce di ${esc(v.nome)}" title="Elimina">${ic('delete')}</button>
            </span>` : '';
            return `<article class="voce" data-id="${esc(v.id)}">
                <header><strong>${esc(v.nome)}</strong><time datetime="${esc(v.creataIl)}">${esc(TALEE.voci.data(v))}</time>${azioni}</header>
                ${v.testo ? `<p class="voce-testo">${esc(v.testo)}</p>` : ''}${foto}${suono}${lab}
            </article>`;
        }).join('') : `<p class="vuoto">Nessuna voce, per ora.</p>`;
    }

    function riga(nome, valore) {
        return valore ? `<div><dt>${esc(nome)}</dt><dd>${esc(valore)}</dd></div>` : '';
    }

    // albero: i dati; quandoSiChiude: funzione chiamata alla chiusura (es. ferma la rotazione)
    function apri(albero, quandoSiChiude) {
        if (aperto && allaChiusura) allaChiusura();
        aperto = albero;
        allaChiusura = quandoSiChiude;
        const zona = TALEE.alberi.zonaDi(albero);
        $('scheda-nome').textContent = TALEE.alberi.titolo(albero);
        const luogo = document.querySelector('#scheda .scheda-luogo');
        luogo.hidden = !zona;
        luogo.querySelector('.luogo-nome').textContent = zona ? zona.nome : '';
        document.querySelector('#scheda .scheda-descr').innerHTML = albero.descrizione
            ? TALEE.descrizione.html(albero.descrizione)
            : '<p class="vuoto">Nessuna descrizione.</p>';
        document.querySelector('#scheda .scheda-dati').innerHTML =
            riga('Coordinate', `${albero.lat.toFixed(5)}, ${albero.lng.toFixed(5)}`);
        $('scheda').scrollTop = 0;

        disegnaVoci(albero);
        document.querySelector('#voci .voci-elenco').scrollTop = 0;

        $('selezione').hidden = false;
        document.body.classList.add('albero-aperto');
    }

    function chiudi() {
        if (!aperto) return;
        aperto = null;
        $('selezione').hidden = true;
        document.body.classList.remove('albero-aperto');
        const fn = allaChiusura;
        allaChiusura = null;
        if (fn) fn();
    }

    TALEE.pannelli = { crea, apri, chiudi, aperto: () => aperto };
})();
