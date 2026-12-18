/* =============================================================================
   TALEE — voci di quartiere (dati)
   -----------------------------------------------------------------------------
   STUDIO: STUDIO/archivio/voci.json, foto e audio in STUDIO/archivio/media/.
   ONLINE: dati/voci.json e dati/media/ (li copia PUBBLICA).

   Ogni voce: { id, alberoId, nome, tipo, testo, media: { percorso, mime }, creataIl }
     tipo: 'testo' | 'foto' | 'testo+foto' | 'audio'
     percorso: relativo alla cartella dei dati, es. 'media/foto/v_abc.jpg'
   Campi facoltativi (dal 19/11/2026):
     media2       la seconda foto (per esempio il retro di una cartolina)
     laboratorio  il laboratorio in cui è nata, es. 'Laboratorio 2 · 9 maggio 2026 · Salus Space'
   L'indice per albero riprende reindexVoices()/voicesFor() del progetto precedente.
   ============================================================================= */
(function () {
    'use strict';

    const ARCHIVIO = 'STUDIO/archivio/voci.json';
    const PUBBLICATO = 'dati/voci.json';

    let lista = [];
    let perAlbero = new Map();
    const ascoltatori = [];
    let pronte = null;

    function indicizza() {
        perAlbero = new Map();
        for (const v of lista) {
            const l = perAlbero.get(v.alberoId);
            if (l) l.push(v); else perAlbero.set(v.alberoId, [v]);
        }
        // dalla più recente
        perAlbero.forEach(l => l.sort((a, b) => String(b.creataIl).localeCompare(String(a.creataIl))));
        ascoltatori.forEach(fn => fn(lista));
    }

    async function carica() {
        try {
            lista = TALEE.STUDIO
                ? await TALEE.cartella.leggi(ARCHIVIO, 'json')
                : await TALEE.cartella.leggiPubblico(PUBBLICATO, 'json');
        } catch (e) { lista = []; }                              // nessuna voce, per ora
        if (!Array.isArray(lista)) lista = [];
        indicizza();
        return lista;
    }

    const nuovoId = () => `v_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 7)}`;

    // Scrive un file nell'archivio e restituisce { percorso, mime }.
    async function salvaFile(file, nome) {
        const percorso = `media/${file.cartella}/${nome}.${file.estensione}`;
        await TALEE.cartella.scrivi('STUDIO/archivio/' + percorso, file.blob);
        return { percorso, mime: file.blob.type || null };
    }

    // I campi facoltativi vuoti non si scrivono: l'archivio resta come prima.
    function campiFacoltativi(v, laboratorio) {
        const lab = (laboratorio || '').trim();
        if (lab) v.laboratorio = lab; else delete v.laboratorio;
        if (!v.media2) delete v.media2;
    }

    // Solo Studio. dati: { alberoId, nome, tipo, testo, laboratorio };
    // file: { blob, cartella: 'foto'|'audio', estensione } o null; file2: la seconda foto, o null.
    async function aggiungi(dati, file, file2) {
        const id = nuovoId();
        const media = file ? await salvaFile(file, id) : null;
        const media2 = file && file2 ? await salvaFile(file2, id + '_2') : null;
        const voce = {
            id, alberoId: dati.alberoId, nome: dati.nome || 'Anonimo', tipo: dati.tipo,
            testo: dati.testo || null, media, media2, creataIl: new Date().toISOString(),
        };
        campiFacoltativi(voce, dati.laboratorio);
        lista.push(voce);
        await TALEE.cartella.scrivi(ARCHIVIO, lista);
        indicizza();
        return voce;
    }

    // Solo Studio: corregge una voce.
    // dati: { nome, tipo, testo, laboratorio, tieniMedia, tieniMedia2 }
    // file, file2: foto (o audio) e seconda foto nuove, come in aggiungi, oppure null.
    // I file vecchi, se sostituiti o non più usati, vanno nel cestino.
    async function modifica(id, dati, file, file2) {
        const v = lista.find(x => x.id === id);
        if (!v) return null;
        const t = Date.now().toString(36);
        const vecchio = v.media, vecchio2 = v.media2;
        if (file) {
            v.media = await salvaFile(file, `${id}_${t}`);
            if (vecchio) await TALEE.cestino.sposta(vecchio.percorso);
        } else if (vecchio && !dati.tieniMedia) {
            await TALEE.cestino.sposta(vecchio.percorso);
            v.media = null;
        }
        if (file2 && v.media) {
            v.media2 = await salvaFile(file2, `${id}_2_${t}`);
            if (vecchio2) await TALEE.cestino.sposta(vecchio2.percorso);
        } else if (vecchio2 && (!dati.tieniMedia2 || !v.media)) {
            await TALEE.cestino.sposta(vecchio2.percorso);
            v.media2 = null;
        }
        Object.assign(v, { nome: dati.nome || 'Anonimo', tipo: dati.tipo, testo: dati.testo || null, modificataIl: new Date().toISOString() });
        campiFacoltativi(v, dati.laboratorio);
        await TALEE.cartella.scrivi(ARCHIVIO, lista);
        indicizza();
        return v;
    }

    // Solo Studio: le voci (una o più) vanno nel cestino, con foto e audio.
    async function eliminaVoci(daTogliere) {
        if (!daTogliere.length) return;
        for (const v of daTogliere) {
            if (v.media) await TALEE.cestino.sposta(v.media.percorso);
            if (v.media2) await TALEE.cestino.sposta(v.media2.percorso);
            await TALEE.cestino.metti('voci', v);
        }
        lista = lista.filter(v => !daTogliere.includes(v));
        await TALEE.cartella.scrivi(ARCHIVIO, lista);
        indicizza();
    }
    const elimina = (id) => eliminaVoci(lista.filter(v => v.id === id));
    const eliminaDi = (alberoId) => eliminaVoci(lista.filter(v => v.alberoId === alberoId));

    // Indirizzo di foto e audio, relativo alla pagina aperta (funziona anche col doppio clic).
    // m: quale file (di solito media, la prima foto o l'audio; oppure media2).
    const indirizzo = (voce, m = voce.media) => m ? (TALEE.STUDIO ? 'archivio/' : 'dati/') + m.percorso : null;

    // Le foto della voce (una o due), con il loro indirizzo: [{ percorso, src }].
    const foto = (voce) => [voce.media, voce.media2]
        .filter(m => m && m.percorso.includes('/foto/'))
        .map(m => ({ percorso: m.percorso, src: indirizzo(voce, m) }));

    // Tutti i file della voce (foto e audio), per PUBBLICA.
    const file = (voce) => [voce.media, voce.media2].filter(Boolean);

    // «23 ott 2026»
    const data = (voce) => new Date(voce.creataIl).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

    TALEE.voci = {
        pronte: () => (pronte = pronte || carica()),
        tutte: () => lista,
        di: (alberoId) => perAlbero.get(alberoId) || [],
        trova: (id) => lista.find(v => v.id === id) || null,
        aggiungi, modifica, elimina, eliminaDi, indirizzo, foto, file, data,
        quandoCambiano: (fn) => { ascoltatori.push(fn); if (pronte) fn(lista); },
    };
})();
