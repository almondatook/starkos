/* ============================================================
   StarkOS Mark II — новые приложения
   Змейка, Плеер (дуговой синтезатор на WebAudio),
   Голубой экран гениальности.
   ============================================================ */
'use strict';

/* ============================================================
   Змейка
   ============================================================ */
const SnakeApp = {
  id: 'snake', name: 'Змейка', icon: '🐍',
  launch() {
    WM.create({
      title: 'Змейка', icon: this.icon, width: 410, height: 560,
      content(body, win) {
        const N = 21;          // клеток по стороне
        const CELL = 16;
        const BEST_KEY = 'starkos.snake.best';

        body.innerHTML = `
          <div class="snake-top">
            <span>Счет: <b data-id="score">0</b></span>
            <span class="t-dim" style="color:var(--text-dim)">Рекорд: <b data-id="best">0</b></span>
          </div>
          <div class="snake-board">
            <canvas width="${N * CELL}" height="${N * CELL}"></canvas>
            <div class="snake-overlay" data-id="overlay">
              <div class="so-big">🐍</div>
              <div>Стрелки или WASD — поехали.<br>Пробел — пауза.</div>
            </div>
          </div>
          <div class="snake-hint">Стены твердые. Хвост тоже. Остальное — детали.</div>`;

        const canvas = body.querySelector('canvas');
        const ctx = canvas.getContext('2d');
        const scoreEl = body.querySelector('[data-id="score"]');
        const bestEl = body.querySelector('[data-id="best"]');
        const overlay = body.querySelector('[data-id="overlay"]');

        let snake, dir, queue, food, score, dead, paused, started, timer;
        let best = +(localStorage.getItem(BEST_KEY) || 0);
        bestEl.textContent = best;

        const accent = () =>
          getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#38bdf8';

        const placeFood = () => {
          do {
            food = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) };
          } while (snake.some(s => s.x === food.x && s.y === food.y));
        };

        const reset = () => {
          snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
          dir = { x: 1, y: 0 };
          queue = [];
          score = 0; dead = false; paused = false; started = false;
          scoreEl.textContent = '0';
          placeFood();
          draw();
          showOverlay('🐍', 'Стрелки или WASD — поехали.<br>Пробел — пауза.');
        };

        const showOverlay = (big, html) => {
          overlay.querySelector('.so-big').textContent = big;
          overlay.children[1].innerHTML = html;
          overlay.classList.remove('hidden');
        };

        const draw = () => {
          const ac = accent();
          ctx.fillStyle = '#070c16';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          // едва заметная сетка
          ctx.strokeStyle = 'rgba(148,180,220,0.05)';
          ctx.lineWidth = 1;
          for (let i = 1; i < N; i++) {
            ctx.beginPath(); ctx.moveTo(i * CELL + 0.5, 0); ctx.lineTo(i * CELL + 0.5, canvas.height); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i * CELL + 0.5); ctx.lineTo(canvas.width, i * CELL + 0.5); ctx.stroke();
          }
          // еда
          ctx.save();
          ctx.shadowColor = '#fb923c';
          ctx.shadowBlur = 10;
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL / 2 - 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          // змейка
          ctx.save();
          ctx.shadowColor = ac;
          snake.forEach((s, i) => {
            ctx.shadowBlur = i === 0 ? 14 : 6;
            ctx.fillStyle = i === 0 ? '#e2e8f0' : ac;
            ctx.globalAlpha = i === 0 ? 1 : Math.max(0.45, 1 - i / snake.length);
            ctx.beginPath();
            ctx.roundRect(s.x * CELL + 1.5, s.y * CELL + 1.5, CELL - 3, CELL - 3, 4);
            ctx.fill();
          });
          ctx.restore();
        };

        const speed = () => Math.max(70, 140 - Math.floor(score / 5) * 8);

        const tick = () => {
          timer = setTimeout(tick, speed());
          if (!started || dead || paused) return;
          // авто-пауза, если окно потеряло фокус
          if (!win.el.classList.contains('focused') || win.minimized) {
            paused = true;
            showOverlay('⏸', 'Пауза. Окно потеряло фокус —<br>возвращайся и жми пробел.');
            return;
          }
          if (queue.length) dir = queue.shift();
          const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
          if (head.x < 0 || head.x >= N || head.y < 0 || head.y >= N ||
              snake.some(s => s.x === head.x && s.y === head.y)) {
            dead = true;
            if (score > best) {
              best = score;
              localStorage.setItem(BEST_KEY, best);
              bestEl.textContent = best;
              showOverlay('👑', `Новый рекорд: ${score}!<br>Enter — еще раз.`);
            } else {
              showOverlay('💀', `Счет: ${score}. Бывало и лучше.<br>Enter — еще раз.`);
            }
            return;
          }
          snake.unshift(head);
          if (head.x === food.x && head.y === food.y) {
            score++;
            scoreEl.textContent = score;
            placeFood();
          } else {
            snake.pop();
          }
          draw();
        };

        const DIRS = {
          ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
          ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
          ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
          ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
        };

        const onKey = (e) => {
          if (!win.el.classList.contains('focused') || win.minimized) return;
          if (DIRS[e.code]) {
            e.preventDefault();
            const d = DIRS[e.code];
            const last = queue.length ? queue[queue.length - 1] : dir;
            if (d.x === -last.x && d.y === -last.y) return; // разворот на 180 запрещен
            if (queue.length < 2) queue.push(d);
            if (!started) { started = true; overlay.classList.add('hidden'); }
            if (paused) { paused = false; overlay.classList.add('hidden'); }
          } else if (e.code === 'Space') {
            e.preventDefault();
            if (!started || dead) return;
            paused = !paused;
            if (paused) showOverlay('⏸', 'Пауза. Пробел — продолжить.');
            else overlay.classList.add('hidden');
          } else if (e.code === 'Enter' && dead) {
            reset();
          }
        };

        document.addEventListener('keydown', onKey);
        win.onClose = () => {
          clearTimeout(timer);
          document.removeEventListener('keydown', onKey);
        };

        reset();
        tick();
      },
    });
  },
};

