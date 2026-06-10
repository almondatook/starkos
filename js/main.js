/* ============================================================
   StarkOS — рабочий стол, панель задач, «Пуск», загрузка
   ============================================================ */
'use strict';

window.BOOT_TIME = Date.now();

/* ============================================================
   Настройки (тема, обои, пользователь)
   ============================================================ */
const Settings = {
  KEY: 'starkos.settings',
  data: { v: 2, wall: 'iron', accent: '#38bdf8', accentRgb: '56, 189, 248', user: 'Любочка' },

  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) {}
    if (saved) Object.assign(this.data, saved);
    // миграция: с v2 дефолтные обои — «Старк».
    // Версию смотрим у сохраненного объекта: выбор, сделанный после апдейта, не трогаем.
    if (saved && (saved.v || 0) < 2) {
      this.data.v = 2;
      this.data.wall = 'iron';
      this.save();
    }
  },
  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) {}
  },
  get(k) { return this.data[k]; },
  set(k, v, rgb) {
    this.data[k] = v;
    if (k === 'accent' && rgb) this.data.accentRgb = rgb;
    this.save();
    this.apply();
  },
  apply() {
    const root = document.documentElement;
    root.style.setProperty('--accent', this.data.accent);
    root.style.setProperty('--accent-rgb', this.data.accentRgb);
    const desk = document.getElementById('desktop');
    desk.classList.remove('wall-ember', 'wall-nebula', 'wall-mono', 'wall-void', 'wall-iron');
    if (this.data.wall !== 'arc') desk.classList.add('wall-' + this.data.wall);
    document.getElementById('sm-username').textContent = this.data.user;
  },
};

/* ============================================================
   Уведомления
   ============================================================ */
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.getElementById('toasts').appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 350);
  }, 3400);
}

/* ============================================================
   Иконки рабочего стола
   ============================================================ */
function renderIcons() {
  const wrap = document.getElementById('icons');
  wrap.innerHTML = '';
  APPS.forEach(app => {
    const icon = document.createElement('button');
    icon.className = 'desk-icon';
    icon.innerHTML = `<span class="di-glyph">${app.icon}</span><span class="di-label"></span>`;
    icon.querySelector('.di-label').textContent = app.name;
    icon.addEventListener('click', (e) => {
      e.stopPropagation();
      wrap.querySelectorAll('.desk-icon').forEach(i => i.classList.remove('selected'));
      icon.classList.add('selected');
    });
    icon.addEventListener('dblclick', () => {
      icon.classList.remove('selected');
      app.launch();
    });
    wrap.appendChild(icon);
  });
}

/* ============================================================
   Меню «Пуск»
   ============================================================ */
const StartMenu = {
  el: null,
  btn: null,

  init() {
    this.el = document.getElementById('start-menu');
    this.btn = document.getElementById('start-btn');

    const grid = document.getElementById('sm-apps');
    APPS.forEach(app => {
      const b = document.createElement('button');
      b.className = 'sm-app';
      b.innerHTML = `<span class="sa-glyph">${app.icon}</span><span class="sa-label"></span>`;
      b.querySelector('.sa-label').textContent = app.name;
      b.addEventListener('click', () => { this.close(); app.launch(); });
      grid.appendChild(b);
    });

    this.btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggle();
    });

    document.getElementById('btn-reboot').addEventListener('click', () => location.reload());
    document.getElementById('btn-off').addEventListener('click', () => {
      this.close();
      document.getElementById('off').classList.remove('hidden');
    });
    document.getElementById('power-on').addEventListener('click', () => location.reload());

    // клик мимо меню закрывает его
    document.addEventListener('mousedown', (e) => {
      if (!this.el.classList.contains('hidden') &&
          !e.target.closest('#start-menu') && !e.target.closest('#start-btn')) {
        this.close();
      }
    });
  },

  toggle() { this.el.classList.contains('hidden') ? this.open() : this.close(); },
  open() { this.el.classList.remove('hidden'); this.btn.classList.add('active'); },
  close() { this.el.classList.add('hidden'); this.btn.classList.remove('active'); },
};

/* ============================================================
   Контекстное меню рабочего стола
   ============================================================ */
