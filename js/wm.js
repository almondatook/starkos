/* ============================================================
   StarkOS — оконный менеджер
   Создание окон, фокус, перетаскивание, ресайз,
   свернуть/развернуть/закрыть, кнопки на панели задач.
   ============================================================ */
'use strict';

const WM = (() => {
  const windows = new Map(); // id -> win
  let zTop = 100;
  let seq = 0;
  let cascade = 0;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function focus(win) {
    if (win.minimized) restore(win);
    windows.forEach(w => {
      w.el.classList.toggle('focused', w === win);
      w.taskBtn.classList.toggle('active', w === win);
    });
    win.el.style.zIndex = ++zTop;
  }

  function focused() {
    let top = null;
    windows.forEach(w => {
      if (!w.minimized && (!top || +w.el.style.zIndex > +top.el.style.zIndex)) top = w;
    });
    return top;
  }

  // смещение от центра окна до его кнопки на панели задач
  function deltaToTaskBtn(win) {
    const er = win.el.getBoundingClientRect();
    const br = win.taskBtn.getBoundingClientRect();
    return {
      dx: br.left + br.width / 2 - (er.left + er.width / 2),
      dy: br.top + br.height / 2 - (er.top + er.height / 2),
    };
  }

  function minimize(win) {
    if (win.minimized) return;
    win.minimized = true;
    win.el.classList.remove('focused');
    win.taskBtn.classList.remove('active');
    win.taskBtn.classList.add('minimized');

    // окно улетает в свою кнопку на панели задач
    const { dx, dy } = deltaToTaskBtn(win);
    win.el.style.transition = 'transform 0.22s ease, opacity 0.22s ease';
    win.el.style.transform = `translate(${dx}px, ${dy}px) scale(0.06)`;
    win.el.style.opacity = '0';
    win._minTimer = setTimeout(() => {
      win.el.classList.add('hidden');
      win.el.style.transition = win.el.style.transform = win.el.style.opacity = '';
    }, 230);

    const next = focused();
    if (next) focus(next);
  }

  function restore(win) {
    if (!win.minimized) return;
    clearTimeout(win._minTimer); // если кликнули, пока окно еще летело в кнопку
    win.minimized = false;
    win.el.classList.remove('hidden');
    win.taskBtn.classList.remove('minimized');

    // и вылетает обратно из кнопки
    const { dx, dy } = deltaToTaskBtn(win);
    win.el.style.transition = 'none';
    win.el.style.transform = `translate(${dx}px, ${dy}px) scale(0.06)`;
    win.el.style.opacity = '0';
    void win.el.offsetWidth; // фиксируем стартовое состояние
    win.el.style.transition = 'transform 0.22s ease, opacity 0.22s ease';
    win.el.style.transform = '';
    win.el.style.opacity = '';
    setTimeout(() => { win.el.style.transition = ''; }, 240);
  }

  function toggleMaximize(win) {
    if (win.el.classList.contains('maximized')) {
      win.el.classList.remove('maximized');
      Object.assign(win.el.style, win.prevRect);
    } else {
      win.prevRect = {
        left: win.el.style.left,
        top: win.el.style.top,
        width: win.el.style.width,
        height: win.el.style.height,
      };
      win.el.classList.add('maximized');
    }
    focus(win);
  }

  function close(win) {
    if (win.onClose) { try { win.onClose(); } catch (e) { console.error(e); } }
    windows.delete(win.id);
    win.taskBtn.remove();
    win.el.classList.add('closing');
    setTimeout(() => win.el.remove(), 160);
    const next = focused();
    if (next) focus(next);
  }

  function makeTaskButton(win) {
    const btn = document.createElement('button');
    btn.className = 'task-btn';
    btn.title = win.title;
    btn.innerHTML = `<span>${win.icon}</span><span class="task-label"></span>`;
    btn.querySelector('.task-label').textContent = win.title; // заголовок — только текстом
    btn.addEventListener('click', () => {
      if (win.minimized) { restore(win); focus(win); }
      else if (win.el.classList.contains('focused')) minimize(win);
      else focus(win);
    });
    document.getElementById('task-items').appendChild(btn);
    return btn;
  }

  function enableDrag(win, titlebar) {
    titlebar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('.win-btn')) return;
      if (win.el.classList.contains('maximized')) return;
      const dx = e.clientX - win.el.offsetLeft;
      const dy = e.clientY - win.el.offsetTop;
      titlebar.setPointerCapture(e.pointerId);

      const onMove = (ev) => {
        const w = win.el.offsetWidth;
        win.el.style.left = clamp(ev.clientX - dx, -w + 80, window.innerWidth - 80) + 'px';
        win.el.style.top = clamp(ev.clientY - dy, 0, window.innerHeight - 90) + 'px';
      };
      const onUp = () => {
        titlebar.removeEventListener('pointermove', onMove);
        titlebar.removeEventListener('pointerup', onUp);
      };
      titlebar.addEventListener('pointermove', onMove);
      titlebar.addEventListener('pointerup', onUp);
    });

    titlebar.addEventListener('dblclick', (e) => {
      if (e.target.closest('.win-btn')) return;
      toggleMaximize(win);
    });
  }

  function enableResize(win, resizer) {
    resizer.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      focus(win);
      const startW = win.el.offsetWidth;
      const startH = win.el.offsetHeight;
      const sx = e.clientX, sy = e.clientY;
      resizer.setPointerCapture(e.pointerId);

      const onMove = (ev) => {
        win.el.style.width = Math.max(280, startW + ev.clientX - sx) + 'px';
        win.el.style.height = Math.max(180, startH + ev.clientY - sy) + 'px';
        if (win.onResize) win.onResize();
      };
      const onUp = () => {
        resizer.removeEventListener('pointermove', onMove);
        resizer.removeEventListener('pointerup', onUp);
      };
      resizer.addEventListener('pointermove', onMove);
      resizer.addEventListener('pointerup', onUp);
    });
  }

  /**
   * Создает окно.
   * opts: { title, icon, width, height, x, y, content(bodyEl, win), onClose }
   * content наполняет тело окна; win.onClose / win.onResize — хуки приложения.
   */
  function create(opts) {
    const id = 'win-' + (++seq);
    const desktop = document.getElementById('desktop');

    const width = Math.min(opts.width || 560, window.innerWidth - 24);
    const height = Math.min(opts.height || 400, window.innerHeight - 74);
    const baseX = (window.innerWidth - width) / 2;
    const baseY = (window.innerHeight - 50 - height) / 2.4;
    const off = (cascade++ % 7) * 28;

    const el = document.createElement('div');
    el.className = 'window';
    el.style.width = width + 'px';
    el.style.height = height + 'px';
    el.style.left = clamp((opts.x ?? baseX + off), 0, window.innerWidth - width / 2) + 'px';
    el.style.top = clamp((opts.y ?? baseY + off), 0, window.innerHeight - 140) + 'px';

    el.innerHTML = `
      <div class="titlebar">
        <span class="tb-icon">${opts.icon || '◈'}</span>
        <span class="tb-title"></span>
        <button class="win-btn wb-min" title="Свернуть">
          <svg viewBox="0 0 12 12"><line x1="1" y1="6" x2="11" y2="6" stroke="currentColor" stroke-width="1.4"/></svg>
        </button>
        <button class="win-btn wb-max" title="Развернуть">
          <svg viewBox="0 0 12 12"><rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>
        </button>
        <button class="win-btn wb-close" title="Закрыть">
          <svg viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
        </button>
      </div>
      <div class="win-body"></div>
      <div class="resizer"></div>`;
    el.querySelector('.tb-title').textContent = opts.title;

    const win = {
      id,
      el,
      title: opts.title,
      icon: opts.icon || '◈',
      minimized: false,
      onClose: opts.onClose || null,
      onResize: null,
      close: () => close(win),
      setTitle(t) {
        win.title = t;
        el.querySelector('.tb-title').textContent = t;
        win.taskBtn.querySelector('.task-label').textContent = t;
        win.taskBtn.title = t;
      },
    };

    el.querySelector('.wb-min').addEventListener('click', () => minimize(win));
    el.querySelector('.wb-max').addEventListener('click', () => toggleMaximize(win));
    el.querySelector('.wb-close').addEventListener('click', () => close(win));
    el.addEventListener('pointerdown', () => focus(win), true);

    enableDrag(win, el.querySelector('.titlebar'));
    enableResize(win, el.querySelector('.resizer'));

    desktop.appendChild(el);
    win.taskBtn = makeTaskButton(win);
    windows.set(id, win);

    const body = el.querySelector('.win-body');
    if (opts.content) opts.content(body, win);

    focus(win);
    return win;
  }

  return { create, focus, minimize, close, windows };
})();