/* ============================================================
   Дуговой синтезатор — движок (WebAudio, генеративные лупы)
   ============================================================ */
const Synth = {
  ctx: null, master: null, analyser: null, delay: null,
  buses: null, timer: null, playing: false,
  track: null, step: 0, nextTime: 0, volume: 0.7,

  CHORDS: { m: [0, 3, 7], M: [0, 4, 7], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11] },

  TRACKS: [
    {
      name: 'Дуга', sub: 'эмбиент из недр реактора', bpm: 60,
      prog: [[50, 'm'], [46, 'M'], [41, 'M'], [48, 'M']],
      drums: false, bassEvery: 16, arpEvery: 4, arpWave: 'triangle', padGain: 0.16,
    },
    {
      name: 'Пентхаус', sub: 'lo-fi для вида с последнего этажа', bpm: 76,
      prog: [[53, 'M7'], [52, 'm7'], [50, 'm7'], [48, 'M7']],
      drums: true, bassEvery: 8, arpEvery: 4, arpWave: 'triangle', padGain: 0.11,
    },
    {
      name: 'Неон', sub: 'синтвейв, ночь, скоростное шоссе', bpm: 104,
      prog: [[45, 'm'], [41, 'M'], [48, 'M'], [43, 'M']],
      drums: true, bassEvery: 2, arpEvery: 2, arpWave: 'square', padGain: 0.09,
    },
    {
      name: 'Полет Mark II', sub: 'для выхода из атмосферы', bpm: 128,
      prog: [[45, 'm'], [45, 'm'], [41, 'M'], [43, 'M']],
      drums: true, bassEvery: 2, arpEvery: 1, arpWave: 'square', padGain: 0.08,
    },
  ],

  ensure() {
    if (this.ctx) return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.master.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // шины инструментов — чтобы глушить все разом при переключении
    this.buses = {};
    for (const name of ['drum', 'bass', 'arp', 'pad']) {
      const g = ctx.createGain();
      g.connect(this.master);
      this.buses[name] = g;
    }

    // дилей для арпеджио — космос за дешево
    this.delay = ctx.createDelay(1);
    this.delay.delayTime.value = 0.28;
    const fb = ctx.createGain(); fb.gain.value = 0.3;
    this.delay.connect(fb); fb.connect(this.delay);
    const wet = ctx.createGain(); wet.gain.value = 0.4;
    this.delay.connect(wet); wet.connect(this.master);
  },

  hz(m) { return 440 * Math.pow(2, (m - 69) / 12); },

  blip(type, midi, t, attack, decay, peak, bus, detune = 0, filterHz = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = this.hz(midi);
    o.detune.value = detune;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    let head = o;
    if (filterHz) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterHz;
      o.connect(f); head = f;
    }
    head.connect(g); g.connect(bus);
    o.start(t); o.stop(t + attack + decay + 0.1);
    return g;
  },

  kick(t) {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g); g.connect(this.buses.drum);
    o.start(t); o.stop(t + 0.3);
  },

  hat(t) {
    const len = 0.05;
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f); f.connect(g); g.connect(this.buses.drum);
    src.start(t);
  },

  scheduleStep(s, t) {
    const tr = this.track;
    const beat = s % 16;
    const bar = Math.floor(s / 16) % tr.prog.length;
    const [root, type] = tr.prog[bar];
    const chord = this.CHORDS[type].map(i => root + i);
    const tick = 60 / tr.bpm / 4;

    if (tr.drums) {
      if (beat % 4 === 0) this.kick(t);
      if (tr.bpm >= 120 ? beat % 2 === 1 : beat % 4 === 2) this.hat(t);
    }
    if (beat % tr.bassEvery === 0) {
      this.blip('sawtooth', root - 12, t, 0.01, tick * tr.bassEvery * 0.8, 0.42, this.buses.bass, 0, 320);
    }
    if (beat % tr.arpEvery === 0) {
      const idx = Math.floor(s / tr.arpEvery) % chord.length;
      const g = this.blip(tr.arpWave, chord[idx] + 12, t, 0.01, 0.32, 0.15, this.buses.arp);
      g.connect(this.delay); // посылаем в дилей
    }
    if (beat === 0) {
      const barDur = tick * 16;
      for (const n of chord) {
        this.blip('sawtooth', n, t, barDur * 0.3, barDur * 0.9, tr.padGain, this.buses.pad, -7, 850);
        this.blip('sawtooth', n, t, barDur * 0.3, barDur * 0.9, tr.padGain, this.buses.pad, 7, 850);
      }
    }
  },

  start(trackIdx) {
    this.ensure();
    this.stop(true);
    this.track = this.TRACKS[trackIdx];
    this.trackIdx = trackIdx;
    this.ctx.resume();
    // открываем шины
    for (const b of Object.values(this.buses)) {
      b.gain.cancelScheduledValues(this.ctx.currentTime);
      b.gain.setValueAtTime(1, this.ctx.currentTime);
    }
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.06;
    const tick = () => {
      const dur = 60 / this.track.bpm / 4;
      while (this.nextTime < this.ctx.currentTime + 0.3) {
        this.scheduleStep(this.step, this.nextTime);
        this.step++;
        this.nextTime += dur;
      }
    };
    tick();
    this.timer = setInterval(tick, 100);
    this.playing = true;
  },

  stop(soft) {
    clearInterval(this.timer);
    this.timer = null;
    this.playing = false;
    if (this.ctx && this.buses) {
      // мягко гасим шины, чтобы хвосты не торчали
      const t = this.ctx.currentTime;
      for (const b of Object.values(this.buses)) {
        b.gain.cancelScheduledValues(t);
        b.gain.setValueAtTime(b.gain.value, t);
        b.gain.linearRampToValueAtTime(soft ? 0 : 0.0001, t + 0.12);
      }
    }
  },

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  },
};

