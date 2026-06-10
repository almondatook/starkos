/* ============================================================
   StarkOS — приложения
   Заметки, Калькулятор, Терминал, Файлы (виртуальная ФС),
   Холст, Сапер, Настройки, О системе.
   ============================================================ */
'use strict';

/* ============================================================
   Виртуальная файловая система (localStorage)
   ============================================================ */
const FS = {
  KEY: 'starkos.fs',
  data: null,

  load() {
    try {
      this.data = JSON.parse(localStorage.getItem(this.KEY));
    } catch (e) { this.data = null; }
    if (!this.data || this.data.type !== 'dir') this.seed();
  },

  seed() {
    this.data = {
      type: 'dir',
      children: {
        'Документы': {
          type: 'dir',
          children: {
            'прочти меня.txt': {
              type: 'file',
              content: 'Добро пожаловать в StarkOS.\n\nЭто виртуальная файловая система — все хранится в localStorage твоего браузера. Создавай папки и файлы, открывай тексты двойным кликом, редактируй и сохраняй.\n\nДа, я знаю, что это гениально. Не благодари.',
            },
            'список дел.txt': {
              type: 'file',
              content: '1. Включить StarkOS\n2. Открыть Сапер «на пять минут»\n3. Потерять два часа\n4. Сказать, что работала',
            },
          },
        },
        'Проекты': { type: 'dir', children: {} },
        'Архив': { type: 'dir', children: {} },
      },
    };
    this.save();
  },

  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) {}
  },

  // путь — массив имен; возвращает узел-папку или null
  resolve(path) {
    let node = this.data;
    for (const seg of path) {
      if (!node || node.type !== 'dir' || !node.children[seg]) return null;
      node = node.children[seg];
    }
    return node;
  },

  uniqueName(dir, base, ext = '') {
    let name = base + ext;
    let i = 2;
    while (dir.children[name]) name = `${base} ${i++}${ext}`;
    return name;
  },
};
FS.load();

/* ============================================================
   Заметки
   ============================================================ */
const NotesApp = {
  id: 'notes', name: 'Заметки', icon: '📝',
  launch() {
    WM.create({
      title: 'Заметки', icon: this.icon, width: 540, height: 420,
      content(body, win) {
        const KEY = 'starkos.notes';
        body.innerHTML = `
          <div class="app-toolbar">
            <button class="tool-btn" data-act="download">⤓ Скачать .txt</button>
            <button class="tool-btn" data-act="clear">Очистить</button>
            <div class="tool-spacer"></div>
          </div>
          <textarea class="notes-area" spellcheck="false" placeholder="Пиши здесь. Сохраняется само — у нас тут будущее."></textarea>
          <div class="notes-status">Готово</div>`;

        const area = body.querySelector('.notes-area');
        const status = body.querySelector('.notes-status');
        area.value = localStorage.getItem(KEY) || '';

        let timer = null;
        const updateStatus = () => {
          const len = area.value.length;
          status.textContent = `Сохранено · ${len} симв.`;
        };
        updateStatus();

        area.addEventListener('input', () => {
          status.textContent = 'Печатаешь…';
          clearTimeout(timer);
          timer = setTimeout(() => {
            try { localStorage.setItem(KEY, area.value); } catch (e) {}
            updateStatus();
          }, 400);
        });

        body.querySelector('[data-act="download"]').addEventListener('click', () => {
          const blob = new Blob([area.value], { type: 'text/plain;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'заметки.txt';
          a.click();
          URL.revokeObjectURL(a.href);
          toast('Файл «заметки.txt» скачан');
        });
        body.querySelector('[data-act="clear"]').addEventListener('click', () => {
          area.value = '';
          localStorage.setItem(KEY, '');
          updateStatus();
        });

        win.onClose = () => clearTimeout(timer);
        setTimeout(() => area.focus(), 50);
      },
    });
  },
};

/* ============================================================
   Текстовый редактор для файлов виртуальной ФС
   ============================================================ */
function openTextEditor(fileName, dirNode) {
  WM.create({
    title: fileName, icon: '📄', width: 560, height: 440,
    content(body, win) {
      body.innerHTML = `
        <div class="app-toolbar">
          <button class="tool-btn primary" data-act="save">💾 Сохранить</button>
          <div class="tool-spacer"></div>
          <span class="files-path"></span>
        </div>
        <textarea class="notes-area" spellcheck="false"></textarea>
        <div class="notes-status"></div>`;

      const area = body.querySelector('.notes-area');
      const status = body.querySelector('.notes-status');
      area.value = dirNode.children[fileName]?.content || '';
      status.textContent = 'Без изменений';

      area.addEventListener('input', () => { status.textContent = 'Есть несохраненные изменения'; });

      const save = () => {
        const node = dirNode.children[fileName];
        if (!node) { toast('Файл удален — сохранять некуда'); return; }
        node.content = area.value;
        FS.save();
        status.textContent = 'Сохранено';
        toast(`«${fileName}» сохранен`);
      };

      body.querySelector('[data-act="save"]').addEventListener('click', save);
      area.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
      });
    },
  });
}

