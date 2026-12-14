/* Customer specification and workshop review for the shared-panel construction set. */
globalThis.SetKit = (() => {
  'use strict';
  const stock={length:2440,width:1220,trim:10,kerf:4};
  const number=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
  const pounds=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:0});
  const mm=n=>number.format(n);
  const amount=n=>n===null?'On request':pounds.format(n);
  const finishName=id=>Plybox.stockName(id);
  const colour=id=>Plybox.finishes[id]?.[1]||'#d9b785';
  // Retail allowances per fitting; the workshop confirms selected hardware when it quotes.
  const fittingList=[
    ['bodies','Frame connector body',3.5],['blinds','Single-sided insert',1.2],['through','Shared insert',1.8],
    ['seamKits','Panel seam fitting set',6],['depthSeams','Frame depth splice set',9],
    ['backKits','Back locating and release set',8],['hinges','Inset door hinge and plate',10],
    ['latches','Door push latch and catch',7],['runnerPairs','Pair of drawer runners',34],
    ['shelfSupports','Sekura 2 shelf support (25100)',0.45],
    ['rubberFeet','Rubber foot · Ø38 × 20 mm',2],['footInserts','M6 timber insert for foot',0.8],
    ['footBolts','M6 button-head foot bolt',0.4]
  ];
  const reviewNote=p=>p.kind==='back'?'Provisional back blank. Confirm catch fit and removal clearance.':
    p.kind.startsWith('drawer')?'Confirm runner specification, drawer clearance and joinery.':
    p.kind==='door'?'Confirm finished door clearance, hinge bore and latch positions.':
    p.kind==='fixedShelf'?'Lift-off cover. Check movement and drawer clearance.':
    p.kind==='shelf'?'Check shelf fit on four flat supports.':'Confirm measured stock, joint locations and machining.';
  const hardware=model=>fittingList.map(([id,name,rate])=>({id,name,rate,quantity:model.fittings[id]||0})).filter(x=>x.quantity);
  const cachedPrices=new WeakMap(),cachedLayouts=new WeakMap();

  function estimate(model){
    if(cachedPrices.has(model))return cachedPrices.get(model);
    const {corePerSquareMetre,firstLaminateStock,decorSetup,laminatePerFaceSquareMetre}=PlyPricing.tariff;
    const groups=new Map();
    let fabrication=56,oversize=false;
    for(const p of model.panels){
      const key=p.finish+'/'+p.thickness;
      let group=groups.get(key);
      if(!group){group={finish:p.finish,gauge:p.thickness,area:0};groups.set(key,group);}
      group.area+=p.length*p.width/1e6;
      fabrication+=12+2*(p.length+p.width)/1000*1.15;
      oversize ||= p.length>stock.length-2*stock.trim || p.width>stock.width-2*stock.trim;
    }
    let material=0;
    for(const g of groups.values()){
      // Thin back and drawer-bottom stock uses the lowest Studio allowance until quoted.
      const gauge=Object.hasOwn(corePerSquareMetre,g.gauge)?g.gauge:12;
      const core=g.area*corePerSquareMetre[gauge];
      material+=g.finish==='birch'?core:
        Math.max(core+decorSetup,firstLaminateStock[gauge])+2*g.area*laminatePerFaceSquareMetre;
    }
    const fittings=hardware(model).reduce((s,f)=>s+f.quantity*f.rate,0);
    const result={total:oversize||!model.panels.length?null:Math.ceil(material+fabrication+fittings),currency:'GBP',beforeDelivery:true,oversize};
    cachedPrices.set(model,result);
    return result;
  }

  function layout(model){
    if(cachedLayouts.has(model))return cachedLayouts.get(model);
    const schedule=model.panels.map(p=>({id:p.id,label:p.name,qty:1,size:[p.length,p.width,p.thickness],spec:{stock:[p.finish]}}));
    const result=PlyKit.pack({schedule},stock.kerf);
    result.pages=result.batches.flatMap(batch=>batch.sheets.map((sheet,i)=>({batch,sheet,i})));
    cachedLayouts.set(model,result);
    return result;
  }
  function groups(model){
    const rows=new Map();
    for(const p of model.panels){
      const key=JSON.stringify([p.name,p.length,p.width,p.thickness,p.finish]);
      const existing=rows.get(key);
      if(existing)existing.qty++;
      else rows.set(key,{part:p,qty:1});
    }
    return [...rows.values()];
  }
  const dim=model=>[model.size.w,model.size.h,model.size.d].map(mm).join(' × ')+' mm';
  function csv(header,rows){
    const escape=v=>'"'+String(v).replaceAll('"','""')+'"';
    return '\uFEFF'+[header,...rows].map(row=>row.map(escape).join(',')).join('\r\n');
  }
  function partsCsv(model){
    return csv(['Part ID','Part','Run','Bay','Length along grain (mm)','Width (mm)','Stock (mm)','Finish on both faces','Workshop review'],
      model.panels.map(p=>[p.id,p.name,p.run===0?'Front':'Rear',p.cellId||'',p.length,p.width,p.thickness,finishName(p.finish),reviewNote(p)]));
  }
  const stationHead=['Panel','Station','Face','U (mm)','V (mm)','Detail'];
  const stationDatum=p=>p.kind==='back'?'U from left (+X), V from bottom (+Z), centred on 6 mm edge':p.kind==='upright'?'U from front-run edge (+Y), V from panel bottom (+Z)':'U from left end (+X), V from front-run edge (+Y)';
  // Horizontals use X/Y from the left/front-run edge. Uprights use Y/Z from the front-run edge/bottom.
  function stationsByPanel(model){
    const panels=new Map(model.panels.map(p=>[p.id,p])), result=new Map();
    const distance=n=>Math.round(n*100)/100;
    function put(panelId,station){
      if(!result.has(panelId))result.set(panelId,[]);
      result.get(panelId).push(station);
    }
    for(const n of model.nodes)for(const panelId of n.panelIds){
      const p=panels.get(panelId);
      put(panelId,{id:n.id,face:'Centreline',u:distance(n.x-p.x),v:null,label:joints[n.kind][0]});
    }
    for(const s of SetDetail.frameStations(model)){
      const p=panels.get(s.panelId),upright=panels.get(s.uprightId),[x,y,z]=s.position;
      put(p.id,{id:s.nodeId,face:s.side==='+z'?'Upper':'Underside',u:distance(x-p.x),v:distance(y-p.y),label:'Frame insert axis · trial position'});
      put(upright.id,{id:s.nodeId,face:s.serviceFace==='+x'?'Right (+X)':'Left (−X)',u:distance(y-upright.y),v:distance(z-upright.z),label:'Connector pocket mouth at panel end · trial position'});
    }
    for(const {id,cut,receiver} of SetDetail.backStations(model)){
      const back=panels.get(cut.panelId),cap=panels.get(receiver.panelId);
      const [x,y,z]=cut.center,upper=cut.sign===1;
      put(back.id,{id,face:upper?'Top edge':'Bottom edge',u:distance(x-back.x),v:distance(z-back.z),
        label:(upper?'Release slot, 6.4 mm wide, rounded end':'Locating bore, Ø3.6 mm')+', '+cut.depth+' mm deep (trial)'});
      put(cap.id,{id,face:upper?'Underside':'Upper',u:distance(x-cap.x),v:distance(y-cap.y),
        label:'Back pin socket, Ø3.8 mm × '+receiver.depth+' mm (trial)'});
    }
    for(const f of model.feet){
      const p=panels.get(f.panelId);
      put(p.id,{id:f.id,face:'Underside',u:distance(f.x-p.x),v:distance(f.y-p.y),label:'Rubber foot insert centre'});
    }
    for(const s of model.shelfSupports){
      const p=panels.get(s.panelId);
      const [,y,z]=s.sidePosition;
      put(p.id,{id:s.id,face:s.face==='+x'?'Right (+X)':'Left (−X)',u:distance(y-p.y),v:distance(z-p.z),label:'Sekura 2 support, '+String.fromCharCode(216)+s.boreDiameter+' mm x '+s.boreDepth+' mm (trial)'});
    }
    return result;
  }
  function stationRows(stations){
    return Array.from(stations,([id,points])=>points.map(s=>[id,s.id,s.face,s.u,s.v??'',s.label])).flat();
  }
  function stationsCsv(model,stations=stationsByPanel(model)){
    const datum=new Map(model.panels.map(p=>[p.id,stationDatum(p)]));
    return csv([...stationHead,'Datum'],stationRows(stations).map(row=>[...row,datum.get(row[0])]));
  }
  function download(text,mime,name){
    const link=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type:mime}));
    link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const svgNS='http://www.w3.org/2000/svg';
  function svgNode(tag,attrs={},title){
    const node=document.createElementNS(svgNS,tag);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));
    if(title)node.textContent=title;
    return node;
  }
  function drawing(w,h,label){
    const node=svgNode('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':label});
    node.append(svgNode('title',{},label));return node;
  }
  const line=(x1,y1,x2,y2,other={})=>svgNode('line',{x1,y1,x2,y2,stroke:'#767b76','stroke-width':1,...other});
  const rec=(x,y,w,h,fill,other={})=>svgNode('rect',{x,y,width:w,height:h,fill,...other});
  const label=(x,y,value,extra={})=>svgNode('text',{x,y,'text-anchor':'middle',fill:'#414640','font-family':'system-ui, sans-serif','font-size':11,...extra},String(value));
  const btn=(s,f,cls='')=>{const b=el('button',s,cls);b.type='button';b.onclick=f;return b;};
  const note=s=>el('p',s,'sk-note');
  const para=s=>el('p',s,'sk-copy');
  function table(headers,rows){
    const wrap=el('div',undefined,'sk-table-wrap'),t=el('table'),head=el('thead'),body=el('tbody'),r=el('tr');
    for(const name of headers){const h=el('th',name);h.scope='col';r.append(h);}head.append(r);
    for(const row of rows){const trow=el('tr');for(const s of row)trow.append(el('td',String(s)));body.append(trow);}
    t.append(head,body);wrap.append(t);return wrap;
  }
  function finishStats(model){
    const counts=new Map();for(const p of model.panels)counts.set(p.finish,(counts.get(p.finish)||0)+1);
    const list=el('div',undefined,'sk-finishes');
    for(const [id,count] of counts){
      const item=el('span'),swatch=el('i');swatch.style.backgroundColor=colour(id);item.append(swatch,document.createTextNode(finishName(id)+' × '+count));list.append(item);
    }
    return list;
  }

  function sheetDrawing(page){
    const {sheet,batch}=page,svg=drawing(488,244,'Cutting layout for '+batch.title);
    svg.classList.add('sk-sheet');svg.append(rec(0,0,488,244,'#efefeb'),rec(2,2,484,240,'none',{stroke:'#babcb3','stroke-dasharray':'3 3'}));
    for(const cut of sheet.cuts){
      const x=cut.x/5,y=cut.y/5,w=cut.width/5,h=cut.height/5;
      const block=rec(x,y,w,h,colour(batch.material),{stroke:'#685f53','stroke-width':.7});
      block.append(svgNode('title',{},cut.label+' · '+cut.id+' · '+mm(cut.width)+' × '+mm(cut.height)+' mm'));svg.append(block);
      if(w>46&&h>16){const txt=cut.label.length>w/5?cut.id:cut.label;
        if(txt.length<=w/4.5)svg.append(label(x+w/2,y+h/2+3,txt,{'font-size':9,fill:['ember','forest','blue','grey'].includes(batch.material)?'#fff':'#312d28'}));}
    }
    return svg;
  }
  function stockView(root,model){
    const plan=layout(model);
    if(plan.oversize.length)root.append(para(plan.oversize.length+' panels exceed the available stock and require a workshop quote.'));
    if(!plan.pages.length){root.append(note('No panels fit this sheet format.'));return;}
    const controls=el('div',undefined,'sk-line'),holder=el('div'),caption=note(''),counter=el('strong');
    const chooser=el('select');chooser.setAttribute('aria-label','Sheet and stock');
    plan.pages.forEach(({batch,i},index)=>chooser.add(new Option(finishName(batch.material)+' · '+batch.thickness+' mm · '+(i+1)+' / '+batch.sheets.length,index)));
    let page=0;const prev=btn('Previous',()=>{page--;refresh();}),next=btn('Next',()=>{page++;refresh();});
    chooser.onchange=()=>{page=Number(chooser.value);refresh();};
    counter.setAttribute('aria-live','polite');
    function refresh(){
      const item=plan.pages[page],sheet=item.sheet;
      chooser.value=String(page);prev.disabled=page===0;next.disabled=page===plan.pages.length-1;
      counter.textContent='Sheet '+(page+1)+' of '+plan.pages.length;
      caption.textContent=sheet.cuts.length+' cut panels · '+Math.round(100*sheet.used/(stock.length*stock.width))+'% of sheet area used · '+stock.length+' × '+stock.width+' mm';
      holder.replaceChildren(sheetDrawing(item));
    }
    const buttons=el('div',undefined,'sk-buttons');buttons.append(prev,next);controls.append(counter,buttons);
    root.append(chooser,controls,holder,caption,note('The grain runs left to right. Each layout allows 10 mm edge trim and a 4 mm saw kerf. Back blanks include a provisional fit allowance.'));refresh();
  }

  function project(model,view,options={}){
    const plan=view==='Plan',side=view==='Side',rear=view==='Rear';
    const W=380,H=198,realW=side?model.size.d:model.size.w,realH=plan?model.size.d:model.size.h;
    const scale=Math.min((W-74)/realW,(H-52)/realH),width=realW*scale,height=realH*scale;
    const left=(W-width)/2+4,bottom=(H+height)/2-5;
    const svg=drawing(W,H,(options.title||view)+' · '+mm(realW)+' × '+mm(realH)+' mm');
    const rank=p=>plan?p.z+p.h:side?p.x+p.w:rear?p.y+p.d:-p.y;
    let panels=model.panels;
    if(options.filter)panels=panels.filter(options.filter);
    if(!plan&&options.feet!==false){
      const drawn=new Set(panels.map(p=>p.id));
      for(const f of model.feet){
        if(!drawn.has(f.panelId))continue;
        const centre=side?f.y:rear?realW-f.x:f.x;
        const foot=rec(left+(centre-f.diameter/2)*scale,bottom-(f.z+f.height)*scale,
          f.diameter*scale,f.height*scale,options.feet==='active'?'#b85c4b':'#393b38',{rx:Math.min(1,f.height*scale/4)});
        svg.append(foot);
      }
    }
    const items=[...panels].sort((a,b)=>rank(a)-rank(b));
    for(const p of items){
      const u=side?p.y:rear?realW-p.x-p.w:p.x,v=plan?p.y:p.z;
      const pw=side?p.d:p.w,ph=plan?p.d:p.h;
      const fill=options.active?(options.active(p)?'#b85c4b':'#dbd9d0'):colour(p.finish);
      svg.append(rec(left+u*scale,bottom-(v+ph)*scale,Math.max(.3,pw*scale),Math.max(.3,ph*scale),fill,{stroke:'#665e52','stroke-width':.65}));
    }
    const dx=bottom+9,dy=left-7,right=left+width,top=bottom-height;
    svg.append(line(left,dx,right,dx),line(left,dx-3,left,dx+3),line(right,dx-3,right,dx+3),label(left+width/2,dx+14,mm(realW)+' mm'));
    const cy=(top+bottom)/2;
    svg.append(line(dy,bottom,dy,top),line(dy-3,bottom,dy+3,bottom),line(dy-3,top,dy+3,top),label(dy-6,cy,mm(realH)+' mm',{transform:'rotate(-90 '+(dy-6)+' '+cy+')'}));
    return svg;
  }
  function figure(title,diagram){const f=el('figure');f.append(el('figcaption',title),diagram);return f;}
  function drawings(model){
    const container=el('div',undefined,'sk-drawings');const views=['Front','Side','Plan'];if(model.cells.some(c=>c.run===1))views.push('Rear');
    for(const v of views)container.append(figure(v,project(model,v)));return container;
  }
  function exportDrawings(model){
    const views=['Front','Side','Plan'];if(model.cells.some(c=>c.run===1))views.push('Rear');
    const svg=drawing(780,Math.ceil(views.length/2)*218,'PLYBOX construction set dimensioned drawings · '+dim(model));
    views.forEach((view,i)=>{
      const box=project(model,view),x=(i%2)*390,y=Math.floor(i/2)*218;
      svg.append(label(x+195,y+15,view,{'font-weight':650,'font-size':14}));
      box.setAttribute('x',x);box.setAttribute('y',y+18);box.setAttribute('width',390);box.setAttribute('height',198);svg.append(box);
    });
    download(new XMLSerializer().serializeToString(svg),'image/svg+xml','PLYBOX-construction-set-drawings.svg');
  }

  const joints={
    blind:['Frame corner','The end of an upright meets the broad face of a horizontal panel. Confirm the connector pockets, insert and tool access on the chosen stock.'],
    through:['Stacked uprights','An upright on each side of a shared horizontal meets the same centreline. Trial the two-sided station before specifying the machining.'],
    seam:['Panel seam','Two horizontal blanks meet above the upright. Confirm the bearing and seam fitting on a physical sample.'],
    back:['Removable back','Each back serves one opening. Seat the lower pins in the base. Retract the upper catches, tilt the back into place and release into the underside sockets. Trial fit before production.'],
    door:['Inset door','Check the inset hinge and push latch against the door thickness, reveals and shelf positions.'],
    drawer:['Drawer and lift-off cover','A stationary panel closes the top of the drawer. Lift it off the Sekura 2 supports to access the drawer. The outer rail stays on the upright while the inner rail travels with the drawer. Check travel and clearance with the selected fittings.'],
    foot:['Rubber foot','The Ø38 × 20 mm rubber foot follows the Furniture Studio’s Adam Hall 4909 detail. An M6 bolt secures it to an insert in the underside of the base. Select the insert and bolt lengths for the measured board thickness.'],
    depth:['Depth splice','The rear run meets the front run along a pair of upright edges. Check the proposed splice and lateral stability with panels removed.']
  };
  function jointDrawing(type){
    const svg=drawing(310,122,joints[type][0]+' section, schematic');
    const timber='#d2b791',metal='#515956',accent='#a95343';
    const wood=(x,y,w,h)=>rec(x,y,w,h,timber,{stroke:'#7a6853','stroke-width':1});
    if(['through','seam'].includes(type)){
      svg.append(wood(31,47,type==='seam'?123:248,14));
      if(type==='seam')svg.append(wood(157,47,122,14));
      svg.append(wood(147,61,16,51));if(type==='through')svg.append(wood(147,8,16,39));
      svg.append(line(155,17,155,105,{stroke:accent,'stroke-width':2,'stroke-dasharray':'4 4'}));
    }else{
      svg.append(wood(32,55,122,18),wood(156,55,122,18),rec(116,47,78,7,metal),line(155,37,155,90,{stroke:accent,'stroke-dasharray':'4 3'}));
    }
    return svg;
  }
  function jointView(root,model,config){
    const f=model.fittings,available=['blind'];
    for(const [test,id] of [[f.through,'through'],[f.seamKits,'seam'],[f.backKits,'back'],[f.hinges,'door'],[f.runnerPairs,'drawer'],[f.rubberFeet,'foot'],[f.depthSeams,'depth']])if(test)available.push(id);
    const grid=el("div",undefined,"sk-gallery");
    const plates={
      foot:['rubber-foot','Exploded foot and assembled section through the M6 fixing'],
      blind:['frame-corner','Captive screw seated in the blind insert'],
      back:['removable-back','Upper release and lower locating pin'],
      door:['inset-door','Inside the open door and hinge cup section'],
      drawer:['drawer-cover','Partially withdrawn drawer, exposed runner and Sekura 2 support']
    };
    function graphic(id,full=false){
      if(!plates[id])return jointDrawing(id);
      const image=el('img');
      image.src='joints/'+plates[id][0]+(full?'.webp':'-card.webp');
      image.alt=plates[id][1];
      return image;
    }
    function enlarge(id,trigger){
      const dialog=el('dialog',undefined,'sk-dialog sk-detail');
      dialog.setAttribute('aria-label',joints[id][0]);
      const header=el('div',undefined,'sk-header'),holder=el('div',undefined,'sk-body');
      const close=btn('×',()=>dialog.close(),'sk-close');
      close.setAttribute('aria-label','Close detail');
      const view=el('div',undefined,'sk-viewport');
      view.append(graphic(id,true));
      header.append(el('h2',joints[id][0]));
      if(plates[id]){
        const zoom=btn('Zoom in',()=>{
          const large=view.classList.toggle('is-large');
          zoom.textContent=large?'Fit view':'Zoom in';
        });
        header.append(zoom);
      }
      header.append(close);
      holder.append(view,para(joints[id][1]));
      if(model.thickness===12 && (id==='door'||id==='foot')){
        holder.append(note(id==='door'?'The 13 mm cup bore shown requires a different hinge for a 12 mm door.':'The 13 mm insert shown is too long for a 12 mm base. Sample-fit a shallow fixing.'));
      }
      if(id==='blind'||id==='through'){
        const link=el('a','Open 3D connector study ↗');link.href='../joint-study.html';
        if(location.protocol==='http:' && navigator.serviceWorker?.controller?.scriptURL===new URL('offline-worker.js',location.href).href){
          link.href='./joint-study.html';
        }
        link.target='_blank';link.rel='noopener';holder.append(link);
      }
      dialog.append(header,holder);
      (document.fullscreenElement||document.body).append(dialog);
      dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
      dialog.onclose=()=>{dialog.remove();trigger.focus({preventScroll:true});};
      dialog.showModal();
    }
    for(const id of [...Object.keys(plates),...available.filter(id=>!plates[id])]){
      const card=btn('',()=>enlarge(id,card),'sk-plate');
      card.setAttribute('aria-haspopup','dialog');
      const caption=el('span',joints[id][0]);
      caption.append(el('b','↗'));
      card.append(graphic(id),caption);
      grid.append(card);
    }
    const actions=el('div',undefined,'sk-buttons');
    actions.append(btn('Print workshop pack',()=>printSpec(model,config,true)),btn('Export hardware CSV',()=>download(
      csv(['Fitting','Quantity'],hardware(model).map(f=>[f.name,f.quantity])),'text/csv;charset=utf-8','PLYBOX-trial-hardware.csv')));
    root.append(el('h3','Fittings for this design'),table(['Fitting','Quantity'],hardware(model).map(f=>[f.name,f.quantity ])),actions,el('h3','Joint details'),note('Reference details for 18 mm ply. Select a drawing to enlarge it. The schedule above lists the fittings in your design.'),grid);
  }
  function drillingView(root,model){
    const allStations=stationsByPanel(model);
    const panels=model.panels.filter(p=>allStations.has(p.id));
    if(!panels.length){root.append(note('No joint stations in this design.'));return;}
    const selector=el('select');selector.setAttribute('aria-label','Panel for drilling map');
    for(const p of panels)selector.add(new Option(p.id+' · '+p.name,p.id));
    const holder=el('div');function refresh(){
      const panel=panels.find(p=>p.id===selector.value);
      const upright=panel.kind==='upright',back=panel.kind==='back',points=allStations.get(panel.id);
      const realU=upright?panel.d:panel.w,realV=upright||back?panel.h:panel.d;
      const svg=drawing(460,165,panel.id+' joint and fixing stations');
      const sc=Math.min(396/realU,105/realV),w=sc*realU,h=sc*realV,left=(460-w)/2,top=(125-h)/2;
      svg.append(rec(left,top,w,h,colour(panel.finish),{stroke:'#6c675b'}));
      for(const pt of points){
        const x=left+pt.u*sc;
        if(pt.v===null){svg.append(line(x,top-4,x,top+h+4,{stroke:'#98483a','stroke-width':1.3,'stroke-dasharray':'4 2'}));continue;}
        const marker=svgNode('circle',{cx:x,cy:top+h-pt.v*sc,r:2.9,fill:'#282b29',stroke:'#fff','stroke-width':.7});
        marker.append(svgNode('title',{},[pt.id,pt.label,pt.face,pt.u+' × '+pt.v+' mm'].join(' · ')));svg.append(marker);
      }
      svg.append(label(230,149,mm(realU)+' × '+mm(realV)+' mm · '+(back?'back elevation':upright?'upright side':'plan')));
      holder.replaceChildren(svg,para(back?'Measured from the bottom left looking from the front run. Cuts are centred on the 6 mm edge. Match each station ID to its horizontal panel.':upright?'U starts at the front-run edge and increases towards the rear. V is the height above the upright bottom.':
        'U starts at the left end seen from the front run. V starts at the front-run edge and increases towards the rear.'),
        table(stationHead.slice(1),points.map(s=>[s.id,s.face,mm(s.u),s.v===null?'—':mm(s.v),s.label])));
    }
    selector.onchange=refresh;root.append(para('Dashed lines show upright centrelines. Dots show reference positions on the faces listed below. Confirm the final positions, bore sizes and tool depths with the selected hardware before machining.'),selector,holder,
      btn('Export all joint stations',()=>download(stationsCsv(model,allStations),'text/csv;charset=utf-8','PLYBOX-joint-stations.csv')));refresh();
  }

  function buildSteps(model){
    return [
      ['Lay out the bases',p=>p.kind==='horizontal'&&p.level===0,'Match each base panel to its run and mark the upright centrelines.'+
        (model.feet.length?' Fit the inserts from the underside and bolt on the rubber feet before standing the base on the floor.':'')],
      ['Build the frame',p=>p.kind==='upright'||p.kind==='horizontal'&&p.level>0,'Build one tier at a time. Check the outer dimensions and diagonals as the shared uprights and horizontals go together.'],
      ['Fit the backs',p=>p.kind==='back','Fit each removable back in its designated bay. Check that the catches remain reachable.'],
      ['Install the drawer covers',p=>p.kind==='fixedShelf','Rest the cover on four supports. Check that the drawer travels freely without moving the cover.'],
      ['Fit the adjustable shelves',p=>p.kind==='shelf','Press four supports into the uprights at the same height. Rest the shelf on all four flat pads.'],
      ['Install drawers and doors',p=>p.kind==='door'||p.kind.startsWith('drawer'),'Fit the selected opening hardware. Check front alignment and travel against the adjacent bays.']
    ].filter(s=>model.panels.some(s[1]));
  }
  function sequenceView(root,model){
    const steps=buildSteps(model);
    if(!steps.length)return;
    let step=0;const ctrl=el('div',undefined,'sk-line'),counter=el('strong'),actions=el('div',undefined,'sk-buttons'),holder=el('div');
    const previous=btn('Previous',()=>{step--;refresh();}),next=btn('Next',()=>{step++;refresh();});
    actions.append(previous,next);ctrl.append(counter,actions);counter.setAttribute('aria-live','polite');
    function refresh(){
      previous.disabled=!step;next.disabled=step===steps.length-1;counter.textContent='Step '+(step+1)+' of '+steps.length;
      const active=steps[step],plots=el('div',undefined,'sk-drawings');
      const visible=p=>steps.slice(0,step+1).some(([,match])=>match(p));
      for(const run of [0,1])if(model.cells.some(c=>c.run===run))plots.append(figure(run?'Rear run':'Front run',
        project(model,run?'Rear':'Front',{filter:p=>p.run===run&&visible(p),active:active[1],feet:step===0?'active':true})));
      holder.replaceChildren(el('h3',active[0]),para(active[2]),plots,note('Highlighted parts are added at this stage.'));
    }
    root.append(ctrl,holder);refresh();
  }

  function nav(container,items){
    const tabs=el('div',undefined,'sk-tabs'),content=el('section',undefined,'sk-tab-content');
    tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Explore kit views');
    content.setAttribute('role','tabpanel');content.id='set-kit-active-panel';
    const controls=items.map(([name,render],i)=>{
      const b=btn(name,()=>activate(i));b.id='set-kit-tab-'+i;b.setAttribute('role','tab');b.setAttribute('aria-controls',content.id);tabs.append(b);return b;
    });
    function activate(i){for(const [j,b] of controls.entries()){b.setAttribute('aria-selected',String(i===j));b.tabIndex=i===j?0:-1;}
      content.setAttribute('aria-labelledby',controls[i].id);content.replaceChildren();items[i][1](content);}
    tabs.onkeydown=e=>{const i=controls.indexOf(e.target);if(i<0)return;
      const k=e.key==='ArrowRight'?(i+1)%controls.length:e.key==='ArrowLeft'?(i+controls.length-1)%controls.length:e.key==='Home'?0:e.key==='End'?controls.length-1:-1;
      if(k<0)return;e.preventDefault();activate(k);controls[k].focus();};
    container.append(tabs,content);activate(0);
  }
  function spec(root,model,config){
    root.append(para(model.feet.length?'The overall height includes '+mm(model.feet[0].height)+' mm of ground clearance on '+model.feet.length+' rubber feet.':'The base sits directly on the floor.'),
      el('h3','Dimensioned drawings'),drawings(model),el('h3','Panel schedule'),
      table(['Component','Along grain × width','Stock','Finish','Qty'],groups(model).map(({part:p,qty})=>[p.name,mm(p.length)+' × '+mm(p.width)+' mm',p.thickness+' mm',finishName(p.finish),qty])),
      note('Dimensions are in millimetres. Backs and drawer clearances are provisional until the hardware and finished board are checked.'),
      el('h3','Fittings'),table(['Fitting','Qty'],hardware(model).map(f=>[f.name,f.quantity])));
    if(model.reviewNotes?.length){const list=el('ul',undefined,'sk-review');for(const text of model.reviewNotes)list.append(el('li',text));
      root.append(el('h3','Workshop review'),list);}
  }
  function printSpec(model,config,workshop=false){
    document.querySelector('#set-kit-print')?.remove();
    const page=el('article',undefined,'sk-print');page.id='set-kit-print';
    page.append(el('div','PLYBOX · Construction Set','sk-print-brand'),el('h1',config.name||'Construction set'),el('p',(workshop?'Workshop review pack':'Design specification')+' · '+dim(model)+' overall (W × H × D)'),
      el('p',(model.cells.length)+' bays · '+model.panels.length+' panels · guide price '+amount(estimate(model).total)+' before delivery'));
    spec(page,model,config);
    if(workshop){
      const stages=el('ol');for(const [title,,detail] of buildSteps(model)){const stage=el('li');stage.append(el('b',title+' '),document.createTextNode(detail));stages.append(stage);}
      const sheets=layout(model).pages;
      page.append(el('h3','Build sequence'),stages,el('h3','Cutting layouts'),note('2440 × 1220 mm stock · 10 mm trim · 4 mm kerf. Grain runs along the long edge.'));
      const cuts=el('div',undefined,'sk-drawings');
      sheets.forEach(({batch,sheet,i},index)=>cuts.append(figure('Sheet '+(index+1)+' · '+finishName(batch.material)+' · '+batch.thickness+' mm',sheetDrawing({batch,sheet,i}))));
      page.append(cuts,el('h3','Joint and fitting stations'),note('For horizontals, U is from the left end and V is from the front-run edge. For uprights, U is from the front-run edge and V is from the panel bottom. Confirm all positions and tooling against the actual fittings.'),
        table(stationHead,stationRows(stationsByPanel(model))));
    }
    document.body.append(page);document.documentElement.classList.add('sk-printing');
    const clear=()=>{document.documentElement.classList.remove('sk-printing');page.remove();};
    window.addEventListener('afterprint',clear,{once:true});window.print();
  }
  function show(type,model,config){
    if(!['kit','spec','estimate'].includes(type))return;
    const previous=document.getElementById('set-kit-dialog');
    if(previous){previous.close();previous.remove();}
    const dialog=el('dialog',undefined,'sk-dialog');dialog.id='set-kit-dialog';dialog.setAttribute('aria-labelledby','sk-title');
    const backFocus=document.activeElement,frame=el('div',undefined,'sk-frame'),header=el('header',undefined,'sk-header'),heading=el('div'),title=el('h2',{kit:'Explore your kit',spec:'Design specification',estimate:'Your kit estimate'}[type]);
    title.id='sk-title';heading.append(el('small',config.name||'Construction set'),title);
    const close=btn('×',()=>dialog.close(),'sk-close');close.setAttribute('aria-label','Close');header.append(heading,close);
    const body=el('div',undefined,'sk-body'),stats=el('div',undefined,'sk-stats'),price=estimate(model);
    for(const [value,key] of [[model.cells.length,'Bays'],[model.panels.length,'Panels'],[amount(price.total),'Guide price']]){
      const cell=el('div');cell.append(el('strong',String(value)),el('small',key));stats.append(cell);
    }
    body.append(stats);
    if(type==='kit')nav(body,[['Sheet layout',n=>stockView(n,model)],['Joints & hardware',n=>jointView(n,model,config)],['Drilling map',n=>drillingView(n,model)],['Build sequence',n=>sequenceView(n,model)]]);
    if(type==='spec'){
      const actions=el('div',undefined,'sk-buttons');
      actions.append(btn('Print / Save PDF',()=>printSpec(model,config),'sk-primary'),btn('Export parts CSV',()=>download(partsCsv(model),'text/csv;charset=utf-8','PLYBOX-construction-set-parts.csv')),
        btn('Download drawings',()=>exportDrawings(model)));
      body.append(para(dim(model)+' overall (W × H × D)'),actions);spec(body,model,config);
    }
    if(type==='estimate'){
      body.append(figure('Front elevation',project(model,'Front')),para(dim(model)+' overall (W × H × D)'),finishStats(model),
        para(price.oversize?'The workshop will review the oversized panels before pricing.':'Your guide price covers the cut panels, laminate finishes and fittings shown in this design. Delivery is quoted separately.'),
        btn('Prepare quote enquiry',()=>{dialog.close();SetEnquiry.show(model,config,price);},'sk-primary'));
    }
    frame.append(header,body);dialog.append(frame);(document.fullscreenElement||document.body).append(dialog);
    dialog.addEventListener('close',()=>{dialog.remove();if(backFocus?.isConnected&&!document.querySelector('dialog[open]'))backFocus.focus?.({preventScroll:true});},{once:true});
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});dialog.showModal();
  }
  return {estimate,show,layout,partsCsv,stationsCsv,hardware};
})();
