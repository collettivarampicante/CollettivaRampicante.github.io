/* =============================================================================
   TALEE — schermata d'introduzione
   -----------------------------------------------------------------------------
   Mosaico di foto sullo sfondo (intro/mosaico.js) e pannello con logo, titolo,
   sottotitolo, frase introduttiva e pulsante VISUALIZZA LA MAPPA.
   La frase è la stessa per Studio e Online (lo ha chiesto la collettiva).
   ============================================================================= */
(function () {
    'use strict';

    const RADICE = TALEE.BASE_CODICE.replace(/codice\/$/, '');   // la cartella ONLINE

    // Frase di introduzione: la stessa per Studio e Online (scelta della collettiva, 19/11/2026).
    const FRASE = 'Questa mappa racconta il patrimonio verde del quartiere Fossolo-Due Madonne, a Bologna, '
        + 'e il legame con chi lo abita. Clicca su una pianta per scoprirne le caratteristiche botaniche '
        + 'e ascoltare le voci del quartiere: testimonianze e ricordi che intrecciano la sua storia '
        + 'con quella delle persone che vivono qui.';

    function html() {
        return `
            <div class="mt-mosaico" aria-hidden="true"></div>
            <section class="mt-pannello intro-pannello" aria-labelledby="mt-titolo">
                <div class="intro-testata">
                    <img class="intro-logo" src="${RADICE}img/logo.png" alt="Collettiva Rampicante" width="96" height="96">
                    ${TALEE.STUDIO ? '<span class="intro-modo">Studio</span>' : ''}
                </div>
                <div class="intro-corpo">
                    <h1 id="mt-titolo"><span>TALEE</span></h1>
                    <p class="mt-motto">Semi per coltivare comunità</p>
                    <p class="mt-luogo">Fossolo · Due Madonne · San Lazzaro di Savena</p>
                    <p class="intro-frase">${FRASE}</p>
                    <button class="mt-entra" type="button">VISUALIZZA LA MAPPA</button>
                    ${TALEE.STUDIO ? `<p class="intro-cartella" hidden>
                        <span class="icona" aria-hidden="true">folder_open</span>
                        Prima volta: scegli la cartella TALEE.</p>` : ''}
                </div>
            </section>`;
    }

    // Mostra l'intro. Restituisce i comandi per gestirla.
    function mostra() {
        const velo = document.createElement('div');
        velo.id = 'intro';
        velo.className = 'mt-velo';
        velo.innerHTML = html();
        document.body.appendChild(velo);

        const mosaico = MosaicoTalee.crea({ velo, cartella: RADICE + 'intro/foto/' });

        return {
            pulsante: velo.querySelector('.mt-entra'),
            // nello Studio: avvisa che al primo avvio si sceglie la cartella
            notaCartella: (visibile) => {
                const p = velo.querySelector('.intro-cartella');
                if (p) p.hidden = !visibile;
            },
            usaFoto: (lista) => mosaico.usaFoto(lista),
            esci: () => mosaico.esci().then(() => { mosaico.distruggi(); velo.remove(); }),
        };
    }

    TALEE.intro = { mostra };
})();