/* ============================================================
   Калькулятор
   ============================================================ */
const CalcApp = {
  id: 'calc', name: 'Калькулятор', icon: '🧮',
  launch() {
    WM.create({
      title: 'Калькулятор', icon: this.icon, width: 320, height: 470,
      content(body) {
        body.innerHTML = `
          <div class="calc">
            <div class="calc-display">
              <div class="calc-expr"></div>
              <div class="calc-value">0</div>
            </div>
            <div class="calc-grid"></div>
          </div>`;

        const valueEl = body.querySelector('.calc-value');
        const exprEl = body.querySelector('.calc-expr');
        const grid = body.querySelector('.calc-grid');

        const KEYS = [
          ['C', 'fn'], ['±', 'fn'], ['%', 'fn'], ['÷', 'op'],
          ['7', ''], ['8', ''], ['9', ''], ['×', 'op'],
          ['4', ''], ['5', ''], ['6', ''], ['−', 'op'],
          ['1', ''], ['2', ''], ['3', ''], ['+', 'op'],
          ['⌫', 'fn'], ['0', ''], [',', ''], ['=', 'eq'],
        ];

        let display = '0', acc = null, op = null, fresh = true;

        const fmt = (n) => {
          if (!isFinite(n)) return 'Ошибка';
          // убираем хвосты двоичной арифметики
          const r = parseFloat(n.toPrecision(12));
          return String(r).replace('.', ',');
        };
        const toNum = () => parseFloat(display.replace(',', '.')) || 0;
        const calc = (a, b, o) => {
          switch (o) {
            case '+': return a + b;
            case '−': return a - b;
            case '×': return a * b;
            case '÷': return b === 0 ? Infinity : a / b;
          }
        };
        const render = () => {
          valueEl.textContent = display;
          valueEl.style.fontSize = display.length > 11 ? '21px' : '30px';
          exprEl.textContent = (acc !== null && op) ? `${fmt(acc)} ${op}` : '';
        };

        const press = (key) => {
          if (/\d/.test(key)) {
            if (fresh) { display = key; fresh = false; }
            else if (display.replace('-', '').replace(',', '').length < 13) {
              display = display === '0' ? key : display + key;
            }
          } else if (key === ',') {
            if (fresh) { display = '0,'; fresh = false; }
            else if (!display.includes(',')) display += ',';
          } else if (key === 'C') {
            display = '0'; acc = null; op = null; fresh = true;
          } else if (key === '⌫') {
            if (!fresh) {
              display = display.length > 1 ? display.slice(0, -1) : '0';
              if (display === '-' || display === '') display = '0';
            }
          } else if (key === '±') {
            if (display !== '0') display = display.startsWith('-') ? display.slice(1) : '-' + display;
          } else if (key === '%') {
            display = fmt(toNum() / 100); fresh = true;
          } else if (['+', '−', '×', '÷'].includes(key)) {
            if (op !== null && !fresh) {
              acc = calc(acc, toNum(), op);
              display = fmt(acc);
            } else if (acc === null) {
              acc = toNum();
            }
            op = key; fresh = true;
          } else if (key === '=') {
            if (op !== null) {
              const result = calc(acc, fresh ? acc : toNum(), op);
              display = fmt(result);
              acc = null; op = null; fresh = true;
            }
          }
          render();
        };

        KEYS.forEach(([key, cls]) => {
          const b = document.createElement('button');
          b.textContent = key;
          if (cls) b.className = cls;
          b.addEventListener('click', () => press(key));
          grid.appendChild(b);
        });
        render();
      },
    });
  },
};

