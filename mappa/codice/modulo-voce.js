/* =============================================================================
   TALEE — modulo "Aggiungi una voce" (solo Studio)
   -----------------------------------------------------------------------------
   Segue reference_2, con i soli campi decisi: Chi sei · Come vuoi raccontarlo
   (TESTO / FOTO / TESTO + FOTO / AUDIO). La data si mette da sola.
   Facoltativi (dal 19/11/2026): una seconda foto (es. il retro di una cartolina)
   e il laboratorio in cui è nata la voce.
   Lo stesso modulo serve a ✏️ correggere una voce; qui anche 🗑️ elimina voce.
   Registrazione audio e trascinamento dei file ripresi dal progetto precedente
   (toggleRec, wireDrop, saveVoice).
   ============================================================================= */
(function () {
    'use strict';

    const { $, avviso } = TALEE.u;
    const ic = (nome) => `<span class="icona" aria-hidden="true">${nome}</span>`;
    const LATO_FOTO = 1600;               // px: le foto si salvano ridotte, pesano poco anche online
    const MAX_AUDIO_S = 120;              // "brevi registrazioni"
    const MAX_AUDIO_MB = 10;
    const TIPI = [['testo', 'Testo'], ['foto', 'Foto'], ['testo+foto', 'Testo + foto'], ['audio', 'Audio']];

    let albero = null, tipo = 'testo', foto = null, audio = null;
    let foto2 = null;           // la seconda foto nuova (es. il retro di una cartolina), facoltativa
    let togliFoto2 = false;     // correggendo: la seconda foto di prima va tolta
    let voce = null;            // la voce da correggere (✏️), oppure null se è nuova
    let registratore = null, flusso = null, pezzi = [], timer = 0, inizio = 0;
    const anteprime = [];

    function crea() {
        const d = document.createElement('dialog');
        d.id = 'finestra-voce';
        d.className = 'finestra modulo';
        d.setAttribute('aria-labelledby', 'voce-titolo');
        d.innerHTML = `
            <button class="chiudi" type="button" aria-label="Chiudi">${ic('close')}</button>
            <h2 id="voce-titolo">Aggiungi una voce</h2>
            <p class="modulo-albero"></p>

            <label for="v-nome">Chi sei</label>
            <input id="v-nome" type="text" maxlength="60" placeholder="Nome, soprannome o iniziali" autocomplete="off">

            <p class="etichetta" id="v-tipo-et">Come vuoi raccontarlo</p>
            <div class="tipi" role="group" aria-labelledby="v-tipo-et">
                ${TIPI.map(([v, t]) => `<button type="button" data-tipo="${v}" aria-pressed="false">${t}</button>`).join('')}
            </div>

            <div class="parte" data-per="testo">
                <textarea id="v-testo" rows="5" maxlength="2000" placeholder="Racconta perché questo albero conta."></textarea>
            </div>
            <div class="parte" data-per="foto">
                <button type="button" class="zona-file" id="v-foto-zona">
                    <span>${ic('add_photo_alternate')} Trascina o clicca per scegliere una foto</span>
                    <img id="v-foto-anteprima" alt="" hidden>
                </button>
                <input type="file" id="v-foto" accept="image/*" hidden>
                <div class="foto-seconda">
                    <button type="button" class="zona-file piccola" id="v-foto2-zona">
                        <span>${ic('add_photo_alternate')} Seconda foto (facoltativa, es. il retro)</span>
                        <img id="v-foto2-anteprima" alt="" hidden>
                    </button>
                    <button type="button" class="foto-togli" id="v-foto2-togli" aria-label="Togli la seconda foto" title="Togli la seconda foto" hidden>${ic('close')}</button>
                </div>
                <input type="file" id="v-foto2" accept="image/*" hidden>
            </div>
            <div class="parte" data-per="audio">
                <div class="audio-comandi">
                    <button type="button" class="btn-registra" id="v-registra">${ic('mic')}<span>Registra</span></button>
                    <button type="button" class="btn-chiaro" id="v-audio-scegli">${ic('upload_file')}<span>Scegli un file</span></button>
                </div>
                <p class="audio-stato" id="v-audio-stato" aria-live="polite">Fino a 2 minuti.</p>
                <audio id="v-audio-anteprima" controls hidden></audio>
                <input type="file" id="v-audio" accept="audio/*" hidden>
            </div>

            <label for="v-lab">Laboratorio <span class="facoltativo">(facoltativo)</span></label>
            <input id="v-lab" type="text" maxlength="80" placeholder="Es. Laboratorio 2 · 9 maggio 2026 · Salus Space" autocomplete="off">

            <p class="modulo-errore" id="v-errore" role="alert"></p>
            <button class="btn" type="button" id="v-salva">AGGIUNGI ALLA MAPPA</button>
            <button class="btn btn-vuoto" type="button" id="v-annulla">ANNULLA</button>`;
        document.body.appendChild(d);

        d.querySelector('.chiudi').addEventListener('click', chiudi);
        $('v-annulla').addEventListener('click', chiudi);
        d.addEventListener('close', pulisci);
        d.querySelectorAll('.tipi button').forEach(b => b.addEventListener('click', () => scegliTipo(b.dataset.tipo)));
        $('v-salva').addEventListener('click', salva);

        // foto (la prima e la seconda): clic o trascinamento
        const zonaFoto = (zona, campo, usa) => {
            zona.addEventListener('click', () => campo.click());
            zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('sopra'); });
            zona.addEventListener('dragleave', () => zona.classList.remove('sopra'));
            zona.addEventListener('drop', (e) => {
                e.preventDefault(); zona.classList.remove('sopra');
                if (e.dataTransfer.files[0]) usa(e.dataTransfer.files[0]);
            });
            campo.addEventListener('change', () => campo.files[0] && usa(campo.files[0]));
        };
        zonaFoto($('v-foto-zona'), $('v-foto'), usaFoto);
        zonaFoto($('v-foto2-zona'), $('v-foto2'), usaFoto2);
        $('v-foto2-togli').addEventListener('click', togliSeconda);

        // audio: registrazione o file
        $('v-registra').addEventListener('click', registra);
        $('v-audio-scegli').addEventListener('click', () => $('v-audio').click());
        $('v-audio').addEventListener('change', () => {
            const f = $('v-audio').files[0];
            if (!f) return;
            if (f.size > MAX_AUDIO_MB * 1024 * 1024) { errore(`File troppo pesante: massimo ${MAX_AUDIO_MB} MB.`); return; }
            usaAudio(f, f.name);
        });
    }

    // ------------------------------------------------------------ apertura e chiusura
    // v: la voce da correggere; senza, se ne aggiunge una nuova.
    function apri(a, v) {
        albero = a;
        voce = v || null;
        document.querySelector('#finestra-voce .modulo-albero').textContent = TALEE.alberi.titolo(a);
        $('voce-titolo').textContent = voce ? 'Modifica la voce' : 'Aggiungi una voce';
        $('v-salva').textContent = testoSalva();
        scegliTipo(voce ? voce.tipo : 'testo');
        if (voce) {
            $('v-nome').value = voce.nome === 'Anonimo' ? '' : voce.nome;
            $('v-testo').value = voce.testo || '';
            $('v-lab').value = voce.laboratorio || '';
            // foto o audio di prima: restano se non se ne sceglie un altro
            const src = TALEE.voci.indirizzo(voce);
            if (src && mediaDi(voce) === 'foto') { $('v-foto-anteprima').src = src; $('v-foto-anteprima').hidden = false; }
            if (voce.media2) mostraSeconda(TALEE.voci.indirizzo(voce, voce.media2));
            if (src && mediaDi(voce) === 'audio') {
                $('v-audio-anteprima').src = src; $('v-audio-anteprima').hidden = false;
                $('v-audio-stato').textContent = 'Audio di prima: registra o scegli un file per cambiarlo.';
            }
        }
        $('finestra-voce').showModal();
        $('v-nome').focus();
    }
    const testoSalva = () => (voce ? 'SALVA LE MODIFICHE' : 'AGGIUNGI ALLA MAPPA');
    // che file ha la voce: 'foto' | 'audio' | null
    const mediaDi = (v) => (v && v.media ? (v.media.percorso.includes('/audio/') ? 'audio' : 'foto') : null);

    // 🗑️ Elimina una voce (con conferma): va nel cestino, con foto o audio.
    async function elimina(v) {
        const ok = await TALEE.u.conferma('Eliminare la voce?', [
            `La voce di ${v.nome} sparirà dalla mappa e andrà nel cestino${v.media2 ? ', con i suoi file' : v.media ? ', con il suo file' : ''}.`,
            'Con lei se ne va anche la sua ape.']);
        if (!ok) return;
        try {
            await TALEE.voci.elimina(v.id);
            avviso('Voce eliminata.');
        } catch (e) {
            console.error(e);
            avviso('Eliminazione non riuscita: la cartella TALEE è collegata?', 'errore');
        }
    }
    function chiudi() { $('finestra-voce').close(); }

    function pulisci() {
        fermaRegistrazione(true);
        foto = audio = foto2 = null;
        togliFoto2 = false;
        voce = null;
        anteprime.splice(0).forEach(u => URL.revokeObjectURL(u));
        ['v-nome', 'v-testo', 'v-lab', 'v-foto', 'v-foto2', 'v-audio'].forEach(id => { $(id).value = ''; });
        $('v-foto-anteprima').hidden = true;
        mostraSeconda(null);
        $('v-audio-anteprima').hidden = true;
        $('v-audio-stato').textContent = 'Fino a 2 minuti.';
        errore('');
    }

    function scegliTipo(t) {
        tipo = t;
        document.querySelectorAll('#finestra-voce .tipi button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tipo === t)));
        document.querySelectorAll('#finestra-voce .parte').forEach(p => {
            p.hidden = !(t === p.dataset.per || (t === 'testo+foto' && (p.dataset.per === 'testo' || p.dataset.per === 'foto')));
        });
        errore('');
    }

    const errore = (testo) => { $('v-errore').textContent = testo; };
    const anteprima = (blob) => { const u = URL.createObjectURL(blob); anteprime.push(u); return u; };

    // ------------------------------------------------------------ foto
    function usaFoto(file) {
        if (!/^image\//.test(file.type)) { errore('Questo file non è una foto.'); return; }
        foto = file;
        const img = $('v-foto-anteprima');
        img.src = anteprima(file);
        img.hidden = false;
        errore('');
    }

    // La seconda foto: facoltativa, si può togliere con ✕.
    function usaFoto2(file) {
        if (!/^image\//.test(file.type)) { errore('Questo file non è una foto.'); return; }
        foto2 = file;
        togliFoto2 = false;
        mostraSeconda(anteprima(file));
        errore('');
    }
    // src: l'anteprima da mostrare; null: la casella torna vuota
    function mostraSeconda(src) {
        const img = $('v-foto2-anteprima');
        if (src) img.src = src; else img.removeAttribute('src');
        img.hidden = !src;
        $('v-foto2-togli').hidden = !src;
    }
    function togliSeconda() {
        foto2 = null;
        $('v-foto2').value = '';
        if (voce && voce.media2) togliFoto2 = true;           // quella di prima andrà nel cestino
        mostraSeconda(null);
    }

    // Ridotta a 1600 px e salvata in JPG, raddrizzata se viene da un telefono.
    async function riduci(file) {
        const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const s = Math.min(1, LATO_FOTO / Math.max(img.width, img.height));
        const tela = new OffscreenCanvas(Math.round(img.width * s), Math.round(img.height * s));
        const g = tela.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, tela.width, tela.height);
        g.drawImage(img, 0, 0, tela.width, tela.height);
        img.close();
        return tela.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
    }

    // ------------------------------------------------------------ audio
    function usaAudio(blob, nome) {
        audio = blob;
        const a = $('v-audio-anteprima');
        a.src = anteprima(blob);
        a.hidden = false;
        $('v-audio-stato').textContent = nome ? `File: ${nome}` : 'Registrazione pronta.';
        errore('');
    }

    const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

    async function registra() {
        if (registratore) { fermaRegistrazione(); return; }
        try {
            flusso = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (e) {
            errore('Microfono non disponibile: controlla il permesso del browser.');
            return;
        }
        pezzi = [];
        registratore = new MediaRecorder(flusso);
        const mime = registratore.mimeType || 'audio/webm';
        registratore.ondataavailable = (e) => pezzi.push(e.data);
        registratore.onstop = () => { if (pezzi.length) usaAudio(new Blob(pezzi, { type: mime })); };
        registratore.start();
        inizio = performance.now();
        const btn = $('v-registra');
        btn.classList.add('attivo');
        btn.querySelector('span:last-child').textContent = 'Ferma';
        timer = setInterval(() => {
            const s = (performance.now() - inizio) / 1000;
            $('v-audio-stato').textContent = `● ${mmss(s)} / ${mmss(MAX_AUDIO_S)}`;
            if (s >= MAX_AUDIO_S) fermaRegistrazione();
        }, 250);
    }

    function fermaRegistrazione(annulla) {
        clearInterval(timer);
        const r = registratore;
        registratore = null;
        if (r) {
            if (annulla) r.onstop = null;                          // chiudendo il modulo: si butta
            if (r.state !== 'inactive') r.stop();
        }
        if (flusso) { flusso.getTracks().forEach(t => t.stop()); flusso = null; }
        const btn = $('v-registra');
        if (btn) { btn.classList.remove('attivo'); btn.querySelector('span:last-child').textContent = 'Registra'; }
    }

    // ------------------------------------------------------------ salvataggio
    async function salva() {
        const testo = $('v-testo').value.trim();
        const serveTesto = tipo === 'testo' || tipo === 'testo+foto';
        const serveFoto = tipo === 'foto' || tipo === 'testo+foto';
        // correggendo una voce, la foto o l'audio di prima valgono se il tipo li usa ancora
        const tieniMedia = !!voce && ((serveFoto && mediaDi(voce) === 'foto') || (tipo === 'audio' && mediaDi(voce) === 'audio'));
        if (serveTesto && !testo) { errore('Scrivi il testo.'); $('v-testo').focus(); return; }
        if (serveFoto && !foto && !tieniMedia) { errore('Scegli una foto.'); return; }
        if (tipo === 'audio' && !audio && !tieniMedia) { errore('Registra o scegli un audio.'); return; }
        if (registratore) { errore('Prima ferma la registrazione.'); return; }

        const btn = $('v-salva');
        btn.disabled = true;
        btn.textContent = 'SALVO…';
        try {
            let file = null;
            if (serveFoto && foto) file = { blob: await riduci(foto), cartella: 'foto', estensione: 'jpg' };
            const file2 = serveFoto && foto2 ? { blob: await riduci(foto2), cartella: 'foto', estensione: 'jpg' } : null;
            // la seconda foto di prima resta se il tipo usa ancora le foto e non è stata tolta
            const tieniMedia2 = !!voce && serveFoto && !!voce.media2 && !togliFoto2;
            if (tipo === 'audio' && audio) {
                const est = (audio.name && audio.name.includes('.')) ? audio.name.split('.').pop().toLowerCase()
                    : /ogg/.test(audio.type) ? 'ogg' : /mp4|m4a/.test(audio.type) ? 'm4a' : 'webm';
                file = { blob: audio, cartella: 'audio', estensione: est };
            }
            const dati = { alberoId: albero.id, nome: $('v-nome').value.trim(), tipo, testo: serveTesto ? testo : null,
                laboratorio: $('v-lab').value.trim() };
            if (voce) await TALEE.voci.modifica(voce.id, { ...dati, tieniMedia, tieniMedia2 }, file, file2);
            else await TALEE.voci.aggiungi(dati, file, file2);
            const corretta = !!voce;
            chiudi();
            avviso(corretta ? 'Voce aggiornata.' : 'Voce aggiunta.');
        } catch (e) {
            console.error(e);
            errore('Salvataggio non riuscito: la cartella TALEE è collegata?');
        } finally {
            btn.disabled = false;
            btn.textContent = testoSalva();
        }
    }

    TALEE.moduloVoce = { crea, apri, elimina };
})();
