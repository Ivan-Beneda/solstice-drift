const drawings = {
  duel: '<path d="M1 22 7 6l6 16-6-4-6 4ZM12 8l5-6 6 16-6-4-2 2M7 12v4M17 8v3" />',
  report: '<path d="M3 19V5m0 14h18M6 14l5-5 4 3 6-7"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 010 8 M19 5a10 10 0 010 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3z M16 9l6 6 M16 15l6-6"/>',
  settings:
    '<path d="M3 6h10m4 0h4M3 12h4m4 0h10M3 18h10m4 0h4"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="18" r="2"/>',
  full: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  shrink: '<path d="M10 4v6H4m10-6v6h6M10 20v-6H4m10 6v-6h6"/>',
  play: '<path fill="currentColor" stroke="none" d="M5 3l16 9-16 9z"/>',
  demo: '<circle cx="12" cy="12" r="9"/><path d="M10 8l6 4-6 4z" fill="currentColor" stroke="none"/>',
  close: '<path d="M5 5l14 14m0-14L5 19"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  book: '<path d="M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 116 0c0 2-3 2-3 4m0 3h.1"/>',
  shield: '<path d="M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 11l3 3 5-6"/>',
  roll: '<path d="M5 9a8 8 0 111 8m-1-8H1m4 0V4M7 12l5-2 5 2-5 2z"/>',
  right: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6 6-6-6 6-6"/>',
  down: '<path d="M12 3v13m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  up: '<path d="M12 16V3M7 8l5-5 5 5M4 16v4h16v-4"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  wave: '<circle cx="12" cy="9" r="5"/><path d="M2 14q3-3 6 0t6 0 7 0M3 19q3-3 6 0t6 0 6 0"/>',
  moon: '<path d="M18 18A10 10 0 017 2a10 10 0 1011 16z M18 3v8m-4-4h8"/>',
  eclipse:
    '<circle cx="12" cy="12" r="6"/><path d="M2 12h2m16 0h2M12 2v2m0 16v2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  medal: '<circle cx="12" cy="10" r="7"/><path d="M8 16l-2 6 6-3 6 3-2-6 M10 10l1 1 3-3"/>',
  target: '<path d="M12 2l10 10-10 10L2 12z"/><circle cx="12" cy="12" r="3"/>',
  star: '<path fill="currentColor" stroke="none" d="M12 1l3 7 8 .8-6 5.3 1.8 8.2-6.8-4.1-6.8 4.1L7 14 1 8.8 9 8z"/>',
  sun: '<circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M2 12h2m16 0h2M12 2v2m0 16v2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  leaf: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8" stroke-width="3"/>',
  home: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  mouse: '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
};
export function icon(name) {
  return (
    '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
    drawings[name] +
    '</svg>'
  );
}

// Original cut-lettering for the two-line title. The shared O and D counter
// and the shallow diagonal cuts echo the split feathers of the wing.
const glyphs = {
  S: [79, 'M18 0H79V22H27L22 27V36H64L79 51V78L61 96H0V74H51L56 69V60H15L0 45V18Z'],
  O: [85, 'M19 0H66L85 19V77L66 96H19L0 77V19ZM29 23L24 28V68L29 73H56L61 68V28L56 23Z'],
  L: [68, 'M0 0H25V73H68V96H0Z'],
  T: [78, 'M0 0H78V23H51V96H26V23H0Z'],
  I: [25, 'M0 0H25V96H0Z'],
  C: [80, 'M19 0H80V23H30L25 28V68L30 73H80V96H19L0 77V19Z'],
  E: [75, 'M0 0H75V22H24V37H66V58H24V74H75V96H0Z'],
  D: [85, 'M0 0H65L85 20V76L65 96H0ZM25 23V73H55L60 68V28L55 23Z'],
  R: [84, 'M0 0H66L83 17V50L66 66L85 96H56L38 68H25V96H0ZM25 22V47H54L59 42V27L54 22Z'],
  F: [74, 'M0 0H74V23H25V40H66V62H25V96H0Z'],
};
function letters(word) {
  let x = 0;
  return Array.from(word, (letter) => {
    const [width, d] = glyphs[letter];
    const asset = '<path transform="translate(' + x + ')" d="' + d + '"/>';
    x += width + 8;
    return asset;
  }).join('');
}
export const logo =
  '<svg aria-hidden="true" focusable="false" viewBox="0 0 680 247" fill-rule="evenodd">' +
  '<g transform="translate(48 0) skewX(-11)"><g fill="#fff9e9">' +
  letters('SOLSTICE') +
  '</g>' +
  '<g transform="translate(0 110) scale(1.405)" fill="#ffbe4d">' +
  letters('DRIFT') +
  '</g>' +
  '<path fill="#ff7c42" d="M582 110H609L583 245H556ZM619 110H641L615 245H593Z"/></g></svg>';