/* ============================================================
   Терминал
   ============================================================ */
const TermApp = {
  id: 'term', name: 'Терминал', icon: '🖥️',
  launch() {
    WM.create({
      title: 'Терминал — tosh', icon: this.icon, width: 640, height: 420,
      content(body, win) {
        body.innerHTML = `
          <div class="term">
            <div class="term-out"></div>
            <div class="term-line">
              <span class="term-prompt"></span>
              <input class="term-input" spellcheck="false" autocomplete="off">
            </div>
          </div>`;

        const out = body.querySelector('.term-out');
        const input = body.querySelector('.term-input');
        const promptEl = body.querySelector('.term-prompt');
        const user = () => Settings.get('user'); // Settings объявлен в main.js — к моменту запуска уже есть
        const promptStr = () => `${user()}@starkos:~$`;
        promptEl.textContent = promptStr();

        const history = [];
        let hIdx = -1;

        const print = (text, cls = '') => {
          const div = document.createElement('div');
          if (cls) div.className = cls;
          div.textContent = text;
          out.appendChild(div);
          out.scrollTop = out.scrollHeight;
        };

        const NEOFETCH = [
          '      .--=--.        ',
          '    /  .---.  \\      OS:      StarkOS 2.0 «Mark II»',
          '   |  ( (o) )  |     Ядро:    дуговой реактор v3.0',
          '    \\  \'---\'  /      Шелл:    tosh 1.0',
          '      \'--=--\'        Палитра: темное стекло',
        ];

        const CMDS = {
          help: () => print(
            'Доступные команды:\n' +
            '  help      — этот список (ты уже справилась)\n' +
            '  about     — о системе\n' +
            '  neofetch  — красивая визитка\n' +
            '  date      — дата и время\n' +
            '  whoami    — кто ты\n' +
            '  echo …    — повторить текст\n' +
            '  ls        — файлы в корне системы\n' +
            '  snake     — выпустить змею\n' +
            '  jarvis    — позвать дворецкого\n' +
            '  bsod      — не надо\n' +
            '  clear     — очистить экран\n' +
            '  reboot    — перезагрузка\n' +
            '  exit      — закрыть терминал', 't-dim'),
          about: () => print('StarkOS 2.0 «Mark II» — операционная система для тех, кто перерос форточки. Теперь со змеей, синтезатором и голубым экраном. Прогресс не остановить.'),
          neofetch: () => {
            print(NEOFETCH.join('\n'));
            print(`Пользователь: ${user()}    Аптайм: ${Math.round((Date.now() - window.BOOT_TIME) / 60000)} мин`, 't-dim');
          },
          date: () => print(new Date().toLocaleString('ru-RU', { dateStyle: 'full', timeStyle: 'medium' })),
          whoami: () => print(`${user()} — владелица этой системы. Бывает и хуже.`),
          ls: () => {
            const names = Object.entries(FS.data.children)
              .map(([n, node]) => node.type === 'dir' ? n + '/' : n);
            print(names.length ? names.join('\n') : '(пусто)');
          },
          jarvis: () => print('ДЖАРВИС недоступен. Он уволился, когда узнал, что работает в браузере.'),
          snake: () => { SnakeApp.launch(); print('Змея выпущена. Удачи.'); },
          bsod: () => showBSOD('Команда bsod в терминале. Сама виновата.'),
          clear: () => { out.innerHTML = ''; },
          reboot: () => location.reload(),
          exit: () => win.close(),
        };

        const run = (line) => {
          const echo = document.createElement('div');
          const p = document.createElement('span');
          p.className = 't-cmd';
          p.textContent = promptStr() + ' ';
          echo.appendChild(p);
          echo.appendChild(document.createTextNode(line));
          out.appendChild(echo);

          const [cmd, ...rest] = line.trim().split(/\s+/);
          if (!cmd) return;
          if (cmd === 'echo') { print(rest.join(' ')); }
          else if (CMDS[cmd]) { CMDS[cmd](); }
          else { print(`Команда не найдена: ${cmd}. Набери help — для гениев тоже работает.`, 't-dim'); }
          out.scrollTop = out.scrollHeight;
        };

        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            const line = input.value;
            if (line.trim()) { history.push(line); hIdx = history.length; }
            input.value = '';
            run(line);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (hIdx > 0) { hIdx--; input.value = history[hIdx]; }
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (hIdx < history.length - 1) { hIdx++; input.value = history[hIdx]; }
            else { hIdx = history.length; input.value = ''; }
          }
        });

        body.querySelector('.term').addEventListener('click', () => input.focus());
        print('StarkOS tosh 1.0 — печатай help, не стесняйся.', 't-dim');
        setTimeout(() => input.focus(), 50);
      },
    });
  },
};

