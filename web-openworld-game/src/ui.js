// NOVA HIGH — HUD, minimap, phone, dialogs, quizzes and end screens.

import { POWERS, SKILLS, SUITS, CONTROLS, SUBJECTS, CAST, TIME, PLACES } from './data.js';
import { formatClock, money, clamp, formatDuration, dayName } from './util.js';
import * as School from './school.js';
import { repTier, xpForLevel, skillRank, unlockedPowers, suitUnlocked, currentSuit, heroRank } from './progression.js';
import { objectives, chapterProgress, currentChapter, storyDone } from './story.js';
import { isWeekend } from './state.js';

const $ = (id) => document.getElementById(id);

export function createUI(city) {
  const el = {};
  const ids = [
    'hud', 'hero-name', 'level-badge', 'xp-fill', 'hp-fill', 'hp-val', 'sta-fill', 'sta-val',
    'nrg-fill', 'nrg-val', 'clock', 'day-phase', 'zone', 'minimap', 'compass', 'suspicion-fill',
    'suspicion-val', 'trust-fill', 'trust-val', 'rep-val', 'rep-tier', 'chapter-title',
    'objective-list', 'alerts', 'prompt', 'prompt-text', 'powers', 'toasts', 'banner',
    'banner-title', 'banner-sub', 'combo', 'boss', 'boss-name', 'boss-fill', 'title',
    'btn-continue', 'btn-new', 'btn-intro', 'cinema', 'cinema-video', 'btn-skip', 'loading',
    'load-fill', 'load-text', 'dialog', 'dialog-panel', 'dialog-title', 'dialog-sub',
    'dialog-text', 'dialog-choices', 'dialog-foot', 'dialog-progress', 'phone', 'phone-time',
    'phone-tabs', 'phone-body', 'phone-close', 'gameover', 'gameover-title', 'gameover-text',
    'gameover-stats', 'btn-retry', 'btn-gameover-continue', 'victory', 'victory-text',
    'victory-stats', 'btn-freeplay', 'btn-victory-title', 'help', 'help-grid', 'help-close',
    'touch', 'touch-toggle', 'flash', 'vignette',
  ];
  ids.forEach((id) => { el[id] = $(id); });

  let minimapCtx = null;
  let alertSig = '';
  let powerSlots = [];
  let phoneState = null;
  let phoneHandlers = {};
  let phoneTab = 'status';
  let touchVisible = false;
  let dialogResolve = null;
  let bannerTimer = 0;

  // -------------------------------------------------------------- loading
  function setLoading(pct, text) {
    if (el['load-fill']) el['load-fill'].style.width = `${clamp(pct, 4, 100)}%`;
    if (text && el['load-text']) el['load-text'].textContent = text;
  }

  function hideLoading() {
    el.loading.classList.add('hidden');
  }

  // ---------------------------------------------------------------- title
  function bindTitle({ onContinue, onNew, onIntro, hasSave }) {
    el['btn-continue'].classList.toggle('hidden', !hasSave);
    el['btn-continue'].onclick = () => onContinue();
    el['btn-new'].onclick = () => onNew();
    el['btn-intro'].onclick = () => onIntro();
  }

  function showTitle() {
    el.title.classList.remove('hidden');
    el.hud.classList.add('hidden');
  }

  function hideTitle() {
    el.title.classList.add('hidden');
    el.hud.classList.remove('hidden');
  }

  // --------------------------------------------------------------- cinema
  let cinemaDone = null;
  function playCinema(src) {
    return new Promise((resolve) => {
      cinemaDone = resolve;
      el.cinema.classList.remove('hidden');
      el.title.classList.add('hidden');
      const v = el['cinema-video'];
      if (!src) { endCinema(); return; }
      v.src = src;
      v.currentTime = 0;
      const p = v.play();
      if (p && p.catch) p.catch(() => { endCinema(); });
    });
  }

  function endCinema() {
    const v = el['cinema-video'];
    try { v.pause(); } catch (err) { /* ignore */ }
    el.cinema.classList.add('hidden');
    if (cinemaDone) {
      const fn = cinemaDone;
      cinemaDone = null;
      fn(true);
    }
  }

  // ------------------------------------------------------------------ HUD
  function setHUD(s) {
    el['hp-fill'].style.width = `${clamp((s.health / s.maxHealth) * 100, 0, 100)}%`;
    el['hp-val'].textContent = Math.ceil(s.health);
    el['sta-fill'].style.width = `${clamp((s.stamina / s.maxStamina) * 100, 0, 100)}%`;
    el['sta-val'].textContent = Math.ceil(s.stamina);
    el['nrg-fill'].style.width = `${clamp((s.energy / 100) * 100, 0, 100)}%`;
    el['nrg-val'].textContent = Math.ceil(s.energy);
    el['hero-name'].textContent = s.hero ? 'NOVA' : (s.studentName || 'KAI COLE');
    el['level-badge'].textContent = `LV ${s.level}`;
    el['xp-fill'].style.width = `${clamp(s.xpPct * 100, 0, 100)}%`;
    el.clock.textContent = formatClock(s.minutes);
    el['day-phase'].textContent = `${s.phase} · ${dayName(s.day)} ${s.day}`;
    el.zone.textContent = s.zone;
    el['suspicion-fill'].style.width = `${clamp(s.suspicion, 0, 100)}%`;
    el['suspicion-val'].textContent = `${Math.round(s.suspicion)}%`;
    el['trust-fill'].style.width = `${clamp(s.trust, 0, 100)}%`;
    el['trust-val'].textContent = Math.round(s.trust);
    el['rep-val'].textContent = Math.round(s.rep);
    el['rep-tier'].textContent = s.repTier.name;
    el.compass.textContent = s.bearing || 'N';

    el.combo.classList.toggle('hidden', !s.combo || s.combo < 2);
    if (s.combo >= 2) el.combo.querySelector('span').textContent = s.combo;

    el.boss.classList.toggle('hidden', !s.boss);
    if (s.boss) {
      el['boss-name'].textContent = s.boss.name;
      el['boss-fill'].style.width = `${clamp(s.boss.pct * 100, 0, 100)}%`;
    }

    // powers
    for (const slot of powerSlots) {
      const id = slot.dataset.power;
      const unlocked = s.powers.includes(id);
      slot.classList.toggle('locked', !unlocked);
      const cd = s.cooldowns[id] || 0;
      const fill = slot.querySelector('.cd');
      fill.style.transform = cd > 0 ? `scaleY(${clamp(cd, 0, 1)})` : 'scaleY(0)';
    }
  }

  function setObjectives(list, title) {
    el['chapter-title'].textContent = title;
    el['objective-list'].innerHTML = list.map((o) => `
      <li class="${o.done ? 'done' : ''}"><span class="tick">${o.done ? '✔' : '▸'}</span><span>${o.text}</span></li>
    `).join('');
  }

  function setAlerts(list) {
    const sig = list.map((a) => `${a.id}:${Math.ceil(a.timer)}:${a.enemies}:${a.hostages}:${a.fires}`).join('|');
    if (sig === alertSig) return;
    alertSig = sig;
    el.alerts.innerHTML = list.map((a) => `
      <div class="alert ${a.danger >= 3 ? 'high' : ''}">
        <div class="a-top">
          <span class="a-name">${a.icon} ${a.name}</span>
          <span class="a-time">${formatDuration(a.timer)}</span>
        </div>
        <div class="a-sub">${a.distance}m ${a.bearing} · ${a.enemies ? `${a.enemies} hostile` : ''}${a.hostages ? ` · ${a.hostages} trapped` : ''}${a.fires ? ` · ${a.fires} fires` : ''}${a.getaway ? ' · fleeing car' : ''}</div>
        <div class="a-bar"><i style="width:${clamp((a.timer / a.limit) * 100, 0, 100)}%"></i></div>
      </div>`).join('');
  }

  function setPrompt(text) {
    if (!text) {
      el.prompt.classList.add('hidden');
      return;
    }
    el.prompt.classList.remove('hidden');
    el['prompt-text'].textContent = text;
  }

  function toast(text, kind = '') {
    const div = document.createElement('div');
    div.className = `toast ${kind}`;
    div.textContent = text;
    el.toasts.appendChild(div);
    setTimeout(() => { div.style.opacity = '0'; }, 3600);
    setTimeout(() => { div.remove(); }, 4200);
    while (el.toasts.children.length > 5) el.toasts.removeChild(el.toasts.firstChild);
  }

  function banner(title, sub = '', ms = 2400) {
    el['banner-title'].textContent = title;
    el['banner-sub'].textContent = sub;
    el.banner.classList.remove('hidden');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.banner.classList.add('hidden'), ms);
  }

  function flash(color = 'rgba(255,255,255,0.8)') {
    el.flash.style.background = color;
    el.flash.style.opacity = '0.7';
    setTimeout(() => { el.flash.style.opacity = '0'; }, 40);
  }

  // -------------------------------------------------------------- minimap
  function drawMinimap(px, pz, yaw, markers = []) {
    const ctx = minimapCtx;
    if (!ctx) return;
    const W = el.minimap.width;
    const H = el.minimap.height;
    const span = 300;
    const k = W / span;
    const ox = px - span / 2;
    const oz = pz - span / 2;
    const toX = (x) => (x - ox) * k;
    const toY = (z) => (z - oz) * k;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(6,12,20,0.9)';
    ctx.fillRect(0, 0, W, H);

    // blocks
    for (const b of city.blocks) {
      ctx.fillStyle = b.district === 'park' ? 'rgba(62,110,72,0.55)' : 'rgba(30,44,62,0.85)';
      ctx.fillRect(toX(b.minX), toY(b.minZ), b.maxX - b.minX, b.maxZ - b.minZ);
    }
    // roads
    ctx.strokeStyle = 'rgba(140,170,195,0.5)';
    ctx.lineWidth = 2;
    for (const rx of city.roads.xs) {
      ctx.beginPath();
      ctx.moveTo(toX(rx), 0);
      ctx.lineTo(toX(rx), H);
      ctx.stroke();
    }
    for (const rz of city.roads.zs) {
      ctx.beginPath();
      ctx.moveTo(0, toY(rz));
      ctx.lineTo(W, toY(rz));
      ctx.stroke();
    }
    // landmark markers
    const mark = (x, z, text, color) => {
      ctx.fillStyle = color;
      ctx.font = 'bold 11px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(text, toX(x), toY(z) + 4);
    };
    if (city.landmarks.school) mark(city.landmarks.school.x, city.landmarks.school.z + 10, 'S', '#ffd34a');
    if (city.landmarks.home) mark(city.landmarks.home.x, city.landmarks.home.z, 'H', '#7dffb0');
    if (city.landmarks.tower) mark(city.landmarks.tower.x, city.landmarks.tower.z, 'T', '#b56bff');

    for (const m of markers) {
      const x = toX(m.x);
      const y = toY(m.z);
      if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
      ctx.beginPath();
      ctx.arc(x, y, m.boss ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = m.color || '#ff3d8a';
      ctx.fill();
      if (m.boss) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // player arrow
    ctx.save();
    ctx.translate(toX(px), toY(pz));
    ctx.rotate(-yaw + Math.PI);
    ctx.fillStyle = '#38f2ff';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // frame ticks
    ctx.strokeStyle = 'rgba(56,242,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  }

  // --------------------------------------------------------------- dialogs
  function showDialog({ title, sub = '', text, choices = [] }) {
    return new Promise((resolve) => {
      dialogResolve = resolve;
      el['dialog-title'].textContent = title;
      el['dialog-sub'].textContent = sub;
      el['dialog-text'].textContent = text;
      el['dialog-choices'].innerHTML = '';
      choices.forEach((c, i) => {
        const b = document.createElement('button');
        b.innerHTML = `${c.label}${c.hint ? `<span class="hint">${c.hint}</span>` : ''}`;
        b.onclick = () => closeDialog(i);
        el['dialog-choices'].appendChild(b);
        void i;
      });
      el['dialog-progress'].textContent = '';
      el.dialog.classList.remove('hidden');
    });
  }

  function closeDialog(value = null) {
    el.dialog.classList.add('hidden');
    if (dialogResolve) {
      const fn = dialogResolve;
      dialogResolve = null;
      fn(value);
    }
  }

  // ------------------------------------------------------------------ quiz
  function showQuiz(quiz) {
    return new Promise((resolve) => {
      let index = 0;
      let correct = 0;
      const total = quiz.qs.length;
      const render = () => {
        const q = quiz.qs[index];
        el['dialog-title'].textContent = `${quiz.subject} POP QUIZ`;
        el['dialog-sub'].textContent = `${index + 1} / ${total}`;
        el['dialog-text'].textContent = '';
        el['dialog-progress'].textContent = `Grade ${Math.round(School.letter(0))} · answer to keep your cover`;
        el['dialog-choices'].innerHTML = '';
        const qEl = document.createElement('div');
        qEl.className = 'quiz-q';
        qEl.textContent = q.q;
        el['dialog-choices'].appendChild(qEl);
        q.options.forEach((opt, i) => {
          const b = document.createElement('button');
          b.className = 'quiz-opt';
          b.textContent = opt;
          b.onclick = () => {
            const right = i === q.correct;
            if (right) correct += 1;
            b.classList.add(right ? 'correct' : 'wrong');
            [...el['dialog-choices'].querySelectorAll('button')].forEach((x) => { x.disabled = true; });
            setTimeout(() => {
              index += 1;
              if (index >= total) {
                el.dialog.classList.add('hidden');
                resolve({ correct, total });
              } else {
                render();
              }
            }, right ? 380 : 700);
          };
          el['dialog-choices'].appendChild(b);
        });
        el.dialog.classList.remove('hidden');
      };
      render();
    });
  }

  // ----------------------------------------------------------------- phone
  function openPhone(state, handlers = {}) {
    phoneState = state;
    phoneHandlers = handlers;
    el.phone.classList.remove('hidden');
    el['phone-time'].textContent = formatClock(state.minutes);
    renderPhone();
  }

  function closePhone() {
    el.phone.classList.add('hidden');
  }

  function isPhoneOpen() {
    return !el.phone.classList.contains('hidden');
  }

  function refreshPhone(state) {
    if (state) phoneState = state;
    if (isPhoneOpen()) renderPhone();
  }

  function renderPhone() {
    if (!phoneState) return;
    const s = phoneState;
    const body = el['phone-body'];
    const tier = repTier(s.rep);
    const avg = School.average(s);
    if (phoneTab === 'status') {
      body.innerHTML = `
        <h4>${s.student.name}</h4>
        <div class="row"><span>Level</span><b>${s.level} · ${Math.round((s.xp / xpForLevel(s.level)) * 100)}% to next</b></div>
        <div class="row"><span>Reputation</span><b>${s.rep} · ${tier.name}</b></div>
        <div class="row"><span>Public trust</span><b>${Math.round(s.trust)}%</b></div>
        <div class="row"><span>Suspicion</span><b>${Math.round(s.suspicion)}%</b></div>
        <div class="row"><span>Cash</span><b>${money(s.cash)}</b></div>
        <div class="row"><span>School average</span><b>${Math.round(avg)}% (${School.letter(avg)})</b></div>
        <div class="row"><span>Crimes stopped</span><b>${s.stats.crimes}</b></div>
        <div class="row"><span>Hostages rescued</span><b>${s.stats.rescues}</b></div>
        <div class="row"><span>Days lived</span><b>${s.stats.daysPlayed}</b></div>
        <div class="row"><span>Rank</span><b>${heroRank(s).grade} · ${heroRank(s).title}</b></div>`;
    } else if (phoneTab === 'school') {
      const rep = School.dayReport(s);
      body.innerHTML = `
        <h4>Northgate High</h4>
        <div class="card">
          <h5>Report card</h5>
          ${SUBJECTS.map((sub) => `<div class="grade"><span>${sub}</span><b>${Math.round(s.school.grades[sub])} · ${School.letter(s.school.grades[sub])}</b></div>`).join('')}
          <div class="row"><span>GPA</span><b>${rep.gpa}</b></div>
        </div>
        <div class="card">
          <h5>Today</h5>
          <div class="row"><span>Classes attended</span><b>${rep.attended} / ${rep.total}</b></div>
          <div class="row"><span>Missed</span><b>${rep.missed}</b></div>
          <div class="row"><span>Quizzes</span><b>${s.school.quizzes}</b></div>
          <div class="row"><span>Homework</span><b>${s.school.homework} / 3</b></div>
          <div class="row"><span>Perfect days</span><b>${s.school.perfectDays}</b></div>
        </div>
        <p style="font-size:11.5px;color:#8fa6b8;line-height:1.5">Sit at a desk during a period for a pop quiz. Miss a bell and Suspicion climbs.</p>`;
    } else if (phoneTab === 'powers') {
      const unlocked = unlockedPowers(s);
      body.innerHTML = `
        <h4>Powers</h4>
        ${POWERS.map((p) => `
          <div class="skill">
            <div class="s-icon">${p.icon}</div>
            <div class="s-body">
              <div class="s-name">${p.name} ${unlocked.includes(p.id) ? '' : `<span style="color:#ff9b9b">· LV ${p.level}</span>`}</div>
              <div class="s-desc">${p.desc}</div>
            </div>
          </div>`).join('')}
        <h4 style="margin-top:16px">Skill points: ${s.skillPoints}</h4>
        ${SKILLS.map((sk) => {
          const rank = skillRank(s, sk.id);
          return `
          <div class="skill">
            <div class="s-icon">${sk.icon}</div>
            <div class="s-body">
              <div class="s-name">${sk.name} · rank ${rank}/${sk.max}</div>
              <div class="s-desc">${sk.desc}</div>
              <div class="pip-row">${Array.from({ length: sk.max }, (_, i) => `<span class="pip ${i < rank ? 'on' : ''}"></span>`).join('')}</div>
            </div>
            <button data-act="skill" data-id="${sk.id}" ${s.skillPoints < 1 || rank >= sk.max ? 'disabled' : ''}>+</button>
          </div>`;
        }).join('')}`;
    } else if (phoneTab === 'suits') {
      body.innerHTML = `
        <h4>Suits</h4>
        <div class="suit-grid">
          ${SUITS.map((suit) => {
            const open = suitUnlocked(s, suit);
            return `<div class="suit ${s.suitId === suit.id ? 'active' : ''} ${open ? '' : 'locked'}" data-act="suit" data-id="${suit.id}">
              <div class="swatch" style="background:linear-gradient(135deg, ${suit.suit}, ${suit.accent} 60%, ${suit.cape})"></div>
              <div class="s-name">${suit.name}</div>
              <div class="s-req">${open ? (s.suitId === suit.id ? 'EQUIPPED' : 'TAP TO EQUIP') : `LV ${suit.level} · ${suit.rep} REP`}</div>
            </div>`;
          }).join('')}
        </div>`;
    } else if (phoneTab === 'story') {
      const chapter = currentChapter(s);
      const chap = chapterProgress(s);
      const objs = objectives(s);
      body.innerHTML = `
        <h4>Chapter ${chap.chapter} / ${chap.total}${chapter ? ` · ${chapter.title}` : ''}</h4>
        ${chapter ? `<p style="font-size:12px;color:#9db4c6;line-height:1.5">${chapter.brief}</p>` : '<p style="font-size:12px;color:#9db4c6">The story is complete. Meridian is yours to patrol.</p>'}
        <div style="margin-top:12px">
          ${objs.map((o) => `<div class="story-step ${o.done ? 'done' : ''}"><span>${o.done ? '✔' : '▸'}</span><span>${o.text}</span></div>`).join('') || '<p style="font-size:12px;color:#8fa6b8">Freeplay: keep the streets safe.</p>'}
        </div>`;
    } else if (phoneTab === 'map') {
      body.innerHTML = '<h4>Meridian City</h4><canvas id="phone-map" width="360" height="360"></canvas><p style="font-size:11px;color:#8fa6b8;margin-top:8px">S · Northgate High &nbsp; H · Apartment 4B &nbsp; T · Meridian Tower</p>';
      drawPhoneMap(s);
    } else if (phoneTab === 'settings') {
      body.innerHTML = `
        <h4>Settings</h4>
        <div class="row"><span>Sound effects</span><button data-act="mute">${s.settings.sfx ? 'ON' : 'OFF'}</button></div>
        <div class="row"><span>Music</span><button data-act="music">${s.settings.music ? 'ON' : 'OFF'}</button></div>
        <div class="row"><span>Save game</span><button data-act="save">SAVE NOW</button></div>
        <div class="row"><span>Controls</span><button data-act="help">VIEW</button></div>
        <div class="row"><span>Back to title</span><button data-act="title">TITLE</button></div>
        <div class="row"><span>New game</span><button data-act="new">RESTART</button></div>
        <p style="font-size:11px;color:#8fa6b8;line-height:1.5;margin-top:14px">Saves live in this browser only. Use the title screen to continue later.</p>`;
    }
  }

  function drawPhoneMap(s) {
    const c = document.getElementById('phone-map');
    if (!c) return;
    const ctx = c.getContext('2d');
    const W = c.width;
    const H = c.height;
    const span = 560;
    const k = W / span;
    const ox = s.position.x - span / 2;
    const oz = s.position.z - span / 2;
    ctx.fillStyle = '#060d16';
    ctx.fillRect(0, 0, W, H);
    for (const b of city.blocks) {
      ctx.fillStyle = b.district === 'park' ? '#2f4a34' : '#1b2a3c';
      ctx.fillRect((b.minX - ox) * k, (b.minZ - oz) * k, (b.maxX - b.minX) * k, (b.maxZ - b.minZ) * k);
    }
    ctx.strokeStyle = 'rgba(140,170,195,0.4)';
    for (const rx of city.roads.xs) {
      ctx.beginPath(); ctx.moveTo((rx - ox) * k, 0); ctx.lineTo((rx - ox) * k, H); ctx.stroke();
    }
    for (const rz of city.roads.zs) {
      ctx.beginPath(); ctx.moveTo(0, (rz - oz) * k); ctx.lineTo(W, (rz - oz) * k); ctx.stroke();
    }
    const labelled = [
      [city.landmarks.school, 'S', '#ffd34a'],
      [city.landmarks.home, 'H', '#7dffb0'],
      [city.landmarks.tower, 'T', '#b56bff'],
      [city.landmarks.mall, 'M', '#ff7ab6'],
    ];
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    for (const [lm, label, color] of labelled) {
      if (!lm) continue;
      ctx.fillStyle = color;
      ctx.fillText(label, (lm.x - ox) * k, (lm.z - oz) * k + 5);
    }
    ctx.fillStyle = '#38f2ff';
    ctx.beginPath();
    ctx.arc((s.position.x - ox) * k, (s.position.z - oz) * k, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // ------------------------------------------------------------------ help
  function openHelp() {
    el.help.classList.remove('hidden');
  }

  function closeHelp() {
    el.help.classList.add('hidden');
  }

  // ------------------------------------------------------------- end cards
  function statGrid(target, stats) {
    target.innerHTML = stats.map((s) => `<div class="stat"><b>${s.value}</b><span>${s.label}</span></div>`).join('');
  }

  function showGameOver({ title, text, stats, onRetry, onTitle }) {
    el['gameover-title'].textContent = title;
    el['gameover-text'].textContent = text;
    statGrid(el['gameover-stats'], stats);
    el['btn-retry'].onclick = onRetry;
    el['btn-gameover-continue'].onclick = onTitle;
    el.gameover.classList.remove('hidden');
    el.hud.classList.add('hidden');
  }

  function showVictory({ text, stats, onFreeplay, onTitle }) {
    el['victory-text'].textContent = text;
    statGrid(el['victory-stats'], stats);
    el['btn-freeplay'].onclick = onFreeplay;
    el['btn-victory-title'].onclick = onTitle;
    el.victory.classList.remove('hidden');
    el.hud.classList.add('hidden');
  }

  function hideEndScreens() {
    el.gameover.classList.add('hidden');
    el.victory.classList.add('hidden');
    el.hud.classList.remove('hidden');
  }

  // ----------------------------------------------------------------- touch
  function setTouchVisible(v) {
    touchVisible = v;
    el.touch.classList.toggle('hidden', !v);
  }

  function init() {
    if (el.minimap) minimapCtx = el.minimap.getContext('2d');
    el['help-grid'].innerHTML = CONTROLS.map(([k, v]) => `<div class="c"><kbd>${k}</kbd><span>${v}</span></div>`).join('');
    el['btn-skip'].addEventListener('click', () => endCinema());
    el['cinema-video'].addEventListener('ended', () => endCinema());
    el['cinema-video'].addEventListener('error', () => endCinema());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (!el.phone.classList.contains('hidden')) closePhone();
        else if (!el.help.classList.contains('hidden')) closeHelp();
      }
    });
    el['help-close'].addEventListener('click', closeHelp);
    el['phone-close'].addEventListener('click', () => closePhone());
    el['touch-toggle'].addEventListener('click', () => setTouchVisible(!touchVisible));
    el['phone-tabs'].addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tab]');
      if (!btn) return;
      phoneTab = btn.dataset.tab;
      [...el['phone-tabs'].children].forEach((b) => b.classList.toggle('active', b === btn));
      renderPhone();
    });
    el['phone-body'].addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      const id = btn.dataset.id;
      if (act === 'skill' && phoneHandlers.buySkill) phoneHandlers.buySkill(id);
      if (act === 'suit' && phoneHandlers.equipSuit) phoneHandlers.equipSuit(id);
      if (act === 'save' && phoneHandlers.save) phoneHandlers.save();
      if (act === 'mute' && phoneHandlers.toggleMute) phoneHandlers.toggleMute();
      if (act === 'music' && phoneHandlers.toggleMusic) phoneHandlers.toggleMusic();
      if (act === 'new' && phoneHandlers.newGame) phoneHandlers.newGame();
      if (act === 'title' && phoneHandlers.title) phoneHandlers.title();
      if (act === 'help') openHelp();
    });
    el.powers.innerHTML = POWERS.map((p) => `
      <div class="power locked" data-power="${p.id}" title="${p.name} — ${p.desc}">
        <span class="ico">${p.icon}</span><span class="k">${p.name.split(' ')[0].slice(0, 5)}</span>
        <div class="cd"></div>
      </div>`).join('');
    powerSlots = [...el.powers.querySelectorAll('.power')];
  }

  init();

  return {
    el,
    setLoading, hideLoading, bindTitle, showTitle, hideTitle,
    playCinema, endCinema,
    setHUD, setObjectives, setAlerts, setPrompt, toast, banner, flash,
    drawMinimap, showDialog, closeDialog, showQuiz,
    openPhone, closePhone, refreshPhone, isPhoneOpen,
    openHelp, closeHelp, showGameOver, showVictory, hideEndScreens,
    setTouchVisible, statGrid, getTouchVisible: () => touchVisible,
    setCity: (c) => { city = c; },
  };
}