/* ============================================================
   Плеер
   ============================================================ */
const PlayerApp = {
  id: 'player', name: 'Плеер', icon: '🎧',
  launch() {
    WM.create({
      title: 'Плеер — дуговой синтезатор', icon: this.icon, width: 400, height: 560,
      content(body, win) {
        body.innerHTML = `
          <div class="player">
            <canvas class="pl-viz" width="352" height="120"></canvas>
            <div class="pl-title" data-id="title">—</div>
            <div class="pl-sub" data-id="sub">дуговой синтезатор · генеративный луп</div>
            <div class="pl-controls">
              <button class="pl-btn" data-act="prev" title="Предыдущий">⏮</button>
              <button class="pl-btn pl-play" data-act="play" title="Играть/пауза">▶</button>
              <button class="pl-btn" data-act="next" title="Следующий">⏭</button>
              <input type="range" class="size-range" data-id="vol" min="0" max="100" value="${Math.round(Synth.volume * 100)}" title="Громкость">
            </div>
            <div class="pl-list" data-id="list"></div>
            <div class="pl-note">Ни одного mp3. Все звуки синтезируются реактором на лету.</div>
          </div>`;

        const titleEl = body.querySelector('[data-id="title"]');
        const subEl = body.querySelector('[data-id="sub"]');
        const playBtn = body.querySelector('[data-act="play"]');
        const list = body.querySelector('[data-id="list"]');
        const viz = body.querySelector('.pl-viz');
        const vctx = viz.getContext('2d');

        let current = (Synth.playing && Synth.trackIdx != null) ? Synth.trackIdx : 0;
        let raf = null;

        const accent = () =>
          getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#38bdf8';

        const renderList = () => {
          list.innerHTML = '';
          Synth.TRACKS.forEach((tr, i) => {
            const b = document.createElement('button');
            b.className = 'pl-track' + (i === current ? ' active' : '');
            b.innerHTML = `<span class="plt-no">${String(i + 1).padStart(2, '0')}</span>
                           <span class="plt-meta"><span class="plt-name"></span><span class="plt-sub"></span></span>
                           <span class="plt-bpm">${tr.bpm} bpm</span>`;
            b.querySelector('.plt-name').textContent = tr.name;
            b.querySelector('.plt-sub').textContent = tr.sub;
            b.addEventListener('click', () => { current = i; play(); });
            list.appendChild(b);
          });
        };

        const sync = () => {
          const tr = Synth.TRACKS[current];
          titleEl.textContent = tr.name;
          subEl.textContent = tr.sub + ' · генеративный луп';
          playBtn.textContent = Synth.playing ? '⏸' : '▶';
          renderList();
        };

        const drawViz = () => {
          raf = requestAnimationFrame(drawViz);
          vctx.clearRect(0, 0, viz.width, viz.height);
          const ac = accent();
          if (Synth.analyser && Synth.playing) {
            const data = new Uint8Array(Synth.analyser.frequencyBinCount);
            Synth.analyser.getByteFrequencyData(data);
            const bars = 40;
            const bw = viz.width / bars;
            vctx.fillStyle = ac;
            for (let i = 0; i < bars; i++) {
              const v = data[Math.floor(i * data.length / bars / 1.6)] / 255;
              const h = Math.max(2, v * viz.height * 0.92);
              vctx.globalAlpha = 0.35 + v * 0.65;
              vctx.beginPath();
              vctx.roundRect(i * bw + 1.5, viz.height - h, bw - 3, h, 2);
              vctx.fill();
            }
            vctx.globalAlpha = 1;
          } else {
            // тихий режим — ровная линия с точкой-реактором
            vctx.strokeStyle = 'rgba(148,180,220,0.25)';
            vctx.beginPath();
            vctx.moveTo(0, viz.height / 2);
            vctx.lineTo(viz.width, viz.height / 2);
            vctx.stroke();
            vctx.fillStyle = ac;
            vctx.beginPath();
            vctx.arc(viz.width / 2, viz.height / 2, 4, 0, Math.PI * 2);
            vctx.fill();
          }
        };

        const play = () => { Synth.start(current); sync(); };

        playBtn.addEventListener('click', () => {
          if (Synth.playing) Synth.stop();
          else Synth.start(current);
          sync();
        });
        body.querySelector('[data-act="next"]').addEventListener('click', () => {
          current = (current + 1) % Synth.TRACKS.length;
          if (Synth.playing) play(); else sync();
        });
        body.querySelector('[data-act="prev"]').addEventListener('click', () => {
          current = (current + Synth.TRACKS.length - 1) % Synth.TRACKS.length;
          if (Synth.playing) play(); else sync();
        });
        body.querySelector('[data-id="vol"]').addEventListener('input', (e) => {
          Synth.setVolume(e.target.value / 100);
        });

        sync();
        drawViz();
        // закрытие окна останавливает музыку — без фоновых сюрпризов
        win.onClose = () => {
          cancelAnimationFrame(raf);
          Synth.stop();
        };
      },
    });
  },
};