/* ============================================================
   Файлы
   ============================================================ */
const FilesApp = {
  id: 'files', name: 'Файлы', icon: '📁',
  launch() {
    WM.create({
      title: 'Файлы', icon: this.icon, width: 680, height: 460,
      content(body) {
        body.innerHTML = `
          <div class="app-toolbar">
            <button class="tool-btn" data-act="up" title="Вверх">↑ Вверх</button>
            <div class="tool-sep"></div>
            <button class="tool-btn" data-act="newdir">+ Папка</button>
            <button class="tool-btn" data-act="newfile">+ Файл</button>
            <button class="tool-btn" data-act="rename" disabled>Переименовать</button>
            <button class="tool-btn" data-act="delete" disabled>Удалить</button>
            <div class="tool-spacer"></div>
            <span class="files-path"></span>
          </div>
          <div class="files-grid"></div>`;

        const grid = body.querySelector('.files-grid');
        const pathEl = body.querySelector('.files-path');
        const btn = (a) => body.querySelector(`[data-act="${a}"]`);

        let path = [];          // текущий путь (массив имен)
        let selected = null;    // имя выделенного элемента

        const dir = () => FS.resolve(path) || FS.data;

        const select = (name) => {
          selected = name;
          grid.querySelectorAll('.fs-item').forEach(el =>
            el.classList.toggle('selected', el.dataset.name === name));
          btn('delete').disabled = !name;
          btn('rename').disabled = !name;
        };

        const render = () => {
          selected = null;
          btn('delete').disabled = true;
          btn('rename').disabled = true;
          btn('up').disabled = path.length === 0;
          pathEl.textContent = '/' + path.join('/');
          grid.innerHTML = '';

          const entries = Object.entries(dir().children)
            .sort((a, b) =>
              (a[1].type === b[1].type) ? a[0].localeCompare(b[0], 'ru') : (a[1].type === 'dir' ? -1 : 1));

          if (!entries.length) {
            const empty = document.createElement('div');
            empty.className = 'files-empty';
            empty.textContent = 'Пусто. Идеальный порядок — или прокрастинация, тебе виднее.';
            grid.appendChild(empty);
            return;
          }

          for (const [name, node] of entries) {
            const item = document.createElement('button');
            item.className = 'fs-item';
            item.dataset.name = name;
            const glyph = document.createElement('span');
            glyph.className = 'fi-glyph';
            glyph.textContent = node.type === 'dir' ? '📁' : '📄';
            const label = document.createElement('span');
            label.className = 'fi-name';
            label.textContent = name;
            item.append(glyph, label);

            item.addEventListener('click', () => select(name));
            item.addEventListener('dblclick', () => {
              if (node.type === 'dir') { path.push(name); render(); }
              else openTextEditor(name, dir());
            });
            grid.appendChild(item);
          }
        };

        btn('up').addEventListener('click', () => { if (path.length) { path.pop(); render(); } });

        btn('newdir').addEventListener('click', () => {
          const name = FS.uniqueName(dir(), 'Новая папка');
          dir().children[name] = { type: 'dir', children: {} };
          FS.save(); render(); select(name);
        });

        btn('newfile').addEventListener('click', () => {
          const name = FS.uniqueName(dir(), 'Новый файл', '.txt');
          dir().children[name] = { type: 'file', content: '' };
          FS.save(); render(); select(name);
        });

        btn('delete').addEventListener('click', () => {
          if (!selected) return;
          const name = selected;
          delete dir().children[name];
          FS.save(); render();
          toast(`Удалено: «${name}». Корзины нет, у нас тут без сантиментов.`);
        });

        btn('rename').addEventListener('click', () => {
          if (!selected) return;
          const item = grid.querySelector(`.fs-item[data-name="${CSS.escape(selected)}"]`);
          if (!item) return;
          const label = item.querySelector('.fi-name');
          const oldName = selected;
          const input = document.createElement('input');
          input.className = 'text-input';
          input.style.cssText = 'width:100%;font-size:11.5px;padding:3px 6px;text-align:center;';
          input.value = oldName;
          label.replaceWith(input);
          input.focus();
          input.select();

          const commit = () => {
            const newName = input.value.trim();
            if (newName && newName !== oldName && !dir().children[newName]) {
              dir().children[newName] = dir().children[oldName];
              delete dir().children[oldName];
              FS.save();
            }
            render();
          };
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') render();
          });
          input.addEventListener('blur', commit);
        });

        render();
      },
    });
  },
};

