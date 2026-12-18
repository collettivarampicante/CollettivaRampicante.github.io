/* =============================================================================
   TALEE — interfaccia della mappa
   -----------------------------------------------------------------------------
   Titolo, ricerca, COME FUNZIONA LA MAPPA, About us, legenda e le due finestre.
   ============================================================================= */
(function () {
    'use strict';

    const { $ } = TALEE.u;
    const V = TALEE.strati.VERDE;
    const ic = (nome) => `<span class="icona" aria-hidden="true">${nome}</span>`;

    // ------------------------------------------------------------ testi delle finestre
    // Testi della Collettiva Rampicante (19/11/2026). Come funziona ha due versioni:
    // Studio (si partecipa) e Online (si esplora).
    const TESTO_COME = TALEE.STUDIO ? `
        <p>Con questa mappa puoi vedere, creare e modificare i contenuti raccolti dalla Collettiva Rampicante
            durante i laboratori e gli incontri con chi vive il quartiere.</p>
        <p><b>Pianta una talea</b>: insieme a un membro della collettiva, scegli il punto sulla mappa e il modello 3D
            che rappresenta meglio la pianta, poi scrivi la sua descrizione.</p>
        <p><b>Aggiungi una voce</b>: apri una pianta e lascia la tua voce di quartiere. Scrivi il tuo nome o un alias,
            che sarà pubblico, e aggiungi un testo, una o due foto, oppure registra la tua voce.
            Le voci già inserite si possono correggere con la matita.</p>
        <p>Ogni voce fa comparire una piccola ape che vola intorno alla pianta: è l’ambasciatrice della tua testimonianza.</p>
        <p>Quando i contenuti sono pronti, <b>Pubblica</b> aggiorna la mappa online.</p>` : `
        <p>Questa mappa raccoglie i contenuti nati dai laboratori e dagli incontri della Collettiva Rampicante
            con chi vive il quartiere. Esplorala, clicca sulle piante e scopri le storie che raccontano.</p>
        <p>Le piante del quartiere meritano più spazio, non solo nei nostri cuori ma anche sulla mappa:
            per questo sono fuori scala rispetto agli edifici e agli altri alberi della città, come segno
            della loro centralità nel progetto <i>Talee: semi per coltivare comunità</i>.</p>
        <p>Cliccando su una pianta trovi la sua scheda botanica e le voci di quartiere: testi, immagini e
            registrazioni audio lasciati da chi ha un ricordo o una testimonianza legati a lei.
            Ogni voce è un’ape che le vola intorno.</p>
        <p>Vuoi piantare una nuova talea o lasciare la tua voce? Contatta la Collettiva Rampicante o partecipa
            al prossimo laboratorio: i contenuti si aggiungono insieme, durante gli incontri.</p>`;

    const COME_FUNZIONA = `
        <h2 id="titolo-come">Come funziona la mappa</h2>
        <div class="testo-finestra">${TESTO_COME}</div>
        <h3>Comandi</h3>
        <ul class="gesti">
            <li>${ic('pan_tool')}<span><b>Trascina</b> per spostarti</span></li>
            <li>${ic('mouse')}<span><b>Rotella</b> per avvicinarti</span></li>
            <li>${ic('3d_rotation')}<span><b>Tasto destro + trascina</b> per ruotare e inclinare</span></li>
            <li>${ic('open_in_full')}<span><b>Zone di dettaglio</b>: apri il box a tutto schermo</span></li>
            <li>${ic('park')}<span><b>Clic su una pianta</b> per scheda e voci</span></li>
            <li>${ic('search')}<span><b>Cerca</b> vie e luoghi</span></li>
        </ul>`;

    // Il gruppo: [nome, presentazione]
    const GRUPPO = [
        ['Kat', 'Formatə al DAMS e nelle Arti Visive, conduce laboratori di collage e linoleografia. Cura le attività artistiche e il dialogo tra la comunità di Salus Space e il territorio.'],
        ['Sara', 'Laureata in Scienze sociali per lo sviluppo, la cooperazione e la pace, ha lavorato come educatrice e nei servizi di accoglienza. Si occupa di comunicazione digitale, facilitazione dei gruppi e mediazione interculturale.'],
        ['Beatrice', 'Sociologa e antropologa, con un Master in African Studies e un dottorato in corso, insegna italiano a persone straniere. Sostiene l’inclusione e l’incontro tra abitanti e persone con background migratorio.'],
        ['Laura', 'Laureata in Storia e studentessa di Antropologia, ha esperienza nel teatro sociale con bambinə e famiglie. Cura le attività teatrali e laboratoriali e il coinvolgimento delle realtà del quartiere.'],
        ['Mirko', 'Assistente sociale, laureato in Servizio sociale e in Sociologia, con esperienza educativa nelle scuole. Si occupa dell’analisi dei bisogni del territorio, della mediazione tra gli attori coinvolti e della scrittura creativa.'],
        ['Margherita', 'Laureata in Lettere moderne ed educatrice scolastica. Promuove percorsi partecipativi attraverso racconti, fotografie e disegni, valorizzando le memorie collettive.'],
    ];

    const ABOUT = `
        <h2 id="titolo-about">About us</h2>
        <h3>Chi siamo</h3>
        <p>Collettiva Rampicante è un gruppo di giovanə con percorsi, esperienze e culture diverse.
            Ci unisce l’idea che le comunità crescano quando ci si prende cura degli spazi e delle persone che li abitano.
            Con laboratori creativi, teatro, narrazione partecipata e azioni negli spazi pubblici creiamo occasioni
            di incontro tra residenti, giovani, famiglie e nuove cittadinanze. Lavoriamo soprattutto nel quartiere
            Fossolo-Due Madonne e valorizziamo il verde urbano e i luoghi comuni come spazi di scoperta, scambio e socialità.</p>
        <h3>Il gruppo</h3>
        <ul class="gruppo">${GRUPPO.map(([nome, testo]) => `<li><b>${nome}</b>${testo}</li>`).join('')}</ul>
        <h3>La mappa</h3>
        <p>La mappa è stata realizzata da Federico Tarozzi a supporto della collettiva. Federico è geografo e
            dottorando al Dipartimento di Filologia Classica e Italianistica dell’Università di Bologna.
            La sua ricerca nelle Digital Humanities riguarda le mappe digitali partecipative come strumento
            per visualizzare, gestire e condividere il patrimonio culturale.</p>
        <h3>Fonti</h3>
        <ul class="fonti">
            <li><b>Alberi, edifici, verde, quartieri</b> Comune di Bologna, Open Data</li>
            <li><b>Confine di San Lazzaro di Savena</b> OpenStreetMap</li>
            <li><b>Mappa di base</b> CARTO, OpenStreetMap</li>
        </ul>`;

    // ------------------------------------------------------------ legenda
    const sw = (colore, extra = '') => `<i class="sw" style="background:${colore};${extra}"></i>`;
    const LEGENDA = `
        <p class="lg-gruppo">Alberi</p>
        <p class="lg-voce">${sw('#FFF8E1', 'border:2px solid #BC4749;border-radius:50%')}Albero del progetto: clic per scheda e voci</p>
        <p class="lg-voce">${ic('emoji_nature')}Api: una per ogni voce</p>
        <p class="lg-voce">${sw('#A7C957', 'border-radius:50%')}Alberi del Comune</p>
        <p class="lg-gruppo">Verde pubblico</p>
        <p class="lg-voce">${sw(V.parco)}Parco, bosco</p>
        <p class="lg-voce">${sw(V.giardino)}Giardino, verde di quartiere</p>
        <p class="lg-voce">${sw(V.sport)}Impianto sportivo</p>
        <p class="lg-voce">${sw(V.altro)}Altro verde comunale</p>
        <p class="lg-gruppo">Città</p>
        <p class="lg-voce">${sw('rgba(242,232,207,.4)', 'border:2px solid #22301c;border-radius:50%')}Zona di dettaglio: clic per aprirla</p>
        <p class="lg-voce"><i class="lg-segnalino">${ic('park')}<b>3</b></i>Talee della zona: clic per aprirla</p>
        <p class="lg-voce">${sw('#F2E8CF')}Edifici, con altezza reale</p>
        <p class="lg-voce">${sw('transparent', 'border:1px dashed #386641')}Confini di quartiere e comune</p>
        <p class="lg-voce">${sw('#F2E8CF', 'opacity:.55')}Fuori dall'area della mappa</p>`;

    function html() {
        return `
            <div id="mappa" aria-label="Mappa"></div>
            <div id="caricamento" aria-hidden="true"><span></span></div>

            <header id="testata">
                <div id="marchio">
                    <strong>TALEE</strong>
                    <span>Semi per coltivare comunità</span>
                    ${TALEE.STUDIO ? '<em class="modo">Studio</em>' : ''}
                </div>
                <div id="campo-ricerca"></div>
            </header>

            ${TALEE.STUDIO ? `<button id="btn-pianta" class="btn-grande" type="button" title="Pianta una talea">${ic('potted_plant')}<span>Pianta una talea</span></button>` : ''}

            <nav id="comandi" aria-label="Comandi">
                ${TALEE.STUDIO ? `<button id="btn-pubblica" class="btn-chiaro" type="button" title="Aggiorna la mappa Online">${ic('upload')}<span>Pubblica</span></button>` : ''}
                <button id="btn-come" class="btn-grande" type="button">${ic('help')}<span>Come funziona la mappa</span></button>
                <button id="btn-about" class="btn-chiaro" type="button">About us</button>
            </nav>

            <aside id="legenda">
                <button id="legenda-apri" type="button" aria-expanded="false" aria-controls="legenda-corpo">
                    Legenda ${ic('expand_less')}
                </button>
                <div id="legenda-corpo"><div class="lg-dentro"><div class="lg-testo">${LEGENDA}</div></div></div>
            </aside>

            <dialog id="finestra-come" class="finestra" aria-labelledby="titolo-come">
                <button class="chiudi" type="button" aria-label="Chiudi">${ic('close')}</button>${COME_FUNZIONA}
            </dialog>
            <dialog id="finestra-about" class="finestra" aria-labelledby="titolo-about">
                <button class="chiudi" type="button" aria-label="Chiudi">${ic('close')}</button>${ABOUT}
            </dialog>`;
    }

    function crea() {
        const radice = document.createElement('div');
        radice.id = 'interfaccia';
        radice.innerHTML = html();
        document.body.prepend(radice);

        // finestre: si aprono dai pulsanti, si chiudono con ✕, con Esc o cliccando fuori
        const apri = (id) => $(id).showModal();
        $('btn-come').addEventListener('click', () => apri('finestra-come'));
        if (TALEE.STUDIO) {
            $('btn-pianta').addEventListener('click', () => TALEE.pianta.avvia());
            $('btn-pubblica').addEventListener('click', () => TALEE.pubblica.avvia());
        }
        $('btn-about').addEventListener('click', () => apri('finestra-about'));
        $('marchio').addEventListener('click', () => apri('finestra-about'));
        document.querySelectorAll('dialog.finestra').forEach(d => {
            d.querySelector('.chiudi').addEventListener('click', () => d.close());
            d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
        });

        // legenda: parte chiusa, la freccia la apre
        const lg = $('legenda'), btn = $('legenda-apri');
        const chiudiLegenda = (chiusa) => {
            lg.classList.toggle('chiusa', chiusa);
            btn.setAttribute('aria-expanded', String(!chiusa));
            btn.querySelector('.icona').textContent = chiusa ? 'expand_less' : 'expand_more';
        };
        btn.addEventListener('click', () => chiudiLegenda(!lg.classList.contains('chiusa')));
        chiudiLegenda(true);
    }

    // Barra sottile in cima mentre i dati arrivano.
    const caricamento = (attivo) => $('caricamento').classList.toggle('attivo', attivo);

    TALEE.interfaccia = { crea, caricamento };
})();
