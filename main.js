(() => {
  'use strict';
  const {
    presets,
    finishes,
    bounds,
    normalise,
    build,
    encode,
    decode
  } = Plybox;
  const $ = id => document.getElementById(id);
  const get = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem('plybox.studio.' + key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const put = (key, value) => {
    try {
      localStorage.setItem('plybox.studio.' + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  };
  const icons = {
    folder: 'M3 6h6l2 3h10v10H3z',
    save: 'M4 3h13l3 3v15H4z M8 3v6h8V3 M8 21v-7h8v7',
    grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    cube: 'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10',
    fit: 'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
    ruler: 'M2 14L15 1l7 7L9 21z M6 11l3 3 M10 7l3 3 M14 3l3 3',
    orbit: 'M3 12c0-3 4-6 9-6s9 3 9 6-4 6-9 6 M3 7v5h5 M10 12h4',
    undo: 'M8 5l-5 5 5 5 M4 10h10a6 6 0 0 1 6 6',
    redo: 'M16 5l5 5-5 5 M20 10H10a6 6 0 0 0-6 6',
    reset: 'M3 4v6h6 M4 10a8 8 0 1 1 1 8',
    list: 'M8 5h13 M8 12h13 M8 19h13 M3 5h1 M3 12h1 M3 19h1'
  };
  document.querySelectorAll('[data-icon]').forEach(el => {
    el.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[el.dataset.icon] +
      '"/></svg>';
  });

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  function button(label, onClick, cls = 'quiet bordered') {
    const b = node('button', label, cls);
    b.type = 'button';
    b.onclick = onClick;
    return b;
  }
  const query=new URLSearchParams(location.search),example=query.get('example');
  const openBackExample=example==='open-back',doorExample=example==='door';
  const draftKey=openBackExample||doorExample?'draft.'+example:'draft';
  const startDesign=openBackExample?{...presets.sideboard,name:'Open-back sideboard',front:'open',back:false}:presets.sideboard;
  let state = decode(location.hash) || normalise(get(draftKey,startDesign)),
    model, tick = 0,
    showDims = false;
  let selected = null,
    sceneMode = 'studio',
    spread = .6;
  const undo = [],
    redo = [];
  let viewMode = '3d', panTool = false;
  let surfaceSelection = null;
  let cabinetPose=null, inspectedFace='', modulePose=null;
  const view = PlyView.create($('furniture'), $('shadow'), $('guides'), draw),
    pose = view.pose;

  function draw() {
    if (!tick) tick = requestAnimationFrame(() => {
      tick = 0;
      view.draw(showDims);
    });
  }

  function notify(msg) {
    $('notice').textContent = msg;
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => $('notice').textContent = '', 2800);
  }

  function remember() {
    undo.push({
      ...state
    });
    if (undo.length > 60) undo.shift();
    redo.length = 0;
  }

  function update(patch, record = true) {
    // A whole-design control replaces just the corresponding local overrides.
    const clear = [];
    if ('finish' in patch) clear.push('finish');
    if ('front' in patch || 'bayMask' in patch) clear.push('closed');
    if ('shelves' in patch) clear.push('shelves');
    if (clear.length && !('edits' in patch)) {
      const edits = {};
      for (const [key, data] of Object.entries(state.edits)) {
        const filtered = Object.fromEntries(Object.entries(data).filter(([field]) => !clear.includes(
          field)));
        if (Object.keys(filtered).length) edits[key] = filtered;
      }
      patch = {
        ...patch,
        edits
      };
    }
    const next = normalise({
      ...state,
      ...patch
    });
    if (JSON.stringify(next) === JSON.stringify(state)) return false;
    if (record) remember();
    state = next;
    sync();
    return true;
  }

  function travel(from, to) {
    if (!from.length) return;
    to.push(state);
    state = from.pop();
    sync();
  }

  function camera(mode) {
    if (mode === 'underside' && sceneMode === 'room') {
      sceneMode = 'studio';
      sceneUI();
    }
    viewMode = mode;
    if (mode === '3d') Object.assign(pose, {
      yaw: .49,
      pitch: .26
    });
    else if (mode === 'underside') Object.assign(pose, {yaw:.28,pitch:-.74});
    else Object.assign(pose, {
      yaw: mode === 'front' ? 0 : Math.PI / 2,
      pitch: 0
    });
    fitCamera();
    cameraUI();
    draw();
  }

  function cameraUI() {
    ['3d', 'front', 'side', 'underside'].forEach(k => $('view-' + k).setAttribute('aria-pressed', String(k ===
      viewMode)));
    $('view-name').textContent = {
      front: 'Front elevation',
      side: 'Side elevation',
      underside: 'Underside',
      detail: 'Isolated panel',
      '3d': 'Axonometric view'
    } [viewMode];
    $('dimensions').setAttribute('aria-pressed', String(showDims));
  }
  for (const [key, label] of [
      ['w', 'Width'],
      ['h', 'Height'],
      ['d', 'Depth']
    ]) {
    const row = node('div', undefined, 'size-row'),
      l = node('label', label),
      slider = node('input'),
      number = node('input');
    l.htmlFor = 'num-' + key;
    slider.type = 'range';
    number.type = 'number';
    for (const input of [slider, number]) {
      input.min = bounds[key][0];
      input.max = bounds[key][1];
      input.step = 1;
    }
    slider.id = 'range-' + key;
    slider.setAttribute('aria-label', label + ' in millimetres');
    number.id = l.htmlFor;
    let started = false;
    slider.oninput = () => {
      if (update({
          [key]: Number(slider.value)
        }, !started)) started = true;
    };
    slider.onchange = slider.onblur = () => started = false;
    number.onchange = () => {
      if (number.value.trim()) update({
        [key]: number.valueAsNumber
      });
      number.value = state[key];
    };
    number.onkeydown = e => {
      if (e.key === 'Enter') number.blur();
    };
    row.append(l, slider, number);
    $('size-fields').append(row);
  }
  for (const [key, [name, colour]] of Object.entries(finishes)) {
    const b = button('', () => surfaceSelection ? applySurface(key) : applyPanelFinish(key),
      'swatch' + (key === 'birch' ? ' wood' : ''));
    b.title = name;
    b.setAttribute('aria-label', name);
    b.id = 'finish-' + key;
    b.style.setProperty('--color', colour);
    $('swatches').append(b);
  }
  $('front').onchange = () => {
    const front = $('front').value;
    let bayMask = state.bayMask;
    if (front === 'custom') {
      bayMask = 0;
      for (let i = 0; i < model.cols; i++)
        if (state.front === 'closed' || (state.front === 'mixed' && i !== Math.floor(model.cols / 2)))
          bayMask |= 1 << i;
    }
    update({
      front,
      bayMask
    });
  };
  for (const key of ['t', 'shelves', 'back']) $(key).onchange = () => update({
    [key]: key === 't' ? Number($(key).value) : key === 'front' ? $(key).value : $(key).checked
  });

  function selectionKey(s) {
    return s ? s.id + '.' + s.bay : '';
  }

  function applyPanelFinish(finish) {
    update({bodyFinish:finish, finish, frontFacing:null, surfaces:{}});
  }
  function clearFrontFaces(target,finish) {
    const surfaces={...state.surfaces}, remaining={...surfaces[target]};
    delete remaining.zp; delete remaining.zn;
    if(finish && state.frontFacing && finish!==state.frontFacing)remaining.zp=finish;
    if(Object.keys(remaining).length)surfaces[target]=remaining;else delete surfaces[target];
    return surfaces;
  }

  function pickSurface(selection,focus=false) {
    if(!selection)endIsolation();
    surfaceSelection=selection;
    if(selection && selected)selectBay(null);
    finishUI();draw();
    if(selection && focus)$('finish-panel').scrollIntoView({block:'nearest'});
  }
  function defaultFace(p) {
    return p.panel==='left' ? 'xn' : 'xyz'[p.grain]+'p';
  }
  function endIsolation(){
    if(!cabinetPose)return;
    Object.assign(pose,cabinetPose.pose);viewMode=cabinetPose.mode;
    cabinetPose=null;inspectedFace='';view.isolate(false);cameraUI();
  }
  function orientInspection(key,face){
    if(!cabinetPose||key===inspectedFace)return;
    inspectedFace=key;
    const angles={yp:[.16,1.18],yn:[.16,-1.18],xp:[1.32,.12],xn:[-1.32,.12],zp:[.14,.12],zn:[Math.PI-.14,.12]};
    [pose.yaw,pose.pitch]=angles[face];fitCamera();viewMode='detail';cameraUI();
  }
  $('isolate-face').onclick=()=>{
    if(cabinetPose)endIsolation();
    else{
      if(sceneMode!=='studio'){sceneMode='studio';sceneUI();}
      cabinetPose={pose:{...pose},mode:viewMode};
      view.isolate(true);
    }
    finishUI();draw();
  };
  function pickPanelFace(hit) {
    if (!hit?.part?.panel) return;
    if (!Plybox.broadFaces(hit.part.grain).includes(hit.face)) {
      notify('Exposed plywood edge. Select a broad face to change its finish.');
      return;
    }
    pickSurface({id:hit.id, panel:hit.part.panel, face:hit.face},true);
  }
  function faceKeys(piece, face) {
    return face==='both' ? Plybox.broadFaces(piece.grain) : [face];
  }
  function applySurface(finish) {
    const s=surfaceSelection, key=s.id+'.'+s.panel;
    const piece=model.modulesList.find(m=>m.id===s.id).kit.pieces.find(p=>p.panel===s.panel);
    const surfaces={...state.surfaces};
    setFaceFinishes(surfaces,key,piece,faceKeys(piece,s.face),finish);
    update({surfaces});
  }
  function setFaceFinishes(surfaces,key,piece,keys,finish) {
    const changes={...surfaces[key]};
    for(const face of keys) {
      const base=Plybox.defaultFinish(piece,face);
      if(finish && finish!==base)changes[face]=finish;else delete changes[face];
    }
    if(Object.keys(changes).length)surfaces[key]=changes;else delete surfaces[key];
  }
  function finishUI() {
    const active=Boolean(surfaceSelection);
    $('isolate-face').textContent=cabinetPose?'Show whole cabinet':'Inspect this face';
    $('isolate-face').setAttribute('aria-pressed',String(Boolean(cabinetPose)));
    $('surface-controls').hidden=!active;
    $('restore-face').hidden=!active;
    $('front-scope-help').hidden=active;
    $('finish-fronts').setAttribute('aria-pressed',String(!active));
    $('finish-surface').setAttribute('aria-pressed',String(active));
    updateInteractionHint();
    let current=state.finish, label=finishes[current][0];
    if(active) {
      const s=surfaceSelection, mod=model.modulesList.find(m=>m.id===s.id) || model.modulesList[0];
      s.id=mod.id;
      $('module-row').hidden=model.modules===1;
      $('surface-module').replaceChildren(...model.modulesList.map((m,i)=>new Option('Module '+(i+1),m.id)));
      $('surface-module').value=mod.id;
      const panels=mod.kit.pieces.filter(p=>p.panel);
      const part=panels.find(p=>p.panel===s.panel) || panels.find(p=>p.panel==='top');
      const broad=Plybox.broadFaces(part.grain);
      if(part.panel!==s.panel || (s.face!=='both' && !broad.includes(s.face))){
        s.panel=part.panel; s.face=defaultFace(part);
      }
      $('surface-panel').replaceChildren(...panels.map(p=>new Option(Plybox.panelName(p),p.panel)));
      $('surface-panel').value=part.panel;
      $('surface-face').replaceChildren(...broad.map(k=>new Option(Plybox.faceNames[k]+' face',k)),
        new Option('Both broad faces','both'));
      $('surface-face').value=s.face;
      const keys=faceKeys(part,s.face), finishesHere=keys.map(k=>Plybox.faceFinish(part,k));
      current=finishesHere.every(v=>v===finishesHere[0])?finishesHere[0]:null;
      label=current?finishes[current][0]:'Mixed finishes';
      $('restore-face').disabled=!keys.some(k=>Object.hasOwn(part.faces||{},k));
      const shown=s.face==='both'?defaultFace(part):s.face;
      view.setSurface({...s,face:shown});
      orientInspection(s.id+'.'+s.panel+'.'+shown,shown);
    }else{
      const colours=panelFinishes();
      current=colours.length===1?colours[0]:null;
      label=current?finishes[current][0]:'Mixed finishes';
      view.setSurface(null);
    }
    $('finish-label').textContent=current?Plybox.stockName(current):label;
    for(const k of Object.keys(finishes))$('finish-'+k).setAttribute('aria-pressed',String(k===current));
    showLayoutChoice();
  }
  function panelFinishes() {
    return [...new Set(model.schedule.flatMap(row=>row.spec.stock))];
  }
  function startPicking(focus) {
    pickSurface({id:selected?.id || model.modulesList[0].id,panel:'top',face:'yp'},focus);
  }
  $('finish-fronts').onclick=()=>pickSurface(null);
  $('finish-surface').onclick=()=>{if(!surfaceSelection)startPicking(false);};
  $('surface-module').onchange=()=>pickSurface({...surfaceSelection,id:$('surface-module').value});
  $('surface-panel').onchange=()=>{
    const mod=model.modulesList.find(m=>m.id===surfaceSelection.id);
    const p=mod.kit.pieces.find(p=>p.panel===$('surface-panel').value);
    pickSurface({id:mod.id,panel:p.panel,face:defaultFace(p)});
  };
  $('surface-face').onchange=()=>pickSurface({...surfaceSelection,face:$('surface-face').value});
  $('restore-face').onclick=()=>applySurface(null);

  function selectBay(s, focus = false) {
    selected = s;
    view.setSelection(s);
    if(model)refreshJoints();
    bayUI();
    draw();
    if (focus && s) {
      const panel = $('bay-inspector');
      panel.closest('.scroll').scrollTop = 0;
      if (innerWidth <= 630) panel.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth'
      });
    }
  }

  function editBay(field, value) {
    if (!selected) return;
    const key = selectionKey(selected);
    update({
      ...(field==='finish'?{surfaces:clearFrontFaces(selected.id+'.front'+selected.bay,value)}:{}),
      edits: {
        ...state.edits,
        [key]: {
          ...state.edits[key],
          [field]: value
        }
      }
    });
  }
  for (const [key, [name]] of Object.entries(finishes)) $('bay-finish').add(new Option(name, key));
  $('bay-closed').onchange = () => editBay('closed', $('bay-closed').checked);
  function pressSelectedDoor(){
    if(!selected)return;
    view.pressDoor(selected.id,selected.bay);
    bayUI();draw();
  }
  $('press-door').onclick=pressSelectedDoor;
  $('bay-finish').onchange = () => editBay('finish', $('bay-finish').value);
  $('bay-shelves').onchange = () => editBay('shelves', Number($('bay-shelves').value));
  $('clear-bay').onclick = () => selectBay(null);
  $('inherit-bay').onclick = () => {
    const edits = {...state.edits};
    delete edits[selectionKey(selected)];
    update({edits,surfaces:clearFrontFaces(selected.id+'.front'+selected.bay)});
  };
  $('choose-bay').onchange = () => {
    if(surfaceSelection)pickSurface(null);
    const key = $('choose-bay').value;
    if (!key) {
      selectBay(null);
      return;
    }
    const parts = key.split('.');
    const bay = Number(parts.pop());
    selectBay({
      id: parts.join('.'),
      bay
    }, true);
  };

  function bayUI() {
    const keys = model.modulesList.map(v => v.id).join('/') + '#' + model.cols;
    const chooser = $('choose-bay');
    if (chooser.dataset.keys !== keys) {
      chooser.dataset.keys = keys;
      chooser.replaceChildren(new Option('Select a bay', ''));
      model.modulesList.forEach((mod, i) => mod.bays.forEach((_, j) => {
        const label = (model.modules > 1 ? 'Module ' + (i + 1) + ' · ' : '') + 'Bay ' + (j + 1);
        chooser.add(new Option(label, mod.id + '.' + j));
      }));
    }
    const index = selected ? model.modulesList.findIndex(m => m.id === selected.id) : -1;
    const bay = model.modulesList[index]?.bays[selected?.bay];
    if (!bay) {
      selected = null;
      view.setSelection(null);
    }
    chooser.value = selectionKey(selected);
    showLayoutChoice();
    $('bay-inspector').hidden = !bay;
    if (!bay) return;
    $('bay-title').textContent = (model.modules > 1 ? 'Module ' + (index + 1) + ' · ' : '') + 'Bay ' + (
      selected.bay + 1);
    $('bay-closed').checked = bay.closed;
    $('latch-row').hidden=!bay.closed||sceneMode==='assembly';
    const released=view.isReleased(selected.id,selected.bay);
    $('latch-state').textContent=released?'Open · 45°':'Door latched';
    $('press-door').textContent=released?'Close and latch':'Press to open';
    const frontFaces=state.surfaces[selected.id+'.front'+selected.bay] || {};
    $('inherit-bay').disabled = !Object.hasOwn(state.edits, selectionKey(selected)) && !frontFaces.zp && !frontFaces.zn;
    $('bay-finish').value = frontFaces.zp ?? state.frontFacing ?? bay.finish;
    $('bay-finish').disabled = !bay.closed;
    const shelves = $('bay-shelves');
    if (shelves.options.length !== model.maxShelves + 1) {
      shelves.replaceChildren();
      for (let i = 0; i <= model.maxShelves; i++) shelves.add(new Option(String(i), String(i)));
    }
    shelves.value = String(bay.shelves);
  }

  const whiteStock=query.get('stock')==='white';
  function sync() {
    $('brace-note').hidden=state.back;
    $('design-title').textContent = state.name;
    for (const k of ['w', 'h', 'd']) {
      const s = $('range-' + k);
      s.value = state[k];
      s.style.setProperty('--pct', ((Number(s.value) - Number(s.min)) / (Number(s.max) - Number(s.min)) *
        100) + '%');
      $('num-' + k).value = state[k];
    }
    for (const k of ['shelves', 'back']) $(k).checked = state[k];
    $('t').value = state.t;
    $('front').value = state.front;
    $('undo').disabled = !undo.length;
    $('redo').disabled = !redo.length;
    model = build(state);
    const kitPrice=PlyPricing.compareFinishes(model);
    const priceText=PlyPricing.display(kitPrice);
    $('live-price').textContent=priceText;
    $('price').href=PlyQuote.requestUrl(state,whiteStock);
    $('price').setAttribute('aria-label','Request a quote, guide price '+priceText);
    const comparison=$('finish-comparison');
    comparison.hidden=kitPrice.birchRetail===null || kitPrice.retail===kitPrice.birchRetail;
    comparison.textContent=comparison.hidden?'':'Same design in natural birch '+PlyPricing.display({retail:kitPrice.birchRetail})+' · Selected laminate +'+PlyPricing.display({retail:kitPrice.retail-kitPrice.birchRetail});
    $('modal-price').textContent=priceText;
    $('modal-price').previousElementSibling.textContent=kitPrice.review?'Guide price':'Kit estimate';
    $('price-label').textContent=kitPrice.retail===null?'Custom kit':kitPrice.review?'Guide price':'Kit estimate';
    view.setModel(model);
    refreshJoints();
    bayUI();
    finishUI();
    if (sceneMode === 'assembly') $('part-info').textContent = 'Select a part to inspect';
    const bays = $('bays');
    bays.replaceChildren();
    if (state.front === 'custom')
      for (let i = 0; i < model.cols; i++) {
        const closed = Boolean(state.bayMask & (1 << i));
        const b = button('Bay ' + (i + 1), () => update({
          bayMask: state.bayMask ^ (1 << i)
        }), 'bay-button');
        b.setAttribute('aria-label', 'Front panel on bay ' + (i + 1));
        b.setAttribute('aria-pressed', String(closed));
        bays.append(b);
      }
    for (const [key, v] of [
        ['w', model.width],
        ['h', model.height],
        ['d', model.depth]
      ]) {
      const target = $('total-' + key);
      target.replaceChildren(document.createTextNode(v.toLocaleString('en-GB') + ' '), node('em', 'mm'));
    }
    $('total-n').textContent = model.modules;
    $('cabinet-count').hidden = model.modules === 1;
    put(draftKey, state);
    if (location.hash.startsWith('#v=1&design=') && location.protocol !== 'file:') {
      try {
        history.replaceState(null, '', '#' + encode(state));
      } catch {}
    }
    draw();
  }
  $('undo').onclick = () => travel(undo, redo);
  $('redo').onclick = () => travel(redo, undo);
  function layoutCabinet() {
    return surfaceSelection?.id || selected?.id || model.modulesList[0].id;
  }
  function showLayoutChoice() {
    $('legacy-layout').hidden = model.modules === 1;
    if (model.modules === 1) return;
    $('layout-count').textContent = 'Layout of ' + model.modules + ' cabinets';
    const position = model.modulesList.findIndex(m => m.id === layoutCabinet()) + 1;
    $('use-one-cabinet').textContent = position > 1 ? 'Use cabinet ' + position + ' only' : 'Use first cabinet only';
  }
  $('use-one-cabinet').onclick = () => {
    const prefix = layoutCabinet() + '.';
    function keepCabinetEntries(entries) {
      return Object.fromEntries(Object.entries(entries)
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, value]) => ['0.0.0.' + key.slice(prefix.length), value]));
    }
    loadDesign({...state, nx:1, ny:1, nz:1,
      edits:keepCabinetEntries(state.edits), surfaces:keepCabinetEntries(state.surfaces)});
    notify('Switched to one cabinet. Undo restores the layout.');
  };
  $('reset').onclick = () => {
    view.latchAll();
    pickSurface(null);
    selectBay(null);
    update(presets.sideboard);
    camera('3d');
  };
  for (const mode of ['3d', 'front', 'side', 'underside']) $('view-' + mode).onclick = () => camera(mode);

  function fitCamera() {
    Object.assign(pose, {zoom:1, panX:0, panY:0});
  }
  const limitZoom = zoom => Math.max(.45, Math.min(3, zoom));
  function zoomBy(factor, anchorX=0, anchorY=0) {
    const previous = pose.zoom;
    pose.zoom = limitZoom(previous * factor);
    // Anchors and camera offsets are fractions of the viewport, relative to its centre.
    const ratio = pose.zoom / previous;
    pose.panX = anchorX + (pose.panX - anchorX) * ratio;
    pose.panY = anchorY + (pose.panY - anchorY) * ratio;
    draw();
  }
  $('zoom-in').onclick = () => zoomBy(1.18);
  $('zoom-out').onclick = () => zoomBy(1 / 1.18);
  $('fit').onclick = () => {
    fitCamera();
    draw();
  };
  $('dimensions').onclick = () => {
    showDims = !showDims;
    cameraUI();
    draw();
  };
  const area = document.querySelector('.canvas-area'),
    points = new Map();

  function updateInteractionHint() {
    const select = surfaceSelection ? 'Select a face' : sceneMode === 'assembly' ? 'Select a part' : 'Press a door';
    const drag = panTool ? 'Drag to pan' : 'Drag to orbit';
    $('interaction-hint').textContent = select + ' · ' + drag;
  }
  $('pan').onclick = () => {
    panTool = !panTool;
    $('pan').setAttribute('aria-pressed', String(panTool));
    area.classList.toggle('pan-tool', panTool);
    updateInteractionHint();
  };
  function pan(dx, dy, rect=area.getBoundingClientRect()) {
    pose.panX += dx / rect.width;
    pose.panY += dy / rect.height;
    draw();
  }
  function orbit(dx, dy) {
    pose.yaw -= dx * .009;
    if (sceneMode === 'room') pose.yaw = Math.max(-1.12, Math.min(1.12, pose.yaw));
    pose.pitch = Math.min(1.55, Math.max(sceneMode === 'room' ? .015 : -1.55, pose.pitch + dy * .008));
    viewMode = '3d';
    cameraUI();
    draw();
  }

  function sceneUI() {
    endIsolation();
    if(sceneMode!=='assembly'&&modulePose)setJoint('module');
    area.dataset.scene=sceneMode;
    $('scene-mode').value=sceneMode;
    for(const button of document.querySelectorAll('[data-mode]'))
      button.setAttribute('aria-pressed',String(button.dataset.mode === sceneMode));
    $('assembly-tools').hidden = sceneMode !== 'assembly';
    $('part-info').textContent = 'Select a part to inspect';
    $('dimensions').disabled = sceneMode === 'assembly';
    if (sceneMode === 'room') {
      pose.pitch = .22;
      pose.yaw = .36;
      viewMode = '3d';
      cameraUI();
    }
    view.setScene(sceneMode, spread);
    refreshJoints();
    bayUI();
    finishUI();
    draw();
  }
  function setJoint(key){
    if(key==='module'&&modulePose){
      Object.assign(pose,modulePose);modulePose=null;
    }else if(key!=='module'){
      modulePose??={...pose};
      fitCamera();
      Object.assign(pose,key==='hinge'?{yaw:2.45,pitch:.24,zoom:1.12}:{yaw:.60,pitch:.35,zoom:1.08});
    }
    $('joint-inspect').value=key;
    view.setJoint(key);
    viewMode='3d';cameraUI();
    $('part-info').textContent=key==='hinge'?'Cup and clip arm · Cabinet mounting plate':
      key==='frame'?'Countersunk clearance hole · Mating edge pilot':'Select a part to inspect';
    draw();
  }
  function refreshJoints(){
    const chooser=$('joint-inspect');
    const available=view.hasHinge(surfaceSelection?.id??selected?.id);
    chooser.querySelector('[value=hinge]').disabled=!available;
    if(chooser.value==='hinge'&&!available)setJoint('module');
  }
  $('joint-inspect').onchange=e=>setJoint(e.target.value);
  $('scene-mode').onchange = () => {
    sceneMode = $('scene-mode').value;
    sceneUI();
  };
  for(const button of document.querySelectorAll('[data-mode]')) button.onclick = () => {
    sceneMode = button.dataset.mode;
    sceneUI();
  };
  $('spread').oninput = () => {
    spread = Number($('spread').value) / 100;
    view.setScene(sceneMode, spread);
    draw();
  };
  function fingerPair() {
    const [a,b] = points.values();
    const rect = area.getBoundingClientRect();
    return {
      x: ((a[0]+b[0])/2-rect.left)/rect.width-.5,
      y: ((a[1]+b[1])/2-rect.top)/rect.height-.5,
      distance: Math.max(1, Math.hypot(a[0]-b[0], a[1]-b[1]))
    };
  }
  let tap, dragPans, pinchStart;
  area.onpointerdown = e => {
    if ((e.button !== 0 && e.button !== 1) || points.size >= 2) return;
    if (e.button === 1) e.preventDefault(); // Suppress browser autoscroll.
    if (!points.size) {
      dragPans = panTool || e.shiftKey || e.button === 1;
      pinchStart = null;
    }
    tap = points.size || e.shiftKey || e.button !== 0 ? null : {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY
    };
    area.setPointerCapture(e.pointerId);
    points.set(e.pointerId, [e.clientX, e.clientY]);
    if (points.size === 2) pinchStart = {...fingerPair(), ...pose};
  };
  area.onpointermove = e => {
    const last = points.get(e.pointerId);
    if (!last) return;
    const next = [e.clientX, e.clientY];
    points.set(e.pointerId, next);
    if (tap && Math.hypot(next[0] - tap.x, next[1] - tap.y) < 5) return;
    if (tap) {
      last[0] = tap.x;
      last[1] = tap.y;
      tap = null;
    }
    const dx = next[0] - last[0], dy = next[1] - last[1];
    if (points.size === 1 && !pinchStart) {
      if (dragPans) pan(dx, dy);
      else orbit(dx, dy);
    } else if (points.size === 2) {
      const pair = fingerPair();
      pose.zoom = limitZoom(pinchStart.zoom * pair.distance / pinchStart.distance);
      const ratio = pose.zoom / pinchStart.zoom;
      pose.panX = pair.x + (pinchStart.panX - pinchStart.x) * ratio;
      pose.panY = pair.y + (pinchStart.panY - pinchStart.y) * ratio;
      draw();
    }
  };
  area.onpointerup = e => {
    points.delete(e.pointerId);
    if (tap?.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 5) {
      const rect = area.getBoundingClientRect(),
        x=e.clientX-rect.left, y=e.clientY-rect.top, hit=view.hit(x,y,!!surfaceSelection);
      if(surfaceSelection) {
        pickPanelFace(hit);
      } else if (sceneMode === 'assembly') {
        const p = hit?.part;
        const row = p && model.schedule.find(row=>row.key===p.scheduleKey);
        const quantity = row?.qty;
        $('part-info').textContent = p ? p.label + ' · ' + (p.round ? 'Ø' + p.sx + ' × ' + p.sy : Plybox
            .partSize(p).join(' × ')) + ' mm · ' + row.spec.description +
          ' · ' + quantity + ' in design' : 'Select a part to inspect';
      } else {
        const part=view.hit(x,y,true);
        if(part?.part?.label==='Front'&&(part.face==='zp'||(part.face==='zn'&&part.part.swing))){
          selectBay({id:part.id,bay:Number(part.part.panel.slice(5))},true);
          pressSelectedDoor();
        }else if(hit?.id)selectBay({id:hit.id,bay:hit.bay},true);
        else if(part?.part?.panel)pickPanelFace(part);
        else selectBay(null);
      }
    }
    tap = null;
  };
  area.onpointercancel = area.onlostpointercapture = e => {
    points.delete(e.pointerId);
    if (tap?.id === e.pointerId) tap = null;
  };
  area.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = area.getBoundingClientRect();
    zoomBy(Math.exp(-e.deltaY * .0015), (e.clientX-rect.left)/rect.width-.5, (e.clientY-rect.top)/rect.height-.5);
  }, {
    passive: false
  });
  area.onkeydown = e => {
    const dirs = {
      ArrowLeft: [12, 0],
      ArrowRight: [-12, 0],
      ArrowUp: [0, 8],
      ArrowDown: [0, -8]
    };
    if (dirs[e.key]) {
      e.preventDefault();
      const [dx,dy] = dirs[e.key];
      if (panTool || e.shiftKey) pan(-dx*3,-dy*4);
      else orbit(dx,dy);
    } else if (e.key === '+' || e.key === '=') zoomBy(1.12);
    else if (e.key === '-') zoomBy(1 / 1.12);
  };
  document.addEventListener('keydown', e => {
    if ($('modal').open || e.target.matches('input,select,textarea')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) travel(redo, undo);
      else travel(undo, redo);
    }
  });
  new ResizeObserver(draw).observe(area);

  function dialog(title) {
    $('modal-title').textContent = title;
    const body = $('modal-body');
    body.classList.remove('quote-summary');
    body.replaceChildren();
    if (!$('modal').open) $('modal').showModal();
    return body;
  }
  $('modal').setAttribute('aria-labelledby', 'modal-title');
  $('close').onclick = () => $('modal').close();
  $('modal').addEventListener('click', e => {
    if (e.target !== $('modal')) return;
    const r = $('modal').getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $(
      'modal').close();
  });

  function loadDesign(p) {
    view.latchAll();
    pickSurface(null);
    selectBay(null);
    update(normalise(p));
    camera('3d');
    $('modal').close();
  }
  $('presets').onclick = () => {
    const body = dialog('Choose a starting point'),
      cards = node('div', undefined, 'cards');
    body.append(cards);
    for (const p of Object.values(presets)) {
      const b = button('', () => loadDesign(p), 'card'),
        c = node('canvas');
      c.width = 320;
      c.height = 190;
      const m = build(p);
      PlyView.drawDiagram(c.getContext('2d'), PlyView.mesh(m), PlyView.frame(m, c.width, c.height, {
        yaw: .42,
        pitch: .25,
        zoom: .95
      }));
      b.append(c, node('strong', p.name), node('small', p.w + ' × ' + p.h + ' × ' + p.d + ' mm'));
      cards.append(b);
    }
  };

  function library() {
    const items = get('library', []);
    return Array.isArray(items) ? items.filter(x => x && typeof x.id === 'string' && x.design).map(x => ({
      ...x,
      design: normalise(x.design)
    })) : [];
  }
  $('save').onclick = () => {
    const body = dialog('Save design'),
      form = node('form'),
      label = node('label', 'Design name'),
      input = node('input');
    input.className = 'name-field';
    input.required = true;
    input.maxLength = 60;
    input.value = state.name;
    label.append(input);
    const actions = node('div', undefined, 'dialog-actions'),
      submit = node('button', 'Save to my designs', 'dark');
    submit.type = 'submit';
    actions.append(submit,button('Copy design link',()=>share(body),'quiet bordered'));
    form.append(label, actions);
    body.append(form, node('p', 'Save a named copy in this browser, or copy a link to open this version on another device.', 'muted spec-note'));
    input.focus();
    input.select();
    form.onsubmit = e => {
      e.preventDefault();
      if (!input.value.trim()) {
        input.setCustomValidity('Enter a design name.');
        input.reportValidity();
        input.oninput = () => input.setCustomValidity('');
        return;
      }
      const design = normalise({
        ...state,
        name: input.value
      });
      const list = library();
      list.unshift({
        id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
        design,
        date: new Date().toISOString()
      });
      if (!put('library', list)) {
        body.append(node('p',
          'Browser storage is unavailable. Export your design specification instead.'));
        return;
      }
      update({
        name: design.name
      });
      $('modal').close();
      notify('Saved to My designs');
    };
  };

  function showLibrary() {
    const body = dialog('My designs'),
      list = library();
    if (!list.length) body.append(node('p',
      'Your saved designs will appear here. Use Save design to keep a version on this device.'));
    for (const item of list) {
      const row = node('div', undefined, 'item'),
        desc = node('div'),
        p = item.design;
      desc.append(node('strong', p.name), node('small', p.w + ' × ' + p.h + ' × ' + p.d + ' mm · ' +
        finishes[p.finish][0]));
      row.append(desc, button('Open', () => loadDesign(p)), button('Remove', () => {
        const remaining = library().filter(x => x.id !== item.id);
        if (put('library', remaining)) $('library').onclick();
        else notify('Could not update saved designs');
      }, 'quiet'));
      body.append(row);
    }
  }
  $('library').onclick = showLibrary;
  const openKit=initial=>PlyKit.show(dialog('Explore your kit'), model, surfaceSelection?.id??selected?.id,download,initial,state.name,whiteStock);
  $('kit').onclick = () => openKit('stock');
  $('construction-detail').onclick = () => openKit('hardware');

  function download(content, type, ext) {
    const url = URL.createObjectURL(new Blob([content], {
        type
      })),
      a = node('a');
    a.href = url;
    a.download = (state.name.replace(/[^a-z0-9-]+/gi, '-') || 'plybox') + '.' + ext;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function share(body) {
    const url = Plybox.designUrl(location.href);
    url.hash = Plybox.shareHash(state);
    if(whiteStock)url.searchParams.set('stock','white');
    if (url.protocol === 'file:') {
      notify('Export a design file to share this offline copy.');
      return;
    }
    let field = body.querySelector('.share-field');
    if (!field) {
      field = node('input');
      field.className = 'share-field';
      field.readOnly = true;
      field.setAttribute('aria-label', 'Design link');
      body.append(field);
    }
    field.value = url.href;
    field.focus();
    field.select();
    navigator.clipboard?.writeText(url.href).then(() => notify('Design link copied')).catch(() => {});
  }
  $('schedule').onclick = () => {
    const body = dialog('Design specification'),
      intro = node('div', undefined, 'spec-intro');
    const faceFinishes = panelFinishes().map(key=>finishes[key][0]);
    intro.append(node('strong', state.name), node('p', [model.width, model.height, model.depth].join(
        ' × ') + ' mm overall' + (model.modules > 1 ? ' · ' + model.modules + ' cabinets' : '') +
      ' · Panel finishes: ' + faceFinishes.join(' / '), 'muted'));
    body.append(intro);
    const drawing = PlyDrawing(model, state.name);
    body.append(drawing);
    const wrap = node('div', undefined, 'schedule-wrap'),
      table = node('table'),
      head = table.createTHead().insertRow();
    for (const h of ['Part', 'Dimensions (mm)', 'Material', 'Qty']) head.append(node('th', h));
    const tbody = table.createTBody(),
      csv = [
        ['Part', 'Length or diameter (mm)', 'Width (mm)', 'Thickness or height (mm)', 'Material',
          'Quantity'
        ]
      ];
    for (const s of model.schedule) {
      const row = tbody.insertRow(),
        material = s.spec.description;
      const size = s.round ? 'Ø' + s.size[0] + ' × ' + s.size[2] : s.size.join(' × ');
      const part=s.locations?.length ? s.label+' ('+s.locations.join(' / ')+')' : s.label;
      for (const v of [part, size, material, s.qty]) row.append(node('td', v));
      csv.push([part, s.size[0], s.round ? '' : s.size[1], s.size[2], material, s.qty]);
    }
    wrap.append(table);
    body.append(wrap, node('p',
      'Cabinet dimensions include feet. Shelf widths include 3 mm fitting clearance. Open Joints and fixings for hardware and panel drilling maps.',
      'muted spec-note'));
    const actions = node('div', undefined, 'dialog-actions');
    actions.append(button('Download CSV', () => download(csv.map(r => r.join(',')).join('\r\n'),
        'text/csv', 'csv'), 'dark'),
      button('Drawing (SVG)', () => download(new XMLSerializer().serializeToString(drawing),
        'image/svg+xml', 'svg')), button('Print', () => window.print()), button('Share link', () =>
        share(body)), button('Export design', () => download(JSON.stringify({
        version: 1,
        design: state
      }, null, 2), 'application/json', 'json')));
    body.append(actions);
  };
  const openLibrary = $('library').onclick;
  $('library').onclick = () => {
    openLibrary();
    const body = $('modal-body'),
      file = node('input');
    file.type = 'file';
    file.accept = '.json,application/json';
    file.hidden = true;
    const actions = node('div', undefined, 'dialog-actions');
    actions.append(button('Import design', () => file.click()), file);
    body.append(actions);
    file.onchange = async () => {
      try {
        const f = file.files[0];
        if (!f) return;
        if (f.size > 4*1024*1024) throw Error();
        const data = JSON.parse(await f.text());
        if (data.version !== 1 || !data.design || !['w', 'h', 'd'].every(k => Number.isFinite(data
            .design[k]))) throw Error();
        loadDesign(normalise(data.design));
        notify('Design imported');
      } catch {
        body.append(node('p', 'Choose a JSON file exported by Plybox Studio.'));
      }
    };
  };
  window.addEventListener('hashchange', () => {
    const design = decode(location.hash);
    if (design) loadDesign(design);
  });
  sync();
  cameraUI();
  if(openBackExample){Object.assign(pose,{yaw:Math.PI-.36,pitch:.25});draw();}
  if(doorExample){
    const mod=model.modulesList.find(m=>m.bays.some(b=>b.closed));
    if(mod){selectBay({id:mod.id,bay:mod.bays.findIndex(b=>b.closed)});pressSelectedDoor();}
  }
  const inspect=query.get('inspect');
  if(inspect==='price')PlyQuote.show(dialog('Your kit estimate'),model,state,whiteStock);
  if(inspect==='hardware')openKit('hardware');
  if(inspect==='frame'||inspect==='hinge'){
    if(inspect==='hinge'){
      const mod=model.modulesList.find(m=>view.hasHinge(m.id));
      if(mod)selectBay({id:mod.id,bay:mod.bays.findIndex(b=>b.closed)});
    }
    sceneMode='assembly';sceneUI();
    if(inspect==='frame'||view.hasHinge(selected?.id))setJoint(inspect);
  }
})();
