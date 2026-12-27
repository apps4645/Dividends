'use strict';
// Schlagzeilen zu den Aktien im Depot: Abschnitt in der Übersicht, auf der Aktienseite und eine eigene Ansicht mit Filter.

const newsImDepot = () => {
  const da = new Set(aktiv());
  return NEWS.filter((m) => da.has(m.id));
};
// Nennt eine Meldung zwei deiner Aktien, steht sie in der gemeinsamen Liste nur einmal
const einmalig = (l) => {
  const da = new Set();
  return l.filter((m) => !da.has(m.titel) && da.add(m.titel));
};
// Eine Meldung, mitName zeigt auch die Aktie
const newsZeile = (m, mitName) =>
  `<a class="nw" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer"><span class="mu">${mitName ? `${pkt(m.id)}${esc(WERTE[m.id].n)}, ` : ''}${dat(m.tag)}</span><b>${esc(m.titel)}</b><span class="mu">${m.thema ? `<em>${esc(m.thema)}</em>` : ''}${esc(m.quelle)}</span></a>`;
const newsKnopf = (id, text) =>
  `<button class="b" data-a="news" data-v="${esc(id)}" style="margin-top:12px">${text}</button>`;
// Übersicht: aus den letzten sieben Tagen erst Meldungen mit Thema, höchstens eine je Aktie
function newsTeil() {
  const l = einmalig(newsImDepot());
  if (!l.length) return '';
  const neu = l.filter((m) => TAG(heute) - TAG(m.tag) <= 7),
    wahlListe = [...neu.filter((m) => m.thema && m.thema !== 'Analysten'), ...neu, ...l],
    top = [];
  for (const m of wahlListe) if (top.length < 4 && !top.some((t) => t.id === m.id)) top.push(m);
  return `<section><h2>Neuigkeiten</h2>${top.map((m) => newsZeile(m, 1)).join('')}${newsKnopf('', 'Alle News ansehen')}</section>`;
}
// Aktienseite
function newsWert(id) {
  const l = newsImDepot().filter((m) => m.id === id);
  if (!l.length) return '';
  return `<section><h2>Neuigkeiten</h2>${l
    .slice(0, 3)
    .map((m) => newsZeile(m))
    .join('')}${l.length > 3 ? newsKnopf(id, `Alle ${l.length} ansehen`) : ''}</section>`;
}
V.news = () => {
  const alles = newsImDepot(),
    mit = aktiv()
      .filter((id) => alles.some((m) => m.id === id))
      .sort((a, b) => holeWert(a).n.localeCompare(holeWert(b).n)),
    id = mit.includes(S.news) ? S.news : '',
    l = id ? alles.filter((m) => m.id === id) : einmalig(alles),
    tage = [...new Set(l.map((m) => m.tag))];
  return `<section class="ganz"><button class="b" data-a="tab" data-v="start">‹ Übersicht</button><h1 style="margin:14px 0 12px">News${id ? ` zu ${esc(holeWert(id).n)}` : ''}</h1>${wahl(
    'news',
    'Aktie',
    id,
    [['', 'Alle'], ...mit.map((i) => [esc(i), pkt(i) + esc(holeWert(i).n)])],
  )}</section>
  <section class="ganz">${
    tage
      .map(
        (t) =>
          `<h3>${t === heute ? 'Heute' : dat(t, 1)}</h3>${zweier(
            l
              .filter((m) => m.tag === t)
              .map((m) => newsZeile(m, !id))
              .join(''),
          )}`,
      )
      .join('') || '<p class="mu">Noch keine Meldungen. Sie kommen einmal am Tag frühmorgens.</p>'
  }<p class="mu" style="margin-top:16px">Schlagzeilen der letzten drei Wochen aus Google News, neu jeden Morgen. Die Auswahl läuft automatisch, einzelne Meldungen können danebenliegen.</p></section>`;
};
