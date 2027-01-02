'use strict';
// Klicks, Eingaben und Programmstart. Muss als letzte Datei geladen werden.

// Im Kalender den Monat nach oben holen
// Im breiten Kalender steht meist schon alles auf dem Schirm
const zumMonat = (m) => $('#m' + m)?.scrollIntoView({ block: LAGE.breit ? 'nearest' : m > 1 ? 'start' : 'end' });
// Einstellung ändern, den gedrückten Knopf im offenen Fenster markieren und speichern
const stelle = (name, v, wert) => {
  E[name] = wert;
  document.querySelectorAll(`[data-a=${name}]`).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
  if (bereit) merke();
};
const AK = {
  app: () => {
    appNeu();
    return 1;
  },
  det: (v) => {
    if (!$('#d').open) WEG = [];
    detail(v);
    return 1;
  },
  dzur: () => {
    WEG.pop();
    detail(WEG.at(-1), 1);
    return 1;
  },
  aktu: () => {
    aktualisieren();
    return 1;
  },
  pruef: () => {
    pruefen();
    return 1;
  },
  ana: (v) => {
    S.ana = v;
    scrollTo(0, 0);
  },
  news: (v) => {
    if (S.tab !== 'news') scrollTo(0, 0);
    S.tab = 'news';
    S.news = v;
  },
  zuana: () => {
    S.tab = 'analyse';
    S.ana = 'w';
    scrollTo(0, 0);
  },
  // Monat in der Matrix: auf dem Handy als Fenster, sonst daneben
  mx: (v) => {
    S.mx = v;
    if (LAGE.breit) return;
    zeig();
    WEG = [];
    detail('mt|' + v);
    return 1;
  },
  km: (v) => {
    S.km = +v;
  },
  tab: (v) => {
    S.tab = v;
    scrollTo(0, 0);
    if (v !== 'kalender' || S.jahr !== DIESES) return;
    zeig();
    zumMonat(+heute.slice(5, 7));
    return 1;
  },
  bn: (v) => {
    S.netto = !!v;
    // in der Liste der Szenarien und in den Erklärungen steht der Schalter im Fenster
    if ($('#d').open && $('#szs')) {
      zeig();
      szListe();
      return 1;
    }
    if ($('#d').open && $('#d [data-a=bn]')) {
      const oben = $('#d').scrollTop;
      zeig();
      detail(WEG.pop());
      $('#d').scrollTop = oben;
      return 1;
    }
  },
  jahr: (v) => {
    S.gesamt = v === 'alle';
    if (!S.gesamt) S.jahr = +v;
    S.km = null;
  },
  monat: (v) => {
    $('#d').close();
    S.tab = 'kalender';
    zeig();
    zumMonat(+v);
    return 1;
  },
  wert: (v) => {
    $('#d').close();
    S.wert = v;
    S.tab = 'wert';
    scrollTo(0, 0);
  },
  bericht: () => {
    S.tab = 'bericht';
    S.bk = 0;
    scrollTo(0, 0);
  },
  bk: (v) => {
    S.bk = +v;
    scrollTo(0, 0);
  },
  edit: (v) => {
    kauf(K.find((k) => k.id === v));
    return 1;
  },
  neu: () => {
    kauf();
    return 1;
  },
  ein: () => {
    einst();
    return 1;
  },
  zu: () => {
    $('#d').close();
    return 1;
  },
  mo: (v, b) => {
    v = +v;
    F.mon = F.mon.includes(v) ? F.mon.filter((x) => x !== v) : [...F.mon, v];
    b.setAttribute('aria-pressed', F.mon.includes(v));
    feld();
    return 1;
  },
  del: () => {
    if (!bereit) {
      $('#ff').textContent = 'Einen Moment, deine Daten laden noch.';
      return 1;
    }
    const id = F.id,
      war = K.find((k) => k.id === id);
    const leer =
      war &&
      zuVielVerkauft(
        K.filter((k) => k !== war),
        war.w,
      );
    if (leer) {
      $('#ff').textContent = `Das geht nicht: Am ${dat(leer, 1)} wären mehr Stücke verkauft, als du hattest.`;
      return 1;
    }
    K = K.filter((k) => k.id !== id);
    if (war) vormerken('del', war);
    $('#d').close();
    if (S.tab === 'wert' && !ids().includes(S.wert)) S.tab = 'depot';
  },
  pgeld: () => {
    planGeld();
    return 1;
  },
  pneu: (v) => {
    planSchritt(null, v);
    return 1;
  },
  pedit: (v) => {
    planSchritt(PLAN.l.find((x) => x.id === v));
    return 1;
  },
  pviel: (v) => {
    $('#ps').value = feldzahl(+v);
    planFeld('ps');
    return 1;
  },
  pdel: () => {
    PLAN = planMit();
    $('#d').close();
    planMerke();
    return 1;
  },
  szneu: () => {
    szFenster();
    return 1;
  },
  szliste: () => {
    szListe();
    return 1;
  },
  szauf: (v) => {
    const s = SZ.find((x) => x.id === v);
    if (szUngesichert()) szFrage(s);
    else szOeffnen(s);
    return 1;
  },
  szja: (v) => {
    szOeffnen(SZ.find((x) => x.id === v));
    return 1;
  },
  szweg: (v) => {
    szListe(v);
    return 1;
  },
  szloesch: (v) => {
    szLoeschen(v);
    return 1;
  },
  // Käufe über die Monate: gleich verteilt oder alles im ersten Monat
  pmon: (v) => {
    PLAN = { ...PLAN, mon: v === 'erster' ? planSchieben(planMonate()[0], 100, {}) : {} };
    planMerke();
    return 1;
  },
  pteil: () => {
    planTeilen();
    return 1;
  },
  pbal: () => {
    planTeilAusgleich();
    return 1;
  },
  paus: () => {
    planAusgleichen();
    planMerke();
    return 1;
  },
  pzur: () => {
    planZurueck();
    planMerke();
    return 1;
  },
  pleer: () => {
    PLAN = { geld: 0, l: [] };
    planMerke();
    return 1;
  },
  // Ernstfall: Aktie an- oder abwählen, beim ersten Tippen zählt die Vorauswahl mit
  ef: (v) => {
    const an = [...document.querySelectorAll('[data-a=ef][aria-pressed=true]')].map((b) => b.dataset.v);
    S.ef = an.includes(v) ? an.filter((x) => x !== v) : [...an, v];
  },
  efweg: () => {
    S.ef = [];
  },
  ziel: (v) => setzeZiel(+v),
  zneu: () => {
    zielFenster();
    return 1;
  },
  gelesen: () => {
    VERLOREN = [];
    if (bereit) merke();
  },
  eins: (v) => {
    S.ziel = 0;
    if (v && S.tab === 'plan') S.tab = 'depot';
    stelle('eins', v, !!v);
  },
  sweg: (v) => {
    begriffWeg(v);
    return 1;
  },
  mweg: (v) => {
    merkWeg(v);
    return 1;
  },
  // Jahr in der Zeitleiste des Depotstands: Die Einzelheiten dazu stehen ganz oben
  sjz: (v) => {
    $('#d').close();
    S.sj = v;
    scrollTo(0, 0);
  },
  modus: (v) => stelle('modus', v, v),
  voll: (v) => {
    vollWaehlen(!!v);
    return 1;
  },
  ansicht: (v) => {
    stelle('ansicht', v, v);
    zeig();
    if ($('#eans')) $('#eans').textContent = ansichtText();
    return 1;
  },
};
// Schalter, die nur eine Auswahl merken
for (const k of [
  'dauf',
  'vgl',
  'tr',
  'kz',
  'auf',
  'bezug',
  'pv',
  'rang',
  'dash',
  'wj',
  'fj',
  'sj',
  'eq',
  'lk',
  'kj',
  'sort',
])
  AK[k] = (v) => {
    S[k] = v;
  };
