import { SECTORS, HZ, GLIDE, factor } from './flight.ts';
import { signed, opponentName, duelMenu, analysis } from './comparison.js';
import { exposure } from './duel.js';
import { icon, logo } from './icons.js';
const $ = (id) => document.getElementById(id);
const routeGlyphs = ['wave', 'moon', 'eclipse'];
export const pad = (n, k = 2) => String(n).padStart(k, '0');
const tally = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
const clock = (n) => Math.floor(n / 60) + ':' + pad(n % 60);
const set = (id, text) => {
  const e = $(id);
  if (e.textContent !== String(text)) e.textContent = text;
};
const btn = (act, title, glyph, style = 'thin') =>
  '<button type="button" class="' +
  style +
  '" data-act="' +
  act +
  '">' +
  (glyph ? icon(glyph) : '') +
  title +
  '</button>';
const tool = (id, title, glyph) =>
  '<button class="tool" id="' +
  id +
  '" data-act="' +
  id +
  '" title="' +
  title +
  '" aria-label="' +
  title +
  '">' +
  icon(glyph) +
  '</button>';
const medals = (n) =>
  [1, 2, 3]
    .map((i) => '<i class="' + (i <= n ? 'earned' : '') + '">' + icon('star') + '</i>')
    .join('');
const switchLine = (id, title, hint, value) =>
  '<label class="switchLine"><span><b>' +
  title +
  '</b>' +
  (hint ? '<small>' + hint + '</small>' : '') +
  '</span><input id="' +
  id +
  '" data-setting="' +
  id +
  '" type="checkbox" role="switch" ' +
  (value ? 'checked' : '') +
  '></label>';
const volume = (id, title, value) =>
  '<label class="level"><span>' +
  title +
  '</span><input data-setting="' +
  id +
  '" id="' +
  id +
  '" type="range" min="0" max="100" step="5" value="' +
  value +
  '"><output id="vol-' +
  id +
  '" for="' +
  id +
  '">' +
  value +
  '%</output></label>';