/* ============================================================
   Холст
   ============================================================ */
const PaintApp = {
  id: 'paint', name: 'Холст', icon: '🎨',
  launch() {
    WM.create({
      title: 'Холст', icon: this.icon, width: 760, height: 520,
      content(body, win) {
        const COLORS = ['#e2e8f0', '#38bdf8', '#4ade80', '#facc15', '#fb923c', '#f87171', '#c084fc', '#0b1120'];
        const BG = '#0b1120';

        body.innerHTML = `
          <div class="app-toolbar">
            <span style="font-size:12px;color:var(--text-dim)">Цвет:</span>
            <span class="paint-colors" style="display:flex;gap:6px;"></span>
            <div class="tool-sep"></div>
            <span style="font-size:12px;color:var(--text-dim)">Кисть:</span>
            <input type="range" class="size-range" min="1" max="40" value="4">
            <div class="tool-sep"></div>
            <button class="tool-btn" data-act="eraser">Ластик</button>
            <button class="tool-btn" data-act="clear">Очистить</button>
            <div class="tool-spacer"></div>
            <button class="tool-btn primary" data-act="save">⤓ PNG</button>
          </div>
          <div class="paint-wrap"><canvas></canvas></div>`;

        const wrap = body.querySelector('.paint-wrap');
        const canvas = body.querySelector('canvas');
        const ctx = canvas.getContext('2d');
        const colorsRow = body.querySelector('.paint-colors');

        let color = COLORS[1];
        let size = 4;
        let eraser = false;
        let drawing = false;

        COLORS.forEach((c, i) => {
          const dot = document.createElement('button');
          dot.className = 'color-dot' + (i === 1 ? ' active' : '');
          dot.style.background = c;
          dot.title = c;
          dot.addEventListener('click', () => {
            color = c; eraser = false;
            body.querySelector('[data-act="eraser"]').classList.remove('primary');
            colorsRow.querySelectorAll('.color-dot').forEach(d => d.classList.remove('active'));
            dot.classList.add('active');
          });
          colorsRow.appendChild(dot);
        });

        const fit = () => {
          const w = wrap.clientWidth, h = wrap.clientHeight;
          if (w === canvas.width && h === canvas.height) return;
          if (!w || !h) return;
          // сохраняем нарисованное при ресайзе окна
          const snap = document.createElement('canvas');
          snap.width = canvas.width || 1;
          snap.height = canvas.height || 1;
          snap.getContext('2d').drawImage(canvas, 0, 0);
          canvas.width = w;
          canvas.height = h;
          ctx.fillStyle = BG;
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(snap, 0, 0);
        };

        const ro = new ResizeObserver(fit);
        ro.observe(wrap);
        win.onClose = () => ro.disconnect();
        requestAnimationFrame(fit);

        const pos = (e) => {
          const r = canvas.getBoundingClientRect();
          return [e.clientX - r.left, e.clientY - r.top];
        };

        canvas.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          drawing = true;
          canvas.setPointerCapture(e.pointerId);
          ctx.beginPath();
          ctx.lineCap = ctx.lineJoin = 'round';
          ctx.strokeStyle = eraser ? BG : color;
          ctx.lineWidth = eraser ? size * 2.5 : size;
          const [x, y] = pos(e);
          ctx.moveTo(x, y);
          ctx.lineTo(x + 0.01, y + 0.01); // точка при одиночном клике
          ctx.stroke();
        });
        canvas.addEventListener('pointermove', (e) => {
          if (!drawing) return;
          const [x, y] = pos(e);
          ctx.lineTo(x, y);
          ctx.stroke();
        });
        canvas.addEventListener('pointerup', () => { drawing = false; });

        body.querySelector('.size-range').addEventListener('input', (e) => { size = +e.target.value; });
        body.querySelector('[data-act="eraser"]').addEventListener('click', (e) => {
          eraser = !eraser;
          e.target.classList.toggle('primary', eraser);
        });
        body.querySelector('[data-act="clear"]').addEventListener('click', () => {
          ctx.fillStyle = BG;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        });
        body.querySelector('[data-act="save"]').addEventListener('click', () => {
          const a = document.createElement('a');
          a.href = canvas.toDataURL('image/png');
          a.download = 'холст.png';
          a.click();
          toast('Шедевр сохранен в PNG. Лувр подождет.');
        });
      },
    });
  },
};

