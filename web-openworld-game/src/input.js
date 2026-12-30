// NOVA HIGH — keyboard, mouse and touch input.
// One read() per frame hands the game a snapshot and clears one-shot presses.

import { clamp } from './util.js';

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  Space: 'jump',
  KeyE: 'interact',
  KeyR: 'transform',
  KeyF: 'vehicle',
  KeyQ: 'slam',
  Tab: 'menu',
  Escape: 'escape',
  KeyM: 'map',
  KeyH: 'help',
  KeyC: 'camera',
  KeyP: 'pause',
  F5: 'save',
  F9: 'load',
};

export function createInput(canvas, root) {
  const held = new Set();
  const pressed = new Set();
  const state = {
    mx: 0, mz: 0,
    sprint: false,
    jumpHeld: false,
    punchHeld: false,
    blastHeld: false,
    lookX: 0, lookY: 0,
    wheel: 0,
    touch: false,
  };
  let mouseDown = false;
  let rightDown = false;
  let locked = false;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let stick = { x: 0, y: 0, active: false, id: null };

  const key = (e) => KEYMAP[e.code];
  window.addEventListener('keydown', (e) => {
    const k = key(e);
    if (!k) return;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F5', 'F9'].includes(e.code)) e.preventDefault();
    if (!held.has(k)) pressed.add(k);
    held.add(k);
  });
  window.addEventListener('keyup', (e) => {
    const k = key(e);
    if (k) held.delete(k);
  });
  window.addEventListener('blur', () => {
    held.clear();
    mouseDown = false;
    rightDown = false;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) mouseDown = true;
    if (e.button === 2) rightDown = true;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    if (!locked && canvas.requestPointerLock) {
      canvas.requestPointerLock();
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseDown = false;
    if (e.button === 2) rightDown = false;
    dragging = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
  });
  window.addEventListener('mousemove', (e) => {
    if (locked) {
      state.lookX += e.movementX * 0.0026;
      state.lookY += e.movementY * 0.0022;
    } else if (dragging) {
      state.lookX += (e.clientX - lastX) * 0.004;
      state.lookY += (e.clientY - lastY) * 0.003;
      lastX = e.clientX;
      lastY = e.clientY;
    }
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.wheel += Math.sign(e.deltaY);
  }, { passive: false });

  // --- touch ---------------------------------------------------------------
  const isTouch = typeof window !== 'undefined'
    && (('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0 || matchMedia('(pointer: coarse)').matches);
  state.touch = isTouch;
  if (root) {
    const stickEl = root.querySelector('#stick');
    const knob = root.querySelector('#stick-knob');
    if (stickEl) {
      const move = (e) => {
        if (!stick.active) return;
        const t = [...e.touches].find((x) => x.identifier === stick.id) || e.touches[0];
        if (!t) return;
        const r = stickEl.getBoundingClientRect();
        const dx = (t.clientX - (r.left + r.width / 2)) / (r.width / 2);
        const dy = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
        stick.x = clamp(dx, -1, 1);
        stick.y = clamp(dy, -1, 1);
        if (knob) knob.style.transform = `translate(${stick.x * 34}px, ${stick.y * 34}px)`;
        e.preventDefault();
      };
      stickEl.addEventListener('touchstart', (e) => {
        stick.active = true;
        stick.id = e.changedTouches[0].identifier;
        move(e);
      }, { passive: false });
      stickEl.addEventListener('touchmove', move, { passive: false });
      const end = (e) => {
        stick.active = false;
        stick.x = 0;
        stick.y = 0;
        stick.id = null;
        if (knob) knob.style.transform = 'translate(0,0)';
        e.preventDefault();
      };
      stickEl.addEventListener('touchend', end);
      stickEl.addEventListener('touchcancel', end);
    }
    root.querySelectorAll('[data-action]').forEach((btn) => {
      const action = btn.dataset.action;
      const down = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!held.has(action)) pressed.add(action);
        held.add(action);
        btn.classList.add('active');
      };
      const up = (e) => {
        e.preventDefault();
        e.stopPropagation();
        held.delete(action);
        btn.classList.remove('active');
      };
      btn.addEventListener('touchstart', down, { passive: false });
      btn.addEventListener('touchend', up);
      btn.addEventListener('touchcancel', up);
      btn.addEventListener('mousedown', down);
      btn.addEventListener('mouseup', up);
    });
  }

  function read() {
    let mx = 0;
    let mz = 0;
    if (held.has('left')) mx -= 1;
    if (held.has('right')) mx += 1;
    if (held.has('up')) mz += 1;
    if (held.has('down')) mz -= 1;
    if (stick.active) {
      mx += stick.x;
      mz += -stick.y;
    }
    const mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; }
    const snap = {
      mx, mz,
      sprint: held.has('sprint'),
      jump: pressed.has('jump'),
      jumpHeld: held.has('jump'),
      punch: pressed.has('punch') || (mouseDown && !isTouch),
      punchHeld: mouseDown,
      blast: pressed.has('blast') || rightDown,
      slam: pressed.has('slam'),
      interact: pressed.has('interact'),
      transform: pressed.has('transform'),
      vehicle: pressed.has('vehicle'),
      menu: pressed.has('menu'),
      escape: pressed.has('escape'),
      map: pressed.has('map'),
      help: pressed.has('help'),
      camera: pressed.has('camera'),
      save: pressed.has('save'),
      load: pressed.has('load'),
      lookX: state.lookX,
      lookY: state.lookY,
      wheel: state.wheel,
      touch: isTouch,
    };
    state.lookX = 0;
    state.lookY = 0;
    state.wheel = 0;
    pressed.clear();
    return snap;
  }

  function clear() {
    held.clear();
    pressed.clear();
  }

  return { read, clear, state, isTouch, releaseLock: () => { if (document.exitPointerLock) document.exitPointerLock(); } };
}
