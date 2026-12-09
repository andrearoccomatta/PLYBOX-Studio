// First-fit guillotine layout. Length follows the sheet grain for every panel.
globalThis.PlyKit = (() => {
  const sheetWidth = 2440, sheetHeight = 1220, trim = 10, kerf = 3.2;

  function pack(model, sawKerf=kerf) {
    const batches = new Map(), oversize = [];
    let panels = 0;
    for (const part of model.schedule) {
      if (part.round) continue;
      panels += part.qty;
      const [width,height,thickness] = part.size;
      const key = part.spec.stock.join('/') + '-' + thickness;
      if (!batches.has(key)) batches.set(key, {material:part.spec.stock[0],
        title:part.spec.stock.map(k=>Plybox.finishes[k][0]).join(' / '), thickness, panels:[], sheets:[]});
      const batch = batches.get(key);
      if (width > sheetWidth-2*trim || height > sheetHeight-2*trim) {
        oversize.push(part);
      } else {
        for (let i=0; i<part.qty; i++) batch.panels.push({width,height,label:part.label});
      }
    }
    for (const batch of batches.values()) {
      batch.panels.sort((a,b) => b.height-a.height || b.width-a.width);
      for (const panel of batch.panels) {
        let sheet, slotIndex;
        for (const candidate of batch.sheets) {
          slotIndex = candidate.free.findIndex(s => s.w >= panel.width && s.h >= panel.height);
          if (slotIndex >= 0) { sheet = candidate; break; }
        }
        if (!sheet) {
          sheet = {cuts:[], free:[{x:trim,y:trim,w:sheetWidth-2*trim,h:sheetHeight-2*trim}]};
          batch.sheets.push(sheet);
          slotIndex = 0;
        }
        const [slot] = sheet.free.splice(slotIndex,1);
        sheet.cuts.push({...panel, x:slot.x, y:slot.y});
        sheet.sawCuts=(sheet.sawCuts??4)+Number(slot.w>panel.width+.001)+Number(slot.h>panel.height+.001);
        const spareW = slot.w-panel.width-sawKerf, spareH = slot.h-panel.height-sawKerf;
        if (spareW > 0) sheet.free.push({x:slot.x+panel.width+sawKerf,y:slot.y,w:spareW,h:panel.height});
        if (spareH > 0) sheet.free.push({x:slot.x,y:slot.y+panel.height+sawKerf,w:slot.w,h:spareH});
      }
    }
    return {batches:[...batches.values()], oversize, panels};
  }

  function element(tag, text, cls) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  function show(body, model, selectedId, download, initial='stock', designName='PLYBOX',openPrice) {
    const plan = pack(model);
    const construction=PlyJoinery.designPlan(model);
    const unitPrices=Object.fromEntries(Object.entries(PlyJoinery.supplies).map(([k,v])=>[k,v[1]]));
    const sheets = plan.batches.flatMap(batch => batch.sheets.map(sheet => ({batch,sheet})));
    const el = element;
    const stats = el('div',undefined,'kit-stats');
    for (const [value,label] of [[model.modules,'Modules'],[plan.panels,'Panels'],
        [sheets.length,plan.oversize.length ? 'Sheets fitted' : 'Sheets in layout']]) {
      const stat = el('div');
      stat.append(el('b',String(value)),el('small',label)); stats.append(stat);
    }
    const nav = el('div',undefined,'kit-nav');
    nav.setAttribute('role','group'); nav.setAttribute('aria-label','Kit planner views');
    const content = el('section',undefined,'kit-content');
    body.append(stats,nav,content);
    function control(label, action) {
      const b = el('button',label,'quiet bordered');
      b.type = 'button'; b.onclick = action; return b;
    }
    const prices = new Map();
    for(const batch of plan.batches){
      if(batch.title===Plybox.finishes.birch[0] && globalThis.PlyPricing?.rates.birch[batch.thickness]){
        prices.set(batch,PlyPricing.rates.birch[batch.thickness][0]);
      }
    }
    let page = 0, stage = 0;
    function navigate(label, render) {
      const b = control(label,() => {
        for (const other of nav.children) other.setAttribute('aria-pressed',String(other===b));
        content.replaceChildren(); render();
      });
      nav.append(b); return b;
    }
    const stockTab = navigate('Sheet layout', stock);
    const hardwareTab=navigate('Joints & hardware',()=>{
      const complete=!plan.oversize.length&&plan.batches.every(b=>prices.has(b));
      const sheetTotal=complete?plan.batches.reduce((sum,b)=>sum+b.sheets.length*prices.get(b),0):null;
      PlyWorkshop.hardware(content,construction,unitPrices,sheetTotal,download,
        ()=>PlyWorkshop.printPack(content,model,construction,designName,unitPrices));
    });
    navigate('Drilling map',()=>PlyWorkshop.drilling(content,model,construction,selectedId,download));
    navigate('Build sequence', sequence);
    (initial==='hardware'?hardwareTab:stockTab).click();

    function stock() {
      if(openPrice)content.append(control('Price material and cutting',openPrice));
      content.append(el('p','2440 × 1220 mm stock · 10 mm edge trim · 3.2 mm saw kerf. Grain runs along the sheet.','kit-caption'));
      if(plan.batches.length>1 && !plan.oversize.length){
        const raw=pack({...model,schedule:model.schedule.map(row=>({...row,spec:{...row.spec,stock:['birch']}}))});
        const rawSheets=raw.batches.reduce((sum,b)=>sum+b.sheets.length,0);
        if(rawSheets<sheets.length)content.append(el('p','Buying unfinished plywood and applying the colours after cutting uses '+
          rawSheets+' sheet'+(rawSheets===1?'':'s')+' in this layout. Buying prefinished stock uses '+sheets.length+'. Allow separately for the finish and the work.','kit-caption'));
      }
      if (plan.oversize.length) content.append(el('p','Too large for this stock with the selected grain direction: ' +
        plan.oversize.map(p => p.qty+' × '+p.label+' ('+p.size.slice(0,2).join(' × ')+' mm)').join(', ')+'.','kit-warning'));
      if (sheets.length) {
        const controls = el('div',undefined,'kit-page');
        const prev = control('Previous',()=>{page--;refresh();}), label = el('strong');
        const next = control('Next',()=>{page++;refresh();});
        label.setAttribute('aria-live','polite');
        const diagram = el('canvas'); diagram.width=976; diagram.height=488; diagram.className='stock-diagram';
        diagram.setAttribute('role','img');
        const legend=el('p',undefined,'kit-caption');
        controls.append(prev,label,next); content.append(controls,diagram,legend);
        function refresh() {
          const {batch,sheet}=sheets[page], ctx=diagram.getContext('2d');
          label.textContent='Sheet '+(page+1)+' of '+sheets.length;
          prev.disabled=page===0; next.disabled=page===sheets.length-1;
          ctx.fillStyle='#e8e5dc'; ctx.fillRect(0,0,976,488);
          ctx.save(); ctx.scale(.4,.4);
          const names = new Map();
          for (const cut of sheet.cuts) {
            names.set(cut.label,(names.get(cut.label)||0)+1);
            ctx.fillStyle=batch.material==='birch'?'#c7aa80':Plybox.finishes[batch.material][1];
            ctx.fillRect(cut.x,cut.y,cut.width,cut.height);
            ctx.strokeStyle='#5d584f';ctx.lineWidth=2;ctx.strokeRect(cut.x,cut.y,cut.width,cut.height);
            if (cut.width >= 250 && cut.height >= 100) {
              ctx.fillStyle=batch.material==='birch'?'#292820':'#171712'; ctx.font='32px sans-serif';
              ctx.fillText(cut.label,cut.x+14,cut.y+43,cut.width-28);
            }
          }
          ctx.restore();
          legend.textContent=batch.title+' · '+batch.thickness+' mm · '+
            [...names].map(([name,n])=>n+' × '+name).join(' · ');
          diagram.setAttribute('aria-label',label.textContent+'. '+legend.textContent);
        }
        refresh();
      }
      if (!plan.oversize.length && sheets.length) {
        const details = el('details',undefined,'kit-cost');
        details.append(el('summary','Estimate sheet cost'));
        details.append(el('p','Enter your supplier’s price per sheet. This covers sheet stock only.','kit-caption'));
        const total = el('strong'); total.setAttribute('aria-live','polite');
        function updateCost() {
          const complete = plan.batches.every(b => prices.has(b));
          total.textContent=complete ? 'Sheet stock total  '+new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(
            plan.batches.reduce((sum,b)=>sum+b.sheets.length*prices.get(b),0)) : 'Enter a price for each stock type.';
        }
        for(const batch of plan.batches) {
          const label=el('label',batch.title+' · '+batch.thickness+' mm · £/sheet','row');
          const input=el('input');input.type='number';input.min='0';input.step='0.01';input.placeholder='0.00';
          if(prices.has(batch))input.value=prices.get(batch);
          input.oninput=()=>{ if(input.value!=='' && input.validity.valid)prices.set(batch,input.valueAsNumber);
            else prices.delete(batch);updateCost(); };
          label.append(input);details.append(label);
        }
        updateCost();details.append(total);content.append(details);
      }
    }

    function sequence() {
      const module=model.modulesList.find(m=>m.id===selectedId)||model.modulesList[0];
      if(model.modules>1){
        const label=el('label','Build module','row'), select=el('select');
        model.modulesList.forEach((m,i)=>select.add(new Option('Module '+(i+1),m.id)));
        select.value=module.id;
        select.onchange=()=>{selectedId=select.value;stage=0;content.replaceChildren();sequence();};
        label.append(select);content.append(label);
      }
      const pieces=module.kit.pieces,plan=construction.plans.get(module.kit);
      const stages=[
        ['Lay out the base',p=>p.round||(p.label==='Top / base' && p.y < model.unit[1]/2+20)],
        ['Position the uprights',p=>p.label==='Side'||p.label==='Divider'],
        ['Position the back',p=>p.label==='Back'],
        ['Close the frame',p=>p.label==='Top / base' && p.y > model.unit[1]/2+20],
        ['Add the shelves',p=>p.label==='Shelf'],
        ['Position the fronts',p=>p.label==='Front']
      ].map(([name,match])=>({name,parts:pieces.filter(match)})).filter(s=>s.parts.length);
      const braceStep=stages.findIndex(s=>s.name==='Close the frame')+1;
      const braced=plan.fittings.some(f=>f.style==='brace');
    if(braced)stages.splice(braceStep,0,{name:'Fit the corner tie rods',parts:[]});
      const detailed=construction.issues.length===0;
      const tasks={
        'Lay out the base':'Have the workshop cut, label and predrill each part from the panel maps. Trial a connector and a foot insert in an offcut. Lay the base upside down on padding, seat the inserts, then screw the feet on through their recessed centres.',
        'Position the uprights':'Work with the front edges on padding and the rear edges accessible. Support the uprights and start their connectors from the underside of the base using a 4 mm hex key.',
        'Position the back':'Lay the full-width back across the rear edges of the sides and dividers. Register its bottom edge on the base. Start the rear screws loosely to leave room to square the cabinet.',
        'Close the frame':'Clamp the top flush to the uprights. Start the top screws at the same positions as the base screws and compare both front diagonals. Keep the frame supported while completing the rear fixings.',
      'Fit the corner tie rods':'Clamp the cabinet square. Slide the two shallow shoes onto one rod and the two raised shoes onto the other. Add washers and locking nuts loosely. Fix each shoe across its rear corner with two screws. Take up slack evenly and recheck both diagonals before releasing the clamps.',
        'Add the shelves':'Push four stopped pins into the marked faces for each shelf. Slide the shelf in and check all four bearings make contact.',
        'Position the fronts':'Fit the unsprung hinges and clip on each door. Fit the magnetic TIP-ON under the top on the opposite side and transfer its catch plate to the rear of the door. Adjust the gap, then press to latch and press again to release.'
      };
      content.append(el('p',detailed?'Workshop prototype · predrilled 18 mm plywood. Use the Drilling map for hole positions.':'Layout preview · '+construction.issues.join(' '),'kit-caption'));
      const ctxCanvas=el('canvas');ctxCanvas.className='build-diagram';ctxCanvas.width=1200;ctxCanvas.height=600;ctxCanvas.setAttribute('role','img');
      const title=el('h3'), parts=el('p',undefined,'kit-caption'),instruction=el('p',undefined,'kit-instruction'),
        controls=el('div',undefined,'kit-page'), progress=el('strong');
      progress.setAttribute('aria-live','polite');
      const prev=control('Previous',()=>{stage--;refresh();}),next=control('Next',()=>{stage++;refresh();});
      controls.append(prev,progress,next);content.append(controls,ctxCanvas,title,parts,instruction);
      function refresh(){
        const current=stages[stage],ctx=ctxCanvas.getContext('2d'),active=new Set(current.parts);
        const visible=stages.slice(0,stage+1).flatMap(s=>s.parts);
        const polys=visible.flatMap(part=>{
          const colour=active.has(part)?[.78,.31,.19]:[.78,.76,.70];
          const holes=plan.holes.filter(h=>h.panel===part.panel),fittings=plan.fittings.filter(f=>f.owner===part.panel&&(f.style!=='brace'||stage>=braceStep));
          return PlyView.mesh({pieces:[part],holes,fittings}).map(poly=>poly.detail?poly:{...poly,kind:0,colour});
        });
        const [width,height,depth]=model.unit;
        const fittingBraces=braced&&stage===braceStep;
        const f=PlyView.frame({width,height:height+20,depth},ctxCanvas.width,ctxCanvas.height,{yaw:fittingBraces?Math.PI-.22:.5,pitch:.29,zoom:.98});
        PlyView.drawDiagram(ctx,polys,f);
        progress.textContent='Step '+(stage+1)+' of '+stages.length;
        title.textContent=current.name;
        const tally=new Map(); for(const p of current.parts)tally.set(p.label,(tally.get(p.label)||0)+1);
      parts.textContent=fittingBraces?'2 × Ø4 mm rods · 4 corner shoes · 8 fixing screws · 4 washers and locknuts':[...tally].map(([name,n])=>n+' × '+name).join(' · ');
        instruction.textContent=detailed?tasks[current.name]+(stage===stages.length-1?' Secure the cabinet using a restraint and fixings matched to the wall before loading.':''):'';
        ctxCanvas.setAttribute('aria-label',current.name+'. Highlighted parts: '+parts.textContent);
        prev.disabled=stage===0;next.disabled=stage===stages.length-1;
      }
      refresh();
    }
  }
  return {pack, show};
})();
