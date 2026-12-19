import './style.css';
import './duel.css';
import { FlightTrace, prepareRival, exposure } from './duel.js';
import { createFlight, encode, decode, step, report, HZ } from './flight.ts';
import { Vista } from './vista.js';
import { exhibition } from './pilot.js';
import { Controls } from './controls.js';
import { Interface } from './interface.js';
import { Soundscape } from './audio.js';
import { language } from './locale.js';
import {
  apiRoute,
  readOptions,
  saveLocal,
  bests,
  download,
  parseRecording,
  compare,
} from './records.js';

const $ = (id) => document.getElementById(id);
const code = new URLSearchParams(location.search).get('lang') === 'sk' ? 'sk' : 'en';
const t = language(code);
const app = $('app');
const embedded = window.parent !== window;
document.documentElement.lang = code;
document.documentElement.classList.toggle('framed', embedded);
if (code === 'sk')
  document.querySelector('meta[name=description]').content =
    'Preleť medzi ostrovmi troch sektorov v 3D arkádovej hre Solstice Drift.';
const notifyHost = () => {
  const value = Math.ceil(app.getBoundingClientRect().height);
  window.parent.postMessage({ kind: 'lab-height', value }, location.origin);
};
window.addEventListener('load', notifyHost);
window.addEventListener('resize', notifyHost);

