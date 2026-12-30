// Emoji Studio — Telegram Mini App.
// Ekranlar: yasash (matn + stiker varag'i) → muharrir → tayyor; paketlarim, yuklab olish, premium (+ majburiy obuna).
// Emoji chizish mantig'i engine.js da (bot bilan umumiy) — shuning uchun ko'rinish va natija bir xil.
(() => {
  'use strict';
  const tg = window.Telegram?.WebApp;
  const IN_TG = Boolean(tg?.initData);
  const $ = (id) => document.getElementById(id);
  const engine = () => window.EmojiEngine;
  const VIOLET = '#5B3FD9';

  // ---------------------------------------------------------------- Ma'lumotlar
  // Shablon nomlari va toifalar — engine.js dan (botdagi bilan bir xil).
  const SUBS = {
    'emoji-card': 'Bitta harf va matn', 'bank-card': 'Ism va karta raqami', 'wrapped-text': 'Ikki qatorgacha matn',
    'adaptive-text': 'Matn rangiga moslashadi', 'adaptive-bubble': 'Matn rangiga moslashadi', 'adaptive-heart': 'Matn rangiga moslashadi', 'adaptive-frame': 'Matn rangiga moslashadi'
  };
  const MODES = { emoji: ['all', 'anim', 'mono', 'label', 'name', 'adaptive'], sticker: ['shop', 'dev'] };
  const TABS = ['gallery', 'packs', 'download', 'premium'];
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
  const PALETTE_OF_TEMPLATE = { 'purple-label': 'purple', 'red-label': 'red', 'blue-label': 'blue', 'black-label': 'black',
    'green-label': 'green', 'gold-label': 'gold', 'pink-label': 'pink', 'cyan-label': 'cyan' };
  const SUGGEST = ['Salom', 'Love', 'Boss', 'Wow', 'OK!', 'Hey', 'Top', '2026', 'GG'];

  const state = {
    profile: null, mode: 'emoji', filter: 'all', sheetText: '', screen: 'splash',
    template: null, source: null, loadToken: 0,
    values: { text: '', letter: 'A', firstName: '', lastName: '', number: '' },
    thickness: 1.2, paletteId: null, palette: null, textSize: 1, groupColors: {}, highlight: null,
    anim: null, doneAnim: null, playing: true, bg: 'dark',
    lastAnimation: null, busy: false, result: null, afterGate: null, packs: null,
    // Premium va "Emoji yuklab olish"
    premium: null, premFrom: null, premView: 'offer', invoice: null, premTimer: null, premPending: null,
    dl: null, sheetItem: null, sheetAnim: null, sending: false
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
      const request = fetch(url, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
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
  function show(name) {
    const from = state.screen;
    if (from === 'gallery') state.galleryScroll = window.scrollY;
    for (const el of document.querySelectorAll('.screen')) el.classList.toggle('is-active', el.id === `screen-${name}`);
    state.screen = name;
    const tabs = TABS.includes(name) && !(name === 'premium' && state.premFrom);
    $('tabbar').hidden = !tabs;
    document.body.classList.toggle('has-tabs', tabs);
    for (const b of $('tabbar').children) b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    window.scrollTo(0, name === 'gallery' && from !== 'gallery' ? state.galleryScroll || 0 : 0); // varaqdagi joy yo'qolmaydi
    try { tg?.setHeaderColor(name === 'gallery' ? VIOLET : 'bg_color'); } catch {}
    if (name === 'gallery') refreshSheet();
    syncTelegramButtons();
  }
  function openTab(name) {
    if (state.screen === name) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    haptic('select');
    if (state.screen === 'premium') stopPremTimer();
    if (name === 'premium') openPremium();
    else if (name === 'packs') openPacks();
    else show(name);
  }
  function syncTelegramButtons() {
    if (!IN_TG) return;
    const s = state.screen;
    try { ['editor', 'done'].includes(s) || (s === 'premium' && state.premFrom) ? tg.BackButton.show() : tg.BackButton.hide(); } catch {}
    const main = tg.MainButton;
    if (!main) return;
    if (s === 'editor') {
      main.setParams({ text: 'Paketga qo‘shish', color: VIOLET, text_color: '#ffffff', is_visible: true, has_shine_effect: true });
      if (state.busy) main.showProgress(false); else main.hideProgress();
      validate() || state.busy ? main.disable() : main.enable();
    } else if (s === 'done' && state.result?.link) {
      main.hideProgress();
      main.setParams({ text: 'Paketni ochish', color: VIOLET, text_color: '#ffffff', is_visible: true, is_active: true, has_shine_effect: true });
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
    if (!$('sheet').hidden) { closeSheet(); return; }
    if (state.screen === 'premium') { leavePremium(); return; }
    if (state.screen === 'done') { show('editor'); mountEditorAnim(); }
    else if (state.screen === 'editor') { destroyAnim('anim'); show('gallery'); }
  }

  // ---------------------------------------------------------------- Galereya
  function renderGallery() {
    for (const b of $('modes').children) b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
    if (!MODES[state.mode].includes(state.filter)) state.filter = MODES[state.mode][0];
    const filters = $('filters');
    filters.textContent = '';
    for (const id of MODES[state.mode]) {
      const chip = document.createElement('button');
      chip.type = 'button'; chip.className = 'chip'; chip.textContent = id === 'all' ? 'Hammasi' : engine().getCategory(id).name;
      chip.setAttribute('aria-pressed', String(state.filter === id));
      chip.addEventListener('click', () => {
        if (state.filter === id) return;
        haptic('select'); state.filter = id; storage.set('es-filter', id);
        for (const el of filters.children) el.setAttribute('aria-pressed', String(el === chip));
        chip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
        renderGrid();
      });
      filters.append(chip);
    }
    renderGrid();
  }
  const cards = new Map(); // tugma → shablon
  function renderGrid() {
    const grid = $('grid');
    cardObserver?.disconnect();
    grid.textContent = ''; cards.clear();
    const list = state.filter === 'all' ? MODES.emoji.slice(1).flatMap((id) => engine().getCategory(id).templates) : engine().getCategory(state.filter).templates;
    for (const template of list) {
      const card = document.createElement('button');
      card.type = 'button'; card.className = 'stk'; card.setAttribute('role', 'listitem');
      card.innerHTML = `<span class="stk-art"><img src="thumbs/${template.id}.webp" alt="" loading="lazy" decoding="async" width="240" height="240"></span>` +
        `<span class="stk-name">${esc(template.name)}</span><span class="stk-note"></span>`;
      card.addEventListener('click', () => { haptic('tap'); openTemplate(template); });
      cards.set(card, template);
      grid.append(card);
    }
    refreshSheet();
  }

  // ---------------------------------------------------------------- Varaq: yozilgan matn har bir stikerda darhol ko'rinadi
  // Faqat ekrandagi stikerlar navbat bilan chiziladi (bitta kadr) — telefon qizimaydi.
  const CARD_SIZE = 240;
  let cardObserver = null, sheetToken = 0, sheetTimer = null, sheetBusy = false;
  const sheetQueue = new Set();
  /** Varaqdagi matnni shablon qiymatlariga aylantiradi; matn to'g'ri kelmasa — null. */
  function valuesFor(template, raw) {
    const E = engine(), text = raw.trim();
    if (!text) return null;
    const first = [...text].find((ch) => /\p{L}/u.test(ch))?.toUpperCase();
    const base = { text, title: '', letter: first && E.validLetter(first) ? first : 'A', firstName: 'Emoji', lastName: '', number: '0000 0000 0000 0000', phone: storage.get('es-phone') || '+998 90 000 00 00' };
    if (template.bankCardTarget) return E.validName(text) && [...text].length <= 20 ? { ...base, firstName: text } : null;
    return [...text].length <= E.textLengthLimit(template) && E.validText(template, E.normalizeText(template, text)) ? base : null;
  }
  function refreshSheet() {
    const token = ++sheetToken, text = state.sheetText.trim();
    sheetQueue.clear();
    cardObserver?.disconnect();
    $('sheetClear').hidden = !state.sheetText;
    for (const [card, template] of cards) {
      const fits = !text || Boolean(valuesFor(template, text));
      card.classList.toggle('is-off', !fits);
      card.querySelector('.stk-note').innerHTML = !fits ? ([...text].length > engine().textLengthLimit(template) ? `${engine().textLengthLimit(template)} belgigacha` : 'bu belgilar yo‘q') : template.premium ? '<b class="tag">Premium</b>' : '';
      if ((!text || !fits) && card.dataset.text) { card.classList.remove('is-live'); card.querySelector('canvas')?.remove(); delete card.dataset.text; }
    }
    if (!text || !window.lottie || !window.IntersectionObserver || state.screen !== 'gallery') return;
    cardObserver = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting || target.dataset.text === text || target.classList.contains('is-off')) sheetQueue.delete(target); else sheetQueue.add(target);
      }
      runSheetQueue(token, text);
    }, { rootMargin: '120px' });
    for (const card of cards.keys()) cardObserver.observe(card);
  }
  async function runSheetQueue(token, text) {
    if (sheetBusy) return;
    sheetBusy = true;
    try {
      await loadGlyphs();
      while (sheetQueue.size && token === sheetToken && state.screen === 'gallery') {
        const card = sheetQueue.values().next().value;
        sheetQueue.delete(card);
        const template = cards.get(card);
        if (!template) continue;
        try {
          const canvas = await drawCard(template, text);
          if (token !== sheetToken) break;
          card.querySelector('canvas')?.remove();
          card.querySelector('.stk-art').append(canvas);
          card.classList.add('is-live'); card.dataset.text = text;
        } catch (error) { console.warn('Varaq:', template.id, error.message); }
        await nextFrame();
      }
    } catch {} finally {
      sheetBusy = false;
      if (sheetQueue.size && token !== sheetToken) runSheetQueue(sheetToken, state.sheetText.trim());
    }
  }
  async function drawCard(template, text) {
    const E = engine();
    const animation = clone(await fetchJson(`templates/${template.file}`));
    E.replaceText(animation, template, { ...valuesFor(template, text), thickness: 1.2, textSize: 1 });
    if (template.adaptive) E.recolor(animation, { '#ffffff': '#8b5cf6' });
    const box = document.createElement('div');
    box.style.cssText = `position:fixed;left:-9999px;top:0;width:${CARD_SIZE}px;height:${CARD_SIZE}px`;
    document.body.append(box);
    const anim = window.lottie.loadAnimation({ container: box, renderer: 'canvas', loop: false, autoplay: false, animationData: animation,
      rendererSettings: { preserveAspectRatio: 'xMidYMid meet', clearCanvas: true, dpr: 1 } });
    try {
      await nextFrame();
      anim.goToAndStop(dieCut.frameFor(template, animation), true);
      return dieCut(box.querySelector('canvas'), CARD_SIZE, dieCut.colorFor(template));
    } finally { anim.destroy(); box.remove(); }
  }
  function setSheetText(value) {
    state.sheetText = value;
    storage.set('es-text', value.trim());
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(refreshSheet, 350);
    $('sheetClear').hidden = !value;
  }

  // ---------------------------------------------------------------- Muharrir
  function defaultValues(template) {
    const name = (state.profile?.name || '').trim();
    return valuesFor(template, state.sheetText) || valuesFor(template, name) || valuesFor(template, 'Emoji');
  }
  /** Premium shablon — avval bot Premium obunasi tekshiriladi. */
  async function openTemplate(template) {
    if (template.premium && !state.premium?.premium) {
      await refreshPremium().catch(() => null); // botda hozirgina sotib olingan bo'lishi mumkin — har safar yangilanadi
      if (!state.premium?.premium) { toast('Bu shablon Premium’da ochiladi'); openPremium('gallery'); return; }
    }
    openEditor(template);
  }
  // ---------------------------------------------------------------- Ranglar (customColors): 3 ta — asosiy, ikkinchi, yozuv
  // Guruhdagi boshqa soyalar tanlangan rangga qarab avtomatik o'zgaradi (engine.groupColorMap).
  function groupValue(group) { return state.groupColors[group.id] || group.ref; }
  function effectiveColors() { return engine().groupColorMap(state.template, state.groupColors); }
  function inkFor(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    return 0.3 * r + 0.59 * g + 0.11 * b > 0.6 ? '#111' : '#fff';
  }
  function paintColors() {
    const groups = state.template?.colorGroups || [];
    for (const row of $('colorList').children) {
      const group = groups.find((g) => g.id === row.dataset.group);
      if (!group) continue;
      const value = groupValue(group);
      const dot = row.querySelector('.crow-pick');
      dot.style.background = value; dot.style.color = inkFor(value);
      row.querySelector('input').value = value;
      row.classList.toggle('is-changed', value !== group.ref);
    }
    $('colorsReset').hidden = !Object.keys(state.groupColors).length;
  }
  function openPane(name) {
    for (const tab of $('edTabs').children) {
      const active = tab.dataset.pane === name;
      tab.setAttribute('aria-selected', String(active));
      $(`pane-${tab.dataset.pane}`).hidden = !active;
    }
  }
  function buildColors() {
    const t = state.template, block = $('colorsBlock'), box = $('colorList');
    block.hidden = !t?.customColors || !t.colorGroups;
    box.textContent = '';
    if (block.hidden) return;
    for (const group of t.colorGroups) {
      const row = document.createElement('div');
      row.className = 'crow'; row.dataset.group = group.id;
      row.innerHTML =
        `<label class="crow-pick">${group.id === 'text' ? '<b>Aa</b>' : ''}<input type="color" aria-label="${esc(group.name)}"></label>` +
        `<span class="crow-info"><b>${esc(group.name)}</b><small>${esc(group.hint || '')}</small></span>` +
        `<button class="crow-show" type="button" aria-label="Qayerda ekanini ko‘rsatish">Qayerda?</button>`;
      const input = row.querySelector('input');
      input.addEventListener('input', (e) => {
        stopHighlight(false);
        const value = e.target.value.toLowerCase();
        if (value === group.ref) delete state.groupColors[group.id]; else state.groupColors[group.id] = value;
        paintColors();
        clearTimeout(renderTimer); renderTimer = setTimeout(render, 60);
      });
      input.addEventListener('change', () => haptic('select'));
      row.querySelector('.crow-show').addEventListener('click', () => { haptic('tap'); flashColor(group); });
      box.append(row);
    }
    paintColors();
  }
  /** Rang emojining qayerida ekanini ko'rsatadi: o'sha joylar pushti, qolgani kulrang (bir necha soniya). */
  let highlightTimer = null;
  function flashColor(group) {
    clearTimeout(highlightTimer);
    state.highlight = group.colors;
    const stage = $('stage');
    stage.dataset.hl = group.name;
    stage.classList.add('is-hl');
    for (const row of $('colorList').children) row.classList.toggle('is-shown', row.dataset.group === group.id);
    render();
    highlightTimer = setTimeout(() => stopHighlight(), 2200);
  }
  function stopHighlight(redraw = true) {
    clearTimeout(highlightTimer);
    $('stage').classList.remove('is-hl');
    for (const row of $('colorList').children) row.classList.remove('is-shown');
    if (!state.highlight) return;
    state.highlight = null;
    if (redraw) render();
  }

  const SIZE_LABELS = { 1: 'Odatiy', 1.2: 'Katta', 1.4: 'Juda katta', 1.6: 'Eng katta' };
  function buildSizes() {
    const t = state.template, block = $('sizeBlock'), box = $('sizes');
    block.hidden = !t.textSizes;
    box.textContent = '';
    if (!t.textSizes) return;
    $('sizeOut').textContent = SIZE_LABELS[state.textSize];
    engine().TEXT_SIZES.forEach((size, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(size === state.textSize));
      b.setAttribute('aria-label', SIZE_LABELS[size]);
      b.style.fontSize = `${0.8 + i * 0.16}rem`;
      b.textContent = 'Aa';
      b.addEventListener('click', () => {
        haptic('select');
        state.textSize = size;
        storage.set('es-size', String(size));
        buildSizes();
        render();
      });
      box.append(b);
    });
  }
  async function openEditor(template) {
    state.template = template;
    state.values = defaultValues(template);
    state.thickness = Number(storage.get('es-thick')) || 1.2;
    state.textSize = engine().TEXT_SIZES.includes(Number(storage.get('es-size'))) ? Number(storage.get('es-size')) : 1;
    const paletteId = PALETTE_OF_TEMPLATE[template.id];
    state.paletteId = template.colorPalette ? paletteId : null;
    state.palette = template.colorPalette ? clone(PALETTES.find((p) => p.id === paletteId)) : null;
    $('edName').textContent = template.name;
    $('edSub').textContent = SUBS[template.id] || ''; $('edSub').hidden = !SUBS[template.id];
    $('thick').value = String(state.thickness); $('thickOut').textContent = state.thickness.toFixed(1);
    state.groupColors = {}; state.highlight = null;
    clearTimeout(highlightTimer); $('stage').classList.remove('is-hl');
    buildFields();
    buildSwatches();
    buildSizes();
    buildColors();
    $('edTabs').querySelector('[data-pane="color"]').hidden = $('paletteBlock').hidden && $('colorsBlock').hidden;
    openPane('text');
    setMsg('');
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
      box.append(row, field({ id: 'fNumber', label: 'Karta raqami — faqat bezak, haqiqiysini yozmang', value: v.number, kind: 'num', placeholder: '0000 0000 0000 0000' }));
    } else {
      const textField = field({ id: 'fText', label: t.wrappedTextTarget ? 'Matn (Enter — yangi qator)' : t.shop ? 'Pastdagi yozuv' : 'Matn', value: v.text, max: limit,
        kind: t.wrappedTextTarget ? 'area' : 'text', placeholder: 'Emoji' });
      if (t.vectorTextTarget) {
        const row = document.createElement('div'); row.className = 'with-letter';
        row.append(textField, field({ id: 'fLetter', label: 'Harf', value: v.letter, extraClass: 'input-letter' }));
        box.append(row);
      } else {
        if (t.title) box.append(field({ id: 'fTitle', label: 'Asosiy matn (*so‘z* ramkada chiqadi)', value: v.title, max: E.SHOP_TITLE.maxLength, kind: 'area', placeholder: t.title }));
        box.append(textField);
      }
      if (t.phone) box.append(field({ id: 'fPhone', label: 'Telefon raqam', value: v.phone, placeholder: '+998 90 123 45 67' }));
      if (!t.wrappedTextTarget) {
        const sugg = document.createElement('div'); sugg.className = 'sugg';
        const name = (state.profile?.name || '').trim();
        const words = [...new Set([name, ...SUGGEST].filter((w) => w && [...w].length <= limit && E.validText(t, w)))];
        for (const word of words) {
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = word;
          b.addEventListener('click', () => { haptic('select'); $('fText').value = word; onInput(); });
          sugg.append(b);
        }
        box.append(sugg);
      }
    }
    for (const id of ['fTitle', 'fText', 'fLetter', 'fFirst', 'fLast', 'fNumber', 'fPhone']) {
      const el = $(id);
      if (!el) continue;
      el.addEventListener('input', onInput);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && id !== 'fTitle' && !(id === 'fText' && state.template.wrappedTextTarget)) { e.preventDefault(); el.blur(); }
      });
    }
    updateCounters();
  }
  function readValues() {
    const v = state.values, get = (id) => $(id)?.value;
    if ($('fTitle')) v.title = get('fTitle');
    if ($('fText')) v.text = get('fText');
    if ($('fLetter')) v.letter = get('fLetter').trim().slice(-1);
    if ($('fFirst')) v.firstName = get('fFirst');
    if ($('fLast')) v.lastName = get('fLast');
    if ($('fPhone')) { v.phone = get('fPhone').trim(); storage.set('es-phone', v.phone); }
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
    if ($('fTitle')) set('fTitleCount', [...E.normalizeTitle($('fTitle').value).replace(/\*/g, '')].length, E.SHOP_TITLE.maxLength);
    if ($('fText')) set('fTextCount', [...$('fText').value].length, E.textLengthLimit(t));
    if ($('fFirst')) set('fFirstCount', [...$('fFirst').value].length, 20);
    if ($('fLast')) set('fLastCount', [...$('fLast').value].length, 20);
  }
  /** Xato matni yoki '' (hammasi to'g'ri). */
  function validate() {
    const E = engine(), t = state.template, v = state.values;
    if (!t || !E) return 'Yuklanmoqda…';
    if (t.title && v.title.trim() && !E.validTitle(v.title)) return `Asosiy matn ${E.SHOP_TITLE.maxLength} belgigacha, ko‘pi bilan ${E.SHOP_TITLE.maxLines} qator bo‘lsin (lotin/rus harflari, raqamlar, tinish belgilari).`;
    if (t.phone && !E.phoneLines(v.phone)) return 'Telefon raqamni to‘g‘ri yozing. Masalan: +998 90 123 45 67';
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
    if (error && event?.target?.classList?.contains('input')) event.target.classList.add('is-bad');
    setMsg(error, Boolean(error));
    syncTelegramButtons();
    // Matn varaq bilan bitta: galereyaga qaytganda ham shu yozuv turadi.
    if (!error) {
      const text = (state.template.bankCardTarget ? state.values.firstName : state.values.text).replace(/\s+/g, ' ').trim();
      state.sheetText = text; $('sheetText').value = text; storage.set('es-text', text);
    }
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
    $(key).textContent = '';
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
        title: t.title ? E.normalizeTitle(v.title) : '', letter: v.letter, firstName: v.firstName.trim(), lastName: v.lastName.trim(), number: v.number, phone: v.phone, thickness: state.thickness, textSize: state.textSize
      });
      // Ranglar: 3 ta tanlangan rangdan barcha soyalar hisoblanadi (server ham xuddi shu xaritani qo'llaydi).
      if (t.customColors) {
        const colors = effectiveColors();
        // "Qayerda?" ko'rinishi: asl rang bo'yicha belgilanadi (tanlangan ranglar o'rniga).
        if (state.highlight) E.highlightColor(animation, state.highlight);
        else if (Object.keys(colors).length) E.recolor(animation, colors);
      }
      // Bepul foydalanuvchi: emojida bot nomi (suv belgisi) bo'ladi — oldindan ko'rsatamiz.
      if (state.profile?.watermark && E.addWatermark && !t.adaptive) E.addWatermark(animation, state.profile.watermark, t.shop ? E.SHOP_WATERMARK : undefined);
      // Adaptiv emoji oq (Telegram matn rangiga bo'yaydi) — oq fonda ko'rinishi uchun ko'rinishda to'q rang.
      if (t.adaptive && state.bg === 'light') E.recolor(animation, { '#ffffff': '#16161d' });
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
      title: t.title ? E.normalizeTitle(v.title) : '', letter: v.letter, firstName: v.firstName.trim(), lastName: v.lastName.trim(), number: v.number, phone: v.phone,
      thickness: state.thickness, textSize: state.textSize, colors: t.customColors && Object.keys(effectiveColors()).length ? effectiveColors() : undefined, palette: t.colorPalette ? state.palette && { base: state.palette.base, highlight: state.palette.highlight, light: state.palette.light } : undefined
    };
  }
  async function submit() {
    if (state.busy) return;
    readValues();
    const error = validate();
    if (error) { haptic('error'); openPane('text'); setMsg(error, true); return; }
    state.busy = true; syncTelegramButtons();
    $('ctaBtn').disabled = true;
    setMsg(`${state.template.shop ? 'Stiker' : 'Emoji'} paketga qo‘shilmoqda…`);
    try {
      const result = await api('emoji', bodyForApi());
      if (!result.ok) {
        if (result.reason === 'subscribe') { state.afterGate = 'editor'; showGate(result.subscribe || []); return; }
        if (result.reason === 'premium') { toast('Bu shablon Premium’da ochiladi'); openPremium('editor'); return; }
        if (result.reason === 'limit') { toast('Bepul limit tugadi. Premium bilan cheksiz'); openPremium('editor'); return; }
        throw new Error(result.error || 'Xatolik yuz berdi.');
      }
      state.result = result;
      state.packs = null;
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
    $('doneTitle').textContent = `${state.template.shop ? 'Stiker' : 'Emoji'} tayyor!`;
    $('doneMeta').textContent = `${result.created ? 'Yangi paketingiz yaratildi' : 'Paketingizga qo‘shildi'}: ${result.count}/${result.max}`;
    $('doneTip').textContent = result.created ? 'Paketni bir marta qo‘shib oling — keyingilari unga o‘zi tushadi.' : 'Botga ham yuborildi.';
    $('openPackBtn').hidden = IN_TG && Boolean(tg.MainButton); // Telegram'da — pastki tugma
    $('doneFilesBtn').hidden = !(result.packName && result.customEmojiId);
    destroyAnim('doneAnim');
    show('done');
    state.doneAnim = mountLottie('doneAnim', state.lastAnimation, { play: true });
    confetti();
    haptic('success');
  }
  function confetti() {
    const box = $('confetti');
    box.textContent = '';
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#5b3fd9', '#ff4fbf', '#ffd93d', '#ffffff'];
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

  // ---------------------------------------------------------------- PNG chizish (Studio'ning o'zida)
  // TGS — lottie canvas'da chiziladi va eng "to'la" kadr tanlanadi (ko'p animatsiyalar bo'sh kadrdan boshlanadi).
  // WEBP — rasm, WEBM — videoning o'rtasidagi kadr.
  const PNG_SIZE = 512;
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
  function opaqueScore(source) {
    const probe = document.createElement('canvas'); probe.width = probe.height = 48;
    const ctx = probe.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;
    let score = 0;
    for (let i = 3; i < data.length; i += 4) score += data[i];
    return score;
  }
  function canvasToPng(source, width, height) {
    const out = document.createElement('canvas'); out.width = out.height = PNG_SIZE;
    const ctx = out.getContext('2d');
    const scale = Math.min(PNG_SIZE / width, PNG_SIZE / height);
    const w = width * scale, h = height * scale;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, (PNG_SIZE - w) / 2, (PNG_SIZE - h) / 2, w, h);
    return out.toDataURL('image/png');
  }
  async function lottieToPng(animation) {
    if (!window.lottie) throw new Error('Animatsiya kutubxonasi yuklanmadi.');
    const box = document.createElement('div');
    box.style.cssText = `position:fixed;left:-10000px;top:0;width:${PNG_SIZE}px;height:${PNG_SIZE}px;pointer-events:none`;
    document.body.append(box);
    const anim = window.lottie.loadAnimation({
      container: box, renderer: 'canvas', loop: false, autoplay: false, animationData: clone(animation),
      rendererSettings: { preserveAspectRatio: 'xMidYMid meet', clearCanvas: true, dpr: 1 }
    });
    try {
      await nextFrame();
      const canvas = box.querySelector('canvas');
      if (!canvas) throw new Error('Rasmni chizib bo‘lmadi.');
      const total = Math.max(1, Math.floor(anim.totalFrames));
      let best = 0, bestScore = -1;
      for (let i = 0; i < 16; i++) {
        const frame = Math.round((i / 15) * (total - 1));
        anim.goToAndStop(frame, true);
        const score = opaqueScore(canvas);
        if (score > bestScore) { bestScore = score; best = frame; }
      }
      anim.goToAndStop(best, true);
      return canvasToPng(canvas, canvas.width, canvas.height);
    } finally {
      anim.destroy();
      box.remove();
    }
  }
  function base64ToBlob(base64, type) {
    const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
    return new Blob([bytes], { type });
  }
  function imageToPng(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(canvasToPng(img, img.naturalWidth, img.naturalHeight));
      img.onerror = () => reject(new Error('Rasmni o‘qib bo‘lmadi.'));
      img.src = url;
    });
  }
  function videoToPng(url) {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.preload = 'auto'; video.crossOrigin = 'anonymous';
      const timer = setTimeout(() => reject(new Error('Videoni o‘qib bo‘lmadi.')), 8000);
      video.onloadeddata = () => { video.currentTime = Math.min(video.duration / 2 || 0, 1.5); };
      video.onseeked = () => { clearTimeout(timer); resolve(canvasToPng(video, video.videoWidth, video.videoHeight)); };
      video.onerror = () => { clearTimeout(timer); reject(new Error('Bu qurilma video emojini o‘qiy olmadi.')); };
      video.src = url;
    });
  }
  /** item: { kind, animation | url } -> data:image/png;base64,... (xato bo'lsa — null, faqat asl fayl yuboriladi). */
  async function makePng(item) {
    try {
      if (item.kind === 'tgs') return await lottieToPng(item.animation);
      if (item.kind === 'webm') return await videoToPng(item.url);
      return await imageToPng(item.url);
    } catch (error) {
      console.warn('PNG:', error.message);
      return null;
    }
  }

  // ---------------------------------------------------------------- Paketlarim
  const KIND_LABEL = { tgs: 'Animatsiya', webm: 'Video', webp: 'Rasm' };
  function emojiCell(set, item) {
    const cell = document.createElement('button');
    cell.type = 'button'; cell.className = 'emoji-cell';
    cell.setAttribute('aria-label', `${KIND_LABEL[item.kind]} ${item.emoji}`);
    if (item.thumb) {
      const img = document.createElement('img');
      img.src = item.thumb; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
      img.onerror = () => { img.remove(); cell.prepend(item.emoji || '✨'); };
      cell.append(img);
    } else cell.append(item.emoji || '✨');
    cell.addEventListener('click', () => { haptic('tap'); openSheet({ set, ...item }); });
    return cell;
  }
  async function openPacks() {
    show('packs');
    const box = $('packList');
    if (state.packs) return renderPacks();
    box.innerHTML = '<div class="empty"><span class="dots"><i></i><i></i><i></i></span></div>';
    try {
      const result = await api('packs');
      if (!result.ok) {
        if (result.reason === 'subscribe') { state.afterGate = 'packs'; showGate(result.subscribe || []); return; }
        throw new Error(result.error || 'Paketlarni olib bo‘lmadi.');
      }
      state.packs = result.packs;
      renderPacks();
    } catch (error) {
      box.innerHTML = `<div class="empty"><p>${esc(error.message || 'Internet aloqasini tekshiring.')}</p><button class="soft" type="button">Qayta urinish</button></div>`;
      box.querySelector('button').addEventListener('click', openPacks);
    }
  }
  function renderPacks() {
    const box = $('packList');
    box.textContent = '';
    if (!state.packs.length) {
      box.innerHTML = '<div class="empty"><img src="thumbs/em-gift.webp" alt=""><p>Hali paketingiz yo‘q. Birinchi emojini yasang — paket o‘zi ochiladi.</p><button class="cta" type="button">Emoji yasash</button></div>';
      box.querySelector('button').addEventListener('click', () => openTab('gallery'));
      return;
    }
    for (const pack of state.packs) {
      const row = document.createElement('section');
      row.className = 'pack';
      row.innerHTML = `<div class="pack-head"><div><b>${esc(pack.title)}</b><small>${pack.count}/${pack.max}</small></div><button class="soft" type="button">Ochish</button></div><div class="emoji-grid"></div>`;
      row.querySelector('.soft').addEventListener('click', () => { haptic('tap'); openLink(pack.link); });
      row.querySelector('.emoji-grid').append(...pack.items.map((item) => emojiCell(pack.name, item)));
      box.append(row);
    }
  }

  // ---------------------------------------------------------------- Emoji yuklab olish
  function setDlMsg(text, error = false) { const m = $('dlMsg'); m.textContent = text; m.classList.toggle('is-error', error); }
  async function loadPack(body) {
    const btn = $('packLoad');
    btn.disabled = true;
    setDlMsg('Paket yuklanmoqda…');
    try {
      const result = await api('pack', body);
      if (!result.ok) {
        if (result.reason === 'subscribe') { state.afterGate = 'download'; showGate(result.subscribe || []); return; }
        throw new Error(result.error || 'Xatolik yuz berdi.');
      }
      state.dl = result;
      storage.set('es-pack-link', result.link);
      renderDlGrid();
      setDlMsg('Emojini bosing — kattaroq ko‘rasiz va faylini olasiz.');
      haptic('success');
    } catch (err) {
      haptic('error');
      setDlMsg(err.message, true);
    } finally {
      btn.disabled = false;
    }
  }
  function renderDlGrid() {
    const d = state.dl;
    $('dlPack').hidden = false;
    $('dlTitle').textContent = d.title;
    $('dlCount').textContent = `${d.items.length} ta`;
    const grid = $('dlGrid');
    grid.textContent = '';
    grid.append(...d.items.map((item) => emojiCell(d.name, item)));
  }

  // --- Ko'rinish oynasi (bitta emoji) ---
  function closeSheet() {
    try { state.sheetAnim?.destroy(); } catch {}
    state.sheetAnim = null;
    if (state.sheetItem?.url) URL.revokeObjectURL(state.sheetItem.url);
    state.sheetItem = null;
    $('sheetArt').textContent = '';
    $('sheet').hidden = true;
  }
  function sheetButton() {
    const btn = $('sheetSend');
    const premium = state.premium?.premium;
    btn.textContent = state.sending ? 'Yuborilmoqda…' : premium ? 'TGS va PNG yuborish' : 'Premium bilan yuklab olish';
    btn.disabled = state.sending || !state.sheetItem?.ready;
  }
  /** item: { set, key, kind, emoji } (to'plamdan) yoki { set, key, kind:'tgs', animation, own:true } (yaratilgan emoji). */
  async function openSheet(item) {
    closeSheet();
    state.sheetItem = { ...item, ready: false };
    $('sheet').hidden = false;
    $('sheetMeta').textContent = 'Yuklanmoqda…';
    sheetButton();
    if (!state.premium) refreshPremium().then(sheetButton).catch(() => {});
    const art = $('sheetArt');
    try {
      let data = item;
      if (!item.animation) {
        const result = await api('sticker', { set: item.set, key: item.key });
        if (!result.ok) throw new Error(result.error || 'Emojini yuklab bo‘lmadi.');
        data = result;
      }
      if (state.sheetItem?.key !== item.key) return; // oyna yopilgan / boshqa emoji ochilgan
      const current = state.sheetItem;
      if (data.kind === 'tgs') {
        current.animation = data.animation;
        const box = document.createElement('div'); box.id = 'sheetAnim'; art.append(box);
        state.sheetAnim = mountLottie('sheetAnim', data.animation, { play: true });
      } else {
        current.url = URL.createObjectURL(base64ToBlob(data.base64, data.type));
        const media = document.createElement(data.kind === 'webm' ? 'video' : 'img');
        media.src = current.url;
        if (data.kind === 'webm') { media.autoplay = true; media.loop = true; media.muted = true; media.playsInline = true; }
        art.append(media);
      }
      current.ready = true;
      $('sheetMeta').textContent = 'Fayllar bot bilan suhbatingizga keladi.';
    } catch (err) {
      $('sheetMeta').textContent = err.message;
    }
    if (state.sheetItem?.key !== item.key) return;
    sheetButton();
  }
  async function sendSheet() {
    const item = state.sheetItem;
    if (!item?.ready || state.sending) return;
    if (!state.premium?.premium) { haptic('tap'); closeSheet(); openPremium(state.screen); return; }
    state.sending = true; sheetButton();
    try {
      const png = await makePng(item);
      const result = await api('sticker/send', { set: item.set, key: item.key, png });
      if (!result.ok) {
        if (result.reason === 'premium') { closeSheet(); openPremium(state.screen); return; }
        throw new Error(result.error || 'Yuborib bo‘lmadi.');
      }
      haptic('success');
      toast(png ? 'Fayllar botga yuborildi' : 'Fayl botga yuborildi (PNG chizilmadi)');
      closeSheet();
    } catch (err) {
      haptic('error');
      alertBox(err.message);
    } finally {
      state.sending = false;
      sheetButton();
    }
  }
  /** Tayyor ekrani: yangi yaratilgan emojining TGS + PNG fayli. */
  function openOwnFiles() {
    const r = state.result;
    if (!r?.packName || !r.customEmojiId || !state.lastAnimation) return;
    haptic('tap');
    openSheet({ set: r.packName, key: r.customEmojiId, kind: 'tgs', animation: state.lastAnimation, emoji: '✨' });
  }

  // ---------------------------------------------------------------- Premium
  const fmtDate = (d) => { const x = new Date(d); const p = (n) => String(n).padStart(2, '0'); return `${p(x.getDate())}.${p(x.getMonth() + 1)}.${x.getFullYear()}`; };
  const fmtTime = (d) => { const x = new Date(d); return `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };
  const fmtSum = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  async function refreshPremium() {
    const result = await api('premium');
    if (!result.ok) throw new Error(result.error || 'Xatolik');
    state.premium = result;
    return result;
  }
  function stopPremTimer() { clearInterval(state.premTimer); state.premTimer = null; }
  function leavePremium() {
    stopPremTimer();
    const to = state.premFrom || 'gallery';
    state.premFrom = null;
    show(to);
    if (to === 'editor') mountEditorAnim();
  }
  /** from — qaytiladigan ekran (null — pastki menyudan ochilgan). */
  async function openPremium(from = null) {
    state.premFrom = from;
    show('premium');
    $('premBody').innerHTML = '<div class="empty"><span class="dots"><i></i><i></i><i></i></span></div>';
    try {
      await refreshPremium();
      state.premView = state.premium.premium ? 'active' : 'offer';
      renderPremium();
    } catch (err) {
      $('premBody').innerHTML = `<p class="msg is-error">${esc(err.message)}</p>`;
    }
  }
  function premButton(id, text, cls = 'cta') { return `<button class="${cls}" id="${id}" type="button">${text}</button>`; }
  function renderPremium() {
    const p = state.premium || {}, inv = state.invoice, body = $('premBody');
    const status = $('premStatus');
    status.textContent = p.admin ? 'Siz adminsiz — hammasi ochiq' : p.premium ? `Faol: ${fmtDate(p.until)} gacha` : state.premView === 'offer' ? 'Hozir bepul tarifdasiz. Premium bilan:' : 'Karta orqali to‘lov';
    $('premPerks').hidden = !['active', 'offer'].includes(state.premView);
    status.classList.toggle('is-on', Boolean(p.premium));
    const view = state.premView;
    if (view === 'active' || view === 'offer') {
      let html = '';
      if (p.onSale) html += `<div class="price"><b>${fmtSum(p.price)}</b><span>so‘m, ${p.days} kun</span></div>`;
      if (!p.admin && p.onSale) html += premButton('premBuy', p.premium ? 'Uzaytirish' : 'Sotib olish');
      else if (!p.premium) html += '<p class="hint">Hozircha sotuvda emas. Botdagi «Do‘stlar» bo‘limida bepul olish mumkin.</p>';
      if (p.premium) html += premButton('premToDl', 'Emoji yuklab olish', 'soft');
      body.innerHTML = html;
    } else if (view === 'invoice') {
      body.innerHTML =
        '<div class="pay-card">' +
          `<div class="pay-row"><small>Karta raqami</small><button class="copy" type="button" data-copy="${esc(inv.card.replace(/\s/g, ''))}"><b>${esc(inv.card)}</b><em>Nusxalash</em></button></div>` +
          (inv.holder ? `<div class="pay-row"><small>Karta egasi</small><b>${esc(inv.holder)}</b></div>` : '') +
          `<div class="pay-row"><small>Summa</small><button class="copy is-amount" type="button" data-copy="${inv.amount}"><b>${esc(inv.amountText)} so‘m</b><em>Nusxalash</em></button></div>` +
          `<p class="warn">Aynan <b>${esc(inv.amountText)} so‘m</b> o‘tkazing, ${fmtSum(inv.price)} emas: to‘lov shu summa orqali o‘zi topiladi.</p>` +
          `<p class="hint">Hisob ${fmtTime(inv.expiresAt)} gacha amal qiladi</p>` +
        '</div>' +
        premButton('premPaid', 'To‘lov qildim') +
        premButton('premBack', 'Orqaga', 'soft');
    } else if (view === 'wait') {
      body.innerHTML =
        '<div class="state-card">' +
          '<div class="ring" id="premRing"><b id="premLeft">60</b><small>soniya</small></div>' +
          '<h3>To‘lov tekshirilmoqda…</h3>' +
          `<p>${esc(inv.amountText)} so‘m tushishi bilan Premium yoqiladi</p>` +
        '</div>';
    } else if (view === 'notfound') {
      body.innerHTML =
        '<div class="state-card"><h3>To‘lov hali topilmadi</h3>' +
        `<p>Aynan <b>${esc(inv.amountText)} so‘m</b> o‘tkazgan bo‘lsangiz, adminga so‘rov yuboring — qo‘lda tekshiradi.</p></div>` +
        premButton('premAsk', 'Adminga so‘rov yuborish') +
        premButton('premRecheck', 'Qayta tekshirish', 'soft');
    } else if (view === 'asked') {
      body.innerHTML =
        '<div class="state-card"><h3>So‘rov adminga yuborildi</h3>' +
        '<p>Admin kartani tekshirib tasdiqlagach, premium yoqiladi va botda xabar olasiz.</p></div>' +
        premButton('premRecheck', 'Qayta tekshirish', 'soft');
    } else if (view === 'expired') {
      body.innerHTML =
        '<div class="state-card"><h3>Hisob muddati tugagan</h3>' +
        '<p>Pul o‘tkazgan bo‘lsangiz — adminga so‘rov yuboring. Aks holda yangi hisob oching.</p></div>' +
        premButton('premAsk', 'Adminga so‘rov yuborish') +
        premButton('premBuy', 'Yangi hisob ochish', 'soft');
    } else if (view === 'paid') {
      body.innerHTML =
        `<div class="state-card"><h3>Premium yoqildi!</h3><p>${p.until ? fmtDate(p.until) + ' gacha faol.' : ''} Endi emojilarni TGS va PNG qilib olasiz.</p></div>` +
        premButton('premToDl', 'Emoji yuklab olish');
    }
  }
  async function premBuy() {
    haptic('tap');
    const btn = $('premBuy'); if (btn) btn.disabled = true;
    try {
      const result = await api('premium/buy');
      if (!result.ok) {
        if (result.reason === 'subscribe') { state.afterGate = 'premium'; showGate(result.subscribe || []); return; }
        throw new Error(result.error || 'Xatolik yuz berdi.');
      }
      state.invoice = result.invoice;
      state.premView = 'invoice';
      renderPremium();
    } catch (err) { haptic('error'); alertBox(err.message); if (btn) btn.disabled = false; }
  }
  /** Bir marta tekshirish: true — to'langan (ko'rinish yangilangan). */
  async function premCheckOnce() {
    const result = await api('premium/check', { id: state.invoice.id });
    if (!result.ok) return false;
    if (result.status === 'paid') {
      stopPremTimer();
      state.premium = { ...(state.premium || {}), premium: true, until: result.until };
      refreshPremium().catch(() => {});
      state.premView = 'paid';
      if (state.screen === 'premium') { renderPremium(); haptic('success'); }
      return true;
    }
    if (result.status === 'cancelled') { stopPremTimer(); state.premView = 'offer'; renderPremium(); return true; }
    if (result.status === 'expired') { stopPremTimer(); state.premView = 'expired'; renderPremium(); return true; }
    if (result.adminAsked) state.invoice.adminAsked = true;
    return false;
  }
  // "✅ To'lov qildim": 1 daqiqa (har 5 soniyada tekshiruv), keyin — "Adminga so'rov yuborish".
  function premWait() {
    haptic('tap');
    stopPremTimer();
    state.premView = 'wait';
    renderPremium();
    const deadline = Date.now() + 60 * 1000;
    let lastCheck = 0, checking = false;
    const tick = async () => {
      if (state.screen !== 'premium') { stopPremTimer(); return; }
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      const ring = $('premRing');
      if (ring) { ring.style.setProperty('--p', String(left / 60)); $('premLeft').textContent = String(left); }
      if (checking) return;
      if (left === 0) {
        stopPremTimer(); checking = true;
        const paid = await premCheckOnce().catch(() => false);
        if (!paid) { state.premView = state.invoice.adminAsked ? 'asked' : 'notfound'; renderPremium(); haptic('warning'); }
        return;
      }
      if (Date.now() - lastCheck >= 5000) {
        lastCheck = Date.now(); checking = true;
        await premCheckOnce().catch(() => false);
        checking = false;
      }
    };
    state.premTimer = setInterval(tick, 500);
    tick();
  }
  async function premAsk() {
    haptic('tap');
    const btn = $('premAsk'); if (btn) btn.disabled = true;
    try {
      const result = await api('premium/ask', { id: state.invoice.id });
      if (!result.ok) throw new Error(result.error || 'Yuborib bo‘lmadi.');
      state.invoice.adminAsked = true;
      state.premView = 'asked';
      renderPremium();
      haptic('success');
    } catch (err) { alertBox(err.message); if (btn) btn.disabled = false; }
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0';
      document.body.append(t); t.select(); try { document.execCommand('copy'); } catch {} t.remove();
    }
    haptic('success');
    toast('Nusxalandi');
  }
  function bindStudioExtras() {
    $('tabbar').addEventListener('click', (e) => { const tab = e.target.closest('button')?.dataset.tab; if (tab) openTab(tab); });
    $('packLoad').addEventListener('click', () => {
      const link = $('packLink').value.trim();
      if (!link) { setDlMsg('Avval paket havolasini qo‘ying.', true); $('packLink').focus(); return; }
      $('packLink').blur();
      loadPack({ link });
    });
    $('packLink').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('packLoad').click(); } });
    $('packLink').value = storage.get('es-pack-link') || '';
    $('pasteBtn').addEventListener('click', async () => {
      haptic('tap');
      try {
        const text = await navigator.clipboard.readText();
        if (text) { $('packLink').value = text.trim(); $('packLoad').click(); return; }
      } catch {}
      $('packLink').focus();
      toast('Havolani maydonga qo‘ying');
    });
    for (const el of document.querySelectorAll('#sheet [data-close]')) el.addEventListener('click', () => { haptic('tap'); closeSheet(); });
    $('sheetSend').addEventListener('click', sendSheet);
    $('doneFilesBtn').addEventListener('click', openOwnFiles);
    // Premium ekranidagi tugmalar (ko'rinish qayta chiziladi — shuning uchun bitta tinglovchi).
    $('premBody').addEventListener('click', (e) => {
      const copy = e.target.closest('[data-copy]');
      if (copy) { copyText(copy.dataset.copy); return; }
      const id = e.target.closest('button')?.id;
      if (id === 'premBuy') premBuy();
      else if (id === 'premPaid') premWait();
      else if (id === 'premRecheck') premWait();
      else if (id === 'premAsk') premAsk();
      else if (id === 'premBack') { haptic('tap'); state.premView = state.premium?.premium ? 'active' : 'offer'; renderPremium(); }
      else if (id === 'premToDl') { haptic('tap'); stopPremTimer(); state.premFrom = null; show('download'); }
    });
  }

  // ---------------------------------------------------------------- Majburiy obuna
  function showGate(list) {
    const box = $('gateList');
    box.textContent = '';
    for (const ch of list) {
      const a = document.createElement('a');
      a.className = 'gate-item'; a.href = ch.url;
      a.innerHTML = `<b>${esc(ch.title)}</b><em>Obuna bo‘lish</em>`;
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
      haptic('success'); toast('Rahmat! Obuna tasdiqlandi');
      if (state.afterGate === 'editor' && state.template) { show('editor'); mountEditorAnim(); }
      else if (state.afterGate === 'download') show('download');
      else if (state.afterGate === 'packs') openPacks();
      else if (state.afterGate === 'premium') openPremium();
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
    $('sheetText').addEventListener('input', (e) => setSheetText(e.target.value));
    $('sheetText').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
    $('sheetClear').addEventListener('click', () => { haptic('tap'); $('sheetText').value = ''; setSheetText(''); $('sheetText').focus(); });
    $('modes').addEventListener('click', (e) => {
      const mode = e.target.closest('button')?.dataset.mode;
      if (!mode || mode === state.mode) return;
      haptic('select'); state.mode = mode; storage.set('es-mode', mode);
      renderGallery();
    });
    $('edTabs').addEventListener('click', (e) => { const pane = e.target.closest('button')?.dataset.pane; if (pane) { haptic('select'); openPane(pane); } });
    $('thick').addEventListener('input', (e) => {
      state.thickness = Math.round(Number(e.target.value) * 10) / 10;
      $('thickOut').textContent = state.thickness.toFixed(1);
      storage.set('es-thick', String(state.thickness));
      clearTimeout(renderTimer); renderTimer = setTimeout(render, 90);
    });
    $('thick').addEventListener('change', () => haptic('select'));
    $('colorsReset').addEventListener('click', () => {
      haptic('tap');
      stopHighlight(false);
      state.groupColors = {};
      paintColors();
      render();
    });
    for (const b of document.querySelectorAll('.bg-switch button')) {
      b.addEventListener('click', () => {
        haptic('select');
        state.bg = b.dataset.bg; storage.set('es-bg', state.bg);
        if (state.template?.adaptive) render();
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
    $('againBtn').addEventListener('click', () => { haptic('tap'); show('editor'); openPane('text'); mountEditorAnim(); $('fText')?.select(); });
    $('galleryBtn').addEventListener('click', () => { haptic('tap'); destroyAnim('anim'); show('gallery'); });
    $('gateCheck').addEventListener('click', recheckGate);
    bindStudioExtras();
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
    state.mode = MODES[storage.get('es-mode')] ? storage.get('es-mode') : 'emoji';
    state.filter = storage.get('es-filter') || 'all';
    state.sheetText = (storage.get('es-text') || '').slice(0, 16);
    $('sheetText').value = state.sheetText;

    if (!IN_TG) {
      const config = await fetch('api/config').then((r) => r.json()).catch(() => ({}));
      showInfo('Telegram orqali oching', 'Botni oching va yozuv maydoni yonidagi <b>Studio</b> tugmasini bosing.',
        config.bot ? { url: `https://t.me/${config.bot}`, label: 'Botni ochish' } : null);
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
      refreshPremium().catch(() => {}); // Premium holati (fonda)
    } catch {
      showInfo('Ulanib bo‘lmadi', 'Internet aloqasini tekshirib, qayta urinib ko‘ring.',
        { url: '#', label: 'Qayta urinish', onClick: (e) => { e.preventDefault(); location.reload(); } });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