document.addEventListener('click', (e) => {
  if (ZU) return;
  const b = e.target.closest('[data-a]');
  if (b && !AK[b.dataset.a](b.dataset.v, b)) zeig();
});
document.addEventListener('click', (e) => vollDoppelt(e) || vollNachTippen(e.target));
document.addEventListener('fullscreenchange', vollGewechselt);
$('#d').addEventListener('click', (e) => {
  if (e.target === $('#d') && $('.det')) $('#d').close();
});
$('#neu').onclick = () => kauf();
$('#ein').onclick = einst;
document.addEventListener('change', (e) => {
  // Regler losgelassen: Plan auf dem Gerät speichern
  if (e.target.dataset?.pm && bereit) merke();
  if (e.target.id === 'uebs') {
    E.ueb = e.target.checked;
    zeig();
    if (bereit) merke();
  }
});
// Suchfeld für neue Aktien. Der Text bleibt stehen, wenn die Ansicht neu gezeichnet wird.
$('#m').addEventListener('input', (e) => {
  if (e.target.id === 'sb') S.such = e.target.value;
  if (e.target.dataset.pm) planSchieber(e.target);
});
$('#m').addEventListener('submit', (e) => {
  e.preventDefault();
  begriffSenden($('#sb').value);
});
$('#d').addEventListener('input', (e) => {
  if ($('#kf')) feld();
  if ($('#pf')) planFeld(e.target.id);
  if ($('#szf')) szFeld();
  if (e.target.id === 'mz') methodeSchieben(e.target);
});
$('#d').addEventListener('submit', (e) => {
  if (e.target.id === 'kf') return speichern(e);
  if (e.target.id === 'pf') return planSpeichern(e);
  if (e.target.id === 'szf') return szSpeichern(e);
  if (e.target.id === 'zf') return zielSpeichern(e);
  e.preventDefault();
  E.frei = Math.max(0, num($('#efr').value));
  E.ki = $('#eka').checked ? +$('#eki').value : 0;
  const t = $('#eto').value.trim(),
    neu = t !== TOKEN;
  TOKEN = t;
  $('#d').close();
  merke();
  zeig();
  if (neu) holen();
});
// Tablet gedreht oder Fenster geändert: neu aufteilen, sobald sich die Breite ändert
addEventListener('resize', () => {
  if (bereit && document.documentElement.clientWidth !== LAGE.fenster) zeig();
});
sperreStarten();
schauNeu();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) schauNeu();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
