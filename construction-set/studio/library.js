/* Named snapshots and portable designs for the PLYBOX Construction Set. */
(() => {
  'use strict';
  const product = 'PLYBOX Construction Set';
  const draftKey = 'plybox-set-studio.v2.draft';
  const savedPrefix = 'plybox-set-studio.v2.saved.';
  const legacyKey = 'plybox-construction-set-design-1';
  const standards = [12, 18, 24, 30];
  const maxBytes = 1024 * 1024;
  const stylesheet = new URL('library.css', document.currentScript.src).href;
  const snapshot = design => ({product, version: 2, design});
  const clone = object => JSON.parse(JSON.stringify(object));

  function parse(text) {
    if (text.length > maxBytes) throw Error('This design exceeds the file size limit.');
    return JSON.parse(text, (key, value) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw Error('Invalid design file.');
      return value;
    });
  }
  function legacyDesign(old, thickness) {
    if (!old || !Array.isArray(old.heights) || !Array.isArray(old.backs) ||
        !Number.isFinite(old.thickness) || old.thickness < 17 || old.thickness > 25 ||
        !['birch', 'vermilion'].includes(old.finish)) throw Error('Invalid older design.');
    return {
      name: String(old.name || 'Saved shelving').slice(0, 90),
      preset: typeof old.preset === 'string' ? old.preset : 'custom',
      thickness, feet: false, customSize: false, moduleSize: {w: 396, h: 396 + 2 * thickness, d: 396},
      heights: old.heights, backs: old.backs, bays: {}, finishes: {}, seam: 'continuous',
      frameFinish: 'birch', backFinish: old.finish === 'vermilion' ? 'ember' : 'birch', frontFinish: 'birch'
    };
  }
  function element(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function button(label, click, cls) {
    const node = element('button', label, cls);
    node.type = 'button';
    node.addEventListener('click', click);
    return node;
  }
  function data64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 4096) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 4096));
    }
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  }
  function shareInput(raw) {
    if (!/^[a-zA-Z0-9_-]+$/.test(raw) || raw.length > maxBytes * 2) throw Error('Invalid design link.');
    return Uint8Array.from(atob(raw.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
  }
  async function encode(design) {
    const bytes = new TextEncoder().encode(JSON.stringify(snapshot(design)));
    let encoded = 'v2.' + data64(bytes);
    if (typeof CompressionStream === 'function' && typeof DecompressionStream === 'function') {
      const gzip = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
      const compressed = new Uint8Array(await new Response(gzip).arrayBuffer());
      if (compressed.length < bytes.length) encoded = 'z2.' + data64(compressed);
    }
    return encoded;
  }
  async function shareUrl(design) {
    const url = new URL('https://plybox.xyz/');
    url.hash = 'set=' + await encode(design);
    return url.href;
  }
  async function fromLink(value) {
    const parts = value.split('.');
    if (parts.length !== 2 || !['v2', 'z2'].includes(parts[0])) throw Error('Invalid design link.');
    const bytes = shareInput(parts[1]);
    if (parts[0] === 'v2') return parse(new TextDecoder().decode(bytes));
    if (typeof DecompressionStream !== 'function') throw Error('Open this design link in a current browser.');
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const item = await reader.read();
        if (item.done) break;
        total += item.value.byteLength;
        if (total > maxBytes) throw Error('This design exceeds the file size limit.');
        chunks.push(item.value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    return parse(await new Blob(chunks).text());
  }
  function downloadDesign(design) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot(design), null, 2)], {type: 'application/json'}));
    const link = document.createElement('a');
    const name = String(design.name || 'design').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    link.download = 'PLYBOX-' + (name || 'design') + '.json';
    link.href = url;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function init({getDesign, applyDesign, validate, notify}) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = stylesheet;
    document.head.append(css);
    const modal = element('dialog', undefined, 'set-library');
    const title = element('h2');
    title.id = 'set-library-title';
    modal.setAttribute('aria-labelledby', title.id);
    const close = button('Close', () => modal.close(), 'lib-close');
    const header = element('header');
    header.append(title, close);
    const content = element('div', undefined, 'lib-content');
    modal.append(header, content);
    document.body.append(modal);
    const show = name => {
      title.textContent = name;
      content.replaceChildren();
      if (!modal.open) {
        const host = document.fullscreenElement || document.body;
        if (modal.parentElement !== host) host.append(modal);
        modal.showModal();
      }
    };
    const message = (text, parent = content) => {
      parent.querySelector('.lib-error')?.remove();
      const note = element('p', text, 'lib-error');
      note.setAttribute('role', 'status');
      parent.append(note);
    };
    function autosave(design = getDesign()) {
      try {
        localStorage.setItem(draftKey, JSON.stringify(snapshot(design)));
        return true;
      } catch {
        return false;
      }
    }
    function apply(design) {
      if (!validate(design) || applyDesign(clone(design)) === false) throw Error('Invalid design.');
      autosave(getDesign());
    }
    function named() {
      const entries = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key?.startsWith(savedPrefix)) continue;
          try {
            const data = parse(localStorage.getItem(key));
            if (data?.product === product && data.version === 2 && validate(data.design)) entries.push(data);
          } catch { /* A broken entry does not prevent reopening other saves. */ }
        }
      } catch { return []; }
      return entries.sort((a, b) => Number(b.savedAt) - Number(a.savedAt));
    }
    function selectGauge(old, source) {
      const draft = legacyDesign(old, 18);
      if (!validate(draft)) throw Error('Invalid older design.');
      show('Choose a stock thickness');
      content.append(element('p', 'This design used ' + old.thickness + ' mm measured plywood. Choose a standard thickness to recalculate the openings, panels and estimate in this version.'));
      const form = element('form');
      const label = element('label', 'Nominal plywood thickness');
      const select = document.createElement('select');
      const prompt = new Option('Select thickness', '');
      prompt.disabled = true;
      select.add(prompt);
      for (const t of standards) select.add(new Option(t + ' mm', String(t)));
      select.value = '';
      select.required = true;
      label.append(select);
      const submit = element('button', 'Open design', 'lib-primary');
      submit.type = 'submit';
      form.append(label, submit);
      form.onsubmit = event => {
        event.preventDefault();
        try {
          apply(legacyDesign(old, Number(select.value)));
          modal.close();
          notify('Opened ' + source + ' at ' + select.value + ' mm.');
        } catch { message('This design could not be opened.'); }
      };
      content.append(form);
    }
    function openPayload(data, source, legacyDraft = false) {
      if (!data || (data.product !== product && !(legacyDraft && data.product === undefined))) throw Error('Wrong product.');
      if (data.version === 2) apply(data.design);
      else if (data.version === 1 && Number.isFinite(data.design?.thickness)) {
        const old = data.design;
        if (!standards.includes(old.thickness)) {
          selectGauge(old, source);
          return;
        }
        apply(legacyDesign(old, old.thickness));
      } else throw Error('Unrecognised design version.');
      if (modal.open) modal.close();
      if (source !== 'working design') notify('Opened ' + source + '.');
    }
    async function restore() {
      const link = new URLSearchParams(location.hash.slice(1)).get('set');
      if (link) {
        try {
          openPayload(await fromLink(link), 'shared design');
          const url = new URL(location.href);
          url.hash = '';
          history.replaceState(history.state, '', url);
          return true;
        } catch {
          notify('This design link could not be opened.');
          return false;
        }
      }
      try {
        const draft = localStorage.getItem(draftKey);
        if (draft) { openPayload(parse(draft), 'working design'); return true; }
        const old = localStorage.getItem(legacyKey);
        if (old) { openPayload(parse(old), 'earlier construction set', true); return true; }
      } catch { notify('Your last design could not be reopened.'); }
      return false;
    }
    function save() {
      show('Save design');
      const form = element('form');
      const label = element('label', 'Design name');
      const name = document.createElement('input');
      name.name = 'design-name';
      name.type = 'text';
      name.required = true;
      name.maxLength = 90;
      name.value = getDesign().name || 'My shelving';
      label.append(name);
      const action = element('button', 'Save design', 'lib-primary');
      action.type = 'submit';
      form.append(label, element('p', 'Each save keeps a named version in this browser.', 'lib-muted'), action);
      form.onsubmit = event => {
        event.preventDefault();
        const design = {...clone(getDesign()), name: name.value.trim()};
        if (!design.name) { name.focus(); return; }
        if (!validate(design)) { message('Check the design before saving.'); return; }
        const savedAt = Date.now();
        try {
          const id = globalThis.crypto?.randomUUID?.() || savedAt + '-' + Math.random().toString(36).slice(2);
          localStorage.setItem(savedPrefix + id, JSON.stringify({...snapshot(design), savedAt}));
        } catch {
          message('This browser could not store the design. Download a design file to keep it.');
          return;
        }
        apply(design);
        modal.close();
        notify('Saved “' + design.name + '”.');
      };
      content.append(form, button('Download design file', () => downloadDesign({...getDesign(), name: name.value.trim() || getDesign().name}), 'lib-text'));
      name.focus();
      name.select();
    }
    async function copy(design, container) {
      container.querySelector('.lib-share-fallback')?.remove();
      try {
        const url = await shareUrl(design);
        try {
          await navigator.clipboard.writeText(url);
          notify('Editable design link copied.');
        } catch {
          const label = element('label', 'Copy editable design link', 'lib-share-fallback');
          const input = document.createElement('input');
          input.type = 'text';
          input.readOnly = true;
          input.value = url;
          label.append(input);
          container.append(label);
          input.focus();
          input.select();
        }
      } catch { message('Use Download JSON to share this design.', container); }
    }
    function open() {
      show('My designs');
      const list = element('div', undefined, 'lib-list');
      for (const item of named()) {
        const row = element('div', undefined, 'lib-row');
        const info = element('div', undefined, 'lib-info');
        const bays = item.design.heights.flat().reduce((n, h) => n + h, 0);
        const when = new Date(item.savedAt);
        const day = Number.isFinite(when.valueOf()) ? when.toLocaleString('en-GB', {dateStyle: 'short', timeStyle: 'short'}) + ' · ' : '';
        info.append(element('strong', item.design.name), element('small', day + bays + (bays === 1 ? ' bay' : ' bays')));
        row.append(info, button('Open', () => {
          try { openPayload(item, 'saved design'); } catch { message('This saved version could not be opened.'); }
        }));
        list.append(row);
      }
      if (!list.childElementCount) list.append(element('p', 'Your named designs will appear here when you save them on this device.', 'lib-muted'));
      content.append(list);
      const portability = element('section', undefined, 'lib-portable');
      portability.append(element('h3', 'Current design'));
      const actions = element('div', undefined, 'lib-actions');
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = '.json,application/json';
      picker.hidden = true;
      picker.onchange = async () => {
        const file = picker.files[0];
        if (!file) return;
        try {
          if (file.size > maxBytes) throw Error('Large file.');
          openPayload(parse(await file.text()), 'design file');
        } catch { message('Choose a valid PLYBOX Construction Set JSON file.', portability); }
        picker.value = '';
      };
      actions.append(button('Copy design link', () => copy(getDesign(), portability)), button('Download JSON', () => downloadDesign(getDesign())), button('Import JSON', () => picker.click()), picker);
      portability.append(actions);
      if (location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
        portability.append(element('p', 'Preview links open on this computer. Share a JSON file to open a design on another device.', 'lib-muted'));
      }
      const paste = document.createElement('details');
      const pasteTitle = element('summary', 'Open a design code');
      const pasteForm = document.createElement('form');
      const pasteLabel = element('label', 'Design code or editable link');
      const input = document.createElement('textarea');
      input.rows = 2;
      input.maxLength = 2 * maxBytes;
      input.required = true;
      const load = element('button', 'Open design');
      load.type = 'submit';
      pasteLabel.append(input);
      pasteForm.append(pasteLabel, load);
      paste.append(pasteTitle, pasteForm);
      pasteForm.onsubmit = async event => {
        event.preventDefault();
        try {
          let code = input.value.trim();
          if (code.includes('#')) code = new URLSearchParams(code.split('#').pop()).get('set') || '';
          openPayload(await fromLink(code), 'design code');
        } catch { message('Paste a complete PLYBOX design code or editable link.', pasteForm); }
      };
      portability.append(paste);
      content.append(portability);
    }
    return {save, open, restore, autosave};
  }
  window.SetLibrary = {init, encode, decode: fromLink};
})();
