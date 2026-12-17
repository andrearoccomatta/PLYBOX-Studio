/* Construction Set Studio. Geometry, viewing state and recoverable design edits stay separate. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const copy = value => JSON.parse(JSON.stringify(value));
  const mm = n => n.toLocaleString('en-GB',{maximumFractionDigits:2})+' mm';
  const money = new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:0});
  const accents = {birch:Plybox.finishes.birch,ember:Plybox.finishes.ember,...Plybox.finishes};
  const patterns = {continuous:'Continuous',leftPair:'Pairs from the left',rightPair:'Pairs from the right',perBay:'One panel per bay'};
  const fronts = ['open','door','drawer'];
  const singleSize = t => ({w:396,h:396+2*t,d:396});
  const base = {name:'',preset:'',heights:[[1],[]],moduleSize:singleSize(18),thickness:18,customSize:false,feet:true,
    frameFinish:'birch',backFinish:'birch',frontFinish:'ember',backs:[],bays:{},finishes:{},seam:'continuous',seams:{}};
  const starters = {
    sideboard:{name:'Low sideboard',heights:[[1,1,1],[]],backs:['0:0:0','0:1:0','0:2:0'],bays:{'0:0:0':{front:'door',shelves:1},'0:1:0':{front:'open',shelves:1},'0:2:0':{front:'door',shelves:1}}},
    drawer:{name:'Drawer sideboard',heights:[[1,1,1],[]],backs:['0:0:0','0:1:0','0:2:0'],bays:{'0:0:0':{front:'door',shelves:1},'0:1:0':{front:'open',shelves:1},'0:2:0':{front:'drawer',shelves:0}}},
    bedside:{name:'Bedside cabinet',heights:[[1],[]],backs:['0:0:0'],bays:{'0:0:0':{front:'door',shelves:1}}},
    starter:{name:'Two-bay starter',heights:[[1,1],[]],brace:'C04'},
    c04:{name:'Open bookshelf',heights:[[4,4,4,4],[]],brace:'C04'},
    'c04-wide':{name:'Low bookshelf',heights:[[2,2,2,2],[]],brace:'C04'},
    single:{name:'Single bay',heights:[[1],[]]},
    step:{name:'Stepped shelving',heights:[[3,2,1],[]],backs:['0:0:0','0:0:1','0:1:0'],backFinish:'forest'},
    island:{name:'Four-bay sample',heights:[[2,1],[1]],backs:['0:1:0','1:0:0'],backFinish:'ember'},
    wall:{name:'Storage wall',heights:[[4,4,4,4,4,4],[]],backs:['0:0:0','0:2:0','0:4:0'],bays:{'0:0:0':{front:'door',shelves:0},'0:2:0':{front:'drawer',shelves:0},'0:4:0':{front:'door',shelves:0}}}
  };
  function preset(id){return copy({...base,...starters[id],preset:id});}
  const icons = {
    tools:'M3 17 17 3l4 4L7 21z M14 6l2 2m-6 2 2 2m-6 2 2 2',folder:'M3 7h6l2 2h10v10H3z M3 7V5h7l2 2h7v2',save:'M4 3h13l3 3v15H4z M8 3v6h8V3 M8 21v-8h8v8',
    arrow:'M6 18 18 6 M7 6h11v11',grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',pan:'M12 2v20 M2 12h20 M9 5l3-3 3 3 M9 19l3 3 3-3 M5 9l-3 3 3 3 M19 9l3 3-3 3',
    fit:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',expand:'M9 3H3v6 M3 3l6 6 M15 21h6v-6 M21 21l-6-6',
    ruler:'M3 15 15 3l6 6L9 21z M7 12l3 3 M10 9l2 2 M13 6l3 3',box:'m12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10',
    sheet:'M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h8',undo:'M9 5 4 10l5 5 M4 10h9c4 0 6 2 6 6',redo:'m15 5 5 5-5 5 M20 10h-9c-4 0-6 2-6 6'
  };
  all('[data-icon]').forEach(i=>{i.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[i.dataset.icon]+'"/></svg>';});
  function el(tag,text){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;}
  function option(label,value){return new Option(label,value);}
  function setPressed(btn,yes){btn.setAttribute('aria-pressed',String(!!yes));}
  let config=preset('sideboard'),model,estimate,run=0,active='0:0:0',panelId='',tab='layout',camera='3d',pan=false,dimensions=false,explode=0;
  let selection=new Set(),multi=false,anchor="";
  let library,toastTimer,previousView=null,inspectedBay='';const opened=new Set(),past=[],future=[];
  function notify(text){clearTimeout(toastTimer);$('toast').textContent=text;toastTimer=setTimeout(()=>{$('toast').textContent='';},4300);}
  const rowWidth=row=>row.reduce((n,h,i)=>h?i+1:n,0);
  const maxHeight=row=>Math.max(0,...row);
  const cellCode=(c,t)=>String.fromCharCode(65+c)+(t+1);
  const address=cell=>(cell.run?'Rear':'Front')+' '+cellCode(cell.col,cell.tier);
  const group=p=>p.kind==='back'?'back':p.kind==='door'||p.kind==='drawerFront'?'front':['shelf','fixedShelf','horizontal','upright'].includes(p.kind)?'frame':'drawerBox';
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const isFinish=v=>Object.hasOwn(accents,v);
  function valid(d){
    if(!object(d)||typeof d.name!=='string'||d.name.length>150||!Array.isArray(d.heights)||d.heights.length!==2||
       !d.heights.every(r=>Array.isArray(r)&&r.length<=10&&r.every(h=>Number.isInteger(h)&&h>=0&&h<=10))||
       !SetModel.nominalThicknesses.includes(d.thickness)||typeof d.customSize!=='boolean'||!object(d.moduleSize)||
       (d.restrictedAccess!==undefined&&typeof d.restrictedAccess!=='boolean')||
       (d.panelRule!==undefined&&!['legacy','review'].includes(d.panelRule))||
       (d.feet!==undefined&&typeof d.feet!=='boolean')||(d.brace!==undefined&&d.brace!=='C04')||
       !Object.entries(SetModel.limits).every(([k,[min,max]])=>Number.isFinite(d.moduleSize[k])&&d.moduleSize[k]>=min&&d.moduleSize[k]<=max)||
       ![d.frameFinish,d.frontFinish,d.backFinish].every(isFinish)||!['continuous','perBay'].includes(d.seam)||
       !Array.isArray(d.backs)||d.backs.length>200||!object(d.bays)||!object(d.finishes))return false;
    const present=id=>{if(typeof id!=='string'||!/^[01]:[0-9]:[0-9]$/.test(id))return false;const [r,c,t]=id.split(':').map(Number);return (d.heights[r][c]||0)>t;};
    if(!d.backs.every(present)||!Object.entries(d.bays).every(([id,v])=>present(id)&&object(v)&&fronts.includes(v.front)&&Number.isInteger(v.shelves)&&v.shelves>=0&&v.shelves<=3&&(v.shelfOffset===undefined||[-32,0,32].includes(v.shelfOffset)))||
       !Object.entries(d.finishes).every(([id,f])=>id.length<=64&&isFinish(f))||Object.keys(d.finishes).length>4000||
       (d.seams!==undefined&&(!object(d.seams)||!Object.entries(d.seams).every(([k,v])=>['top','base','middle'].includes(k)&&Object.hasOwn(patterns,v)))))return false;
    const m=SetModel.build(d);
    return !m.warnings.length;
  }
  function tidy(d,m){
    const bays=new Set(m.cells.map(c=>c.id)), panels=new Set(m.panels.map(p=>p.id));
    d.backs=[...new Set(d.backs)].filter(id=>bays.has(id));
    for(const id of Object.keys(d.bays))if(!bays.has(id))delete d.bays[id];
    for(const id of Object.keys(d.finishes))if(!panels.has(id))delete d.finishes[id];
  }
  const renderer=SetViewer.create($('viewport'),{
    onInspect:showPart,
    onBay(id,kind){const c=model.cells.find(c=>c.id===id);if(!c)return;run=c.run;single(id);
      if(kind==='door'||kind?.startsWith('drawer'))toggleOpened(id);selectTab('bays');},
    onPanel(id){panelId=id;selectTab('finishes');},
    onView(mode){camera=mode;syncCamera();},onReset:fitView
  });
  let inspected=null;
  function showPart(part){
    inspected=part;
    $('partInfo').hidden=!part;
    $('designHeading').hidden=$('templates').hidden=!!part;
    if(!part)return;
    const p=part.panel;
    const cell=model.cells.find(c=>c.id===p.cellId);
    const location=cell?address(cell):(p.run?'Rear run':'Front run');
    const surface={top:'Top panel',base:'Base panel',middle:'Intermediate panel'};
    const name=surface[p.surface] || p.name;
    const formatSize=values=>values.map(n=>Number(n.toFixed(2))).join(' × ')+' mm';
    const action=$('partAction');
    action.hidden=!!part.fitting;
    $('partName').textContent=part.fitting||name;
    if(part.fitting){
      const [w,d,h]=part.size;
      $('partSize').textContent=part.fitting==='Rubber foot'?'Ø'+Number(w.toFixed(2))+' × '+mm(h):
        formatSize([w,d,h])+' · W × D × H';
      if(part.description)$('partSize').textContent=part.description;
      $('partMeta').textContent=location+' · '+name+' · '+p.id;
      return;
    }
    panelId=p.id;
    const finish=accents[p.finish][0]+(p.finish==='birch'?'':' laminate');
    $('partSize').textContent=formatSize([p.length,p.width,p.thickness])+' · L × W × T';
    $('partMeta').textContent=finish+' · '+location+' · '+p.id+(p.illustrative?' · Provisional size':'');
    if(p.kind==='door'||p.kind.startsWith('drawer')){
      action.textContent=(opened.has(p.cellId)?'Close ':'Open ')+(p.kind==='door'?'door':'drawer');
    }else action.textContent='Finish';
  }
  $('partAction').onclick=()=>{
    const p=inspected.panel;
    if(p.kind==='door'||p.kind.startsWith('drawer')){
      toggleOpened(p.cellId);
      renderInspector();
      draw();
    }else{
      finishScopeChosen=true;$('scope').value='panel';
      panelId=p.id;
      selectTab('finishes');
    }
  };
  $('framePart').onclick=renderer.framePart;
  $('clearPart').onclick=renderer.clearPart;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && inspected && !document.querySelector('dialog[open]'))renderer.clearPart();
  });
  function syncCamera(){all('[data-view]').forEach(b=>setPressed(b,b.dataset.view===camera));setPressed($('pan'),pan);setPressed($('dimensions'),dimensions);setPressed($('inspectJoint'),!!previousView);}
  function draw(){
    renderer.update(model,{selected:active,selection:[...selection],selectedPanel:tab==='finishes'&&$('scope').value==='panel'?panelId:'',pickPanels:tab==='finishes'&&$('scope').value==='panel',dimensions,explode,opened:new Set(opened)});
    const target=active||model.cells[0]?.id;
    if(previousView&&target&&inspectedBay!==target){
      if(renderer.focusJoint(target))inspectedBay=target;
      else{
        leaveCloseUp();syncCamera();
        notify('This bay uses panel seams. Explore your kit shows the seam detail under Joints & hardware.');
        draw();
      }
    }
  }
  function setExplode(amount){explode=amount;$('explode').value=Math.round(amount*100);$('explodeValue').textContent=$('explode').value+'%';}
  function leaveCloseUp(){
    if(!previousView)return;
    const previous=previousView;previousView=null;inspectedBay='';
    setExplode(previous.explode);camera=previous.camera;renderer.view(camera);
  }
  function fitView(){leaveCloseUp();camera='3d';renderer.reset();syncCamera();draw();}
  function toggleOpened(id){if(opened.has(id))opened.delete(id);else opened.add(id);}
  function adopt(d,m,remember){
    if(remember){past.push(copy(config));if(past.length>42)past.shift();future.length=0;}
    if(previousView&&(d.seam!==config.seam||JSON.stringify(d.seams)!==JSON.stringify(config.seams)||
      JSON.stringify(d.heights)!==JSON.stringify(config.heights)))inspectedBay='';
    config=d;model=m;
    if(!m.brace){
      if(previousView?.camera==='brace')previousView.camera='3d';
      if(camera==='brace'){renderer.reset();camera='3d';}
    }
    for(const id of opened){const c=m.cells.find(item=>item.id===id);if(!c||c.front==='open')opened.delete(id);}
    if(!m.cells.some(c=>c.id===active&&c.run===run)){active=m.cells.find(c=>c.run===run)?.id||'';}
    selection=new Set(m.cells.filter(c=>c.run===run&&selection.has(c.id)).map(c=>c.id));
    if(selection.size&&!selection.has(active))active=[...selection][0];
    if(active)selection.add(active);
    if(!selection.has(anchor))anchor=active;
    if(!m.panels.some(p=>p.id===panelId))panelId=m.panels[0]?.id||'';
    estimate=SetKit.estimate(model);render();
  }
  function change(edit,remember=true,save=true){
    const d=copy(config);edit(d);
    if(JSON.stringify(d)===JSON.stringify(config))return false;
    let m=SetModel.build(d);if(m.warnings.length){notify(m.warnings[0]);render();return false;}
    // Preserve the design intent through incompatible edits, including undo,
    // shared links and autosaves. An inactive brace never contributes hardware.
    if(m.delivery.oversize && !d.panelRule)d.panelRule='review';
    // Once a legacy layout is short enough, never re-introduce a split on
    // subsequent edits. Undo still restores the complete original snapshot.
    if(d.panelRule==='legacy'&&!m.delivery.legacySplit)delete d.panelRule;
    if(d.panelRule==='review'&&!m.delivery.oversize)delete d.panelRule;
    if(model.brace && m.delivery.braceConflict)
      notify('The rear brace no longer fits. This design needs review. Undo to restore it.');
    else if(model.delivery.braceConflict && m.brace)notify('The rear brace fits again.');
    else if(m.delivery.oversize && !model.delivery.oversize)
      notify('The longest panel exceeds the sheet. We’ll review the layout before quoting.');
    tidy(d,m);adopt(d,m,remember);if(save)library?.autosave(config);return true;
  }
  function chooseDesign(d,remember=true){
    if(!valid(d))return false;
    previousView=null;inspectedBay='';
    run=d.heights.findIndex(r=>r.some(Boolean));single('');opened.clear();renderer.reset();camera='3d';pan=false;renderer.setPan(false);setExplode(0);
    const clean=SetModel.readSaved(copy(d));clean.seams??={};clean.feet??=false;adopt(clean,SetModel.build(clean),remember);return true;
  }
  function historyStep(from,to){if(!from.length)return;to.push(copy(config));const previous=from.pop();adopt(previous,SetModel.build(previous),false);library.autosave(config);}
  $('undo').onclick=()=>historyStep(past,future);$('redo').onclick=()=>historyStep(future,past);
  function selectTab(v){tab=v;all('[data-tab]').forEach(b=>{const on=b.dataset.tab===v;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;$('pane-'+b.dataset.tab).hidden=!on;});renderInspector();draw();}
  const tabButtons=all('[data-tab]');tabButtons.forEach((b,i)=>{b.onclick=()=>selectTab(b.dataset.tab);b.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const next=tabButtons[(i+(e.key==='ArrowLeft'?2:1))%3];next.click();next.focus();};});
  function setRun(r){renderer.clearPart();run=r;single(model.cells.find(c=>c.run===r)?.id||'');renderInspector();draw();}
  all('[data-run]').forEach(b=>{b.onclick=()=>setRun(Number(b.dataset.run));});
  function resize(axis,n){
    if(!Number.isInteger(n)||n<1||n>10){notify('Choose a grid size between 1 and 10.');renderInspector();return;}
    change(d=>{const row=d.heights[run],w=rowWidth(row),h=maxHeight(row)||1;
      if(axis==='cols'){d.heights[run]=Array.from({length:n},(_,i)=>i<w?(row[i]||0):h);}
      else if(w){d.heights[run]=row.slice(0,w).map(v=>v===h?n:Math.min(v,n));}
    });
  }
  for(const id of ['cols','tiers']){$(id).onchange=()=>resize(id,$(id).valueAsNumber);}
  all('[data-step]').forEach(b=>{const [id,inc]=b.dataset.step.split(':');b.onclick=()=>resize(id,$(id).valueAsNumber+Number(inc));});
  // Preview a reversible frame change only when there are no bay fittings or finish overrides to lose.
  function showExtension(row){
    const h=row[0],eligible=run===0&&model.brace&&row.length===2&&row[1]===h&&(h===1||h===2)&&
      !config.customSize&&config.thickness===18&&config.frameFinish==='birch'&&config.seam==='continuous'&&
      !Object.keys(config.seams||{}).length&&!Object.keys(config.finishes).length&&!Object.keys(config.bays).length;
    $('growStudy').hidden=!eligible;
    if(!eligible)return;
    const manifest=n=>PBParts.build(SetModel.build({...config,heights:[[n,n],[]]}));
    const starter=manifest(1),diff=PBParts.compare(starter,manifest(2));
    if(diff.removed.length){$('growStudy').hidden=true;return;}
    $('reuseCount').textContent=h===1?starter.parts.length+' frame panels':diff.kept.length+' panels kept · '+diff.added.length+' added';
    $('reuseNote').textContent=h===1?'Preview a second tier using the same top, base and three uprights.':
      'Raise the top and add three uprights and a shared shelf. The taller frame needs longer cables. Reuse is subject to a workshop trial.';
    $('growTier').textContent=h===1?'Preview two tiers':'Return to one tier';
  }
  $('growTier').onclick=()=>{if(!$('growStudy').hidden)resize('tiers',config.heights[0][0]===1?2:1);};
  $('addRun').onclick=()=>{const col=config.heights[1-run].findIndex(Boolean);if(col<0)return;change(d=>{d.heights[run]=Array(col+1).fill(0);d.heights[run][col]=1;});};
  $('removeRun').onclick=()=>{if(change(d=>{d.heights[run]=[];}))setRun(1-run);};
  function chooseCell(id,edit=true){
    renderer.clearPart();
    const [r,c,t]=id.split(':').map(Number);
    if(!model.cells.some(b=>b.id===id)){if(!change(d=>{d.heights[r][c]=t+1;}))return;}
    run=r;single(id);if(edit)selectTab('bays');else{renderInspector();draw();}
  }
  function single(id){
    active=anchor=id;selection=new Set(id?[id]:[]);multi=false;
  }
  function rectangle(start,end){
    const [,x,y]=start.split(':').map(Number),[,u,v]=end.split(':').map(Number);
    return model.cells.filter(c=>c.run===run&&(c.col-x)*(c.col-u)<=0&&(c.tier-y)*(c.tier-v)<=0).map(c=>c.id);
  }
  function selectGroup(ids,id,origin=id){
    if(!ids.size)return;
    renderer.clearPart();selection=ids;
    active=ids.has(id)?id:[...ids].at(-1);anchor=ids.has(origin)?origin:active;
    selectTab('bays');
  }
  function pick(id,e){
    const add=multi||e.ctrlKey||e.metaKey;
    if(e.shiftKey&&anchor){
      selectGroup(new Set([...(add?selection:[]),...rectangle(anchor,id)]),id,anchor);
    }else if(add){
      const ids=new Set(selection);
      if(ids.has(id)&&ids.size>1)ids.delete(id);else ids.add(id);
      selectGroup(ids,id);
    }else chooseCell(id);
    if(!e.detail)$('bayMap').querySelector('[data-cell="'+id+'"]')?.focus();
  }
  $('multi').onclick=()=>{multi=!multi;if(!multi)single(active);renderInspector();draw();};
  for(const [button,key] of [['tierSelect','tier'],['columnSelect','col'],['allSelect',null]]){
    $(button).onclick=()=>{
      const base=model.cells.find(c=>c.id===active);
      if(base)selectGroup(new Set(model.cells.filter(c=>c.run===run&&(!key||c[key]===base[key])).map(c=>c.id)),active);
    };
  }
  // Preview on the grid only. Rebuild the inspector once on release.
  const map=$('bayMap');
  let drag=null;
  map.onpointerdown=e=>{
    const start=e.target.closest('[data-cell]:not(.empty)');
    if(!start||e.button!==0||!e.isPrimary||e.pointerType==='touch')return;
    drag={start:start.dataset.cell,add:multi||e.ctrlKey||e.metaKey,pointer:e.pointerId};
  };
  map.onpointermove=e=>{
    if(!drag||drag.pointer!==e.pointerId||!(e.buttons&1))return;
    const end=document.elementFromPoint(e.clientX,e.clientY)?.closest('#bayMap [data-cell]:not(.empty)')?.dataset.cell;
    if(!end||end===(drag.end||drag.start))return;
    map.setPointerCapture(e.pointerId);
    drag.end=end;drag.ids=new Set([...(drag.add?selection:[]),...rectangle(drag.start,end)]);
    for(const b of map.children)setPressed(b,drag.ids.has(b.dataset.cell));
  };
  window.addEventListener('pointerup',e=>{
    if(drag?.pointer!==e.pointerId)return;
    const done=drag;drag=null;
    if(done.ids)selectGroup(done.ids,done.end,done.start);
  });
  function cancelDrag(){if(drag){drag=null;renderInspector();}}
  window.addEventListener('pointercancel',cancelDrag);
  window.addEventListener('blur',cancelDrag);
  function renderMap(container,cells){
    const row=config.heights[run],w=rowWidth(row),h=maxHeight(row);container.replaceChildren();
    if(!w)return;
    container.style.setProperty('--cols',w);container.classList.toggle('dense',w>=7);
    const f=document.createDocumentFragment();
    for(let t=h-1;t>=0;t--)for(let c=0;c<w;c++){
      const id=[run,c,t].join(':'),cell=cells.get(id),code=cellCode(c,t),b=el('button',cell?code:'+');
      b.type='button';b.dataset.cell=id;setPressed(b,selection.has(id));b.className=cell?(cell.front==='open'?'':'has-front'):'empty';
      b.title=cell?address(cell)+' · '+(cell.front==='open'?'open bay':cell.front):'Extend column '+code[0]+' to tier '+(t+1);
      b.setAttribute('aria-label',b.title);b.onclick=e=>cell&&container===map?pick(id,e):chooseCell(id);
      b.onkeydown=e=>{
        const shifts={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
        if(!shifts[e.key])return;
        const [dx,dy]=shifts[e.key],next=container.querySelector('[data-cell="'+[run,c+dx,t+dy].join(':')+'"]');
        if(next){e.preventDefault();next.focus();}
      };
      f.append(b);
    }
    container.append(f);
  }
  $('selectBay').onchange=()=>chooseCell($('selectBay').value,false);
  function bayChange(patch){
    change(d=>{for(const id of selection)d.bays[id]={front:'open',shelves:0,...d.bays[id],...patch};});
  }
  $('back').onchange=()=>change(d=>{
    const backs=new Set(d.backs);
    for(const id of selection)if($('back').checked)backs.add(id);else backs.delete(id);
    d.backs=[...backs];
    if(!d.backs.length && model.counts.backs && !model.braceLimit){
      d.brace='C04';
      notify('Open frame preview includes a rear cable brace, priced separately.');
    }
  });
  $('braceInspect').onclick=()=>$('braceView').click();
  $('front').onchange=()=>{
    const front=$('front').value;
    for(const id of selection)opened.delete(id);
    change(d=>{
      for(const c of model.cells.filter(c=>selection.has(c.id))){
        const bay=d.bays[c.id]={shelves:0,...d.bays[c.id],front};
        // The cover replaces the one loose shelf when the user selects a drawer.
        if(front==='drawer'&&c.adjustable)bay.shelves=0;
        if(c.front==='drawer'&&front!=='drawer'&&c.runnerAxis===64&&!c.shelves)bay.shelves=1;
      }
    });
  };
  all('[data-offset]').forEach(b=>b.onclick=()=>{
    if($('shelfLevel').hidden)return;
    for(const c of movable())opened.add(c.id);
    bayChange({shelfOffset:Number(b.dataset.offset)});
    renderInspector();draw();
  });
  $('shelves').onchange=()=>bayChange({shelves:Number($('shelves').value)});
  function movable(){return model.cells.filter(c=>selection.has(c.id)&&c.front!=='open');}
  $('operate').onclick=()=>{
    const parts=movable(),close=parts.every(c=>opened.has(c.id));
    for(const c of parts)if(close)opened.delete(c.id);else opened.add(c.id);
    renderInspector();draw();
  };
  $('removeBay').onclick=()=>{const c=model.cells.find(b=>b.id===active);if(c&&selection.size===1)change(d=>{d.heights[run][c.col]=c.tier;});};
  function showSetting(field,values){
    field.querySelector('[value=""]')?.remove();
    if(new Set(values).size>1){
      const mixed=option('Mixed','');mixed.disabled=true;field.prepend(mixed);field.value='';
    }else field.value=String(values[0]);
  }
  $('standard').onclick=()=>change(d=>{d.customSize=false;});
  $('custom').onclick=()=>change(d=>{d.customSize=true;});
  const sizeIncrement=10;
  for(const k of ['w','h','d']){
    const input=$('module'+k.toUpperCase()),slider=$(input.id+'Range'),[min,max]=SetModel.limits[k];
    for(const field of [input,slider]){field.min=min;field.max=max;}
    // An exact typed size can sit between the slider's 10 mm stops.
    slider.step='any';
    let dragging=false,edited=false,pending=null,frame=0;
    function applyPending(){
      frame=0;
      if(pending===null)return;
      const size=pending;pending=null;
      const changed=change(d=>{d.moduleSize[k]=size;},!dragging||!edited,!dragging);
      if(changed&&dragging)edited=true;
    }
    function endGesture(){
      if(!dragging)return;
      if(frame)cancelAnimationFrame(frame);
      applyPending();dragging=false;
      if(edited)library?.autosave(config);
      edited=false;
    }
    function slide(value){
      pending=Math.max(min,Math.min(max,Math.round(value/sizeIncrement)*sizeIncrement));
      slider.value=input.value=pending;
      if(!dragging){applyPending();return;}
      if(!frame)frame=requestAnimationFrame(applyPending);
    }
    slider.addEventListener('pointerdown',()=>{dragging=true;edited=false;});
    window.addEventListener('pointerup',endGesture);
    window.addEventListener('pointercancel',endGesture);
    slider.addEventListener('blur',endGesture);
    slider.oninput=()=>slide(slider.valueAsNumber);
    slider.onkeydown=e=>{
      const size=model.moduleSize[k];
      const down=Math.ceil(size/sizeIncrement)*sizeIncrement,up=Math.floor(size/sizeIncrement)*sizeIncrement;
      const stops={ArrowLeft:down-sizeIncrement,ArrowDown:down-sizeIncrement,ArrowRight:up+sizeIncrement,ArrowUp:up+sizeIncrement,Home:min,End:max,PageDown:down-50,PageUp:up+50};
      if(Object.hasOwn(stops,e.key)){e.preventDefault();slide(stops[e.key]);}
    };
    input.onchange=()=>{
      const n=input.valueAsNumber;
      if(!Number.isInteger(n)||n<min||n>max){notify('Enter a whole number from '+min+' to '+max+' mm.');renderInspector();return;}
      change(d=>{d.moduleSize[k]=n;});
    };
  }
  $('feet').onchange=()=>change(d=>{d.feet=$('feet').checked;});
  $('restrictedAccess').onchange=()=>change(d=>{
    if($('restrictedAccess').checked)d.restrictedAccess=true;
    else delete d.restrictedAccess;
  });
  function partLabel(p){if(p.cellId){const c=model.cells.find(c=>c.id===p.cellId);return (c?address(c)+' · ':'')+p.name+' ('+p.id.split('-')[0]+')';}return (p.run?'Rear':'Front')+' · '+p.name+' '+p.id;}
  const inSelection=p=>selection.has(p.cellId)&&group(p)!=='drawerBox';
  function applyFinish(finish){const scope=$('scope').value;change(d=>{
    if(scope==='selection'){for(const p of model.panels)if(inSelection(p))d.finishes[p.id]=finish;return;}
    if(scope==='panel'){if(panelId)d.finishes[panelId]=finish;return;}
    for(const k of ['frame','front','back'])if(scope==='all'||scope===k)d[k+'Finish']=finish;
    for(const p of model.panels)if(scope==='all'||group(p)===scope){if(group(p)==='drawerBox'&&scope==='all')d.finishes[p.id]=finish;else delete d.finishes[p.id];}
  });}
  for(const [id,[name,colour]] of Object.entries(accents)){const b=el('button'),sample=el('span');b.type='button';b.dataset.finish=id;
    b.setAttribute('aria-label',name);sample.className='swatch '+id;sample.style.backgroundColor=colour;b.append(sample,el('span',name));b.onclick=()=>applyFinish(id);$('swatches').append(b);}
  let finishScopeChosen=false;
  $('scope').onchange=()=>{finishScopeChosen=true;renderInspector();draw();};$('panel').onchange=()=>{panelId=$('panel').value;renderer.inspect(panelId);renderInspector();draw();};
  function renderInspector(){
    const row=config.heights[run],w=rowWidth(row),h=maxHeight(row),cells=new Map(model.cells.map(c=>[c.id,c])),current=cells.get(active);
    all('[data-run]').forEach(b=>setPressed(b,+b.dataset.run===run));
    if(tab==='layout'){
      $('cols').value=w||1;$('tiers').value=h||1;$('gridControls').hidden=!w;$('addRun').hidden=!!w;$('removeRun').hidden=!w||!config.heights[1-run].some(Boolean);
      all('[data-step]').forEach(b=>{const [id,inc]=b.dataset.step.split(':');const n=+$(id).value+Number(inc);b.disabled=n<1||n>10;});
      renderMap($('layoutMap'),cells);showExtension(row);setPressed($('standard'),!config.customSize);setPressed($('custom'),config.customSize);
      $('sizeHint').textContent=config.customSize?'Slide in 10 mm steps or enter an exact size. Dimensions apply to each bay before feet.':'Each bay uses 396 mm square uprights. The height includes the top and base.';
      for(const k of ['w','h','d']){
        const input=$('module'+k.toUpperCase()),slider=$(input.id+'Range'),value=model.moduleSize[k];
        for(const field of [input,slider]){field.disabled=!config.customSize;field.value=value;}
        slider.setAttribute('aria-valuetext',mm(value));
      }
      $('feet').checked=config.feet===true;
      $('braceSummary').hidden=!model.brace;
      $('restrictedAccess').checked=model.restrictedAccess;
      $('partLength').textContent='Longest panel '+mm(model.delivery.longest)+' before packaging.';
      $('accessNote').textContent=model.restrictedAccess
        ? 'We’ll check the route and packed sizes with you before confirming delivery.'
        : 'Flag any restrictions so we can check the delivery route.';
    }else if(tab==='bays'){
      const select=$('selectBay');select.replaceChildren();for(const c of model.cells.filter(c=>c.run===run))select.append(option(address(c),c.id));
      const chosen=[...selection].map(id=>cells.get(id)),many=chosen.length>1;
      $('selectionCount').textContent=many?chosen.length+' bays selected':'Selected bay';
      if(many){const summary=option('Choose one bay…','');summary.disabled=true;select.prepend(summary);}
      select.value=many?'':active;select.disabled=!w;$('selectionTools').hidden=!current;
      setPressed($('multi'),multi);
      $('selectionHelp').textContent=multi?'Tap bays to add or remove them. Turn off Multi-select to keep one.':'Drag a rectangle or Shift-click two corners. Use Multi-select to add bays.';
      renderMap(map,cells);$('bayDetails').hidden=!current;
      $('bayHint').textContent=current?(many?'Changes apply to all '+chosen.length+' selected bays.':'Clear opening '+mm(current.w)+' × '+mm(current.h)+'.'):'Add this depth run in Layout.';
      if(current){
        showSetting($('front'),chosen.map(c=>c.front));
        showSetting($('shelves'),chosen.map(c=>c.shelves));
        $('shelfLevel').hidden=!chosen.every(c=>c.adjustable);
        if(!$('shelfLevel').hidden){
          const offset=current.shelfOffset;
          all('[data-offset]').forEach(b=>setPressed(b,chosen.every(c=>c.shelfOffset===Number(b.dataset.offset))));
          $('shelfHint').textContent=chosen.every(c=>c.shelfOffset===offset)
            ? mm(189+offset)+' clear below · '+mm(189-offset)+' above'
            : 'Choose a common height for the selected shelves.';
        }
        $('back').checked=chosen.every(c=>c.back);
        $('back').indeterminate=!$('back').checked&&chosen.some(c=>c.back);
        $('backLabel').textContent='Removable back'+($('back').indeterminate?' · Mixed':'');
        $('backNote').hidden=!(model.brace || (model.counts.backs && !model.braceLimit));
        $('backNote').textContent=model.brace?'Adding a back puts the brace on hold. Remove all backs to restore it.':'Removing the last back makes room for a rear brace, priced separately.';
        const drawer=chosen.some(c=>c.front==='drawer'),maxShelves=Math.min(...chosen.map(c=>c.maxShelves??3));
        for(const opt of $('shelves').options)opt.disabled=!opt.value||+opt.value>maxShelves;
        $('shelvesLabel').textContent=chosen.every(c=>c.front==='drawer')?'Shelves above drawer':'Adjustable shelves';
        $('drawerDeckHint').hidden=!drawer;
        if(drawer)$('drawerDeckHint').textContent='A lift-off shelf covers each drawer.'+(maxShelves<3?' Space above fits '+maxShelves+' adjustable '+(maxShelves===1?'shelf.':'shelves.'):'');
        const parts=movable();
        $('operate').hidden=!parts.length;$('operate').textContent=(parts.every(c=>opened.has(c.id))?'Close ':'Open ')+(many?'selected fronts':current.front==='drawer'?'drawer':'door');
        $('removeBay').hidden=many;$('removeBay').disabled=model.cells.length===1||current.tier+1!==row[current.col];}
    }else{
      if(!finishScopeChosen)$('scope').value=model.panels.some(p=>group(p)==='front')?'front':'frame';
      const scope=$('scope').value;$('panelField').hidden=scope!=='panel';
      if(scope==='panel'){const select=$('panel');select.replaceChildren();const opts=document.createDocumentFragment();
        for(const p of model.panels)opts.append(option(partLabel(p),p.id));select.append(opts);select.value=panelId;}
      const target=model.panels.filter(p=>scope==='all'||(scope==='selection'?inSelection(p):scope==='panel'?p.id===panelId:group(p)===scope));
      $('scope').querySelector('[value="selection"]').textContent='Selected bays ('+selection.size+')';
      $('finishHint').textContent=scope==='selection'?(target.length?'Applies to fronts, shelves and backs in the selection.':'No fronts, shelves or backs in this selection.'):'Our starting finishes are natural birch and vermilion. Colour laminate covers both broad faces. The plywood edges stay visible.';
      all('[data-finish]').forEach(b=>b.disabled=scope==='selection'&&!target.length);
      const colours=new Set(target.map(p=>p.finish));if(!colours.size&&scope!=='all'&&scope!=='panel')colours.add(config[scope+'Finish']);
      all('[data-finish]').forEach(b=>setPressed(b,colours.size===1&&colours.has(b.dataset.finish)));
    }
  }
  function render(){
    $('designTitle').textContent=config.name;
    const {delivery}=model;
    $('designMeta').textContent=model.cells.length+' '+(model.cells.length===1?'bay':'bays')+' · '+config.thickness+' mm plywood'+
      (delivery.review?' · Review needed':model.brace?' · Rear brace':'');
    $('reviewFlag').hidden=!delivery.review;
    const reason=[];
    if(delivery.oversize)reason.push('A panel is too large for our standard sheet. We’ll agree any change with you.');
    if(model.fittings.seamKits)reason.push('This layout has split panels. The joins need checking before we can quote.');
    if(delivery.braceConflict)reason.push('The rear brace is on hold. It returns when the layout fits again.');
    $('reviewText').textContent=reason.join(' ');
    $('braceView').hidden=!model.brace;
    $('widthMetric').textContent=mm(model.size.w);
    $('heightMetric').textContent=mm(model.size.h);
    $('depthMetric').textContent=mm(model.brace?.installedDepth??model.size.d);
    $('depthMetric').title=model.brace?'Includes the 18 mm rear pads. Allow for skirting.':'';
    $('priceLabel').textContent=delivery.review?'Review needed':model.brace?'Excl. brace':'Guide price';
    $('priceValue').textContent=estimate.total===null?'On request':money.format(estimate.total);
    $('price').setAttribute('aria-label',estimate.total===null?'Request a workshop quote':'Request quote, guide price '+$('priceValue').textContent+' before delivery'+(model.brace?', C04 brace quoted separately':''));
    $('undo').disabled=!past.length;$('redo').disabled=!future.length;
    renderInspector();syncCamera();draw();
  }
  all('[data-view]').forEach(b=>{b.onclick=()=>{leaveCloseUp();if(b.dataset.view==='brace'||camera==='brace')renderer.clearPart();camera=b.dataset.view;renderer.view(camera);syncCamera();draw();};});
  $('fit').onclick=fitView;$('zoomIn').onclick=()=>renderer.zoom(1.16);$('zoomOut').onclick=()=>renderer.zoom(1/1.16);
  $('pan').onclick=()=>{pan=!pan;renderer.setPan(pan);syncCamera();};
  $('dimensions').onclick=()=>{dimensions=!dimensions;syncCamera();draw();};
  $('explode').oninput=()=>{setExplode(Number($('explode').value)/100);draw();};
  $('inspectJoint').onclick=()=>{
    if(previousView)leaveCloseUp();
    else{previousView={camera,explode};camera='3d';if(!explode)setExplode(.45);}
    syncCamera();draw();
  };
  const fs=$('fullscreen');fs.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{notify('Use your browser’s full-screen command to expand the studio.');}};
  document.addEventListener('fullscreenchange',()=>{setPressed(fs,!!document.fullscreenElement);fs.setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Full screen');});
  const illustrated={sideboard:'Two doors · 1,152 mm',drawer:'One drawer · 1,152 mm',bedside:'One door · 396 mm'};
  function layoutPreview(id,s){
    const preview=el('span');preview.className='layout-preview';preview.setAttribute('aria-hidden','true');
    if(illustrated[id]){
      const img=el('img');img.alt='';img.src='layouts/'+id+'.webp';preview.append(img);
    }else{
      const rows=s.heights, width=Math.max(...rows.map(rowWidth)),height=Math.max(...rows.map(maxHeight));
      const wide=width*38,tall=height*41;
      let lines='';
      for(const [r,row] of rows.entries())row.forEach((h,i)=>{
        for(let j=0;j<h;j++){
          const fill=s.bays?.[[r,i,j].join(':')]?.front?'#bc5140':'#faf9f6';
          lines+='<rect x="'+(i*38+(r?10:0))+'" y="'+(tall-41*(j+1)-(r?10:0))+'" width="38" height="41" fill="'+fill+'"/>';
        }
      });
      if(s.brace)lines+='<path d="M0 0L'+wide+' '+tall+'M0 '+tall+'L'+wide+' 0" stroke="#8f463b" stroke-width="1.5"/>';
      preview.innerHTML='<svg viewBox="-5 -15 '+(wide+20)+' '+(tall+20)+'" stroke="#9b8260" stroke-width="2.3">'+lines+'</svg>';
    }
    return preview;
  }
  for(const [id,s] of Object.entries(starters)){
    const b=el('button');b.className=s.brace?'template cable':'template';b.dataset.preset=id;
    const qty=s.heights.flat().reduce((n,h)=>n+h,0);
    const desc=illustrated[id]||(id==='starter'?'Try adding a tier':s.brace?s.heights[0].length+' × '+s.heights[0][0]+' · Cable X':qty+(qty===1?' bay':' bays'));
    b.append(layoutPreview(id,s),el('strong',s.name),el('small',desc));
    b.onclick=()=>{finishScopeChosen=false;chooseDesign(preset(id));library.autosave(config);$('templateDialog').close();selectTab('layout');};$('templateList').append(b);
  }
  $('templates').onclick=()=>{all('.template').forEach(b=>b.classList.toggle('active',config.preset===b.dataset.preset));$('templateDialog').showModal();};
  $('closeTemplates').onclick=()=>$('templateDialog').close();
  $('templateDialog').onclick=e=>{if(e.target===$('templateDialog'))$('templateDialog').close();};
  $('workshop').hidden=false;
  $('workshop').onclick=()=>PBWorkshop.open(copy(config),valid);
  $('kit').onclick=()=>SetKit.show('kit',model,config);$('spec').onclick=()=>SetKit.show('spec',model,config);
  $('price').onclick=()=>SetEnquiry.show(model,config,estimate);
  library=SetLibrary.init({getDesign:()=>copy(config),applyDesign:d=>chooseDesign(d),validate:valid,notify});
  $('library').onclick=()=>library.open();$('save').onclick=()=>library.save();
  window.ConstructionStudio={getConfig:()=>copy(config),getModel:()=>copy(model),getEstimate:()=>copy(estimate)};
  void (async()=>{
    const entry=new URL(location.href),starter=entry.searchParams.get('layout');
    const resumeQuote=entry.searchParams.get('quote')==='1' && entry.hash.startsWith('#set=');
    if(!Object.hasOwn(starters,starter)||location.hash){
      adopt(config,SetModel.build(config),false);
      $('price').disabled=true;
      const restored=await library.restore();
      $('price').disabled=false;
      if(resumeQuote && restored && window.parent!==window)$('price').click();
    }
    else {
      chooseDesign(preset(starter),false);
      entry.searchParams.delete('layout');
      history.replaceState(history.state,'',entry);
    }
    const inspect=entry.searchParams.get('inspect');
    if(inspect==='joint'||(inspect==='brace'&&model.brace)){
      $(inspect==='joint'?'inspectJoint':'braceView').click();
      const url=new URL(location.href);url.searchParams.delete('inspect');history.replaceState(history.state,'',url);
    }
    if(entry.searchParams.get('build')==='workshop'&&!document.querySelector('dialog[open]'))$('workshop').click();
    document.body.dataset.ready='yes';
  })();
})();
