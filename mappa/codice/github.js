/* =============================================================================
   TALEE — invio a GitHub (solo Studio)
   -----------------------------------------------------------------------------
   Dopo che PUBBLICA ha aggiornato la cartella ONLINE su questo computer, questo
   file manda le novità al repository GitHub della mappa, con un solo commit
   (un "salvataggio" unico: o arriva tutto, o non cambia nulla).

   Cosa manda: SOLO i contenuti, cioè
     dati/                   snapshot della mappa, foto, audio, modelli usati
     intro/foto/             foto dell'introduzione
     intro/elenco_foto.js    il loro elenco
   Il codice (index.html, codice/, …) non lo tocca mai: se il tecnico lo cambia
   nel repository, PUBBLICA non cancella il suo lavoro.

   Impostazioni:
     STUDIO/archivio/github.json   { repository, ramo, cartella, sito } — nessun segreto
     chiave di accesso (token)     SOLO nel browser (IndexedDB), mai in un file
   La chiave viaggia soltanto verso https://api.github.com.
   ============================================================================= */
(function () {
    'use strict';

    if (!TALEE.STUDIO) return;

    const { $, esc } = TALEE.u;
    const C = TALEE.cartella;
    const API = 'https://api.github.com';
    const IMPOSTAZIONI = 'STUDIO/archivio/github.json';
    const CHIAVE = 'github-chiave';                          // nome nell'archivio del browser
    const CARTELLE = ['dati', 'intro/foto'];                 // gestite da PUBBLICA, file tolti compresi
    const FILE = ['intro/elenco_foto.js'];
    const DA_IGNORARE = /^(\.|thumbs\.db$|desktop\.ini$)|\.(crswap|tmp)$/i;
    const ic = (nome) => `<span class="icona" aria-hidden="true">${nome}</span>`;

    // ------------------------------------------------------------ impostazioni
    // Accetta "nome/repository" oppure l'indirizzo intero copiato dal browser.
    function leggiRepository(testo) {
        const t = String(testo || '').trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/(\.git)?\/*$/, '');
        const m = t.match(/^([\w.-]+)\/([\w.-]+)/);
        return m ? `${m[1]}/${m[2]}` : '';
    }

    async function impostazioni() {
        let i = {};
        try { i = await C.leggi(IMPOSTAZIONI, 'json'); } catch (e) { /* non ancora collegato */ }
        return {
            repository: leggiRepository(i.repository),
            ramo: String(i.ramo || 'main').trim(),
            cartella: String(i.cartella || '').trim().replace(/^\/+|\/+$/g, ''),
            sito: /^https:\/\//.test(i.sito || '') ? i.sito : '',
        };
    }

    async function stato() {
        const imp = await impostazioni();
        const chiave = await C.rammenta(CHIAVE).catch(() => null);
        return { ...imp, chiave: chiave || '', collegato: !!(imp.repository && chiave) };
    }

    // ------------------------------------------------------------ richieste a GitHub
    class ErroreGitHub extends Error {
        constructor(messaggio, codice) { super(messaggio); this.codice = codice; }
    }

    function spiega(codice, dettaglio) {
        if (codice === 401) return 'La chiave di accesso non è valida o è scaduta: creane una nuova e ricollega GitHub.';
        if (codice === 403 || codice === 429) {
            return /rate limit/i.test(dettaglio) ? 'GitHub chiede una pausa: riprova tra qualche minuto.'
                : 'La chiave non può scrivere nel repository: serve il permesso «Contents: Read and write».';
        }
        if (codice === 404) return 'Repository non trovato: controlla il nome e che la chiave valga per quel repository.';
        if (codice >= 500) return 'GitHub in questo momento non risponde: riprova più tardi.';
        return `GitHub ha rifiutato l'invio (${codice}${dettaglio ? ': ' + dettaglio : ''}).`;
    }

    async function chiedi(s, metodo, percorso, corpo) {
        let r;
        try {
            r = await fetch(`${API}/repos/${s.repository}${percorso}`, {
                method: metodo,
                cache: 'no-store',
                headers: {
                    Authorization: `Bearer ${s.chiave}`,
                    Accept: 'application/vnd.github+json',
                    'X-GitHub-Api-Version': '2022-11-28',
                    ...(corpo ? { 'Content-Type': 'application/json' } : {}),
                },
                body: corpo ? JSON.stringify(corpo) : undefined,
            });
        } catch (e) {
            throw new ErroreGitHub('GitHub non è raggiungibile: controlla la connessione a internet.', 0);
        }
        const dati = await r.json().catch(() => ({}));
        if (!r.ok) throw new ErroreGitHub(spiega(r.status, dati.message || ''), r.status);
        return dati;
    }

    const indirizzoRamo = (s) => s.ramo.split('/').map(encodeURIComponent).join('/');

    // Controlla repository, permesso di scrittura e ramo, senza cambiare nulla.
    async function verifica(s) {
        const repo = await chiedi(s, 'GET', '');
        if (repo.permissions && repo.permissions.push === false) throw new ErroreGitHub(spiega(403, ''), 403);
        try {
            await chiedi(s, 'GET', `/git/ref/heads/${indirizzoRamo(s)}`);
        } catch (e) {
            if (e.codice === 409) throw new ErroreGitHub('Il repository è vuoto: il tecnico deve prima caricare la cartella ONLINE.', 409);
            if (e.codice === 404) throw new ErroreGitHub(`Nel repository non c'è il ramo «${s.ramo}».`, 404);
            throw e;
        }
    }

    // ------------------------------------------------------------ confronto e invio
    // L'impronta che git dà a un file: se è uguale, il file non è cambiato e non si rimanda.
    async function impronta(blob) {
        const corpo = new Uint8Array(await blob.arrayBuffer());
        const testa = new TextEncoder().encode(`blob ${corpo.length}\0`);
        const tutto = new Uint8Array(testa.length + corpo.length);
        tutto.set(testa);
        tutto.set(corpo, testa.length);
        const h = await crypto.subtle.digest('SHA-1', tutto);
        return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
    }

    const base64 = (blob) => new Promise((ok, ko) => {
        const l = new FileReader();
        l.onload = () => ok(String(l.result).split(',')[1] || '');
        l.onerror = () => ko(l.error);
        l.readAsDataURL(blob);
    });

    async function sfoglia(percorso, raccolta) {
        for (const v of await C.elenca('ONLINE/' + percorso)) {
            if (DA_IGNORARE.test(v.nome)) continue;
            if (v.tipo === 'cartella') await sfoglia(`${percorso}/${v.nome}`, raccolta);
            else raccolta.set(`${percorso}/${v.nome}`, v.file);
        }
        return raccolta;
    }

    async function fileLocali() {
        const tutti = new Map();
        for (const c of CARTELLE) await sfoglia(c, tutti);
        for (const f of FILE) {
            try { tutti.set(f, await C.leggi('ONLINE/' + f, 'blob')); } catch (e) { /* manca: si lascia quello online */ }
        }
        if (!tutti.has('dati/progetto.js')) throw new ErroreGitHub('Manca ONLINE/dati/progetto.js: ripeti la pubblicazione.', 0);
        return tutti;
    }

    async function unTentativo(s, messaggio, avanza) {
        const radice = s.cartella ? s.cartella + '/' : '';
        const ramo = await chiedi(s, 'GET', `/git/ref/heads/${indirizzoRamo(s)}`);
        const ultimo = await chiedi(s, 'GET', `/git/commits/${ramo.object.sha}`);
        const albero = await chiedi(s, 'GET', `/git/trees/${ultimo.tree.sha}?recursive=1`);
        if (albero.truncated) throw new ErroreGitHub('Il repository contiene troppi file: ne serve uno dedicato alla mappa.', 0);
        const remoti = new Map(albero.tree.filter(f => f.type === 'blob').map(f => [f.path, f.sha]));
        // senza index.html la cartella è sbagliata: meglio fermarsi che spargere file altrove
        if (!remoti.has(radice + 'index.html')) {
            throw new ErroreGitHub(`Nel repository non trovo ${radice}index.html: il tecnico deve prima caricare il contenuto della cartella ONLINE.`, 0);
        }

        const locali = await fileLocali();
        const cambiati = [];
        for (const [percorso, file] of locali) {
            if (remoti.get(radice + percorso) !== await impronta(file)) cambiati.push([percorso, file]);
        }
        const tolti = [...remoti.keys()].filter(p => CARTELLE.some(c => p.startsWith(`${radice}${c}/`)) && !locali.has(p.slice(radice.length)));
        if (!cambiati.length && !tolti.length) return { inviati: 0, tolti: 0 };

        const voci = tolti.map(path => ({ path, mode: '100644', type: 'blob', sha: null }));   // sha vuoto = da togliere
        for (const [i, [percorso, file]] of cambiati.entries()) {
            avanza(i + 1, cambiati.length);
            const { sha } = await chiedi(s, 'POST', '/git/blobs', { content: await base64(file), encoding: 'base64' });
            voci.push({ path: radice + percorso, mode: '100644', type: 'blob', sha });
        }
        const nuovo = await chiedi(s, 'POST', '/git/trees', { base_tree: ultimo.tree.sha, tree: voci });
        const commit = await chiedi(s, 'POST', '/git/commits', { message: messaggio, tree: nuovo.sha, parents: [ramo.object.sha] });
        // solo adesso il sito cambia; force: false = mai sopra il lavoro di altri
        await chiedi(s, 'PATCH', `/git/refs/heads/${indirizzoRamo(s)}`, { sha: commit.sha, force: false });
        return { inviati: cambiati.length, tolti: tolti.length };
    }

    async function invia(messaggio, avanza = () => {}) {
        const s = await stato();
        if (!s.collegato) throw new ErroreGitHub('GitHub non è collegato.', 0);
        try {
            return await unTentativo(s, messaggio, avanza);
        } catch (e) {
            // 409/422: qualcuno ha aggiornato il repository nel frattempo → si riparte una volta
            if (e.codice !== 409 && e.codice !== 422) throw e;
            return unTentativo(s, messaggio, avanza);
        }
    }

    // ------------------------------------------------------------ finestra "Collega GitHub"
    // Restituisce una promessa: true se alla chiusura GitHub è collegato.
    async function collega() {
        const s = await stato();
        let d = $('finestra-github');
        if (d) d.remove();
        d = document.createElement('dialog');
        d.id = 'finestra-github';
        d.className = 'finestra pubblicata';
        d.setAttribute('aria-labelledby', 'github-titolo');
        d.innerHTML = `
            <h2 id="github-titolo">${ic('cloud_upload')} Collega GitHub</h2>
            <form class="modulo" autocomplete="off">
                <label for="gh-repo">Repository</label>
                <input type="text" id="gh-repo" required placeholder="nome/repository" value="${esc(s.repository)}">
                <label for="gh-ramo">Ramo</label>
                <input type="text" id="gh-ramo" required value="${esc(s.ramo)}">
                <label for="gh-sito">Indirizzo della mappa (facoltativo)</label>
                <input type="text" id="gh-sito" placeholder="https://…" value="${esc(s.sito)}">
                <label for="gh-chiave">Chiave di accesso</label>
                <input type="password" id="gh-chiave" autocomplete="off" ${s.chiave ? 'placeholder="già salvata: lascia vuoto per tenerla"' : 'required placeholder="github_pat_…"'}>
                <p class="nota">La chiave resta in questo browser e non finisce nei file. Come crearla: file ISTRUZIONI_TECNICO.</p>
                <p class="pubblicata-avviso" role="alert" hidden></p>
                <div class="conferma-azioni">
                    <button class="btn btn-vuoto" type="button" data-no>${s.collegato ? 'SCOLLEGA' : 'ANNULLA'}</button>
                    <button class="btn" type="submit">COLLEGA</button>
                </div>
            </form>
            <button class="chiudi" type="button" aria-label="Chiudi">${ic('close')}</button>`;
        document.body.appendChild(d);
        const errore = d.querySelector('[role="alert"]');
        const mostra = (t) => { errore.textContent = t; errore.hidden = !t; };

        d.querySelector('.chiudi').addEventListener('click', () => d.close());
        d.querySelector('[data-no]').addEventListener('click', async () => {
            if (s.collegato) await C.ricorda(CHIAVE, null);
            d.close();
        });
        d.querySelector('form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const nuovo = {
                repository: leggiRepository($('gh-repo').value),
                ramo: $('gh-ramo').value.trim(),
                cartella: s.cartella,
                sito: $('gh-sito').value.trim(),
            };
            const chiave = $('gh-chiave').value.trim() || s.chiave;
            if (!nuovo.repository) { mostra('Scrivi il repository così: nome/repository.'); return; }
            if (nuovo.sito && !/^https:\/\//.test(nuovo.sito)) { mostra('L\'indirizzo della mappa deve iniziare con https://'); return; }
            const btn = d.querySelector('[type="submit"]');
            btn.disabled = true;
            btn.textContent = 'CONTROLLO…';
            mostra('');
            try {
                await verifica({ ...nuovo, chiave });
                await C.scrivi(IMPOSTAZIONI, nuovo);         // la chiave NON è qui dentro
                await C.ricorda(CHIAVE, chiave);
                d.close();
            } catch (err) {
                mostra(err instanceof ErroreGitHub ? err.message : 'Collegamento non riuscito: riprova.');
            } finally {
                btn.disabled = false;
                btn.textContent = 'COLLEGA';
            }
        });
        d.showModal();
        return new Promise(ok => d.addEventListener('close', async () => {
            d.remove();
            ok((await stato()).collegato);
        }, { once: true }));
    }

    TALEE.github = { stato, invia, collega };
})();
