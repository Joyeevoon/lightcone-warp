(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const STORE_KEY = 'lcw-state-v1';
  const W = 1024, H = 472;

  const DEFAULT_POS = {
    card:   { x: 0, y: 0,  s: 1 },
    splash: { x: 0, y: 22, s: 1.8 },
    nav:    { x: 0, y: 24, s: 1.25 },
  };
  const DEFAULTS = {
    poolName: '流光定影', poolTag: '光锥活动跃迁', timer: '16小时22分钟',
    desc1: '每10次跃迁必出4星或以上对象', desc2: '指定光锥出现概率提升',
    lcName: '献给明日的色彩', rarity: 5, extra: '未熄的星芒 x40',
    tickets: 70, jade: 178,
    pos: structuredClone(DEFAULT_POS),
  };

  let state = load();
  let imgURL = null, imgW = 0, imgH = 0;
  let curSlot = 'card';

  /* ---------------- 持久化 ---------------- */
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (s) return { ...structuredClone(DEFAULTS), ...s, pos: { ...structuredClone(DEFAULT_POS), ...(s.pos || {}) } };
    } catch (e) {}
    return structuredClone(DEFAULTS);
  }
  let saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} }, 200);
  }
  // 图片放 IndexedDB（只存在用户自己的浏览器里）
  const idb = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((res, rej) => {
        const r = indexedDB.open('lcw-db', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('img');
        r.onsuccess = () => { this.db = r.result; res(this.db); };
        r.onerror = () => rej(r.error);
      });
    },
    async get(k) { const db = await this.open(); return new Promise((res) => { const q = db.transaction('img').objectStore('img').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); },
    async set(k, v) { const db = await this.open(); return new Promise((res) => { const t = db.transaction('img', 'readwrite'); t.objectStore('img').put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); },
    async del(k) { const db = await this.open(); return new Promise((res) => { const t = db.transaction('img', 'readwrite'); t.objectStore('img').delete(k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); },
  };

  /* ---------------- 舞台缩放 ---------------- */
  let K = 1;
  const editor = $('#editor');
  let ROT = false;
  function fit() {
    const iw = innerWidth, ih = innerHeight, app = $('#app'), view = $('#view');
    // 竖着拿手机时，整个页面（含自定义面板）一起转成横屏
    ROT = ih > iw * 1.05;
    const LW = ROT ? ih : iw, LH = ROT ? iw : ih;
    Object.assign(app.style, ROT
      ? { width: LW + 'px', height: LH + 'px', left: (iw - LW) / 2 + 'px', top: (ih - LH) / 2 + 'px', transform: 'rotate(90deg)' }
      : { width: iw + 'px', height: ih + 'px', left: '0px', top: '0px', transform: 'none' });
    let vw = LW, left = 0;
    if (document.body.classList.contains('editing') && LW >= 640) {
      const ew = editor.offsetWidth || 0;
      vw = LW - ew; left = editor.classList.contains('left') ? ew : 0;
    }
    Object.assign(view.style, { width: vw + 'px', height: LH + 'px', left: left + 'px', top: '0px', transform: 'none' });
    K = Math.min(vw / W, LH / H);
    document.documentElement.style.setProperty('--k', K);
    layoutAll();
    if (coachOn) coachShow();
  }
  addEventListener('resize', fit);

  /* ---------------- 文案 ---------------- */
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function fitText(el, base, max, min = 8) {
    let size = base; el.style.fontSize = size + 'px';
    while (el.scrollWidth > max && size > min) { size -= 0.5; el.style.fontSize = size + 'px'; }
  }
  function renderText() {
    $$('[data-bind]').forEach((el) => { el.textContent = state[el.dataset.bind] ?? ''; });
    $$('[data-bind-html]').forEach((el) => { el.innerHTML = esc(state[el.dataset.bindHtml] ?? '').replace(/(\d+)/g, '<em>$1</em>'); });
    $$('[data-stars]').forEach((el) => { el.textContent = '✦'.repeat(+state.rarity || 5); });
    $('#ticketNum').textContent = state.tickets;
    $('#jadeNum').textContent = state.jade;
    document.title = `${state.poolName} · 光锥跃迁`;
    fitText($('.title span'), 23, 180, 12);
    fitText($('.lc-name'), 14.5, 128, 9);
    fitText($('.r-name'), 18, 230, 10);
    fitText($('.crumb b'), 14, 180, 9);
  }

  /* ---------------- 图片槽位 ---------------- */
  function layoutSlot(slotEl) {
    const img = $('.uimg', slotEl);
    if (!imgURL) return;
    const key = slotEl.dataset.slot;
    const p = state.pos[key] || DEFAULT_POS[key];
    const sw = slotEl.offsetWidth, sh = slotEl.offsetHeight;
    if (!sw || !sh || !imgW) return;
    const ar = imgW / imgH;
    let w, h;
    if (ar > sw / sh) { h = sh; w = h * ar; } else { w = sw; h = w / ar; }
    img.style.width = w + 'px'; img.style.height = h + 'px';
    const tx = (p.x / 100) * w * p.s, ty = (p.y / 100) * h * p.s;
    img.style.transform = `translate(-50%,-50%) translate(${tx}px,${ty}px) scale(${p.s})`;
  }
  function layoutAll() { $$('.slot').forEach(layoutSlot); }

  function applyImage() {
    $$('.slot').forEach((s) => {
      const img = $('.uimg', s);
      if (imgURL) { img.src = imgURL; s.classList.add('has'); } else { img.removeAttribute('src'); s.classList.remove('has'); }
    });
    const bg = $('#bgBanner');
    const bgi = $('.bgimg', bg);
    if (imgURL) { bgi.src = imgURL; bg.classList.add('has'); } else { bgi.removeAttribute('src'); bg.classList.remove('has'); }
    layoutAll();
  }
  function setImageBlob(blob) {
    return new Promise((res) => {
      if (imgURL) URL.revokeObjectURL(imgURL);
      if (!blob) { imgURL = null; imgW = imgH = 0; applyImage(); return res(); }
      const url = URL.createObjectURL(blob);
      const im = new Image();
      im.onload = () => { imgURL = url; imgW = im.naturalWidth; imgH = im.naturalHeight; applyImage(); res(); };
      im.onerror = () => { toast('这张图片读不出来，换一张试试'); res(); };
      im.src = url;
    });
  }
  async function handleFile(file) {
    if (!file || !file.type.startsWith('image/')) { toast('请选择图片文件'); return; }
    let blob = file;
    try {
      const bmp = await createImageBitmap(file);
      const MAX = 2000, sc = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
      const cx = cv.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(bmp, 0, 0, cv.width, cv.height);
      blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92)) || file;
    } catch (e) {}
    state.pos = structuredClone(DEFAULT_POS);
    save();
    await setImageBlob(blob);
    syncSliders();
    idb.set('main', blob).catch(() => {});
    toast('光锥立绘已更新');
  }

  /* ---------------- 编辑面板 ---------------- */
  function openEditor(open) {
    editor.classList.toggle('hidden', !open);
    document.body.classList.toggle('editing', open);
    markSel(); fit();
  }
  $('#editBtn').onclick = () => openEditor(editor.classList.contains('hidden'));
  $('#edClose').onclick = () => openEditor(false);
  $('#dockBtn').onclick = () => { editor.classList.toggle('left'); fit(); };

  $$('[data-field]').forEach((el) => {
    const k = el.dataset.field;
    el.value = state[k];
    el.addEventListener('input', () => {
      let v = el.value;
      if (k === 'tickets' || k === 'jade' || k === 'rarity') v = Math.max(0, parseInt(v || '0', 10) || 0);
      state[k] = v; save(); renderText();
    });
  });
  function syncFields() { $$('[data-field]').forEach((el) => { el.value = state[el.dataset.field]; }); }

  const sx = $('#posX'), sy = $('#posY'), ss = $('#posS');
  function syncSliders() {
    const p = state.pos[curSlot];
    sx.value = p.x; sy.value = p.y; ss.value = p.s;
    $('#posXo').textContent = Math.round(p.x); $('#posYo').textContent = Math.round(p.y); $('#posSo').textContent = p.s.toFixed(2) + '×';
  }
  function markSel() {
    $$('#banner .slot').forEach((s) => s.classList.toggle('sel', document.body.classList.contains('editing') && s.dataset.slot === curSlot));
    $$('#slotSeg button').forEach((b) => b.classList.toggle('on', b.dataset.slot === curSlot));
  }
  function selectSlot(k) { curSlot = k; markSel(); syncSliders(); }
  $$('#slotSeg button').forEach((b) => (b.onclick = () => selectSlot(b.dataset.slot)));
  [sx, sy, ss].forEach((r) => r.addEventListener('input', () => {
    const p = state.pos[curSlot];
    p.x = +sx.value; p.y = +sy.value; p.s = +ss.value;
    syncSliders(); layoutAll(); save();
  }));
  $('#resetPos').onclick = () => { state.pos[curSlot] = structuredClone(DEFAULT_POS[curSlot]); syncSliders(); layoutAll(); save(); };
  $('#removeImg').onclick = async () => { await idb.del('main').catch(() => {}); await setImageBlob(null); toast('已移除立绘'); };
  $('#resetAll').onclick = () => {
    const keepPos = state.pos;
    state = structuredClone(DEFAULTS); state.pos = keepPos;
    save(); syncFields(); renderText();
    toast('文案已恢复默认（图片保留）');
  };

  // 画面上直接拖动 / 滚轮缩放
  let drag = null;
  $$('#banner .slot').forEach((slot) => {
    slot.addEventListener('pointerdown', (e) => {
      if (!document.body.classList.contains('editing') || !imgURL) return;
      if (e.target.closest('[data-upload]')) return;
      e.preventDefault();
      selectSlot(slot.dataset.slot);
      const img = $('.uimg', slot);
      const p = state.pos[curSlot];
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, px: p.x, py: p.y, w: parseFloat(img.style.width) * p.s, h: parseFloat(img.style.height) * p.s };
      slot.setPointerCapture(e.pointerId);
      document.body.classList.add('dragging');
    });
    slot.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const p = state.pos[curSlot];
      let dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (ROT) [dx, dy] = [dy, -dx];   // 页面转了 90°，把手指方向换回画面方向
      p.x = clamp(drag.px + (dx / K / drag.w) * 100, -100, 100);
      p.y = clamp(drag.py + (dy / K / drag.h) * 100, -100, 100);
      layoutAll(); syncSliders();
    });
    const end = () => { if (drag) { drag = null; document.body.classList.remove('dragging'); save(); } };
    slot.addEventListener('pointerup', end);
    slot.addEventListener('pointercancel', end);
    slot.addEventListener('wheel', (e) => {
      if (!document.body.classList.contains('editing') || !imgURL) return;
      e.preventDefault();
      selectSlot(slot.dataset.slot);
      const p = state.pos[curSlot];
      p.s = clamp(p.s * Math.exp(-e.deltaY * 0.0015), 0.5, 4);
      layoutAll(); syncSliders(); save();
    }, { passive: false });
  });
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------------- 上传 ---------------- */
  const fileInput = $('#fileInput');
  document.addEventListener('click', (e) => { if (e.target.closest('[data-upload]')) fileInput.click(); });
  fileInput.addEventListener('change', () => { if (fileInput.files[0]) handleFile(fileInput.files[0]); fileInput.value = ''; });
  let dragDepth = 0;
  addEventListener('dragenter', (e) => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; document.body.classList.add('drop-hover'); } });
  addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('drop-hover'); } });
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => {
    e.preventDefault(); dragDepth = 0; document.body.classList.remove('drop-hover');
    const f = e.dataTransfer?.files?.[0]; if (f) handleFile(f);
  });

  /* ---------------- 跃迁 ---------------- */
  const warp = $('#warp'), video = $('#warpVideo');
  const VIDEO_SRC = 'assets/warp.mp4';
  let warping = false;
  // 整段动画先完整下载进内存，再从内存播放：原画质，不会边下边播卡顿
  let videoReady = false, videoPct = 0, onVideoReady = null;
  (async function preloadVideo() {
    try {
      const res = await fetch(VIDEO_SRC);
      if (!res.ok || !res.body) throw new Error('fetch');
      const total = +res.headers.get('content-length') || 0;
      const reader = res.body.getReader(); const chunks = []; let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); got += value.length;
        if (total) { videoPct = Math.min(99, Math.floor((got / total) * 100)); updatePct(); }
      }
      video.src = URL.createObjectURL(new Blob(chunks, { type: 'video/mp4' }));
    } catch (e) {
      video.src = VIDEO_SRC;   // 兜底：直接用网络地址
    }
    video.load();
    const done = () => { if (videoReady) return; videoReady = true; videoPct = 100; updatePct(); onVideoReady && onVideoReady(); };
    video.addEventListener('canplaythrough', done, { once: true });
    video.addEventListener('loadeddata', () => { if (video.readyState >= 4) done(); }, { once: true });
  })();
  function updatePct() { $('#warpPct').textContent = videoReady ? '跃迁准备中' : `跃迁准备中 ${videoPct}%`; }

  $$('[data-pull]').forEach((b) => (b.onclick = () => startWarp(+b.dataset.pull)));
  function startWarp(n) {
    if (warping) return;
    if (!imgURL) { toast('先上传一张光锥立绘吧'); fileInput.click(); return; }
    openEditor(false);
    state.tickets = Math.max(0, (+state.tickets || 0) - n); save(); renderText(); syncFields();
    warping = true;
    document.body.classList.add('warping');
    warp.classList.remove('hidden', 'playing');
    $('#warpGo').classList.add('hidden');
    if (videoReady) playVideo();
    else { updatePct(); onVideoReady = () => { onVideoReady = null; if (warping) playVideo(); }; }
  }
  function playVideo() {
    video.currentTime = 0; video.muted = false;
    const p = video.play();
    const ok = () => warp.classList.add('playing');
    if (p && p.then) p.then(ok).catch(() => {
      // 浏览器拦了有声自动播放：让用户再点一下
      $('#warpPct').textContent = '跃迁准备完成';
      const go = $('#warpGo'); go.classList.remove('hidden');
      go.onclick = () => { go.classList.add('hidden'); video.play().then(ok).catch(() => { video.muted = true; video.play().then(ok).catch(finishWarp); }); };
    });
    else ok();
  }
  function finishWarp() {
    if (!warping) return;
    warping = false;
    onVideoReady = null;
    video.pause();
    document.body.classList.remove('warping');
    const fl = $('#flash');
    fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    setTimeout(() => {
      warp.classList.add('hidden'); warp.classList.remove('playing');
      $('#banner').classList.add('hidden');
      $('#result').classList.remove('hidden');
      document.body.classList.remove('show-result'); void document.body.offsetWidth;
      document.body.classList.add('show-result');
      renderText(); layoutAll();
    }, 220);
  }
  video.addEventListener('ended', finishWarp);
  $('#skipBtn').onclick = finishWarp;
  $('#result').addEventListener('click', (e) => {
    if (e.target.closest('.share')) { toast('截图分享你的光锥吧'); return; }
    document.body.classList.remove('show-result');
    $('#result').classList.add('hidden');
    $('#banner').classList.remove('hidden');
    layoutAll();
  });
  $('#detailBtn').onclick = () => toast(`本期${'★'.repeat(+state.rarity || 5)}光锥「${state.lcName}」出现概率提升`);


  /* ---------------- 新手引导 & 玩法说明 ---------------- */
  const GUIDE_KEY = 'lcw-guided-v1';
  const coach = $('#coach');
  let coachOn = false, coachIdx = 0;
  const STEPS = [
    { els: () => [$('#bannerCone')], side: 'left', title: '上传你的光锥立绘', text: '点卡面上传一张图，卡面、右侧大图、左侧缩略图和抽卡结果都会换成它。' },
    { els: () => [$('#editBtn')], side: 'bottom', title: '自定义', text: '在这里改光锥名、卡池文案和星级，也能拖动调整每一块图片的位置。' },
    { els: () => $$('[data-pull]'), side: 'top', title: '开始跃迁', text: '点跃迁播放抽卡动画，看你的光锥降临。右上角「?」随时能再看玩法说明。' },
  ];
  function stageRect(el) {
    let x = 0, y = 0, n = el;
    while (n && n !== stageEl) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  }
  const stageEl = $('#stage');
  function coachShow() {
    const st = STEPS[coachIdx];
    const rs = st.els().map(stageRect);
    const x1 = Math.min(...rs.map((r) => r.x)), y1 = Math.min(...rs.map((r) => r.y));
    const x2 = Math.max(...rs.map((r) => r.x + r.w)), y2 = Math.max(...rs.map((r) => r.y + r.h));
    const pad = 7, spot = $('.coach-spot', coach), tip = $('.coach-tip', coach);
    Object.assign(spot.style, { left: x1 - pad + 'px', top: y1 - pad + 'px', width: x2 - x1 + pad * 2 + 'px', height: y2 - y1 + pad * 2 + 'px' });
    $('.coach-step', coach).textContent = `新手引导 ${coachIdx + 1} / ${STEPS.length}`;
    $('.coach-title', coach).textContent = st.title;
    $('.coach-text', coach).textContent = st.text;
    $('.coach-next', coach).textContent = coachIdx === STEPS.length - 1 ? '开始体验' : '下一步';
    const tw = tip.offsetWidth, th = tip.offsetHeight, gap = 16;
    let tx, ty;
    if (st.side === 'left') { tx = x1 - pad - gap - tw; ty = (y1 + y2) / 2 - th / 2; }
    else if (st.side === 'bottom') { tx = (x1 + x2) / 2 - tw / 2; ty = y2 + pad + gap; }
    else { tx = (x1 + x2) / 2 - tw / 2; ty = y1 - pad - gap - th; }
    tip.style.left = clamp(tx, 8, W - tw - 8) + 'px';
    tip.style.top = clamp(ty, 8, H - th - 8) + 'px';
  }
  function startGuide() {
    if (!$('#result').classList.contains('hidden') || warping) return;
    openEditor(false); $('#help').classList.add('hidden');
    coachIdx = 0; coachOn = true; coach.classList.remove('hidden'); coachShow();
  }
  function endGuide() {
    coachOn = false; coach.classList.add('hidden');
    try { localStorage.setItem(GUIDE_KEY, '1'); } catch (e) {}
  }
  $('.coach-next', coach).onclick = () => { if (++coachIdx >= STEPS.length) endGuide(); else coachShow(); };
  $('.coach-skip', coach).onclick = endGuide;
  const help = $('#help');
  $('#helpBtn').onclick = () => { openEditor(false); help.classList.remove('hidden'); };
  $('.help-x', help).onclick = $('.help-ok', help).onclick = () => help.classList.add('hidden');
  help.addEventListener('click', (e) => { if (e.target === help) help.classList.add('hidden'); });
  $('#replayGuide').onclick = () => { help.classList.add('hidden'); startGuide(); };

  /* ---------------- 其他 ---------------- */
  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200);
  }
  (function stars() {
    const box = $('#skyStars'); let html = '';
    for (let i = 0; i < 90; i++) {
      const s = Math.random() < 0.15 ? 3 : Math.random() < 0.5 ? 2 : 1;
      html += `<i style="left:${(Math.random() * 100).toFixed(2)}%;top:${(Math.random() * 62).toFixed(2)}%;width:${s}px;height:${s}px;animation-delay:${(Math.random() * 3).toFixed(2)}s;box-shadow:0 0 ${s * 3}px #fff"></i>`;
    }
    box.innerHTML = html;
  })();

  renderText(); syncFields(); syncSliders(); fit();
  let guided = false; try { guided = !!localStorage.getItem(GUIDE_KEY); } catch (e) {}
  if (!guided) setTimeout(startGuide, 700);
  idb.get('main').then((b) => { if (b) setImageBlob(b).then(syncSliders); }).catch(() => {});
  window.__lcw = { handleFile, finishWarp, state: () => state };
})();