class Arcade {
  constructor(view) {
    this.view = view;
    this.ui = new Interface(t, code);
    this.settings = readOptions(matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.sound = new Soundscape();
    this.saved = bests();
    this.persistent = true;
    this.visible = true;
    this.context = true;
    this.last = 0;
    this.elapsed = 0;
    this.redraw = true;
    this.sector = 0;
    this.controls = new Controls(this);
    this.bind();
    this.apply();
    this.menu();
    this.resize();
    this.view.frame(this.s, true, 0);
    requestAnimationFrame((now) => this.loop(now));
  }
  bind() {
    app.addEventListener('click', (e) => {
      const control = e.target.closest('button[data-act]');
      if (!control || control.disabled || control.dataset.act === 'roll') return;
      if (control.dataset.act === 'device') this.ui.device(control);
      else this.press(control.dataset.act, Number(control.dataset.index));
    });
    app.addEventListener('input', (e) => {
      const field = e.target.dataset.setting;
      if (!field) return;
      if (field === 'audio') this.settings.sound = e.target.checked;
      else if (field === 'auto' || field === 'steady') this.settings[field] = e.target.checked;
      else if (field === 'quality') this.settings.quality = e.target.value;
      else if (field === 'effects' || field === 'music') {
        this.settings[field] = Number(e.target.value);
        $('vol-' + field).value = e.target.value + '%';
      }
      this.apply(true);
      this.sound.activate();
    });
    app.addEventListener('change', (e) => {
      if (e.target.id === 'import') this.importReplay(e.target);
      if (e.target.id === 'rivalFile') this.importRival(e.target);
      if (e.target.dataset.setting === 'effects' || e.target.dataset.setting === 'audio')
        this.sound.effect({ kind: 'ui' });
    });
    app.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || !this.ui.panel) return;
      const all = [
        ...$('overlay').querySelectorAll('button:enabled,input:not([hidden]),select,summary'),
      ];
      const first = all[0],
        last = all.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      }
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
    window.addEventListener('blur', () => this.pause());
    window.addEventListener('pagehide', () => this.pause());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
      this.last = 0;
    });
    document.addEventListener('fullscreenchange', () => {
      this.ui.fullscreen();
      this.resize();
    });
    new ResizeObserver(() => this.resize()).observe(app);
    new IntersectionObserver((items) => {
      this.visible = items[0].isIntersecting;
      if (!this.visible) this.pause();
      this.last = 0;
      this.redraw = true;
    }).observe(app);
    $('world').addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.context = false;
      this.pause();
      this.ui.showToast(t.lostContext);
    });
    $('world').addEventListener('webglcontextrestored', () => {
      this.context = true;
      this.resize();
      this.view.repaint();
    });
  }
  resize() {
    this.view.size(app.clientWidth, app.clientHeight);
    this.redraw = true;
    notifyHost();
  }
  apply(persist = false) {
    const quality = this.view.settings.quality;
    this.view.settings = { ...this.settings };
    if (this.view.width && quality !== this.settings.quality) this.view.pixelSize();
    this.sound.configure(this.settings);
    this.ui.sound(this.settings.sound);
    this.redraw = true;
    if (persist) this.persistent = saveLocal('options', this.settings);
  }
  select(sector) {
    this.sector = sector;
    this.ui.route(sector, this.saved);
    this.view.select(sector);
    this.redraw = true;
  }
  menu() {
    this.sound.running = false;
    this.ui.close();
    this.state = 'menu';
    this.mode = 'manual';
    this.opponent = null;
    this.ui.setRival(null);
    this.s = createFlight(this.sector);
    this.ui.mode('menu');
    this.controls.reset();
    this.view.reset();
    this.view.travel = 0;
    this.view.cover = 1;
    this.select(this.sector);
    this.last = 0;
  }
  launch(mode = 'manual', recording = null, opponent = null) {
    this.ui.close();
    this.opponent = opponent;
    this.trace = new FlightTrace(opponent);
    this.select(opponent?.sector ?? recording?.sector ?? this.sector);
    this.ui.setRival(opponent);
    this.inputs = '';
    this.recording = recording;
    this.mode = mode;
    this.s = createFlight(this.sector);
    this.hints = new Set();
    this.warningTick = -1;
    this.controls.reset();
    this.view.reset();
    this.view.travel = 0;
    this.view.cover = 1;
    this.view.rival = opponent;
    this.view.manual = mode === 'manual';
    this.state = 'ready';
    this.ui.mode(this.state, mode);
    this.ui.refresh(this.s);
    this.last = 0;
    this.elapsed = 0;
    this.redraw = true;
    $('field').focus({ preventScroll: true });
    if (mode !== 'manual') this.engage();
  }
  manual() {
    return this.mode === 'manual' && (this.state === 'ready' || this.state === 'run');
  }
  engage() {
    if (this.state !== 'ready' || this.ui.panel) return;
    this.state = 'run';
    this.ui.mode('run', this.mode);
    this.last = 0;
    this.sound.start(this.sector);
    this.sound.effect({ kind: 'launch' });
  }
  restart() {
    this.launch(this.mode, this.mode === 'replay' ? this.recording : null, this.opponent);
  }
  pause() {
    if (this.state !== 'run' && this.state !== 'ready') return;
    this.paused = this.state;
    this.controls.reset();
    this.state = 'pause';
    this.sound.pause();
    this.ui.mode('pause', this.mode);
    this.ui.pause(this.mode);
  }
  resume() {
    if (this.state !== 'pause' || !this.context) return;
    this.ui.close();
    this.state = this.paused;
    this.ui.mode(this.state, this.mode);
    this.controls.reset();
    this.last = 0;
    this.elapsed = 0;
    this.redraw = true;
    if (this.state === 'run') this.sound.start(this.sector, false);
    $('field').focus({ preventScroll: true });
  }
  close() {
    if (this.ui.panel === 'break') this.resume();
    else if (this.ui.panel === 'result') this.menu();
    else if (this.state === 'pause') this.ui.pause(this.mode);
    else this.ui.close();
  }
  async full() {
    try {
      if (!document.fullscreenElement) await app.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      this.ui.showToast(t.notFull);
    }
  }
  async importReplay(input) {
    if (!input.files.length) return;
    const file = input.files[0];
    try {
      if (file.size > 32768) throw Error('Length');
      const data = JSON.parse(await file.text());
      const replay = parseRecording(data);
      if (input.isConnected) this.launch('replay', replay.data);
    } catch {
      if (input.isConnected) {
        $('importNote').textContent = t.invalid;
        input.value = '';
      }
    }
  }
  async importRival(input) {
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 32768) throw Error('Length');
      const run = parseRecording(JSON.parse(await file.text()));
      if (!input.isConnected) return;
      if (!run.result.rank) throw Error('Unfinished');
      const opponent = prepareRival(run.data.sector, 'file', run.data.inputs);
      this.launch('manual', null, opponent);
    } catch {
      if (input.isConnected) {
        $('rivalError').textContent = t.badRival;
        input.value = '';
      }
    }
  }
  async verify() {
    const note = $('checked'),
      button = $('overlay').querySelector('[data-act=verify]');
    if (!note || !button) return;
    note.textContent = t.pending;
    button.disabled = true;
    try {
      const match = await compare(this.finished.data, this.finished.result);
      note.textContent = match ? t.valid : t.different;
    } catch {
      note.textContent = t.unavailable;
    }
    button.disabled = false;
  }
  press(act, index) {
    if (act === 'sound') {
      this.settings.sound = !this.settings.sound;
      this.apply(true);
    }
    this.sound.activate();
    if (act !== 'pause') this.sound.effect({ kind: 'ui' });
    if (/^watch[0-2]$/.test(act)) return this.launch('replay', this.saved[Number(act.at(-1))].data);
    if (/^save[0-2]$/.test(act)) return download(this.saved[Number(act.at(-1))].data);
    switch (act) {
      case 'sector':
        this.select(index);
        break;
      case 'duel':
        this.ui.challenge(this.sector, this.saved[this.sector]);
        break;
      case 'race-pilot':
        this.launch('manual', null, prepareRival(this.sector));
        break;
      case 'race-file':
        $('rivalFile').click();
        break;
      case 'race-best':
        if (this.saved[this.sector])
          this.launch(
            'manual',
            null,
            prepareRival(this.sector, 'best', this.saved[this.sector].data.inputs)
          );
        break;
      case 'rematch':
        this.restart();
        break;
      case 'start':
      case 'retry':
        this.launch();
        break;
      case 'next':
        this.select(this.sector + 1);
        this.launch();
        break;
      case 'demo':
        this.launch('demo');
        break;
      case 'settings':
        this.ui.options(this.settings, this.persistent);
        break;
      case 'help':
        this.ui.help(this.sector, this.controls.touch);
        break;
      case 'close':
        this.close();
        break;
      case 'full':
        this.full();
        break;
      case 'pause':
        this.pause();
        break;
      case 'resume':
        this.resume();
        break;
      case 'restart':
        this.restart();
        break;
      case 'menu':
        this.menu();
        break;
      case 'save':
        download(this.finished.data);
        break;
      case 'watch':
        this.launch('replay', this.finished.data);
        break;
      case 'verify':
        this.verify();
        break;
      case 'log':
        this.ui.log(this.saved);
        break;
      case 'import':
        $('import').click();
        break;
    }
  }
  done() {
    this.state = 'result';
    this.controls.reset();
    this.sound.running = false;
    const result = report(this.s);
    const data = { v: 1, sector: this.sector, inputs: this.inputs };
    this.finished = { result, data };
    if (!result.rank) this.sound.effect({ kind: 'fail' });
    const previous = this.saved[this.sector]?.result;
    const personal =
      this.mode === 'manual' && result.rank > 0 && (!previous || result.score > previous.score);
    if (personal) {
      this.saved[this.sector] = this.finished;
      this.persistent = saveLocal('best' + this.sector, data);
    }
    this.ui.mode(this.state, this.mode);
    this.ui.result(result, this.mode, personal, !!apiRoute(), this.trace);
  }
  tick() {
    const s = this.s;
    const cmd =
      this.mode === 'replay'
        ? decode(this.recording.inputs, s.tick)
        : this.mode === 'demo'
          ? exhibition(s)
          : this.controls.read(s, this.settings.auto);
    this.inputs += encode(cmd);
    step(s, cmd);
    this.trace.add(s);
    // One directional pair per predicted impact. The event belongs to the
    // presentation, so muting it can never affect the replay.
    if (this.mode === 'manual' && s.result === 'flying') {
      const cue = exposure(s);
      if (cue && s.tick + cue.time > this.warningTick) {
        this.warningTick = s.tick + cue.time;
        this.sound.effect({ kind: 'direction', value: cue.dir });
      }
    }
    for (const e of s.events) {
      this.sound.effect(e);
      this.view.effect(e, s.tick);
      this.ui.event(e, s);
    }
    const tips = { sun: t.sunTip, leaf: t.leafTip, ember: t.dangerTip };
    if (this.mode === 'manual')
      for (const c of s.currents) {
        if (c.kind in tips && !this.hints.has(c.kind) && s.tick > this.ui.alertUntil) {
          this.hints.add(c.kind);
          this.ui.announce(tips[c.kind], s.tick, 86);
        }
      }
    if (s.result !== 'flying') this.done();
  }
  loop(now) {
    const delta = this.last ? Math.min(220, Math.max(0, now - this.last)) : 0;
    this.last = now;
    if (!this.visible || document.hidden || !this.context) {
      requestAnimationFrame((t) => this.loop(t));
      return;
    }
    this.controls.poll();
    let draw = this.redraw;
    let elapsed = delta;
    if (this.state === 'run') {
      this.elapsed += delta * HZ;
      while (this.elapsed >= 1000 && this.state === 'run') {
        this.tick();
        this.elapsed -= 1000;
      }
      this.ui.refresh(this.s);
      this.view.benchmark(delta);
      this.sound.beat(!!this.s.core);
      draw = true;
    } else if (this.state === 'ready') {
      draw = draw || !this.settings.steady || this.view.cover > 0;
    } else if (this.state === 'menu' && !this.settings.steady && !this.ui.panel) {
      this.menuTime = (this.menuTime ?? 0) + delta;
      if (this.menuTime >= 33) {
        draw = true;
        elapsed = this.menuTime;
        this.menuTime = 0;
      }
    }
    if (draw) {
      this.view.frame(
        this.s,
        this.state === 'menu',
        this.state === 'pause' || this.state === 'result' ? 0 : elapsed
      );
      this.redraw = false;
    }
    requestAnimationFrame((t) => this.loop(t));
  }
}

try {
  const view = await Vista.mount($('world'), $('light'));
  new Arcade(view);
  await document.fonts.ready;
  $('boot').hidden = true;
  document.body.dataset.ready = 'true';
  notifyHost();
} catch (error) {
  console.error(error);
  $('boot').innerHTML =
    '<span>Solstice Drift</span><p>' +
    t.video +
    '</p><button class="primary">' +
    t.retryBoot +
    '</button>';
  $('boot')
    .querySelector('button')
    .addEventListener('click', () => location.reload());
  notifyHost();
}