const CtxMenu = {
  el: null,

  init() {
    this.el = document.getElementById('ctx-menu');

    document.getElementById('desktop').addEventListener('contextmenu', (e) => {
      if (e.target.closest('.window')) return; // внутри окон — родное меню браузера
      e.preventDefault();
      this.show(e.clientX, e.clientY);
    });

    document.addEventListener('mousedown', (e) => {
      if (!e.target.closest('#ctx-menu')) this.hide();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { this.hide(); StartMenu.close(); }
    });
  },

  items() {
    const wallNext = { arc: 'iron', iron: 'ember', ember: 'nebula', nebula: 'mono', mono: 'void', void: 'arc' };
    return [
      { icon: '🔄', label: 'Обновить', fn: () => { renderIcons(); toast('Рабочий стол обновлен. Стало ли лучше? Вопрос философский.'); } },
      'sep',
      { icon: '📝', label: 'Новая заметка', fn: () => NotesApp.launch() },
      { icon: '🖼️', label: 'Сменить обои', fn: () => Settings.set('wall', wallNext[Settings.get('wall')] || 'arc') },
      'sep',
      { icon: '⚙️', label: 'Настройки', fn: () => SettingsApp.launch() },
      { icon: 'ℹ️', label: 'О системе', fn: () => AboutApp.launch() },
      'sep',
      { icon: '🪦', label: 'Голубой экран (не нажимать)', fn: () => showBSOD('Тебе же сказали — не нажимать.') },
    ];
  },

  show(x, y) {
    this.el.innerHTML = '';
    this.items().forEach(item => {
      if (item === 'sep') {
        const s = document.createElement('div');
        s.className = 'ctx-sep';
        this.el.appendChild(s);
        return;
      }
      const b = document.createElement('button');
      b.className = 'ctx-item';
      b.innerHTML = `<span class="ci-icon">${item.icon}</span><span></span>`;
      b.querySelector('span:last-child').textContent = item.label;
      b.addEventListener('click', () => { this.hide(); item.fn(); });
      this.el.appendChild(b);
    });
    this.el.classList.remove('hidden');
    // не выпускаем меню за край экрана
    const r = this.el.getBoundingClientRect();
    this.el.style.left = Math.min(x, window.innerWidth - r.width - 8) + 'px';
    this.el.style.top = Math.min(y, window.innerHeight - r.height - 8) + 'px';
  },

  hide() { this.el.classList.add('hidden'); },
};

/* ============================================================
   Часы
   ============================================================ */
function startClock() {
  const timeEl = document.getElementById('clock-time');
  const dateEl = document.getElementById('clock-date');
  const tick = () => {
    const now = new Date();
    timeEl.textContent = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    dateEl.textContent = now.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
    // обновляемся на границе минуты — секунды все равно не показываем
    setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  };
  tick();
}

/* ============================================================
   Загрузка системы
   ============================================================ */
function bootSequence() {
  const fill = document.getElementById('boot-fill');
  const hint = document.getElementById('boot-hint');
  const steps = [
    [10, 'Инициализация дугового реактора…'],
    [34, 'Полировка стекла…'],
    [56, 'Прогрев синтезатора…'],
    [76, 'Калибровка сарказма…'],
    [92, 'Подъем рабочего стола…'],
    [100, 'Готово.'],
  ];
  let i = 0;
  const next = () => {
    if (i >= steps.length) {
      const boot = document.getElementById('boot');
      boot.classList.add('fading');
      setTimeout(() => {
        boot.classList.add('hidden');
        toast(`С возвращением, ${Settings.get('user')}. Реактор на полной мощности.`);
        // ?demo — сразу открыть витрину из пары приложений (?demo=mark2 — новинки)
        const demo = new URLSearchParams(location.search).get('demo');
        if (demo !== null) {
          if (demo === 'mark2') { PlayerApp.launch(); SnakeApp.launch(); }
          else if (demo === 'bsod') { showBSOD('Ты сама открыла эту ссылку.'); }
          else { TermApp.launch(); CalcApp.launch(); MinesApp.launch(); }
        }
      }, 620);
      return;
    }
    const [pct, text] = steps[i++];
    fill.style.width = pct + '%';
    hint.textContent = text;
    setTimeout(next, 420 + Math.random() * 280);
  };
  setTimeout(next, 300);
}

/* ============================================================
   Старт
   ============================================================ */
Settings.load();
// ?wall=iron — показать конкретные обои, не трогая сохраненный выбор
const wallParam = new URLSearchParams(location.search).get('wall');
if (['arc', 'iron', 'ember', 'nebula', 'mono', 'void'].includes(wallParam)) {
  Settings.data.wall = wallParam;
}
Settings.apply();
renderIcons();
StartMenu.init();
CtxMenu.init();
startClock();
bootSequence();

// снятие выделения иконок кликом по пустому месту
document.getElementById('desktop').addEventListener('click', (e) => {
  if (e.target.id === 'desktop') {
    document.querySelectorAll('.desk-icon').forEach(i => i.classList.remove('selected'));
  }
});
