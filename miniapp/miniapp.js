// Emoji Studio — Telegram Mini App.
// Ekranlar: galereya → muharrir → tayyor (+ majburiy obuna, Telegram'dan tashqari).
// Emoji chizish mantig'i engine.js da (bot bilan umumiy) — shuning uchun ko'rinish va natija bir xil.
(() => {
  'use strict';
  const tg = window.Telegram?.WebApp;
  const IN_TG = Boolean(tg?.initData);
  const $ = (id) => document.getElementById(id);
  const engine = () => window.EmojiEngine;
  const BRAND = '#7C5CFF';

  // ---------------------------------------------------------------- Ma'lumotlar
  // Raqamlar (1–11) — botdagi tugmalar va rasmdagi raqamlar bilan bir xil (engine.TEMPLATES tartibi).
  const META = {
    'husayn-original':     { title: 'Muz', sub: 'Muzli belgi', cat: 'label', glow: '#38bdf8' },
    'purple-label':        { title: 'Binafsha', sub: 'Neon belgi', cat: 'label', glow: '#a855f7' },
    'red-label':           { title: 'Qizil', sub: 'Yorqin belgi', cat: 'label', glow: '#ef4444' },
    'blue-label':          { title: 'Ko‘k', sub: 'Klassik belgi', cat: 'label', glow: '#3b82f6' },
    'black-label':         { title: 'Qora', sub: 'Minimal belgi', cat: 'label', glow: '#94a3b8' },
    'username-template':   { title: 'Galaktika', sub: 'Ism yozuvi', cat: 'name', glow: '#6366f1' },
    'username-template-2': { title: 'Pushti', sub: 'Ism yozuvi', cat: 'name', glow: '#ec4899' },
    'watch-name-template': { title: 'Soat', sub: 'Ism yozuvi', cat: 'name', glow: '#cbd5e1' },
    'emoji-card':          { title: 'Emoji karta', sub: 'Harf + matn', cat: 'card', glow: '#e2e8f0' },
    'bank-card':           { title: 'Bank karta', sub: 'Ism + raqam', cat: 'card', glow: '#cbd5e1' },
    'wrapped-text':        { title: 'Ko‘p qatorli', sub: '2 qatorgacha', cat: 'text', glow: '#facc15' }
  };
  const CATS = [['all', '✨ Hammasi'], ['label', '🏷 Belgilar'], ['name', '👤 Ism'], ['card', '💳 Kartalar'], ['text', '📝 Matn']];
  const c = (r, g, b) => [r, g, b, 1];
  // Rangli belgilar uchun tayyor palitralar (base — asosiy, highlight — yaltirash, light — och).
  const PALETTES = [
    { id: 'purple', name: 'Binafsha', base: c(0.42, 0, 0.85), highlight: c(0.85, 0.5, 1), light: c(0.917, 0.725, 1) },
    { id: 'red', name: 'Qizil', base: c(0.65, 0.04, 0.08), highlight: c(1, 0.62, 0.65), light: c(0.9, 0.36, 0.4) },
    { id: 'blue', name: 'Ko‘k', base: c(0.04, 0.22, 0.65), highlight: c(0.42, 0.62, 1), light: c(0.36, 0.56, 0.9) },
    { id: 'black', name: 'Qora', base: c(0.08, 0.08, 0.1), highlight: c(0.32, 0.32, 0.36), light: c(0.42, 0.42, 0.46) },
    { id: 'green', name: 'Yashil', base: c(0.04, 0.5, 0.24), highlight: c(0.55, 1, 0.7), light: c(0.4, 0.85, 0.55) },
    { id: 'gold', name: 'Oltin', base: c(0.8, 0.55, 0.02), highlight: c(1, 0.9, 0.5), light: c(0.98, 0.8, 0.35) },
    { id: 'pink', name: 'Pushti', base: c(0.85, 0.15, 0.5), highlight: c(1, 0.72, 0.86), light: c(0.98, 0.55, 0.75) },
    { id: 'cyan', name: 'Moviy', base: c(0.02, 0.52, 0.68), highlight: c(0.55, 0.95, 1), light: c(0.35, 0.85, 0.95) }
  ];
  const PALETTE_OF_TEMPLATE = { 'purple-label': 'purple', 'red-label': 'red', 'blue-label': 'blue', 'black-label': 'black' };
  const SUGGEST = ['Salom', 'Love', 'Boss', 'Wow', 'OK!', 'Hey', 'Top', '2026', 'GG'];

  const state = {
    profile: null, filter: 'all', screen: 'splash',
    template: null, source: null, loadToken: 0,
    values: { text: '', letter: 'A', firstName: '', lastName: '', number: '' },
    thickness: 1.2, paletteId: null, palette: null,
    anim: null, doneAnim: null, playing: true, bg: 'dark',
    lastAnimation: null, busy: false, result: null, afterGate: null
  };

  // ---------------------------------------------------------------- Yordamchilar
  const storage = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch {} }
  };
  function haptic(type) {
    if (!IN_TG) return;
    try {
      if (type === 'select') tg.HapticFeedback.selectionChanged();
      else if (type === 'tap') tg.HapticFeedback.impactOccurred('light');
      else tg.HapticFeedback.notificationOccurred(type);
    } catch {}
  }
  function toast(text, error = false) {
    const el = $('toast');
    el.textContent = text; el.classList.toggle('is-error', error); el.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(() => { el.hidden = true; }, 2600);
  }
  function alertBox(text) {
    try { tg.showAlert(text); } catch { toast(text, true); }
  }
  function openLink(url) {
    if (!url) return;
    try { tg.openTelegramLink(url); } catch { window.open(url, '_blank'); }
  }
  async function api(path, body = {}) {
    const response = await fetch(`api/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData: tg.initData, ...body })
    });
    return response.json().catch(() => ({ ok: false, error: 'Server javob bermadi.' }));
  }
  const jsonCache = new Map();
  function fetchJson(url) {
    if (!jsonCache.has(url)) {
      const request = fetch(url).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
      request.catch(() => jsonCache.delete(url));
      jsonCache.set(url, request);
    }
    return jsonCache.get(url);
  }
  let glyphsPromise = null;
  function loadGlyphs() {
    glyphsPromise ||= fetchJson('templates/glyphs.json').then((data) => { engine().useGlyphs(data); });
    glyphsPromise.catch(() => { glyphsPromise = null; });
    return glyphsPromise;
  }
  const clone = (v) => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));
  const toHex = (rgb) => '#' + rgb.slice(0, 3).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const mix = (rgb, to, t) => rgb.slice(0, 3).map((v, i) => v + (to[i] - v) * t).concat(1);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  // ---------------------------------------------------------------- Ekranlar va Telegram tugmalari
  function show(name, { back = false } = {}) {
    for (const el of document.querySelectorAll('.screen')) {
      const active = el.id === `screen-${name}`;
      el.classList.toggle('is-active', active);
      el.classList.toggle('is-back', active && back);
    }
    state.screen = name;
    window.scrollTo(0, 0);
    syncTelegramButtons();
  }
  function syncTelegramButtons() {
    if (!IN_TG) return;
    const s = state.screen;
    try { (s === 'editor' || s === 'done') ? tg.BackButton.show() : tg.BackButton.hide(); } catch {}
    const main = tg.MainButton;
    if (!main) return;
    if (s === 'editor') {
      main.setParams({ text: '✨ To‘plamga qo‘shish', color: BRAND, text_color: '#ffffff', is_visible: true, has_shine_effect: true });
      if (state.busy) main.showProgress(false); else main.hideProgress();
      validate() || state.busy ? main.disable() : main.enable();
    } else if (s === 'done' && state.result?.link) {
      main.hideProgress();
      main.setParams({ text: '📦 To‘plamni ochish', color: BRAND, text_color: '#ffffff', is_visible: true, is_active: true, has_shine_effect: true });
    } else {
      main.hideProgress(); main.hide();
    }
  }
  function onMainButton() {
    if (state.screen === 'editor') submit();
    else if (state.screen === 'done') { haptic('tap'); openLink(state.result?.link); }
  }
  function onBack() {
    haptic('tap');
    if (state.screen === 'done') { show('editor', { back: true }); mountEditorAnim(); }
    else if (state.screen === 'editor') { destroyAnim('anim'); show('gallery', { back: true }); }
  }

  // ---------------------------------------------------------------- Galereya
  function renderGallery() {
    const p = state.profile;
    $('userName').textContent = p?.name || 'do‘stim';
    renderPack();
    const filters = $('filters');
    filters.textContent = '';
    for (const [id, label] of CATS) {
      const chip = document.createElement('button');
      chip.type = 'button'; chip.className = 'chip'; chip.textContent = label;
      chip.setAttribute('aria-pressed', String(state.filter === id));
      chip.addEventListener('click', () => {
        if (state.filter === id) return;
        haptic('select'); state.filter = id; storage.set('es-filter', id);
        for (const el of filters.children) el.setAttribute('aria-pressed', String(el === chip));
        renderGrid();
      });
      filters.append(chip);
    }
    renderGrid();
  }
  function renderPack() {
    const pack = state.profile?.pack;
    const card = $('packCard');
    card.classList.toggle('is-empty', !pack);
    if (pack) {
      $('packTitle').textContent = pack.title;
      $('packMeta').textContent = `${pack.count} / ${pack.max} emoji · ochish uchun bosing`;
      requestAnimationFrame(() => { $('packBar').style.width = `${Math.min(100, (pack.count / pack.max) * 100)}%`; });
    } else {
      $('packTitle').textContent = 'Shaxsiy emoji to‘plam';
      $('packMeta').textContent = 'Birinchi emojingizni yarating — to‘plam avtomatik ochiladi';
      $('packBar').style.width = '0%';
    }
  }
  function renderGrid() {
    const grid = $('grid');
    grid.textContent = '';
    engine().TEMPLATES.forEach((template, index) => {
      const meta = META[template.id] || { title: template.name, sub: '', cat: 'label', glow: BRAND };
      if (state.filter !== 'all' && meta.cat !== state.filter) return;
      const card = document.createElement('button');
      card.type = 'button'; card.className = 'tpl'; card.setAttribute('role', 'listitem');
      card.style.setProperty('--glow', meta.glow);
      card.style.setProperty('--i', String(grid.children.length));
      card.innerHTML =
        `<span class="tpl-art"><img src="thumbs/${template.id}.webp" alt="" loading="lazy" decoding="async" width="160" height="160"><b class="tpl-no">${index + 1}</b></span>` +
        `<span class="tpl-name">${esc(meta.title)}</span><span class="tpl-sub">${esc(meta.sub)}</span>`;
      card.addEventListener('click', () => { haptic('tap'); openEditor(template, index); });
      grid.append(card);
    });
  }

  // ---------------------------------------------------------------- Muharrir
  function defaultValues(template) {
    const E = engine();
    const name = (state.profile?.name || '').trim();
    const limit = E.textLengthLimit(template);
    const nameOk = name && [...name].length <= limit && E.validText(template, name);
    const firstName = name && E.validName(name) && [...name].length <= 20 ? name : 'Emoji';
    const first = [...name][0]?.toUpperCase();
    return {
      text: storage.get(`es-text:${template.id}`) || (nameOk ? name : 'Emoji'),
      letter: first && E.validLetter(first) ? first : 'A',
      firstName, lastName: '', number: '0000 0000 0000 0000'
    };
  }
  async function openEditor(template, index) {
    const meta = META[template.id] || {};
    state.template = template;
    state.values = defaultValues(template);
    state.thickness = Number(storage.get('es-thick')) || 1.2;
    const paletteId = PALETTE_OF_TEMPLATE[template.id];
    state.paletteId = template.colorPalette ? paletteId : null;
    state.palette = template.colorPalette ? clone(PALETTES.find((p) => p.id === paletteId)) : null;
    $('edNo').textContent = String(index + 1);
    $('edName').textContent = meta.title || template.name;
    $('edSub').textContent = meta.sub || '';
    $('thick').value = String(state.thickness); $('thickOut').textContent = state.thickness.toFixed(1);
    buildFields();
    buildSwatches();
    $('stage').classList.remove('is-ready');
    destroyAnim('anim');
    show('editor');
    const token = ++state.loadToken;
    try {
      const [source] = await Promise.all([fetchJson(`templates/${template.file}`), loadGlyphs()]);
      if (token !== state.loadToken) return;
      state.source = source;
      render();
    } catch (error) {
      if (token !== state.loadToken) return;
      setMsg('Shablonni yuklab bo‘lmadi. Internetni tekshirib, qayta oching.', true);
    }
  }

  function field({ id, label, value, max, kind = 'text', placeholder = '', extraClass = '' }) {
    const wrap = document.createElement('label');
    wrap.className = 'field';
    const tag = kind === 'area' ? 'textarea' : 'input';
    wrap.innerHTML =
      `<span class="field-label">${esc(label)}${max ? ` <em id="${id}Count"></em>` : ''}</span>` +
      `<${tag} class="input ${extraClass}" id="${id}" ${kind === 'area' ? 'rows="2"' : 'type="text"'} ` +
      `${kind === 'num' ? 'inputmode="numeric"' : ''} autocomplete="off" autocapitalize="off" spellcheck="false" ` +
      `enterkeyhint="done" placeholder="${esc(placeholder)}"${tag === 'input' ? ` value="${esc(value)}"` : ''}>${tag === 'textarea' ? esc(value) + '</textarea>' : ''}`;
    return wrap;
  }
  function buildFields() {
    const t = state.template, v = state.values, E = engine();
    const box = $('fields');
    box.textContent = '';
    const limit = E.textLengthLimit(t);
    if (t.bankCardTarget) {
      const row = document.createElement('div'); row.className = 'row-2';
      row.append(field({ id: 'fFirst', label: 'Ism', value: v.firstName, max: 20, placeholder: 'Ism' }),
                 field({ id: 'fLast', label: 'Familiya', value: v.lastName, max: 20, placeholder: 'ixtiyoriy' }));
      box.append(row, field({ id: 'fNumber', label: 'Karta raqami (bezak uchun)', value: v.number, kind: 'num', placeholder: '0000 0000 0000 0000' }));
    } else {
      const textField = field({ id: 'fText', label: t.wrappedTextTarget ? 'Matn (Enter — yangi qator)' : 'Emoji ichidagi yozuv', value: v.text, max: limit,
        kind: t.wrappedTextTarget ? 'area' : 'text', placeholder: 'Emoji' });
      if (t.vectorTextTarget) {
        const row = document.createElement('div'); row.style.cssText = 'display:grid;grid-template-columns:1fr auto;gap:10px;align-items:end';
        row.append(textField, field({ id: 'fLetter', label: 'Harf', value: v.letter, extraClass: 'input-letter' }));
        box.append(row);
      } else box.append(textField);
      if (!t.wrappedTextTarget) {
        const sugg = document.createElement('div'); sugg.className = 'sugg';
        const name = (state.profile?.name || '').trim();
        const words = [...new Set([name, ...SUGGEST].filter((w) => w && [...w].length <= limit && E.validText(t, w)))];
        for (const word of words) {
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = word; if (word === name) b.className = 'is-me';
          b.addEventListener('click', () => { haptic('select'); $('fText').value = word; onInput(); });
          sugg.append(b);
        }
        box.append(sugg);
      }
    }
    for (const id of ['fText', 'fLetter', 'fFirst', 'fLast', 'fNumber']) {
      const el = $(id);
      if (!el) continue;
      el.addEventListener('input', onInput);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !(id === 'fText' && state.template.wrappedTextTarget)) { e.preventDefault(); el.blur(); }
      });
    }
    updateCounters();
  }
  function readValues() {
    const v = state.values, get = (id) => $(id)?.value;
    if ($('fText')) v.text = get('fText');
    if ($('fLetter')) v.letter = get('fLetter').trim().slice(-1);
    if ($('fFirst')) v.firstName = get('fFirst');
    if ($('fLast')) v.lastName = get('fLast');
    if ($('fNumber')) {
      // Raqam avtomatik 4 tadan bo'linadi: 8600 1234 5678 9012
      const digits = get('fNumber').replace(/\D/g, '').slice(0, 19);
      v.number = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
      if ($('fNumber').value !== v.number) $('fNumber').value = v.number;
    }
  }
  function updateCounters() {
    const E = engine(), t = state.template;
    const set = (id, len, max) => { const el = $(id); if (el) { el.textContent = `${len}/${max}`; el.classList.toggle('is-full', len > max); } };
    if ($('fText')) set('fTextCount', [...$('fText').value].length, E.textLengthLimit(t));
    if ($('fFirst')) set('fFirstCount', [...$('fFirst').value].length, 20);
    if ($('fLast')) set('fLastCount', [...$('fLast').value].length, 20);
  }
  /** Xato matni yoki '' (hammasi to'g'ri). */
  function validate() {
    const E = engine(), t = state.template, v = state.values;
    if (!t || !E) return 'Yuklanmoqda…';
    if (t.bankCardTarget) {
      if (!v.firstName.trim()) return 'Ismni kiriting.';
      if (!E.validName(v.firstName.trim()) || !E.validName(v.lastName.trim())) return 'Ism va familiyada faqat harf va tinish belgilari (20 tagacha).';
      if (!/\d/.test(v.number) || !E.validCardNumber(v.number)) return 'Karta raqamida faqat raqamlar bo‘lsin.';
      return '';
    }
    const text = t.wrappedTextTarget ? E.normalizeText(t, v.text) : v.text.trim();
    if (!text.trim()) return 'Yozuvni kiriting.';
    if ([...text].length > E.textLengthLimit(t)) return `Ko‘pi bilan ${E.textLengthLimit(t)} ta belgi.`;
    if (!E.validText(t, text)) return t.wrappedTextTarget && text.split('\n').length > 2
      ? 'Ko‘pi bilan 2 qator.' : 'Faqat lotin/rus harflari, raqamlar va ! ? . , : + - _ # @ belgilari.';
    if (t.vectorTextTarget && (!v.letter || !E.validLetter(v.letter))) return 'Kvadrat uchun bitta harf kiriting.';
    return '';
  }
  function setMsg(text, error = false) { const m = $('edMsg'); m.textContent = text; m.classList.toggle('is-error', error); }
  let renderTimer = null;
  function onInput(event) {
    readValues();
    updateCounters();
    const error = validate();
    for (const el of document.querySelectorAll('#fields .input')) el.classList.remove('is-bad');
    if (error && event?.target?.classList) event.target.classList.add('is-bad');
    setMsg(error, Boolean(error));
    syncTelegramButtons();
    if (state.template && !state.template.bankCardTarget) storage.set(`es-text:${state.template.id}`, state.values.text);
    clearTimeout(renderTimer);
    if (!error) renderTimer = setTimeout(render, 110);
  }

  function buildSwatches() {
    const block = $('paletteBlock'), box = $('swatches');
    block.hidden = !state.palette;
    box.textContent = '';
    if (!state.palette) return;
    const pick = (palette, el) => {
      haptic('select');
      state.paletteId = palette.id; state.palette = clone(palette);
      for (const s of box.children) s.setAttribute('aria-checked', String(s === el));
      render();
    };
    for (const p of PALETTES) {
      const sw = document.createElement('button');
      sw.type = 'button'; sw.className = 'sw'; sw.setAttribute('role', 'radio'); sw.title = p.name; sw.setAttribute('aria-label', p.name);
      sw.style.setProperty('--c1', toHex(p.base)); sw.style.setProperty('--c2', toHex(p.highlight));
      sw.setAttribute('aria-checked', String(p.id === state.paletteId));
      sw.addEventListener('click', () => pick(p, sw));
      box.append(sw);
    }
    // O'z rangi: asosiy rangdan yaltirash va och rang avtomatik hosil qilinadi.
    const custom = document.createElement('label');
    custom.className = 'sw sw-custom'; custom.title = 'O‘z rangingiz'; custom.setAttribute('aria-label', 'O‘z rangingiz');
    custom.setAttribute('role', 'radio'); custom.setAttribute('aria-checked', 'false');
    const input = document.createElement('input'); input.type = 'color'; input.value = '#7c5cff';
    input.addEventListener('input', () => {
      const base = input.value.match(/\w\w/g).map((h) => parseInt(h, 16) / 255).concat(1);
      const palette = { id: 'custom', base, highlight: mix(base, [1, 1, 1], 0.6), light: mix(base, [1, 1, 1], 0.4) };
      custom.style.background = `linear-gradient(135deg, ${input.value} 0 45%, ${toHex(palette.highlight)} 55%)`;
      pick(palette, custom);
    });
    custom.append(input);
    box.append(custom);
  }

  // ---------------------------------------------------------------- Jonli ko'rinish (lottie)
  function destroyAnim(which) {
    const key = which === 'anim' ? 'anim' : 'doneAnim';
    try { state[key]?.destroy(); } catch {}
    state[key] = null;
    $(which === 'anim' ? 'anim' : 'doneAnim').textContent = '';
  }
  function mountLottie(containerId, data, { play = true, frame = 0 } = {}) {
    if (!window.lottie) return null;
    const anim = window.lottie.loadAnimation({
      container: $(containerId), renderer: 'canvas', loop: true, autoplay: false, animationData: clone(data),
      // canvas — kichik rasmlar ham shu usulda chizilgan; telefonda tezroq va bank karta to'g'ri chiqadi
      rendererSettings: { preserveAspectRatio: 'xMidYMid meet', clearCanvas: true }
    });
    if (play) anim.goToAndPlay(frame, true); else anim.goToAndStop(frame, true);
    return anim;
  }
  function render() {
    const t = state.template, E = engine();
    if (!t || !state.source || validate()) return;
    let animation;
    try {
      animation = clone(state.source);
      if (t.colorPalette && state.palette) E.applyPalette(animation, state.palette);
      const v = state.values;
      E.replaceText(animation, t, {
        text: t.wrappedTextTarget ? E.normalizeText(t, v.text) : v.text.trim(),
        letter: v.letter, firstName: v.firstName.trim(), lastName: v.lastName.trim(), number: v.number, thickness: state.thickness
      });
    } catch (error) {
      setMsg(error.message, true);
      return;
    }
    state.lastAnimation = animation;
    mountEditorAnim();
  }
  function mountEditorAnim() {
    if (!state.lastAnimation) return;
    const frame = state.anim ? Math.round(state.anim.currentFrame) : 0;
    destroyAnim('anim');
    state.anim = mountLottie('anim', state.lastAnimation, { play: state.playing, frame });
    $('stage').classList.add('is-ready');
  }

  // ---------------------------------------------------------------- Yuborish
  function bodyForApi() {
    const t = state.template, v = state.values, E = engine();
    return {
      templateId: t.id,
      text: t.wrappedTextTarget ? E.normalizeText(t, v.text) : v.text.trim(),
      letter: v.letter, firstName: v.firstName.trim(), lastName: v.lastName.trim(), number: v.number,
      thickness: state.thickness, palette: t.colorPalette ? state.palette && { base: state.palette.base, highlight: state.palette.highlight, light: state.palette.light } : undefined
    };
  }
  async function submit() {
    if (state.busy) return;
    readValues();
    const error = validate();
    if (error) { haptic('error'); setMsg(error, true); return; }
    state.busy = true; syncTelegramButtons();
    $('ctaBtn').disabled = true;
    setMsg('Emoji to‘plamga qo‘shilmoqda…');
    try {
      const result = await api('emoji', bodyForApi());
      if (!result.ok) {
        if (result.reason === 'subscribe') { state.afterGate = 'editor'; showGate(result.subscribe || []); return; }
        throw new Error(result.error || 'Xatolik yuz berdi.');
      }
      state.result = result;
      if (state.profile) state.profile.pack = { link: result.link, title: result.title, count: result.count, max: result.max };
      setMsg('');
      showDone(result);
    } catch (err) {
      haptic('error');
      setMsg(err.message, true);
      alertBox(err.message);
    } finally {
      state.busy = false;
      $('ctaBtn').disabled = false;
      syncTelegramButtons();
    }
  }

  // ---------------------------------------------------------------- Tayyor
  function showDone(result) {
    $('doneTitle').textContent = result.created ? 'To‘plamingiz tayyor! 🎉' : 'To‘plamga qo‘shildi!';
    $('doneMeta').textContent = `${result.title} · ${result.count}/${result.max}`;
    $('doneBar').style.width = '0%';
    $('openPackBtn').hidden = IN_TG && Boolean(tg.MainButton); // Telegram'da — pastki tugma
    destroyAnim('doneAnim');
    show('done');
    state.doneAnim = mountLottie('doneAnim', state.lastAnimation, { play: true });
    requestAnimationFrame(() => { $('doneBar').style.width = `${Math.min(100, (result.count / result.max) * 100)}%`; });
    confetti();
    haptic('success');
    renderPack();
  }
  function confetti() {
    const box = $('confetti');
    box.textContent = '';
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#7c5cff', '#ff4fbf', '#ffd84d', '#4dd2ff', '#4dff88', '#ffffff'];
    for (let i = 0; i < 56; i++) {
      const p = document.createElement('i');
      p.style.left = `${Math.random() * 100}%`;
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--x', `${(Math.random() - 0.5) * 60}vw`);
      p.style.setProperty('--r', `${(Math.random() - 0.5) * 1440}deg`);
      p.style.setProperty('--d', `${1.8 + Math.random() * 1.6}s`);
      p.style.setProperty('--delay', `${Math.random() * 0.35}s`);
      if (i % 3 === 0) p.style.borderRadius = '50%';
      box.append(p);
    }
    clearTimeout(confetti.timer);
    confetti.timer = setTimeout(() => { box.textContent = ''; }, 4200);
  }

  // ---------------------------------------------------------------- Majburiy obuna
  function showGate(list) {
    const box = $('gateList');
    box.textContent = '';
    for (const ch of list) {
      const a = document.createElement('a');
      a.className = 'gate-item'; a.href = ch.url;
      a.innerHTML = `<span>${ch.type === 'channel' ? '📢' : '👥'}</span><b>${esc(ch.title)}</b><em>Obuna ↗</em>`;
      a.addEventListener('click', (e) => { e.preventDefault(); haptic('tap'); openLink(ch.url); });
      box.append(a);
    }
    show('gate');
  }
  async function recheckGate() {
    haptic('tap');
    const btn = $('gateCheck'); btn.disabled = true;
    try {
      const profile = await api('me', { recheck: true });
      if (!profile.ok) throw new Error(profile.error || 'Xatolik');
      state.profile = profile;
      if (profile.subscribe?.length) { haptic('error'); alertBox('Hali hammasiga obuna bo‘lmadingiz.'); showGate(profile.subscribe); return; }
      haptic('success'); toast('Rahmat! Obuna tasdiqlandi ✅');
      if (state.afterGate === 'editor' && state.template) { show('editor', { back: true }); mountEditorAnim(); }
      else { renderGallery(); show('gallery'); }
      state.afterGate = null;
    } catch (err) { alertBox(err.message); }
    finally { btn.disabled = false; }
  }

  // ---------------------------------------------------------------- Boshlash
  function showInfo(title, text, link) {
    $('infoTitle').textContent = title;
    $('infoText').innerHTML = text;
    const a = $('infoLink');
    if (link) { a.href = link.url; a.textContent = link.label; a.hidden = false; a.onclick = link.onClick || null; } else a.hidden = true;
    show('info');
  }
  function bindStatic() {
    $('packCard').addEventListener('click', () => {
      haptic('tap');
      const pack = state.profile?.pack;
      if (pack) openLink(pack.link); else { toast('Shablonni tanlang va birinchi emojingizni yarating ✨'); $('grid').scrollIntoView({ behavior: 'smooth' }); }
    });
    $('thick').addEventListener('input', (e) => {
      state.thickness = Math.round(Number(e.target.value) * 10) / 10;
      $('thickOut').textContent = state.thickness.toFixed(1);
      storage.set('es-thick', String(state.thickness));
      clearTimeout(renderTimer); renderTimer = setTimeout(render, 90);
    });
    $('thick').addEventListener('change', () => haptic('select'));
    for (const b of document.querySelectorAll('.bg-switch button')) {
      b.addEventListener('click', () => {
        haptic('select');
        state.bg = b.dataset.bg; storage.set('es-bg', state.bg);
        $('stage').dataset.bg = state.bg;
        for (const x of document.querySelectorAll('.bg-switch button')) x.setAttribute('aria-pressed', String(x === b));
      });
    }
    $('playBtn').addEventListener('click', () => {
      haptic('tap');
      state.playing = !state.playing;
      $('playBtn').setAttribute('aria-pressed', String(state.playing));
      $('playBtn').setAttribute('aria-label', state.playing ? 'Pauza' : 'Ijro');
      if (state.playing) state.anim?.play(); else state.anim?.pause();
    });
    $('ctaBtn').addEventListener('click', submit);
    $('openPackBtn').addEventListener('click', () => openLink(state.result?.link));
    $('againBtn').addEventListener('click', () => { haptic('tap'); show('editor', { back: true }); mountEditorAnim(); $('fText')?.select(); });
    $('galleryBtn').addEventListener('click', () => { haptic('tap'); destroyAnim('anim'); renderPack(); show('gallery', { back: true }); });
    $('gateCheck').addEventListener('click', recheckGate);
  }
  function applyTheme() {
    document.documentElement.dataset.scheme = tg?.colorScheme || 'light';
  }

  async function start() {
    bindStatic();
    const savedBg = storage.get('es-bg');
    if (['dark', 'light', 'checker'].includes(savedBg)) {
      state.bg = savedBg; $('stage').dataset.bg = savedBg;
      for (const x of document.querySelectorAll('.bg-switch button')) x.setAttribute('aria-pressed', String(x.dataset.bg === savedBg));
    }
    state.filter = CATS.some(([id]) => id === storage.get('es-filter')) ? storage.get('es-filter') : 'all';

    if (!IN_TG) {
      const config = await fetch('api/config').then((r) => r.json()).catch(() => ({}));
      showInfo('Telegram orqali oching', 'Emoji Studio Telegram ichida ishlaydi. Botni oching va pastdagi <b>Studio</b> tugmasini bosing.',
        config.bot ? { url: `https://t.me/${config.bot}`, label: '🤖 Botni ochish' } : null);
      return;
    }

    tg.ready();
    tg.expand();
    try { tg.disableVerticalSwipes?.(); } catch {}
    try { tg.setHeaderColor('bg_color'); tg.setBackgroundColor('bg_color'); tg.setBottomBarColor?.('bg_color'); } catch {}
    applyTheme();
    tg.onEvent('themeChanged', applyTheme);
    tg.MainButton?.onClick(onMainButton);
    tg.BackButton?.onClick(onBack);

    loadGlyphs().catch(() => {}); // muharrir uchun oldindan yuklab qo'yamiz
    try {
      const profile = await api('me');
      if (!profile.ok) {
        showInfo('Kirish imkoni yo‘q', esc(profile.error || 'Xatolik yuz berdi.'), null);
        return;
      }
      state.profile = profile;
      if (profile.subscribe?.length) { showGate(profile.subscribe); return; }
      renderGallery();
      show('gallery');
    } catch {
      showInfo('Ulanib bo‘lmadi', 'Internet aloqasini tekshirib, qayta urinib ko‘ring.',
        { url: '#', label: '🔄 Qayta urinish', onClick: (e) => { e.preventDefault(); location.reload(); } });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