/* ============================================================
   Сапер
   ============================================================ */
const MinesApp = {
  id: 'mines', name: 'Сапер', icon: '💣',
  launch() {
    WM.create({
      title: 'Сапер', icon: this.icon, width: 380, height: 500,
      content(body, win) {
        const W = 9, H = 9, MINES = 10;

        body.innerHTML = `
          <div class="mines-top">
            <span class="mines-counter" data-id="mines">010</span>
            <button class="mines-face">🙂</button>
            <span class="mines-counter" data-id="time">000</span>
          </div>
          <div class="mines-board"><div class="mines-grid"></div></div>`;

        const grid = body.querySelector('.mines-grid');
        grid.style.gridTemplateColumns = `repeat(${W}, 30px)`;
        const face = body.querySelector('.mines-face');
        const minesEl = body.querySelector('[data-id="mines"]');
        const timeEl = body.querySelector('[data-id="time"]');

        let cells, mined, opened, flagged, started, over, timer, seconds, flagsLeft;
        const pad = (n) => String(Math.max(0, n)).padStart(3, '0');
        const idx = (x, y) => y * W + x;
        const neighbors = (x, y) => {
          const res = [];
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && nx < W && ny >= 0 && ny < H) res.push([nx, ny]);
          }
          return res;
        };

        const stopTimer = () => { clearInterval(timer); timer = null; };
        win.onClose = stopTimer;

        const reset = () => {
          stopTimer();
          cells = []; mined = new Set(); opened = new Set(); flagged = new Set();
          started = false; over = false; seconds = 0; flagsLeft = MINES;
          face.textContent = '🙂';
          minesEl.textContent = pad(flagsLeft);
          timeEl.textContent = pad(0);
          grid.innerHTML = '';
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const c = document.createElement('button');
            c.className = 'mcell';
            c.addEventListener('click', () => open(x, y));
            c.addEventListener('contextmenu', (e) => { e.preventDefault(); flag(x, y); });
            grid.appendChild(c);
            cells.push(c);
          }
        };

        const placeMines = (sx, sy) => {
          const banned = new Set([idx(sx, sy), ...neighbors(sx, sy).map(([x, y]) => idx(x, y))]);
          while (mined.size < MINES) {
            const i = Math.floor(Math.random() * W * H);
            if (!banned.has(i)) mined.add(i);
          }
          timer = setInterval(() => {
            seconds = Math.min(999, seconds + 1);
            timeEl.textContent = pad(seconds);
          }, 1000);
        };

        const countAround = (x, y) =>
          neighbors(x, y).filter(([nx, ny]) => mined.has(idx(nx, ny))).length;

        const lose = (boomIdx) => {
          over = true;
          stopTimer();
          face.textContent = '💀';
          mined.forEach(i => {
            cells[i].classList.add('open');
            cells[i].textContent = '💣';
          });
          cells[boomIdx].classList.add('boom');
          toast('Бум. Зато красиво.');
        };

        const checkWin = () => {
          if (opened.size === W * H - MINES) {
            over = true;
            stopTimer();
            face.textContent = '😎';
            minesEl.textContent = pad(0);
            toast(`Поле разминировано за ${seconds} сек. Неплохо для человека.`);
          }
        };

        const open = (x, y) => {
          if (over) return;
          const i = idx(x, y);
          if (opened.has(i) || flagged.has(i)) return;
          if (!started) { started = true; placeMines(x, y); }
          if (mined.has(i)) { lose(i); return; }

          // заливка пустых областей
          const stack = [[x, y]];
          while (stack.length) {
            const [cx, cy] = stack.pop();
            const ci = idx(cx, cy);
            if (opened.has(ci) || mined.has(ci) || flagged.has(ci)) continue;
            opened.add(ci);
            const n = countAround(cx, cy);
            const el = cells[ci];
            el.classList.add('open');
            if (n > 0) { el.textContent = n; el.classList.add('n' + n); }
            else stack.push(...neighbors(cx, cy));
          }
          checkWin();
        };

        const flag = (x, y) => {
          if (over) return;
          const i = idx(x, y);
          if (opened.has(i)) return;
          if (flagged.has(i)) { flagged.delete(i); cells[i].textContent = ''; flagsLeft++; }
          else if (flagsLeft > 0) { flagged.add(i); cells[i].textContent = '🚩'; flagsLeft--; }
          minesEl.textContent = pad(flagsLeft);
        };

        face.addEventListener('click', reset);
        reset();
      },
    });
  },
};

