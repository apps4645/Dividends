'use strict';
// Klicks, Eingaben und Programmstart. Muss als letzte Datei geladen werden.

// Im Kalender den Monat nach oben holen
const zumMonat = (m) => $('#m' + m)?.scrollIntoView({ block: m > 1 ? 'start' : 'end' });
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
  dauf: (v) => {
    S.dauf = v;
  },
  tr: (v) => {
    S.tr = v;
  },
  kz: (v) => {
    S.kz = v;
  },
  zuana: () => {
    S.tab = 'analyse';
    S.ana = 'w';
    scrollTo(0, 0);
  },
  km: (v) => {
    S.km = +v;
  },
  auf: (v) => {
    S.auf = v;
  },
  tab: (v) => {
    S.tab = v;
    scrollTo(0, 0);
    if (v !== 'kalender' || S.jahr !== +heute.slice(0, 4)) return;
    zeig();
    zumMonat(+heute.slice(5, 7));
    return 1;
  },
  bn: (v) => {
    S.netto = !!v;
  },
  jahr: (v) => {
    S.jahr = +v;
    S.km = null;
  },
  monat: (v) => {
    $('#d').close();
    S.mon = +v;
    S.tab = 'kalender';
    zeig();
    zumMonat(S.mon);
    return 1;
  },
  m: (v) => {
    let i = S.jahr * 12 + S.mon - 1 + +v;
    i = Math.max(J0 * 12, Math.min(J1 * 12 + 11, i));
    S.jahr = Math.floor(i / 12);
    S.mon = (i % 12) + 1;
  },
  wert: (v) => {
    $('#d').close();
    S.wert = v;
    S.tab = 'wert';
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
    K = K.filter((k) => k.id !== id);
    if (war) vormerken('del', war);
    $('#d').close();
    if (S.tab === 'wert' && !ids().includes(S.wert)) S.tab = 'depot';
  },
  bezug: (v) => {
    S.bezug = v;
  },
  modus: (v) => {
    E.modus = v;
    document.querySelectorAll('[data-a=modus]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
    if (bereit) merke();
  },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (b && !AK[b.dataset.a](b.dataset.v, b)) zeig();
});
$('#d').addEventListener('click', (e) => {
  if (e.target === $('#d') && $('.det')) $('#d').close();
});
$('#neu').onclick = () => kauf();
$('#ein').onclick = einst;
document.addEventListener('change', (e) => {
  if (e.target.id === 'uebs') {
    E.ueb = e.target.checked;
    zeig();
    if (bereit) merke();
  }
});
$('#d').addEventListener('input', () => {
  if ($('#kf')) feld();
});
$('#d').addEventListener('submit', (e) => {
  if (e.target.id === 'kf') return speichern(e);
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
verbinden();
schauNeu();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) schauNeu();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
