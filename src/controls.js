import { pack } from './flight.ts';
const keys = new Set([
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftRight',
  'ShiftLeft',
  'KeyE',
  'Space',
]);
const within = (n) => Math.max(-1000, Math.min(1000, n));

/** Four input devices produce identical quantized commands. No pointer lock.
 * Touch is relative so the player's hand can stay below the action. */
export class Controls {
  constructor(game) {
    this.game = game;
    this.field = document.getElementById('field');
    this.touch = navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches;
    this.pad = false;
    this.buttons = {};
    this.reset();
    window.addEventListener('keydown', (e) => this.keyboard(e, true));
    window.addEventListener('keyup', (e) => this.keyboard(e, false));
    this.field.addEventListener('contextmenu', (ev) => ev.preventDefault());
    this.field.addEventListener('pointerdown', (e) => this.down(e));
    this.field.addEventListener('pointermove', (e) => this.move(e));
    for (const key of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      this.field.addEventListener(key, (ev) => {
        if (this.finger !== ev.pointerId) return;
        this.hold = false;
        this.finger = null;
        this.game.view.finger = null;
        if (key === 'pointercancel') this.game.pause();
        if (ev.pointerType !== 'mouse' || key === 'pointercancel') this.goal = null;
      });
    }
    const roll = document.getElementById('roll');
    roll.addEventListener('pointerdown', (e) => {
      if (e.button === 0) {
        e.preventDefault();
        this.glide();
      }
    });
    roll.addEventListener('click', (e) => {
      if (e.detail === 0) this.glide();
    });
    window.addEventListener('gamepaddisconnected', () => this.disconnect());
    this.kind(this.touch, false);
  }
  kind(touch, pad) {
    this.touch = touch;
    this.pad = pad;
    this.game.view.touch = touch;
    if (!pad) {
      this.padX = 0;
      this.padY = 0;
      this.padPulse = false;
    }
    this.game.ui.inputHint(touch, pad);
  }
  reset() {
    this.pressed = new Set();
    this.game.view.finger = null;
    this.goal = null;
    this.hold = false;
    this.finger = null;
    this.roll = false;
    this.padX = 0;
    this.padY = 0;
    this.padPulse = false;
    this.pulseEdge = false;
  }
  allowed() {
    return this.game.manual() && !this.game.ui.panel;
  }
  glide() {
    if (!this.allowed()) return;
    this.game.engage();
    this.roll = true;
  }
  keyboard(e, down) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (!down) {
      this.pressed.delete(e.code);
      return;
    }
    const g = this.game;
    if (e.code === 'Escape' || (e.code === 'KeyP' && (!g.ui.panel || g.ui.panel === 'break'))) {
      if (e.repeat) return;
      if (g.ui.panel) g.close();
      else if (this.allowed() || g.state === 'run') g.pause();
      else return;
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyR' && !e.repeat && (g.ui.panel === 'break' || g.ui.panel === 'result')) {
      g.restart();
      return;
    }
    if (!g.ui.panel && g.state === 'menu' && e.code === 'KeyV' && !e.repeat) {
      e.preventDefault();
      g.press('duel');
      return;
    }
    if (g.ui.panel || !this.allowed() || !keys.has(e.code)) return;
    if (e.code === 'Space' && e.target.closest?.('button')) return;
    e.preventDefault();
    if (e.repeat) return;
    if (this.touch || this.pad) this.kind(false, false);
    g.engage();
    if (e.code.startsWith('Shift') || e.code === 'KeyE') this.roll = true;
    else if (e.code !== 'Space') this.goal = null;
    if (e.code === 'Space') this.pulseEdge = true;
    this.pressed.add(e.code);
  }
  down(e) {
    if (!this.allowed()) return;
    e.preventDefault();
    const touch = e.pointerType !== 'mouse';
    if (this.touch !== touch || this.pad) this.kind(touch, false);
    if (e.button === 2) {
      this.glide();
      return;
    }
    if (e.button !== 0 || this.finger !== null) return;
    this.field.focus({ preventScroll: true });
    this.field.setPointerCapture(e.pointerId);
    this.finger = e.pointerId;
    this.hold = this.pulseEdge = true;
    this.game.engage();
    this.origin = { x: e.clientX, y: e.clientY, gx: this.game.s.x, gy: this.game.s.y };
    this.move(e);
  }
  move(e) {
    if (!this.allowed() || this.game.state !== 'run') return;
    const rect = this.field.getBoundingClientRect();
    if (e.pointerType === 'mouse') {
      if (this.pad && this.finger === null) return;
      // In a mouse chord the second button changes via pointermove. The
      // initial pointerdown was cancelled to prevent selection and scrolling.
      if (e.button === 2 && e.buttons & 2) this.glide();
      if (this.finger === e.pointerId) this.hold = !!(e.buttons & 1);
      const u = (e.clientX - rect.left) / rect.width;
      const v = (e.clientY - rect.top) / rect.height;
      let x = within((1000 * (u - 0.5)) / 0.274),
        y = within((1000 * (0.56 - v)) / 0.211);
      // A pointer over a moving kite selects its actual flight lane despite
      // perspective compression near the horizon.
      let nearest = Infinity;
      for (const k of this.game.s.kites) {
        if (k.kind === 'crown' && this.game.s.petals) continue;
        const pos = this.game.view.project(k);
        const d = Math.hypot(u * rect.width - pos.x, v * rect.height - pos.y);
        if (d < pos.r * 1.52 && d < nearest) {
          x = k.x;
          y = k.y;
          nearest = d;
        }
      }
      this.goal = { x, y };
    } else if (this.finger === e.pointerId) {
      this.game.view.finger = {
        x: this.origin.x - rect.left,
        y: this.origin.y - rect.top,
        dx: e.clientX - this.origin.x,
        dy: e.clientY - this.origin.y,
      };
      this.goal = {
        x: within(this.origin.gx + (1000 * (e.clientX - this.origin.x)) / (0.34 * rect.width)),
        y: within(this.origin.gy - (1000 * (e.clientY - this.origin.y)) / (0.235 * rect.height)),
      };
    }
  }
  disconnect() {
    if (!this.pad) return;
    this.kind(navigator.maxTouchPoints > 0, false);
    this.buttons = {};
    this.game.pause();
    this.reset();
  }
  poll() {
    if (!navigator.getGamepads || this.noPad) return;
    let list;
    try {
      list = navigator.getGamepads();
    } catch {
      this.noPad = true;
      return;
    }
    const controller = Array.from(list).find((g) => g?.connected && g.mapping === 'standard');
    if (!controller) {
      this.disconnect();
      return;
    }
    const button = (n) => !!controller.buttons[n]?.pressed;
    const axis = (n) => (Math.abs(n) < 0.16 ? 0 : (Math.sign(n) * (Math.abs(n) - 0.16)) / 0.84);
    const x = axis(controller.axes[0] || 0) + (button(15) ? 1 : 0) - (button(14) ? 1 : 0);
    const y = -axis(controller.axes[1] || 0) + (button(12) ? 1 : 0) - (button(13) ? 1 : 0);
    const pulse = button(0) || button(7),
      roll = button(1) || button(5),
      start = button(9);
    const last = this.buttons;
    this.buttons = { pulse, roll, start };
    if (x || y || pulse || roll || start) {
      if (!this.pad) this.kind(false, true);
    } else if (!this.pad) return;
    const g = this.game;
    if (start && !last.start) {
      if (g.ui.panel === 'break') g.close();
      else if (g.state === 'menu' && !g.ui.panel) g.launch();
      else g.pause();
      return;
    }
    if (!this.allowed()) return;
    if (x || y || pulse || roll) {
      this.goal = null;
      g.engage();
    }
    this.padX = x;
    this.padY = y;
    this.padPulse = pulse;
    if (roll && !last.roll) this.roll = true;
  }
  read(state, automatic) {
    const held = (a, b) => (this.pressed.has(a) || this.pressed.has(b) ? 1 : 0);
    const horizontal = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
    const vertical = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
    let x = 15 * (horizontal || this.padX),
      y = 15 * (vertical || this.padY);
    if (this.goal && !horizontal && !vertical) {
      x = (this.goal.x - state.x) / 14;
      y = (this.goal.y - state.y) / 19;
    }
    const firing =
      automatic || this.hold || this.pulseEdge || this.pressed.has('Space') || this.padPulse;
    const command = pack(x, y, firing, this.roll);
    this.roll = false;
    this.pulseEdge = false;
    return command;
  }
}
