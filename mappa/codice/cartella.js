/* =============================================================================
   TALEE — accesso ai file
   -----------------------------------------------------------------------------
   STUDIO: aperto con il doppio clic, il browser non lascia leggere i file
   accanto alla pagina. Si chiede quindi, una volta sola, il permesso sulla
   cartella TALEE (quella che contiene STUDIO e ONLINE). Il browser se lo
   ricorda: il "riferimento" alla cartella si conserva in IndexedDB, un piccolo
   archivio interno del browser.
   ONLINE: i file si leggono normalmente da internet (fetch).

   Tutti i percorsi sono scritti a partire dalla cartella TALEE,
   es. 'ONLINE/modelli/tiglio.glb' oppure 'STUDIO/archivio/alberi.json'.
   ============================================================================= */
(function () {
    'use strict';

    const IDB_NOME = 'talee-studio', IDB_TABELLA = 'cartelle', IDB_CHIAVE = 'talee';

    function idbApri() {
        return new Promise((ok, ko) => {
            const req = indexedDB.open(IDB_NOME, 1);
            req.onupgradeneeded = () => req.result.createObjectStore(IDB_TABELLA);
            req.onsuccess = () => ok(req.result);
            req.onerror = () => ko(req.error);
        });
    }
    async function idbScrivi(valore, chiave = IDB_CHIAVE) {
        const db = await idbApri();
        return new Promise((ok, ko) => {
            const tx = db.transaction(IDB_TABELLA, 'readwrite');
            tx.objectStore(IDB_TABELLA).put(valore, chiave);
            tx.oncomplete = () => ok();
            tx.onerror = () => ko(tx.error);
        });
    }
    async function idbLeggi(chiave = IDB_CHIAVE) {
        const db = await idbApri();
        return new Promise((ok, ko) => {
            const req = db.transaction(IDB_TABELLA, 'readonly').objectStore(IDB_TABELLA).get(chiave);
            req.onsuccess = () => ok(req.result);
            req.onerror = () => ko(req.error);
        });
    }

    let radice = null;       // la cartella TALEE, quando il permesso c'è
    let ricordata = null;    // la cartella ricordata, in attesa di conferma

    // 'collegata' | 'da-confermare' | 'mancante' | 'non-supportato'
    let stato = 'mancante';

    const supportato = () => typeof window.showDirectoryPicker === 'function';

    // All'avvio: c'è una cartella ricordata? Il permesso è ancora valido?
    async function prepara() {
        if (!supportato()) { stato = 'non-supportato'; return stato; }
        try {
            ricordata = await idbLeggi();
            if (!ricordata) { stato = 'mancante'; return stato; }
            const perm = await ricordata.queryPermission({ mode: 'readwrite' });
            if (perm === 'granted') { radice = ricordata; stato = 'collegata'; }
            else stato = 'da-confermare';
        } catch (e) {
            console.warn('[cartella] ', e.message);
            stato = 'mancante';
        }
        return stato;
    }

    // La cartella giusta contiene sia STUDIO sia ONLINE.
    async function controlla(cartella) {
        const nomi = [];
        for await (const [nome, voce] of cartella.entries()) {
            if (voce.kind === 'directory') nomi.push(nome);
        }
        if (nomi.includes('STUDIO') && nomi.includes('ONLINE')) return null;
        if (cartella.name === 'STUDIO' || cartella.name === 'ONLINE') {
            return `Hai scelto «${cartella.name}»: scegli la cartella che la contiene.`;
        }
        return 'Scegli la cartella che contiene STUDIO e ONLINE.';
    }

    // Da chiamare dopo un clic dell'utente: il browser lo richiede.
    async function collega() {
        if (!supportato()) throw new Error('Serve Chrome o Edge.');

        // Se la cartella è già ricordata, basta riconfermare il permesso.
        if (ricordata && stato === 'da-confermare') {
            const perm = await ricordata.requestPermission({ mode: 'readwrite' });
            if (perm === 'granted') { radice = ricordata; stato = 'collegata'; return radice; }
        }

        const scelta = await window.showDirectoryPicker({ mode: 'readwrite', id: 'talee' });
        const errore = await controlla(scelta);
        if (errore) throw new Error(errore);
        radice = ricordata = scelta;
        stato = 'collegata';
        try { await idbScrivi(scelta); } catch (e) { console.warn('[cartella] non ricordata', e.message); }
        return radice;
    }

    function serveRadice() {
        if (!radice) throw new Error('Cartella TALEE non collegata.');
        return radice;
    }

    // Sottocartella da un elenco di nomi; con crea=true la crea se manca.
    async function sottocartella(parti, crea) {
        let cur = serveRadice();
        for (const p of parti) cur = await cur.getDirectoryHandle(p, { create: !!crea });
        return cur;
    }

    function dividi(percorso) {
        const parti = percorso.split('/').filter(Boolean);
        return { cartelle: parti.slice(0, -1), nome: parti[parti.length - 1] };
    }

    // Carica un file .js (funziona anche con il doppio clic); se manca, va avanti lo stesso.
    const caricati = new Map();
    function caricaScript(indirizzo) {
        if (!caricati.has(indirizzo)) caricati.set(indirizzo, new Promise((ok) => {
            const s = document.createElement('script');
            s.src = indirizzo;
            s.onload = s.onerror = () => ok();
            document.head.appendChild(s);
        }));
        return caricati.get(indirizzo);
    }

    // Un file dello snapshot: i dati sono già oggetti; i modelli 3D sono testo base64.
    function daSnapshot(v, come) {
        if (come === 'json') return v;
        if (come === 'buffer') {
            const testo = atob(v), byte = new Uint8Array(testo.length);
            for (let i = 0; i < testo.length; i++) byte[i] = testo.charCodeAt(i);
            return byte.buffer;
        }
        return typeof v === 'string' ? v : JSON.stringify(v);
    }

    async function converti(blob, come) {
        if (come === 'testo') return blob.text();
        if (come === 'json') return JSON.parse(await blob.text());
        if (come === 'buffer') return blob.arrayBuffer();
        return blob;
    }

    // Legge un file dalla cartella TALEE. come: 'testo' | 'json' | 'buffer' | 'blob'
    async function leggi(percorso, come) {
        const { cartelle, nome } = dividi(percorso);
        const dir = await sottocartella(cartelle, false);
        const file = await (await dir.getFileHandle(nome)).getFile();
        return converti(file, come);
    }

    // Scrive un file nella cartella TALEE, creando le cartelle che mancano.
    async function scrivi(percorso, contenuto) {
        const { cartelle, nome } = dividi(percorso);
        const dir = await sottocartella(cartelle, true);
        const fh = await dir.getFileHandle(nome, { create: true });
        const w = await fh.createWritable();
        const blob = contenuto instanceof Blob ? contenuto
            : new Blob([typeof contenuto === 'string' ? contenuto : JSON.stringify(contenuto, null, 2)]);
        await w.write(blob);
        await w.close();
    }

    async function esiste(percorso) {
        try { await leggi(percorso, 'blob'); return true; } catch (e) { return false; }
    }

    // Contenuto di una cartella (creata se manca): [{ nome, tipo: 'file'|'cartella', file }]
    async function elenca(percorso) {
        const dir = await sottocartella(percorso.split('/').filter(Boolean), true);
        const voci = [];
        for await (const [nome, voce] of dir.entries()) {
            if (voce.kind === 'directory') voci.push({ nome, tipo: 'cartella' });
            else voci.push({ nome, tipo: 'file', file: await voce.getFile() });
        }
        return voci.sort((a, b) => a.nome.localeCompare(b.nome));
    }

    async function elimina(percorso) {
        const { cartelle, nome } = dividi(percorso);
        const dir = await sottocartella(cartelle, false);
        await dir.removeEntry(nome);
    }

    // Legge un file che sta nella cartella ONLINE, in entrambe le versioni:
    // nello Studio passa dalla cartella collegata; online lo cerca prima nello
    // snapshot di PUBBLICA (window.TALEE_DATI, dai file dati/*.js) e solo se manca lo scarica.
    async function leggiPubblico(percorso, come) {
        if (TALEE.STUDIO) return leggi('ONLINE/' + percorso, come);
        const dati = () => window.TALEE_DATI && window.TALEE_DATI[percorso];
        // i modelli 3D hanno un file ciascuno (dati/modelli/<nome>.glb.js): si carica solo se serve
        if (dati() === undefined && /^modelli\/.+\.glb$/.test(percorso)) await caricaScript(`dati/${percorso}.js`);
        if (dati() !== undefined) return daSnapshot(dati(), come);
        const r = await fetch(percorso, { cache: 'no-cache' });
        if (!r.ok) throw new Error(`${percorso}: ${r.status}`);
        return converti(await r.blob(), come);
    }

    TALEE.cartella = {
        // piccoli valori che restano solo in questo browser (es. la chiave di GitHub)
        ricorda: (chiave, valore) => idbScrivi(valore, chiave),
        rammenta: (chiave) => idbLeggi(chiave),
        prepara, collega, leggi, scrivi, esiste, elenca, elimina, leggiPubblico,
        stato: () => stato,
        nome: () => (radice ? radice.name : null),
    };
})();
