/* =============================================================================
   TALEE — ⬆ PUBBLICA (solo Studio)
   -----------------------------------------------------------------------------
   Salva uno snapshot della mappa in ONLINE/dati/, la cartella che la versione
   Online legge. Ogni pubblicazione sostituisce la precedente.
     progetto.js                talee, zone automatiche, voci, riepilogo
     censimento.js, edifici.js,
     verde.js, confini.js       dati del Comune (coordinate arrotondate a ~1 m)
     modelli.js                 catalogo dei modelli 3D usati
     modelli/<file>.glb.js      ogni modello usato (in base64), più l'ape
     media/foto, media/audio    i file delle voci (quelli non più usati si tolgono)
   Poi, se GitHub è collegato, github.js manda le novità al sito su internet.
   Sono file .js e non .json: così ONLINE/index.html si apre anche con un
   doppio clic (il browser non lascia leggere i .json dal disco) e funziona
   uguale su internet. La versione Online li legge in cartella.js (leggiPubblico).
   Riprende publish() del progetto precedente.
   ============================================================================= */
(function () {
    'use strict';

    if (!TALEE.STUDIO) { TALEE.pubblica = { avvia() {} }; return; }

    const { $, esc, avviso, conferma } = TALEE.u;
    const C = TALEE.cartella;
    const DATI = 'ONLINE/dati/';
    const ULTIMA = 'STUDIO/archivio/ultima-pubblicazione.json';
    const LIMITE_MB = 25;                  // limite per file del caricamento dal sito di GitHub
    const ic = (nome) => `<span class="icona" aria-hidden="true">${nome}</span>`;
    let inCorso = false;

    const quando = (iso) => new Date(iso).toLocaleString('it-IT',
        { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const quanti = (n, uno, tanti) => `${n} ${n === 1 ? uno : tanti}`;

    async function ultima() {
        try { return await C.leggi(ULTIMA, 'json'); } catch (e) { return null; }
    }

    // ------------------------------------------------------------ preparazione dei file
    // Coordinate a 5 decimali (circa 1 m): gli edifici pesano molto meno.
    const tondo = (c) => (typeof c === 'number' ? Math.round(c * 1e5) / 1e5 : c.map(tondo));
    function arrotonda(fc) {
        return { type: 'FeatureCollection', features: fc.features.map(f => ({
            type: 'Feature', properties: f.properties,
            geometry: { type: f.geometry.type, coordinates: tondo(f.geometry.coordinates) },
        })) };
    }

    // Un file .js che aggiunge i suoi dati a window.TALEE_DATI.
    function script(dati, descrizione, data) {
        return `/* TALEE — ${descrizione}. Pubblicato il ${quando(data)}.\n` +
            `   Scritto dal pulsante PUBBLICA dello Studio: non modificare a mano. */\n` +
            `Object.assign(window.TALEE_DATI = window.TALEE_DATI || {}, ${JSON.stringify(dati)});\n`;
    }

    function base64(buffer) {
        const b = new Uint8Array(buffer);
        let s = '';
        for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        return btoa(s);
    }

    // ------------------------------------------------------------ pubblicazione
    async function avvia() {
        if (inCorso) return;
        if (C.stato() !== 'collegata') { avviso('Collega prima la cartella TALEE.', 'errore'); return; }
        inCorso = true;
        const btn = $('btn-pubblica');
        if (btn) btn.disabled = true;
        try {
            await Promise.all([TALEE.alberi.pronti(), TALEE.zone.pronte(), TALEE.voci.pronte()]);
            const alberi = TALEE.alberi.lista();
            const zone = TALEE.zone.tutte().filter(z => z.automatica);
            const voci = TALEE.voci.tutte();
            // si contano i file (una voce può avere due foto)
            const conta = (cartella) => voci.flatMap(TALEE.voci.file).filter(m => m.percorso.includes(`/${cartella}/`)).length;
            const riepilogo = { talee: alberi.length, zone: zone.length, voci: voci.length, foto: conta('foto'), audio: conta('audio') };

            const prima = await ultima();
            const gh = await TALEE.github.stato();
            const ok = await conferma('Pubblicare la mappa?', [
                `Andranno online: ${quanti(riepilogo.talee, 'talea', 'talee')}, ${quanti(riepilogo.zone, 'zona nuova', 'zone nuove')}, ` +
                    `${quanti(riepilogo.voci, 'voce', 'voci')} (${riepilogo.foto} foto, ${riepilogo.audio} audio).`,
                'La mappa Online verrà sostituita con questa.',
                gh.collegato ? `Su internet: ${gh.repository}.` : 'GitHub non è collegato: si aggiorna solo la cartella ONLINE di questo computer.',
                prima ? `Ultima pubblicazione: ${quando(prima.data)}.` : 'È la prima pubblicazione.',
            ], 'PUBBLICA');
            if (!ok) return;

            avviso('Pubblico la mappa: non chiudere la pagina.');
            const esito = await scriviTutto(alberi, zone, voci, riepilogo);
            await C.scrivi(ULTIMA, esito.riepilogo);
            aggiornaPulsante(esito.riepilogo);
            if (gh.collegato) esito.internet = await mandaOnline(esito.riepilogo);
            finestraFinale(esito);
        } catch (e) {
            console.error(e);
            avviso('Pubblicazione non riuscita: la cartella TALEE è collegata?', 'errore');
        } finally {
            inCorso = false;
            if (btn) btn.disabled = false;
        }
    }

    // Manda la cartella ONLINE a GitHub. Non interrompe mai: l'esito lo mostra la finestra finale.
    async function mandaOnline(r) {
        avviso('Invio a GitHub: non chiudere la pagina.');
        const btn = $('btn-pubblica'), scritta = btn && btn.querySelector('span:last-child');
        const prima = scritta && scritta.textContent;
        try {
            const esito = await TALEE.github.invia(
                `Mappa aggiornata dallo Studio: ${quanti(r.talee, 'talea', 'talee')}, ${quanti(r.voci, 'voce', 'voci')}`,
                (n, totale) => { if (scritta) scritta.textContent = `Invio ${n}/${totale}`; });
            return { ok: true, ...esito };
        } catch (e) {
            console.error('[github]', e);
            return { ok: false, errore: e.codice !== undefined ? e.message : 'Invio a GitHub non riuscito: riprova.' };
        } finally {
            if (scritta) scritta.textContent = prima;
        }
    }

    async function scriviTutto(alberi, zone, voci, riepilogo) {
        const data = new Date().toISOString();
        const tenuti = [], pesanti = [], mancanti = [];
        const scrivi = async (nome, testo) => {
            const mb = new Blob([testo]).size / 1048576;
            if (mb > LIMITE_MB) pesanti.push(`${nome} (${mb.toFixed(1)} MB)`);
            // se cambia solo la data in testa, il file resta com'è: così a GitHub si mandano solo le novità vere
            const senzaData = (t) => t.replace(/Pubblicato il [^\n]*\n/, '');
            try { if (senzaData(await C.leggi(DATI + nome, 'testo')) === senzaData(testo)) return; } catch (e) { /* file nuovo */ }
            await C.scrivi(DATI + nome, testo);
        };

        // 1 · dati del Comune: se il portale non ha risposto, resta la copia di prima
        const F = TALEE.datiComunali.FILE;
        const COMUNE = [
            ['alberi', 'censimento.js', 'alberi del censimento'],
            ['edifici', 'edifici.js', 'edifici'],
            ['verde', 'verde.js', 'verde pubblico'],
            ['confini', 'confini.js', 'confini'],
        ];
        for (const [insieme, file, descrizione] of COMUNE) {
            let dati = await TALEE.datiComunali[insieme]();
            const vuoto = Array.isArray(dati) ? !dati.length : !(dati && dati.features && dati.features.length);
            if (vuoto) { tenuti.push(descrizione); continue; }
            if (!Array.isArray(dati)) dati = arrotonda(dati);
            await scrivi(file, script({ ['dati/' + F[insieme]]: dati }, descrizione, data));
        }

        // 2 · foto e audio: si copiano quelli usati, si tolgono quelli rimasti senza voce
        const usati = new Set(voci.flatMap(TALEE.voci.file).map(m => m.percorso));   // anche le seconde foto
        for (const sotto of ['foto', 'audio']) {
            const esistenti = new Map((await C.elenca(DATI + 'media/' + sotto))
                .filter(e => e.tipo === 'file').map(e => [`media/${sotto}/${e.nome}`, e.file]));
            for (const [percorso, file] of esistenti) {
                if (!usati.has(percorso)) await C.elimina(DATI + percorso);
            }
            for (const percorso of usati) {
                if (!percorso.startsWith(`media/${sotto}/`)) continue;
                try {
                    const originale = await C.leggi('STUDIO/archivio/' + percorso, 'blob');
                    const copia = esistenti.get(percorso);
                    if (!copia || copia.size !== originale.size) await C.scrivi(DATI + percorso, originale);
                } catch (e) {
                    mancanti.push(percorso);
                }
            }
        }

        // 3 · modelli 3D usati dalle talee, più l'ape: un file per modello (dati/modelli/<nome>.glb.js),
        //     che la mappa Online carica solo quando le serve; quelli non più usati si tolgono
        const catalogo = (await TALEE.modelli.elenco()).filter(m => alberi.some(a => a.modello === m.id));
        await scrivi('modelli.js', script({ 'modelli/catalogo.json': catalogo }, 'catalogo dei modelli 3D', data));
        const fileModelli = catalogo.map(m => m.file).concat('ape.glb');
        for (const e of await C.elenca(DATI + 'modelli')) {
            if (e.tipo === 'file' && !fileModelli.includes(e.nome.replace(/\.js$/, ''))) await C.elimina(DATI + 'modelli/' + e.nome);
        }
        for (const file of fileModelli) {
            const glb = base64(await C.leggi('ONLINE/modelli/' + file, 'buffer'));
            await scrivi(`modelli/${file}.js`, script({ ['modelli/' + file]: glb }, 'modello 3D ' + file, data));
        }

        // 4 · talee, zone e voci per ultime: sono il cuore dello snapshot
        const completo = { data, ...riepilogo };
        await scrivi('progetto.js', script({
            'dati/alberi.json': alberi,
            'dati/zone.json': zone,
            'dati/voci.json': voci,
            'dati/pubblicazione.json': completo,
        }, 'talee, zone e voci', data));

        // 5 · le foto dell'intro
        try { await TALEE.fotoIntro.aggiorna(); } catch (e) { console.warn('[foto intro]', e); }

        return { riepilogo: completo, tenuti, pesanti, mancanti };
    }

    // ------------------------------------------------------------ pulsante e finestra finale
    function aggiornaPulsante(r) {
        const btn = $('btn-pubblica');
        if (btn) btn.title = r ? `Aggiorna la mappa Online · ultima pubblicazione: ${quando(r.data)}` : 'Aggiorna la mappa Online';
    }

    function finestraFinale(esito) {
        const { riepilogo: r, tenuti, pesanti, mancanti, internet } = esito;
        let d = $('finestra-pubblicata');
        if (!d) {
            d = document.createElement('dialog');
            d.id = 'finestra-pubblicata';
            d.className = 'finestra pubblicata';
            d.setAttribute('aria-labelledby', 'pubblicata-titolo');
            document.body.appendChild(d);
            d.addEventListener('click', (e) => { if (e.target.closest('[data-chiudi]') || e.target === d) d.close(); });
        }
        const nonInviata = internet && !internet.ok;
        const avvisi = [
            tenuti.length ? `Il portale del Comune non ha risposto: per ${tenuti.join(', ')} restano i dati della pubblicazione precedente.` : '',
            pesanti.length ? `File oltre ${LIMITE_MB} MB, troppo pesanti per il web: ${pesanti.join(', ')}.` : '',
            nonInviata ? `Su internet c'è ancora la mappa di prima. ${internet.errore}` : '',
            mancanti.length ? `File delle voci non trovati nell'archivio: ${mancanti.join(', ')}.` : '',
        ].filter(Boolean);
        d.innerHTML = `
            <h2 id="pubblicata-titolo">${ic(nonInviata ? 'warning' : 'check_circle')} ${nonInviata ? 'Salvata, ma non inviata' : internet ? 'Mappa online aggiornata' : 'Cartella ONLINE aggiornata'}</h2>
            <p>${esc(`${quanti(r.talee, 'talea', 'talee')}, ${quanti(r.zone, 'zona nuova', 'zone nuove')}, ${quanti(r.voci, 'voce', 'voci')} (${r.foto} foto, ${r.audio} audio).`)}</p>
            ${avvisi.map(a => `<p class="pubblicata-avviso">${ic('warning')} ${esc(a)}</p>`).join('')}
            <p class="nota">${!internet ? 'Per aggiornare anche la mappa su internet, collega GitHub.'
                : internet.ok ? 'Su internet le novità si vedono entro qualche minuto.'
                : 'Il lavoro è al sicuro su questo computer.'}</p>
            <div class="conferma-azioni">
                <button class="btn btn-vuoto" type="button" data-github>${internet ? 'IMPOSTAZIONI GITHUB' : 'COLLEGA GITHUB'}</button>
                ${nonInviata
                    ? `<button class="btn" type="button" data-riprova>${ic('refresh')} RIPROVA</button>`
                    : `<a class="btn" id="apri-online" href="../ONLINE/index.html" target="_blank" rel="noopener" data-chiudi>${ic('open_in_new')} APRI LA MAPPA ONLINE</a>`}
            </div>
            <button class="chiudi" type="button" data-chiudi aria-label="Chiudi">${ic('close')}</button>`;
        // se il tecnico ha indicato l'indirizzo del sito, si apre quello vero
        if (internet && internet.ok) TALEE.github.stato().then(s => { if (s.sito && $('apri-online')) $('apri-online').href = s.sito; });
        const rimanda = async () => {
            d.close();
            if (inCorso) return;
            inCorso = true;
            const btn = $('btn-pubblica');
            if (btn) btn.disabled = true;
            try { esito.internet = await mandaOnline(r); } finally { inCorso = false; if (btn) btn.disabled = false; }
            finestraFinale(esito);
        };
        d.querySelector('[data-github]').addEventListener('click', async () => {
            d.close();
            if (await TALEE.github.collega()) rimanda();
        });
        if (nonInviata) d.querySelector('[data-riprova]').addEventListener('click', rimanda);
        d.showModal();
    }

    // la data dell'ultima pubblicazione, appena l'archivio è leggibile
    let letta = false;
    TALEE.alberi.quandoCambiano(async () => {
        if (letta) return;
        letta = true;
        aggiornaPulsante(await ultima());
    });

    TALEE.pubblica = { avvia };
})();
