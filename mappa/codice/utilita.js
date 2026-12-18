/* =============================================================================
   TALEE — piccoli strumenti usati in tutto il programma
   ============================================================================= */
(function () {
    'use strict';

    const $ = (id) => document.getElementById(id);

    // Rende sicuro un testo prima di metterlo nella pagina.
    function esc(t) {
        if (t === null || t === undefined) return '';
        return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    // Messaggio breve in basso, che sparisce da solo.
    function avviso(testo, tipo) {
        let box = $('avvisi');
        if (!box) {
            box = document.createElement('div');
            box.id = 'avvisi';
            box.setAttribute('aria-live', 'polite');
            document.body.appendChild(box);
        }
        const el = document.createElement('div');
        el.className = 'avviso' + (tipo === 'errore' ? ' errore' : '');
        el.textContent = testo;
        box.appendChild(el);
        requestAnimationFrame(() => el.classList.add('visibile'));
        setTimeout(() => {
            el.classList.remove('visibile');
            setTimeout(() => el.remove(), 400);
        }, 3400);
    }

    // Finestra "Sei sicuro?". righe: una frase o un elenco di frasi.
    // Restituisce una promessa: true se si conferma, false se si annulla (anche con Esc).
    function conferma(titolo, righe, pulsante = 'ELIMINA') {
        let d = $('finestra-conferma');
        if (!d) {
            d = document.createElement('dialog');
            d.id = 'finestra-conferma';
            d.className = 'finestra conferma';
            d.setAttribute('aria-labelledby', 'conferma-titolo');
            d.innerHTML = `
                <h2 id="conferma-titolo"></h2>
                <div class="conferma-testo"></div>
                <div class="conferma-azioni">
                    <button class="btn btn-vuoto" type="button" value="no">ANNULLA</button>
                    <button class="btn btn-pericolo" type="button" value="si"></button>
                </div>`;
            document.body.appendChild(d);
            d.querySelectorAll('.conferma-azioni button').forEach(b => b.addEventListener('click', () => d.close(b.value)));
        }
        d.querySelector('h2').textContent = titolo;
        d.querySelector('.conferma-testo').innerHTML = [].concat(righe).filter(Boolean).map(r => `<p>${esc(r)}</p>`).join('');
        d.querySelector('[value="si"]').textContent = pulsante;
        d.returnValue = '';
        d.showModal();
        d.querySelector('[value="no"]').focus();                  // il pulsante sicuro è quello già pronto
        return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'si'), { once: true }));
    }

    TALEE.u = { $, esc, avviso, conferma };
})();