/* ============================================================
   Настройки
   ============================================================ */
const SettingsApp = {
  id: 'settings', name: 'Настройки', icon: '⚙️',
  launch() {
    WM.create({
      title: 'Настройки', icon: this.icon, width: 580, height: 540,
      content(body) {
        const WALLS = [
          ['arc', 'Реактор', 'radial-gradient(ellipse at 30% 30%, #0c1b30, #04070d)'],
          ['ember', 'Пламя', 'radial-gradient(ellipse at 70% 25%, #2a130b, #070304)'],
          ['nebula', 'Туманность', 'radial-gradient(ellipse at 60% 35%, #1d1133, #050309)'],
          ['mono', 'Графит', 'radial-gradient(ellipse at 50% 30%, #1c2128, #060708)'],
          ['void', 'Пустота', '#020409'],
          ['iron', 'Старк', 'radial-gradient(circle at 50% 42%, rgba(56,189,248,.6) 0%, rgba(56,189,248,.14) 26%, #04070d 72%)'],
        ];
        const ACCENTS = [
          ['#38bdf8', '56, 189, 248'],
          ['#fb923c', '251, 146, 60'],
          ['#4ade80', '74, 222, 128'],
          ['#f472b6', '244, 114, 182'],
          ['#facc15', '250, 204, 21'],
          ['#a78bfa', '167, 139, 250'],
        ];

        body.innerHTML = `
          <div class="app-pad">
            <div class="set-section">
              <div class="set-title">Обои</div>
              <div class="wall-row"></div>
            </div>
            <div class="set-section">
              <div class="set-title">Цвет реактора</div>
              <div class="accent-row"></div>
            </div>
            <div class="set-section">
              <div class="set-title">Пользователь</div>
              <div class="set-row">
                <span>Имя:</span>
                <input class="text-input" data-id="username" maxlength="24">
                <button class="tool-btn primary" data-act="savename">Сохранить</button>
              </div>
              <div class="set-note">Имя видно в меню «Пуск» и в терминале.</div>
            </div>
            <div class="set-section">
              <div class="set-title">Система</div>
              <button class="danger-btn" data-act="reset">Сбросить все данные StarkOS</button>
              <div class="set-note">Удаляет заметки, файлы и настройки из localStorage. Безвозвратно — у нас тут не облако.</div>
            </div>
          </div>`;

        const wallRow = body.querySelector('.wall-row');
        WALLS.forEach(([id, label, css]) => {
          const b = document.createElement('button');
          b.className = 'wall-thumb' + (Settings.get('wall') === id ? ' active' : '');
          b.style.background = css;
          b.innerHTML = `<span></span>`;
          b.querySelector('span').textContent = label;
          b.addEventListener('click', () => {
            Settings.set('wall', id);
            wallRow.querySelectorAll('.wall-thumb').forEach(t => t.classList.remove('active'));
            b.classList.add('active');
          });
          wallRow.appendChild(b);
        });

        const accRow = body.querySelector('.accent-row');
        ACCENTS.forEach(([hex, rgb]) => {
          const b = document.createElement('button');
          b.className = 'accent-dot' + (Settings.get('accent') === hex ? ' active' : '');
          b.style.background = hex;
          b.addEventListener('click', () => {
            Settings.set('accent', hex, rgb);
            accRow.querySelectorAll('.accent-dot').forEach(d => d.classList.remove('active'));
            b.classList.add('active');
          });
          accRow.appendChild(b);
        });

        const nameInput = body.querySelector('[data-id="username"]');
        nameInput.value = Settings.get('user');
        body.querySelector('[data-act="savename"]').addEventListener('click', () => {
          const name = nameInput.value.trim() || 'Любочка';
          Settings.set('user', name);
          toast(`Привет, ${name}. Система тебя запомнила.`);
        });

        body.querySelector('[data-act="reset"]').addEventListener('click', (e) => {
          if (e.target.dataset.confirm) {
            Object.keys(localStorage)
              .filter(k => k.startsWith('starkos.'))
              .forEach(k => localStorage.removeItem(k));
            location.reload();
          } else {
            e.target.dataset.confirm = '1';
            e.target.textContent = 'Точно? Жми еще раз — и все в пыль';
            setTimeout(() => {
              e.target.dataset.confirm = '';
              e.target.textContent = 'Сбросить все данные StarkOS';
            }, 3000);
          }
        });
      },
    });
  },
};

