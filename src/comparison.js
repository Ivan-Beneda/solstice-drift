import { HZ } from './flight.ts';
import { icon } from './icons.js';

const formatted = (n) => Math.abs(n).toLocaleString('fr-FR');
export const signed = (n) => (n < 0 ? '−' : n > 0 ? '+' : '±') + formatted(n);
export const opponentName = (t, rival) =>
  rival.source === 'pilot' ? t.racePilot : rival.source === 'best' ? t.raceBest : t.raceFile;

// Painted from the Lark's wing plan. This two-ship diagram is also the
// colour key for the translucent recording shown in the 3D flight.
function formation() {
  const wings = (main, shade) => `
    <path d="M-59 13H89L64 17H-92ZM-140 42H95L7 47H-180Z" fill="${main}" opacity=".72"/>
    <path d="M57 63L82 26 65 -9 88 -8 130 23 169 26 185 31 130 36 83 63Z" fill="${main}" stroke="#142345" stroke-width="2"/>
    <path d="M68 58L119 35 94 32ZM77 -5L119 24 97 24Z" fill="${shade}"/>
    <path d="M80 10L119 20 123 26 66 23ZM80 47L122 36 123 32 64 34Z" fill="#222540"/>
    <path d="M74 24L142 21 164 30 126 36 74 34 52 28Z" fill="${shade}"/>
    <path d="M148 29L122 25 109 29 123 33Z" fill="#13243b"/>
    <path d="M98 22L83 9 97 12 111 23ZM99 35L83 48 94 45 110 34Z" fill="${main}"/>
    <path d="M2 14H79M-15 42H79" stroke="#f8ffff" stroke-width="2"/>
  `;
  return `<svg class="formation" viewBox="0 0 530 123" aria-hidden="true">
    <g transform="translate(40 79) rotate(-13)">
      <g transform="translate(184 -17) scale(.8)">${wings('#b393ff', '#f2eaff')}</g>
      <g transform="translate(45 -2)">${wings('#ff813b', '#fff5d0')}</g>
    </g>
    <path d="M433 52h57M446 60h74M495 52h15M17 48h73M59 40h58" fill="none" stroke="#bce6fa" stroke-width="1.5" opacity=".8"/>
  </svg>`;
}
export function duelMenu(t, sector, best) {
  const options = [
    ['pilot', t.racePilot, t.mission[sector], 'play'],
    [
      'best',
      t.raceBest,
      best ? formatted(best.result.score) + ' · ' + t.names[sector] : t.noBest,
      'medal',
    ],
    ['file', t.chooseFile, t.localFile, 'up'],
  ];
  return `<div id="airRace">
    ${formation()}
    <p>${t.raceHint}</p>
    <div class="contenders">${options
      .map(
        ([
          kind,
          name,
          sub,
          glyph,
        ]) => `<button data-act="race-${kind}" ${kind === 'best' && !best ? 'disabled' : ''}>
      <i>${icon(glyph)}</i><span><b>${name}</b><small>${sub}</small></span>${icon('right')}
    </button>`
      )
      .join('')}</div>
    <input type="file" id="rivalFile" hidden accept="application/json,.json">
    <p id="rivalError" role="status"></p>
  </div>`;
}
export function analysis(t, trace, stats) {
  const opponent = trace.rival;
  const { player, opponent: rival, damage, finalTick, delta } = trace.chart();
  const outcome =
    stats.result !== 'cleared' ? t.incomplete : delta === 0 ? t.tied : delta > 0 ? t.led : t.behind;
  const title = opponent ? outcome + ' · ' + signed(delta) : t.scorePlot;
  const name = opponent ? opponentName(t, opponent) : '';
  const ticks = Array.from({ length: Math.floor(finalTick / (HZ * 10)) }, (_, i) =>
    Math.round(((i + 1) * 6000 * HZ) / finalTick)
  );
  const evidence = `${t.scorePlot} · ${stats.score}${opponent ? ' / ' + name + ' ' + opponent.result.score : ''} · ${t.hitMarks} ${damage.length}`;
  return `<details id="report" ${opponent ? 'open' : ''}>
    <summary>${icon('report')}<span>${title}</span></summary>
    <div class="chartHead">
      <b>${t.mine} ${formatted(stats.score)}</b>
      ${opponent ? `<b>${name} ${formatted(opponent.result.score)}</b>` : ''}
    </div>
    <svg viewBox="-4 -2 608 117" preserveAspectRatio="none" role="img" aria-label="${evidence}">
      <path d="M0 5H600M0 55H600M0 105H600 ${ticks.map((x) => 'M' + x + ' 5V105').join(' ')}" fill="none" stroke="#375569" stroke-width="1.8"/>
      ${damage.map((x) => `<path d="M${x} 3v102" stroke="#ea714f" stroke-opacity=".68" stroke-dasharray="4 3" stroke-width="2.25"/>`).join('')}
      <polyline stroke="#66fff1" points="${player}" stroke-width="4" fill="none"/>
      ${opponent ? `<polyline stroke="#d7bbff" points="${rival}" stroke-width="3.3" stroke-dasharray="9 3" fill="none"/>` : ''}
    </svg>
    <div class="axisLabels"><span>0 s</span><span>${t.hitMarks} · ${damage.length}</span><span>${Math.ceil(finalTick / HZ)} s</span></div>
    <dl>${[
      [t.middle, trace.centered + '/' + stats.passes],
      [t.dodges, trace.evades],
      [t.cells, trace.cells],
      [t.repairs, trace.recovery],
    ]
      .map(([k, n]) => `<div><dt>${k}</dt><dd>${n}</dd></div>`)
      .join('')}</dl>
  </details>`;
}
