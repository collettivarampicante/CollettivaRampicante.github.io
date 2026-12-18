/* =============================================================================
   TALEE — anteprima per il sito
   -----------------------------------------------------------------------------
   Pagina leggera (anteprima.html) da mettere in un riquadro (iframe): mostra solo
   l'intro con il pulsante VISUALIZZA LA MAPPA. Al clic la mappa vera (index.html)
   si apre in una nuova scheda, già sulla mappa e a tutta finestra.
   ============================================================================= */
(function () {
    'use strict';

    function avvia() {
        document.documentElement.classList.add('anteprima');
        const intro = TALEE.intro.mostra();

        const nota = document.createElement('p');
        nota.className = 'anteprima-nota';
        nota.textContent = 'Si apre in una nuova scheda, a schermo intero.';
        intro.pulsante.insertAdjacentElement('afterend', nota);

        intro.pulsante.addEventListener('click', () => {
            const url = new URL('index.html', location.href);
            url.searchParams.set('mappa', '1');
            if (window.self === window.top) { location.href = url.href; return; }   // aperta da sola
            const scheda = window.open(url.href, '_blank');
            if (!scheda) window.top.location.href = url.href;                       // pop-up bloccato
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avvia);
    else avvia();
})();