export class Interface {
  constructor(t, code) {
    this.t = t;
    this.code = code;
    this.root = $('app');
    this.panel = '';
    this.alertUntil = 0;
    this.lastProgress = -1;
    const link = new URL(location.href);
    const other = code === 'sk' ? 'en' : 'sk';
    link.searchParams.set('lang', other);
    $('deck').innerHTML = `
      <section id="landing" aria-labelledby="wordmark">
        <header class="mast">
          <div class="gameLinks"><button type="button" class="journal" data-act="log" title="${t.record}" aria-label="${t.record}">${icon('book')}<span>${t.record}</span></button>
          <button type="button" id="duel" data-act="duel" aria-keyshortcuts="V" aria-label="${t.challenge}" title="${t.challenge}">${icon('duel')}<span>${t.duel}</span></button></div>
          <div class="tools">
            <a class="tool" id="language" title="${t.lang}" aria-label="${other.toUpperCase()} · ${t.lang}">${other.toUpperCase()}</a>
            ${tool('sound', t.mute, 'sound')}${tool('settings', t.settings, 'settings')}${tool('full', t.full, 'full')}
          </div>
        </header>
        <div id="hero">
          <h1 id="wordmark" aria-label="Solstice Drift">${logo}</h1>
          <div id="assignment"><span id="routeName"></span><p id="mission"></p></div>
          <div class="takeoff">
            <button type="button" class="primary" data-act="start" id="start">${icon('play')}${t.play}</button>
            ${btn('help', t.help, 'help', 'help')}
          </div>
        </div>
        <nav id="route" aria-label="${t.route}">
          ${t.names
            .map(
              (name, i) => `<button data-index="${i}" data-act="sector">
            <span class="orbit">${icon(routeGlyphs[i])}</span>
            <span class="sectorName"><span class="station">${t.sector} 0${i + 1}</span> <b>${name}</b>
            <span class="medals" id="medals${i}"></span></span></button>`
            )
            .join('')}
        </nav>
        <button type="button" data-act="demo" id="demo">${icon('demo')}${t.demo}</button>
      </section>
      <section id="hud" hidden>
        <div id="field" role="application" aria-label="Solstice Drift" tabindex="0"></div>
        <div class="topHud">
          <div class="vital"><div class="tag">${icon('shield')}${t.shield}</div>
            <div class="pips" id="shield">${'<i></i>'.repeat(5)}</div>
          </div>
          <div id="chrono">
            <strong id="stageName"></strong>
            <div class="progress"><div id="distance"></div></div>
            <span id="time"></span>
          </div>
          <div class="hudScore"><div class="tag">${t.score}</div><b id="score">00000</b></div>
          ${tool('pause', t.pause, 'pause')}
        </div>
        <div id="lead" hidden><span>${icon('duel')}<span id="rivalLabel"></span></span><b id="ahead"></b></div>
        <div id="chain"><b id="factor"></b><span id="combo"></span><i aria-hidden="true"></i></div>
        <div id="tour" hidden></div>
        <div id="intro">
          <span class="smallCaps" id="flightName"></span><h2 id="brief"></h2>
          <div class="keys"><span><kbd>WASD</kbd>${t.turn}</span><span><kbd>${t.space}</kbd>${t.holdPulse}</span>
          <span><kbd>Shift</kbd>${t.roll}</span></div>
          <p id="tip"></p>
        </div>
        <div id="notice" role="status" hidden></div>
        <div id="danger" hidden></div>
        <div id="badge" hidden>${icon('sun')}<span>${t.surge}</span><b id="charge"></b></div>
        <button type="button" id="roll" data-act="roll" aria-label="${t.roll}">
          <span class="spin">${icon('roll')}<span id="rollClock"></span></span><span class="rollText"><b>${t.roll}</b><small id="rollValue"></small></span>
        </button>
        <div id="objective">${icon('target')}<span><small id="duty"></small><b id="counter"></b></span></div>
      </section>
      <div id="toast" role="status" hidden></div>`;
    $('language').href = link.href;
    this.fullscreen();
  }
  setRival(rival) {
    this.rival = rival;
    this.root.dataset.rival = rival?.source ?? '';
    $('lead').hidden = !rival;
    $('lead').classList.remove('ahead');
    $('danger').hidden = true;
    if (rival) {
      set('rivalLabel', opponentName(this.t, rival));
      set('flightName', this.t.duel + '   /   ' + this.t.names[rival.sector]);
      set('brief', this.t.mission[rival.sector]);
    }
  }
  challenge(sector, best) {
    const t = this.t;
    this.dialog(
      'challenge',
      t.challenge,
      duelMenu(t, sector, best),
      t.sector + ' 0' + (sector + 1) + '   /   ' + t.names[sector]
    );
  }
  fullscreen() {
    const button = $('full');
    button.hidden = !document.fullscreenEnabled;
    const on = !!document.fullscreenElement;
    button.title = button.ariaLabel = on ? this.t.shrink : this.t.full;
    button.innerHTML = icon(on ? 'shrink' : 'full');
  }
  sound(value) {
    const button = $('sound');
    button.setAttribute('aria-pressed', String(value));
    button.title = button.ariaLabel = value ? this.t.mute : this.t.listen;
    button.innerHTML = icon(value ? 'sound' : 'mute');
  }
  mode(state, kind = 'manual') {
    this.root.dataset.state = state;
    this.root.dataset.mode = kind;
    $('landing').hidden = state !== 'menu';
    $('hud').hidden = state === 'menu';
    $('intro').hidden = state !== 'ready';
    $('tour').hidden = kind === 'manual';
    $('roll').hidden = kind !== 'manual';
    set('tour', kind === 'demo' ? this.t.demonstration : this.t.replay);
    if (state === 'menu' || state === 'ready') {
      this.alertUntil = 0;
      this.priority = 0;
      $('notice').hidden = true;
    }
  }
  route(n, bests) {
    const t = this.t;
    document.querySelectorAll('#route button').forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === n));
      const best = bests[i]?.result;
      $('medals' + i).innerHTML = best
        ? medals(best.rank) + '<span>' + tally(best.score) + '</span>'
        : '';
      // The sector number, title and medal score already label this button.
      if (best) button.setAttribute('aria-description', t.best + ' ' + tally(best.score));
      else button.removeAttribute('aria-description');
    });
    this.root.dataset.sector = n;
    set('routeName', t.sector + ' 0' + (n + 1) + '   /   ' + t.names[n]);
    set('mission', t.mission[n]);
    set('flightName', t.sector + ' 0' + (n + 1) + '   /   ' + t.names[n]);
    set('brief', t.mission[n]);
  }
  inputHint(touch, pad) {
    set('tip', pad ? this.t.padTip : touch ? this.t.touchTip : this.t.mouseTip);
    this.root.classList.toggle('touch', touch);
    this.root.classList.toggle('gamepad', pad);
  }
  showToast(text) {
    set('toast', text);
    $('toast').hidden = false;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => ($('toast').hidden = true), 3300);
  }
  announce(text, tick, duration = 103, priority = 1) {
    if (tick < this.alertUntil && priority < this.priority) return;
    this.alertUntil = tick + duration;
    this.priority = priority;
    set('notice', text);
    $('notice').hidden = false;
  }
  event(e, s) {
    const t = this.t;
    switch (e.kind) {
      case 'damage':
        this.announce(s.shield <= 1 ? t.lastShield : t.damage, s.tick, 70, 2);
        break;
      case 'leaf':
        this.announce(t.repair, s.tick, 68);
        break;
      case 'gap':
        this.announce(t.gap, s.tick, 101, 3);
        break;
      case 'pass':
        if (e.value > 200) this.announce(t.neat + '  +' + e.value, s.tick, 53);
        break;
      case 'evade':
        this.announce(t.avoid + '  +' + e.value, s.tick, 53);
        break;
      case 'crown':
        this.announce(t.crown, s.tick, 145, 3);
        break;
      case 'open':
        this.announce(t.open, s.tick, 96, 3);
        break;
      case 'burst':
        if (s.sector < 2 && s.clears === SECTORS[s.sector].quota)
          this.announce(t.neutral, s.tick, 126, 2);
        break;
    }
  }
  seconds(ticks) {
    const value = (Math.ceil((10 * ticks) / HZ) / 10).toFixed(1);
    return this.code === 'sk' ? value.replace('.', ',') : value;
  }
  refresh(s) {
    const t = this.t,
      course = SECTORS[s.sector];
    const boss = s.core !== null;
    const hp = boss ? s.core.hp / s.core.max : 0;
    const time = Math.ceil((course.ticks - s.tick) / HZ);
    set('stageName', boss ? t.boss : t.names[s.sector]);
    set('time', clock(time));
    set('score', pad(s.score, 5));
    if (this.rival) {
      const other = this.rival.at(s.tick);
      const delta = s.score - other.score;
      set('ahead', signed(delta));
      $('lead').classList.toggle('ahead', delta > 0);
      $('lead').setAttribute(
        'aria-label',
        opponentName(t, this.rival) + ' ' + other.score + ' · ' + t.relative + ' ' + signed(delta)
      );
    }
    const progress = boss ? hp : (Math.floor(s.tick / 6) * 6) / course.ticks;
    if (this.lastProgress !== progress) $('distance').style.transform = 'scaleX(' + progress + ')';
    this.lastProgress = progress;
    $('chrono').classList.toggle('end', time <= 10);
    $('chrono').classList.toggle('boss', boss);
    const shield = $('shield');
    if (Number(shield.dataset.value) !== s.shield) {
      shield.dataset.value = s.shield;
      shield.setAttribute('aria-label', t.shield + ' ' + s.shield + '/' + course.shields);
      [...shield.children].forEach((e, i) => e.classList.toggle('off', i >= s.shield));
    }
    $('chain').hidden = s.combo < 2;
    if (s.combo > 1) {
      set('factor', '×' + factor(s));
      set('combo', t.combo + ' ' + s.combo);
      $('chain').style.setProperty('--remaining', String(Math.max(0, s.streak / 268)));
      $('chain').classList.toggle('closing', s.streak < 65);
      $('chain').title = t.chainTime + ' ' + this.seconds(s.streak) + ' s';
    }
    $('badge').hidden = !s.surge;
    if (s.surge) set('charge', this.seconds(s.surge) + ' s');
    if (this.lastRoll !== s.cooldown)
      $('roll').style.setProperty('--ready', (100 * (1 - s.cooldown / GLIDE)).toFixed(2) + '%');
    this.lastRoll = s.cooldown;
    $('roll').classList.toggle('charging', !!s.cooldown);
    set('rollClock', s.cooldown ? this.seconds(s.cooldown) : '');
    const risk = this.root.dataset.mode === 'manual' ? exposure(s) : null;
    $('danger').hidden = !risk;
    if (risk) {
      const label = risk.kind === 'gap' ? t.warnGap : risk.roll ? t.warnRoll : t.warnFire;
      $('danger').dataset.kind = risk.kind;
      set('danger', (risk.dir < 0 ? '← ' : '') + label + (risk.dir > 0 ? ' →' : ''));
    }
    $('roll').classList.toggle('call', !!risk?.roll);
    set(
      'rollValue',
      risk?.roll ? t.warnRoll : s.cooldown ? this.seconds(s.cooldown) + ' s' : t.readyRoll
    );
    set('duty', boss ? (s.petals ? t.petals : t.core) : t.target);
    set(
      'counter',
      boss
        ? s.petals
          ? 4 - s.petals + ' / 4'
          : Math.ceil(100 * hp) + '%'
        : s.sector === 2
          ? String(s.clears)
          : s.clears + ' / ' + course.quota
    );
    $('objective').classList.toggle('met', s.sector < 2 && s.clears >= course.quota);
    if (s.tick >= this.alertUntil) $('notice').hidden = true;
  }
  dialog(id, title, inner, caption = '') {
    if (!this.panel) this.previousFocus = document.activeElement;
    this.panel = id;
    $('deck').inert = true;
    const layer = $('overlay');
    layer.innerHTML = `
      <section class="panel ${id}" role="dialog" aria-labelledby="panelTitle" aria-modal="true">
        <header>${caption ? '<span class="smallCaps">' + caption + '</span>' : ''}
          <h2 id="panelTitle">${title}</h2>
          <button type="button" id="close" class="tool" data-act="close" aria-label="${this.t.close}">${icon('close')}</button>
        </header>${inner}
      </section>`;
    layer.hidden = false;
    layer.scrollTop = 0;
    (layer.querySelector('.primary,[data-act=race-pilot]') || $('close')).focus({
      preventScroll: true,
    });
  }
  close() {
    if (!this.panel) return;
    this.panel = '';
    $('overlay').hidden = true;
    $('overlay').replaceChildren();
    $('deck').inert = false;
    if (this.previousFocus?.isConnected) this.previousFocus.focus({ preventScroll: true });
  }
  help(sector, touch) {
    const t = this.t;
    const list = touch
      ? ['touch', 'keyboard', 'mouse', 'gamepad']
      : ['keyboard', 'mouse', 'touch', 'gamepad'];
    const copy = {
      keyboard: t.moveHelp,
      mouse: t.mouseHelp,
      touch: t.touchHelp,
      gamepad: t.padHelp,
    };
    const tabs = list
      .map(
        (key, i) =>
          '<button data-act="device" data-device="' +
          key +
          '" aria-pressed="' +
          (i === 0) +
          '">' +
          t[key] +
          '</button>'
      )
      .join('');
    this.hintText = copy;
    this.dialog(
      'guide',
      t.help,
      `
      <div class="guideContent"><p>${t.objective}</p>
      <div class="guideDevices"><div role="group" aria-label="${t.moveLabel}">${tabs}</div>
        <p id="deviceText">${copy[list[0]]}</p></div>
      <p class="guideLine">${icon('shield')}${t.risk}</p>
      <p class="guideLine">${icon('sun')}${t.boost}</p>
      <p class="guideLine">${icon('medal')}${t.bonus} · ${t.names[sector]} · ${tally(SECTORS[sector].gold)}</p></div>
      <footer>${btn('close', t.done, 'check', 'primary')}${btn('demo', t.demo, 'demo')}</footer>`
    );
  }
  device(button) {
    const key = button.dataset.device;
    for (const choice of document.querySelectorAll('[data-device]'))
      choice.setAttribute('aria-pressed', String(choice === button));
    set('deviceText', this.hintText[key]);
  }
  options(settings, available) {
    const t = this.t;
    const choices = ['auto', 'eco', 'sharp']
      .map(
        (v, i) =>
          '<option value="' +
          v +
          '" ' +
          (settings.quality === v ? 'selected' : '') +
          '>' +
          t.qualityNames[i] +
          '</option>'
      )
      .join('');
    this.dialog(
      'options',
      t.settings,
      `
      <div class="optionsBody">
        ${switchLine('audio', t.sounds, '', settings.sound)}
        ${volume('music', t.music, settings.music)}
        ${volume('effects', t.effects, settings.effects)}
        ${switchLine('auto', t.auto, t.autoInfo, settings.auto)}
        ${switchLine('steady', t.steady, t.steadyInfo, settings.steady)}
        <label class="quality">${t.quality}<select data-setting="quality" id="quality">${choices}</select></label>
        <p class="quiet">${available ? t.local : t.storage}</p>
      </div>
      <footer>${btn('close', t.done, 'check', 'primary')}</footer>`
    );
  }
  pause(kind) {
    const t = this.t;
    this.dialog(
      'break',
      t.paused,
      `
      <div class="pauseButtons">
        ${btn('resume', t.resume, 'play', 'primary')}
        ${btn('restart', t.restart, 'roll')}
        ${btn('settings', t.settings, 'settings')}
        ${btn('menu', t.exit, 'home')}
      </div>`,
      kind === 'manual' ? 'Solstice Drift' : kind === 'demo' ? t.demo : t.replay
    );
  }
  log(bests) {
    const t = this.t;
    this.dialog(
      'log',
      t.record,
      `
      <div id="records">${t.names
        .map((name, i) => {
          const stats = bests[i]?.result;
          return (
            '<article>' +
            icon(routeGlyphs[i]) +
            '<span><b>' +
            name +
            '</b><small>' +
            (stats ? tally(stats.score) + ' · ' + t.comboBest + ' ' + stats.record : t.unranked) +
            '</small></span>' +
            (stats
              ? btn('watch' + i, t.watch, 'play') +
                '<button class="tool" aria-label="' +
                t.save +
                ' ' +
                name +
                '" data-act="save' +
                i +
                '">' +
                icon('down') +
                '</button>'
              : '') +
            '</article>'
          );
        })
        .join('')}</div>
      <p class="quiet">${t.uploadHint}</p>
      <input type="file" id="import" accept="application/json,.json" hidden>
      <p id="importNote" role="status"></p>
      <footer>${btn('import', t.load, 'up', 'primary')}${btn('close', t.back, 'back')}</footer>`
    );
  }
  result(stats, mode, personal, canCheck, trace) {
    const t = this.t;
    const won = stats.result === 'cleared';
    const title = won
      ? stats.sector === 2
        ? t.final
        : t.complete
      : stats.result === 'shield'
        ? t.lost
        : t.late;
    const cap =
      (mode === 'demo'
        ? t.demo
        : mode === 'replay'
          ? t.replayed
          : t.sector + ' 0' + (stats.sector + 1)) +
      '   /   ' +
      t.names[stats.sector];
    const resume = trace.rival
      ? btn('rematch', t.replayDuel, 'duel', 'primary')
      : mode !== 'manual'
        ? btn('retry', t.play, 'play', 'primary')
        : won && stats.sector < 2
          ? btn('next', t.next, 'right', 'primary')
          : btn('retry', t.retry, 'roll', 'primary');
    this.dialog(
      'result',
      title,
      `
      <div class="finalData">
        <div class="finalMark">
          <b>${tally(stats.score)}</b>${won ? '<span class="medals">' + medals(stats.rank) + '</span>' : ''}
          ${personal ? '<span class="smallCaps">' + t.newBest + '</span>' : ''}
        </div>
        <div class="results">
          <span>${t.target}<b>${stats.clears}</b></span>
          <span>${t.comboBest}<b>${stats.record}</b></span>
          <span>${t.gates}<b>${stats.passes}</b></span>
          <span>${t.time}<b>${clock(Math.floor(stats.tick / HZ))}</b></span>
        </div>
        ${analysis(t, trace, stats)}
        <p class="quiet">${
          mode !== 'manual'
            ? t.keep
            : won
              ? !stats.shield
                ? t.clear
                : stats.shield === 5
                  ? t.noHit
                  : t.shield + ' ' + stats.shield + '/5'
              : stats.result === 'shield'
                ? t.failShield
                : stats.sector === 2
                  ? t.failCrown
                  : t.failTime
        }</p>
        <div class="actions">
          ${btn('watch', t.watch, 'demo')}${btn('save', t.save, 'down')}
          ${canCheck ? btn('verify', t.confirm, 'shield') : ''}
        </div>
        ${canCheck ? '<p class="quiet" id="checked" role="status">' + t.private + '</p>' : ''}
      </div>
      <footer>${resume}${btn('menu', t.exit, 'home')}</footer>`,
      cap
    );
  }
}