/* ============================================================
   Голубой экран гениальности
   ============================================================ */
function showBSOD(reason) {
  if (document.getElementById('bsod')) return;
  const el = document.createElement('div');
  el.id = 'bsod';
  el.innerHTML = `
    <div class="bsod-inner">
      <div class="bsod-face">:(</div>
      <div class="bsod-text">
        Система столкнулась с непредвиденной гениальностью и прилегла отдохнуть.<br>
        Мы делаем вид, что собираем данные об ошибке.
      </div>
      <div class="bsod-progress">Сбор данных: <span data-id="pct">0</span>%</div>
      <div class="bsod-code">
        Код остановки: SLISHKOM_KRASIVO<br>
        Причина: <span data-id="reason"></span>
      </div>
      <div class="bsod-hint hidden" data-id="hint">Нажми любую клавишу — сделаем вид, что ничего не было.</div>
    </div>`;
  el.querySelector('[data-id="reason"]').textContent = reason || 'неизвестна, как обычно';
  document.body.appendChild(el);

  const pctEl = el.querySelector('[data-id="pct"]');
  let pct = 0;
  const timer = setInterval(() => {
    pct = Math.min(100, pct + 6 + Math.floor(Math.random() * 14));
    pctEl.textContent = pct;
    if (pct >= 100) {
      clearInterval(timer);
      el.querySelector('[data-id="hint"]').classList.remove('hidden');
    }
  }, 380);

  const out = () => location.reload();
  window.addEventListener('keydown', out, { once: true });
  el.addEventListener('click', out, { once: true });
}

/* ============================================================
   Регистрация в системе: после Сапера, перед Настройками
   ============================================================ */
APPS.splice(6, 0, SnakeApp, PlayerApp);
