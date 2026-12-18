/* =============================================================================
   TALEE — foto dell'intro (solo Studio)
   -----------------------------------------------------------------------------
   Sostituisce AGGIORNA_ELENCO.cmd del progetto precedente: allo Studio basta
   trovare le foto in ONLINE/intro/foto/.
     - le foto pesanti (lato oltre 2000 px o più di 700 KB) vengono copiate
       ridotte in foto/_web/ (1920 px, JPG): l'originale resta intatto;
     - viene riscritto ONLINE/intro/elenco_foto.js, l'elenco che il sito online
       usa per sapere quali foto mostrare;
     - i punti di fuoco corretti a mano nell'elenco restano.
   ============================================================================= */
(function () {
    'use strict';

    const CARTELLA = 'ONLINE/intro/foto';
    const ELENCO = 'ONLINE/intro/elenco_foto.js';
    const LATO_MAX = 1920, SOGLIA_LATO = 2000, SOGLIA_KB = 700;
    const USABILI = /\.(jpe?g|png|webp|avif|gif)$/i;

    // Il testo di elenco_foto.js → la lista di voci (vuota se illeggibile).
    function leggiElenco(testo) {
        const i = testo.indexOf('window.MOSAICO_FOTO');
        const a = testo.indexOf('[', i), b = testo.lastIndexOf(']');
        if (i < 0 || a < 0 || b <= a) return [];
        try { return JSON.parse(testo.slice(a, b + 1)); } catch (e) { return []; }
    }

    async function riduci(file) {
        const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const s = Math.min(1, LATO_MAX / Math.max(img.width, img.height));
        const tela = new OffscreenCanvas(Math.round(img.width * s), Math.round(img.height * s));
        const g = tela.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, tela.width, tela.height);
        g.drawImage(img, 0, 0, tela.width, tela.height);
        const lato = Math.max(img.width, img.height);
        img.close();
        return { blob: await tela.convertToBlob({ type: 'image/jpeg', quality: 0.82 }), lato };
    }

    async function lato(file) {
        try {
            const img = await createImageBitmap(file);
            const m = Math.max(img.width, img.height);
            img.close();
            return m;
        } catch (e) { return 0; }
    }

    function scriviElenco(voci) {
        const righe = [
            '// ELENCO DELLE FOTO DELL\'INTRO',
            '// Lo aggiorna da solo lo Studio leggendo la cartella intro/foto/: non serve scriverlo a mano.',
            '// Si può correggere "fuoco", il punto della foto da tenere in vista',
            '// ("50% 50%" = centro, "50% 20%" = verso l\'alto): le correzioni restano.',
            'window.MOSAICO_FOTO = [',
            voci.map(v => '  ' + JSON.stringify(v)).join(',\n'),
            '];',
            '',
        ];
        return righe.join('\n');
    }

    // Restituisce la nuova lista di foto e se è cambiata rispetto a prima.
    async function aggiorna() {
        const C = TALEE.cartella;
        let vecchioTesto = '';
        try { vecchioTesto = await C.leggi(ELENCO, 'testo'); } catch (e) { /* primo avvio */ }
        const vecchie = new Map(leggiElenco(vecchioTesto).map(v => [v.origine || v.file, v]));

        const contenuto = await C.elenca(CARTELLA);
        const webEsistenti = new Map();
        if (contenuto.some(v => v.nome === '_web' && v.tipo === 'cartella')) {
            (await C.elenca(CARTELLA + '/_web')).forEach(v => { if (v.tipo === 'file') webEsistenti.set(v.nome, v.file); });
        }

        const voci = [], webUsate = new Set(), avvisi = [];
        for (const v of contenuto) {
            if (v.tipo !== 'file') continue;
            if (/\.(heic|heif)$/i.test(v.nome)) { avvisi.push(`${v.nome}: formato iPhone, esportala in JPG.`); continue; }
            if (!USABILI.test(v.nome)) continue;

            const nomeBase = v.nome.replace(/\.[^.]+$/, '');
            const prima = vecchie.get(v.nome);
            let percorso = v.nome;

            // Si rimisura solo se la foto è nuova o è stata cambiata.
            const pesante = v.file.size > SOGLIA_KB * 1024;
            const daRidurre = prima && prima.modificata === v.file.lastModified
                ? prima.file.startsWith('_web/')
                : pesante || (await lato(v.file)) > SOGLIA_LATO;

            if (daRidurre && !/\.(webp|avif)$/i.test(v.nome)) {
                const nomeWeb = nomeBase + '.jpg';
                const web = webEsistenti.get(nomeWeb);
                if (!web || web.lastModified < v.file.lastModified) {
                    const { blob } = await riduci(v.file);
                    await C.scrivi(`${CARTELLA}/_web/${nomeWeb}`, blob);
                }
                percorso = '_web/' + nomeWeb;
                webUsate.add(nomeWeb);
            } else if (pesante) {
                avvisi.push(`${v.nome}: pesa ${Math.round(v.file.size / 1024)} KB, meglio sotto 700.`);
            }

            voci.push({
                file: percorso,
                origine: v.nome,
                modificata: v.file.lastModified,
                fuoco: (prima && prima.fuoco) || '50% 50%',
            });
        }

        // copie ridotte rimaste senza originale
        for (const nome of webEsistenti.keys()) {
            if (!webUsate.has(nome)) await C.elimina(`${CARTELLA}/_web/${nome}`);
        }

        const nuovoTesto = scriviElenco(voci);
        const cambiata = nuovoTesto !== vecchioTesto;
        if (cambiata) await C.scrivi(ELENCO, nuovoTesto);
        avvisi.forEach(a => TALEE.u.avviso(a, 'errore'));
        return { voci, cambiata };
    }

    TALEE.fotoIntro = { aggiorna };
})();
