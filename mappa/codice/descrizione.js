/* =============================================================================
   TALEE — la descrizione di una talea, impaginata
   -----------------------------------------------------------------------------
   La descrizione si scrive in un solo campo (Pianta una talea → Scheda),
   con tre regole semplici:

     Platanus × hispanica Mill.        ← in cima: la 1ª riga è il nome scientifico,
     platano comune · platano di Londra  le altre sono altri nomi
     FAMIGLIA: Platanaceae             ← «PAROLA: valore» in cima → riquadro dei dati
     ALTEZZA: 20–40 m

     LA PIANTA                         ← riga tutta MAIUSCOLA → sezione richiudibile
     Grande albero a foglia caduca…

     USI E UTILIZZI
     LEGNO. Bruno-rossiccio chiaro…    ← «PAROLA. testo» → parola in risalto

   Un testo senza righe in MAIUSCOLO resta in paragrafi semplici.
   ============================================================================= */
(function () {
    'use strict';

    const { esc } = TALEE.u;
    const MAIUSCOLA = 'A-ZÀÁÈÉÌÍÒÓÙÚ';
    const DATO = new RegExp(`^([${MAIUSCOLA}][${MAIUSCOLA}' ]{1,24}):\\s*(.+)$`);
    const ETICHETTA = new RegExp(`^([${MAIUSCOLA}][${MAIUSCOLA}' ]{1,28})\\.\\s+(.+)$`);

    // «CLIMA E HABITAT» → «Clima e habitat»
    const frase = (s) => s.charAt(0) + s.slice(1).toLowerCase();

    // Un titolo di sezione: corto, tutto maiuscolo, senza ":" né punto finale.
    function eTitolo(riga) {
        return riga.length >= 3 && riga.length <= 40 && new RegExp(`[${MAIUSCOLA}]`).test(riga)
            && riga === riga.toUpperCase() && !riga.includes(':') && !riga.endsWith('.');
    }

    function paragrafo(riga) {
        const m = riga.match(ETICHETTA);
        return m ? `<p><span class="d-etichetta">${esc(frase(m[1].trim()))}</span> ${esc(m[2])}</p>`
                 : `<p>${esc(riga)}</p>`;
    }

    // testo → HTML (sempre sicuro: ogni parte passa da esc)
    function html(testo) {
        const righe = String(testo || '').replace(/\r/g, '').split('\n').map(r => r.trim());
        const primo = righe.findIndex(eTitolo);
        if (primo < 0) return righe.filter(Boolean).map(r => `<p>${esc(r)}</p>`).join('');

        // la testa: nome scientifico, altri nomi, dati
        let latino = '', dati = '';
        const altri = [];
        righe.slice(0, primo).filter(Boolean).forEach((r) => {
            const m = r.match(DATO);
            if (m) dati += `<div><dt>${esc(frase(m[1].trim()))}</dt><dd>${esc(m[2])}</dd></div>`;
            else if (!latino) latino = r;
            else altri.push(r);
        });
        let out = (latino ? `<p class="d-latino">${esc(latino)}</p>` : '')
            + altri.map(r => `<p class="d-altri">${esc(r)}</p>`).join('')
            + (dati ? `<dl class="d-dati">${dati}</dl>` : '');

        // le sezioni: la prima aperta, le altre chiuse
        let sezione = null;
        const chiudi = () => { if (sezione) out += sezione + '</div></details>'; };
        righe.slice(primo).forEach((r) => {
            if (eTitolo(r)) {
                chiudi();
                sezione = `<details class="d-sezione"${sezione ? '' : ' open'}><summary>${esc(frase(r))}</summary><div>`;
            } else if (r) {
                sezione += paragrafo(r);
            }
        });
        chiudi();
        return out;
    }

    TALEE.descrizione = { html };
})();