/* ============================================================
   О системе
   ============================================================ */
const AboutApp = {
  id: 'about', name: 'О системе', icon: 'ℹ️',
  launch() {
    WM.create({
      title: 'О системе', icon: this.icon, width: 470, height: 470,
      content(body) {
        body.innerHTML = `
          <div class="about">
            <div class="reactor about-reactor">
              <svg viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" stroke-width="2.5" opacity=".3"/>
                <circle cx="50" cy="50" r="33" fill="none" stroke="currentColor" stroke-width="5" opacity=".65" stroke-dasharray="16 9"/>
                <circle cx="50" cy="50" r="21" fill="none" stroke="currentColor" stroke-width="2.5" opacity=".85"/>
                <circle cx="50" cy="50" r="10" fill="currentColor"/>
              </svg>
            </div>
            <div class="about-name">STARK<b>OS</b></div>
            <div class="about-ver">Версия 2.0 «Mark II» · сборка 2.0.0</div>
            <div class="about-specs">
              <div><b>Процессор:</b> дуговой реактор, 3.0 ГДж</div>
              <div><b>Память:</b> localStorage — сколько браузер выдаст</div>
              <div><b>Видео:</b> чистый CSS, никакого RTX</div>
              <div><b>Звук:</b> дуговой синтезатор, ни одного mp3</div>
              <div><b>Развлечения:</b> змея и сапер в одном пентхаусе</div>
              <div><b>Производитель:</b> Тони, в свободное от гениальности время</div>
              <div><b>Лицензия:</b> для Любочки — пожизненная</div>
            </div>
            <div style="margin-top:18px">
              <button class="tool-btn primary" data-act="upd">Проверить обновления</button>
            </div>
          </div>`;

        body.querySelector('[data-act="upd"]').addEventListener('click', () => {
          toast('Обновлений нет. Ты уже на лучшей версии — очевидно.');
        });
      },
    });
  },
};

/* ============================================================
   Реестр приложений
   ============================================================ */
const APPS = [NotesApp, CalcApp, TermApp, FilesApp, PaintApp, MinesApp, SettingsApp, AboutApp];
