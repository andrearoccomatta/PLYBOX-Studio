// Grain-aligned plywood cutting layouts and assembly views.
globalThis.PlyKit = (() => {

  const sheetWidth=2440, sheetHeight=1220, trim=10, kerf=4;
  const usableWidth=sheetWidth-2*trim, usableHeight=sheetHeight-2*trim;

  // Each placement splits one waste rectangle with straight saw cuts. Neither
  // the panel grain nor the width of the saw cut changes between trials.
  function layOut(panels, sawKerf, split, firstFit, stock) {
    const sheets=[], slots=[],oversize=[];
    const epsilon=stock?1e-8:0;
    const minWidth=panels.reduce((n,p)=>Math.min(n,p.width),Infinity);
    const minHeight=panels.reduce((n,p)=>Math.min(n,p.height),Infinity);
    function remainder(sheet,x,y,w,h) {
      if(w<=epsilon || h<=epsilon)return;
      const rect={x,y,w,h,sheet};
      sheet.free.add(rect);
      if(w+epsilon>=minWidth && h+epsilon>=minHeight)slots.push(rect);
    }
    // The optional workshop record follows the retained edge of each split.
    function open(length,width,t,remnantId){
      const sheet={cuts:[],free:new Set(),sawCuts:t?4:0,used:0};
      if(stock){
        Object.assign(sheet,{length,width,trim:t,operations:[]});
        if(remnantId!==undefined)sheet.remnantId=remnantId;
        if(t){
          record(sheet,'trim',0,t,length,t);
          record(sheet,'trim',0,width-t,length,width-t);
          record(sheet,'trim',t,t,t,width-t);
          record(sheet,'trim',length-t,t,length-t,width-t);
        }
      }
      sheets.push(sheet);
      remainder(sheet,t,t,length-2*t,width-2*t);
    }
    function record(sheet,type,x,y,x2,y2,panel){
      sheet.operations.push({type,x,y,x2,y2,length:x2-x+y2-y,
        ...(panel?{id:panel.id,copy:panel.copy}:{})});
    }
    if(stock)for(const r of stock.remnants)open(r.length,r.width,0,r.id);
    for(const panel of panels){
      const {width,height}=panel;
      let best=-1, waste=Infinity, shortEdge=Infinity;
      for(let i=0;i<slots.length;i++){
        const r=slots[i];
        if(r.w+epsilon<width || r.h+epsilon<height)continue;
        const spare=r.w*r.h-width*height, edge=Math.min(r.w-width,r.h-height);
        if(spare<waste || (spare===waste && edge<shortEdge)){
          best=i;waste=spare;shortEdge=edge;
          if(firstFit)break;
        }
      }
      if(best<0){
        best=slots.length;
        if(!stock)open(sheetWidth,sheetHeight,trim);
        else if(width<=stock.length-2*stock.trim+epsilon && height<=stock.width-2*stock.trim+epsilon)
          open(stock.length,stock.width,stock.trim);
        else {oversize.push(panel);continue;}
      }
      const [r]=slots.splice(best,1), sheet=r.sheet;
      sheet.free.delete(r);
      sheet.cuts.push({...panel,x:r.x,y:r.y});
      sheet.used+=width*height;
      const cross=r.w>width+epsilon,rip=r.h>height+epsilon;
      sheet.sawCuts+=Number(cross)+Number(rip);
      const dw=r.w-width-sawKerf, dh=r.h-height-sawKerf;
      const vertical=split==='vertical' || (split==='largest' && dw*r.h>dh*r.w);
      if(stock){
        const x=r.x+width,y=r.y+height;
        if(vertical && cross)record(sheet,'crosscut',x,r.y,x,r.y+r.h,panel);
        if(rip)record(sheet,'rip',r.x,y,vertical?x:r.x+r.w,y,panel);
        if(!vertical && cross)record(sheet,'crosscut',x,r.y,x,y,panel);
      }
      remainder(sheet,r.x+width+sawKerf,r.y,dw,vertical?r.h:height);
      remainder(sheet,r.x,r.y+height+sawKerf,vertical?width:r.w,dh);
    }
    let offcutScore=0,cuts=0,newSheets=0;
    const usedSheets=stock?sheets.filter(s=>s.cuts.length):sheets;
    for(const sheet of usedSheets){
      if(sheet.remnantId===undefined)newSheets++;
      // Give preference to large, usable rectangles on otherwise equal plans.
      sheet.free=Array.from(sheet.free,({x,y,w,h})=>({x,y,w,h}));
      for(const r of sheet.free)offcutScore+=(r.w*r.h)**2;
      cuts+=sheet.sawCuts;
    }
    return {sheets:usedSheets,oversize,newSheets,offcutScore,cuts};
  }

  function optimise(panels,sawKerf,stock){
    const byHeight=(a,b)=>b.height-a.height || b.width-a.width;
    const byWidth=(a,b)=>b.width-a.width || b.height-a.height;
    const byArea=(a,b)=>b.width*b.height-a.width*a.height || byHeight(a,b);
    const trials=[[byHeight,'horizontal',true],[byArea,'largest',false],[byWidth,'vertical',false]];
    // Keep a good single-kit strip pattern available when pooling many copies.
    if(stock && panels.some(p=>p.copy>1))
      trials.push([(a,b)=>a.copy-b.copy || byHeight(a,b),'horizontal',true]);
    if(panels.length<=500)trials.push([byHeight,'largest',false],[byWidth,'horizontal',false],
      [byArea,'vertical',false],[byArea,'horizontal',false],[byWidth,'largest',false]);
    let best;
    for(const [order,split,firstFit] of trials){
      const next=layOut([...panels].sort(order),sawKerf,split,firstFit,stock);
      const delta=best && (next.oversize.length-best.oversize.length ||
        next.newSheets-best.newSheets || next.sheets.length-best.sheets.length ||
        best.offcutScore-next.offcutScore || next.cuts-best.cuts);
      if(!best || delta<0)best=next;
    }
    return best;
  }

  function pack(model,sawKerf=kerf){
    const batches=new Map(),oversize=[];
    let panels=0;
    for(const part of model.schedule){
      if(part.round)continue;
      panels+=part.qty;
      const [width,height,thickness]=part.size,stock=part.spec.stock,key=stock.join('/')+'-'+thickness;
      if(!batches.has(key))batches.set(key,{material:stock[0],stock,title:stock.map(Plybox.stockName).join(' / '),thickness,panels:[],sheets:[]});
      if(width>usableWidth || height>usableHeight){oversize.push(part);continue;}
      for(let n=0;n<part.qty;n++)batches.get(key).panels.push({width,height,label:part.label,id:part.id});
    }
    for(const batch of batches.values())batch.sheets=optimise(batch.panels,sawKerf).sheets;
    return {batches:[...batches.values()],oversize,panels};
  }

  function productionParts(model){
    const schedule=[];
    for(const mod of model.modulesList){
      for(const p of mod.kit.pieces){
        if(!p.panel)continue;
        const size=Plybox.partSize(p);
        const id=mod.id+'/'+p.panel;
        schedule.push({id,label:Plybox.panelName(p),qty:1,size,spec:Plybox.finishSpec(p)});
      }
    }
    return schedule;
  }

  function productionPlan(model){
    return pack({schedule:productionParts(model)});
  }

  function element(tag, text, cls) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  function show(body, model, selectedId, download, initial='stock', designName='PLYBOX',white=false) {
    const plan = productionPlan(model,white);
    const construction=PlyJoinery.designPlan(model);
    const sheets = plan.batches.flatMap(batch => batch.sheets.map(sheet => ({batch,sheet})));
    const el = element;
    const stats = el('div',undefined,'kit-stats');
    const counts = [[plan.panels,'Cut pieces'], [sheets.length,plan.oversize.length ? 'Sheets fitted' : 'Sheets in layout']];
    if (model.modules > 1) counts.unshift([model.modules,'Cabinets']);
    for (const [value,label] of counts) {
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
      PlyWorkshop.hardware(content,construction,download,()=>PlyWorkshop.printPack(content,model,construction,designName));
    });
    navigate('Drilling map',()=>PlyWorkshop.drilling(content,model,construction,selectedId,download));
    navigate('Build sequence', sequence);
    (initial==='hardware'?hardwareTab:stockTab).click();

    function stock() {
      content.append(el('p','Each sheet has a matching thickness and finish on both faces. Coloured faces are laminated. The grain runs along the 2440 mm edge.','kit-caption'));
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
          label.textContent='Sheet '+(page+1)+' of '+sheets.length+' · '+Math.round(100*sheet.used/(sheetWidth*sheetHeight))+'% used';
          prev.disabled=page===0; next.disabled=page===sheets.length-1;
          ctx.fillStyle='#f5f5f5'; ctx.fillRect(0,0,976,488);
          ctx.save(); ctx.scale(.4,.4);
          const names = new Map();
          for (const cut of sheet.cuts) {
            names.set(cut.label,(names.get(cut.label)||0)+1);
            ctx.fillStyle=batch.material==='birch'?'#c7aa80':Plybox.finishes[batch.material][1];
            ctx.fillRect(cut.x,cut.y,cut.width,cut.height);
            ctx.strokeStyle='#595959';ctx.lineWidth=2;ctx.strokeRect(cut.x,cut.y,cut.width,cut.height);
            if (cut.width >= 250 && cut.height >= 100) {
              ctx.fillStyle=batch.material==='birch'?'#292820':'#171712'; ctx.font='32px sans-serif';
              ctx.fillText(cut.label,cut.x+14,cut.y+43,cut.width-28);
            }
          }
          const offcut=sheet.free.reduce((largest,r)=>!largest||r.w*r.h>largest.w*largest.h?r:largest,null);
          if(offcut && offcut.w>=250 && offcut.h>=120){
            ctx.strokeStyle='#828282';ctx.setLineDash([12,10]);ctx.lineWidth=2;
            ctx.strokeRect(offcut.x+3,offcut.y+3,offcut.w-6,offcut.h-6);
            ctx.fillStyle='#525252';ctx.font='30px sans-serif';
            ctx.fillText('Reusable offcut',offcut.x+12,offcut.y+40,offcut.w-24);
          }
          ctx.restore();
          legend.textContent=batch.title+' · '+batch.thickness+' mm · '+
            [...names].map(([name,n])=>n+' × '+name).join(' · ');
          if(offcut && offcut.w>=250 && offcut.h>=120)legend.textContent+=' · Largest offcut '+offcut.w+' × '+offcut.h+' mm';
          diagram.setAttribute('aria-label',label.textContent+'. '+legend.textContent);
        }
        refresh();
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
        'Position the fronts':'Fit the unsprung hinges and clip on each door. At the free edge, screw the straight TIP-ON adapter directly to the underside of the top. Insert the magnetic latch. Transfer the catch to the rear of the door and check it sits flat before drilling. Adjust the plunger, then press once to latch and again to release.'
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
          const colour=active.has(part)?[.78,.31,.19]:[.76,.76,.76];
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
  return {pack, optimise, productionParts, productionPlan, show};
})();
