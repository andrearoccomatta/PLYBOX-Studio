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
  const braceReview='C04 blind insert holes are excluded. Confirm the insert, tooling and clearances on a sample before drilling.';
  const braceQuote='The workshop will quote the C04 prototype and its machining separately.';
  const braceSpan=model=>mm(Math.round(model.brace.eyeSpan*10)/10)+' mm';
  const overallDepth=model=>model.brace?.installedDepth??model.size.d;
  const braceDepth=model=>mm(model.size.d)+' mm frame + '+mm(model.brace.rearAllowance)+' mm rear pads. Allow extra space for skirting.';
  function braceHardware(model){
    // No retail allowance until the workshop has priced the formed bracket and cable pair.
    const {plateThickness,cableDiameter}=model.brace;
    const spares=model.fittings.braceInserts-model.fittings.braceScrews;
    return [
      ['braceBrackets',mm(plateThickness)+' mm folded steel corner · oxide red'],
      ['braceScrews','M5 button screw · one per return'],
      ['braceInserts','M5 blind insert'+(spares?' · include plugs for '+spares+' spare positions':'')],
      ['bracePivots','M5 eye pivot set · trial collars, 2 × 6.5 mm and 2 × 11 mm across the kit'],
      ['braceCables','Ø'+mm(cableDiameter)+' mm cable with adjustable eyes · '+braceSpan(model)+' nominal eye centres, verify on frame'],
      ['bracePads',mm(model.brace.rearAllowance)+' mm rear stop with replaceable soft cap']
    ].map(([id,name])=>({id,name:'C04 · '+name,rate:null,quantity:model.fittings[id]}));
  }
  const reviewNote=p=>p.kind==='back'?'Provisional back blank. Confirm catch fit and removal clearance.':
    p.kind.startsWith('drawer')?'Confirm runner specification, drawer clearance and joinery.':
    p.kind==='door'?'Confirm finished door clearance, hinge bore and latch positions.':
    p.kind==='fixedShelf'?'Lift-off cover. Check movement and drawer clearance.':
    p.kind==='shelf'?'Check shelf fit on four flat supports.':'Confirm measured stock, joint locations and machining.';
  function hardware(model){
    const rows=fittingList.map(([id,name,rate])=>({id,name,rate,quantity:model.fittings[id]||0})).filter(x=>x.quantity);
    if(model.brace)rows.push(...braceHardware(model));
    const runner=rows.find(r=>r.id==='runnerPairs');
    if(!runner)return rows;
    const groups=new Map();
    for(const c of model.cells.filter(c=>c.front==='drawer')){
      const name=c.runnerCode?'Accuride '+c.runnerCode+' · '+c.runnerLength+' mm · push-to-open pair':
        'Runner pair · '+c.runnerLength+' mm · workshop selection required';
      groups.set(name,(groups.get(name)||0)+1);
    }
    return rows.flatMap(r=>r===runner?[...groups].map(([name,quantity])=>({...r,name,quantity})):r);
  }
  function runnerInfo(model){
    const box=el('div',undefined,'sk-runner');
    const link=el('a','Accuride 3832TR · fitting guide ↗');
    link.href='https://hs-europe.accuride.com/hubfs/InstallationGuides/3832TR.pdf';
    link.target='_blank';link.rel='noopener';
    box.append(link,para('Each pair includes both fixed rails and moving slides. The reference runner is 45.7 mm high and 12.7 mm thick. The design allows 13 mm per side. Verify the inset front, release travel and screw positions on a sample.'));
    for(const item of hardware(model).filter(r=>r.id==='runnerPairs'))box.append(el('strong',item.quantity+' × '+item.name));
    const review=model.cells.filter(c=>c.front==='drawer'&&!c.runnerCode);
    if(review.length)box.append(note('Check drawer width, side height or available length in '+review.map(c=>c.id).join(', ')+'. The reference slide is not specified for these bays.'));
    return box;
  }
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
    const fittings=hardware(model).filter(f=>f.rate!==null).reduce((s,f)=>s+f.quantity*f.rate,0);
    const result={total:oversize||!model.panels.length?null:Math.ceil(material+fabrication+fittings),currency:'GBP',beforeDelivery:true,oversize};
    if(model.brace)result.quoteBrace=true;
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
  const dim=model=>[model.size.w,model.size.h,overallDepth(model)].map(mm).join(' × ')+' mm';
  function csv(header,rows){
    const escape=v=>'"'+String(v).replaceAll('"','""')+'"';
    return '\uFEFF'+[header,...rows].map(row=>row.map(escape).join(',')).join('\r\n');
  }
  function partsCsv(model){
    const review=p=>{
      const outer=model.brace&&(p.kind==='horizontal'&&(p.level===0||p.level===model.tiers)||
        p.kind==='upright'&&(p.x===0||p.x+p.w===model.size.w));
      return reviewNote(p)+(outer?' '+braceReview:'');
    };
    return csv(['Part ID','Part','Run','Bay','Length along grain (mm)','Width (mm)','Stock (mm)','Finish on both faces','Workshop review'],
      model.panels.map(p=>[p.id,p.name,p.run===0?'Front':'Rear',p.cellId||'',p.length,p.width,p.thickness,finishName(p.finish),review(p)]));
  }
  function hardwareCsv(model){
    const rows=hardware(model).map(f=>[f.name,f.quantity,
      ...(model.brace?[f.rate===null?'Prototype · separate workshop quote':'Guide allowance']:[])]);
    return csv(['Fitting','Quantity',...(model.brace?['Pricing']:[])],rows);
  }
  const stationHead=['Panel','Station','Face','U (mm)','V (mm)','Detail'];
  const stationDatum=p=>p.kind==='door'?'U from left (+X) viewed from the front run, V from bottom (+Z)':p.kind==='back'?'U from left (+X), V from bottom (+Z), centred on 6 mm edge':p.kind==='upright'?'U from front-run edge (+Y), V from panel bottom (+Z)':'U from left end (+X), V from front-run edge (+Y)';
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
      put(p.id,{id:s.nodeId,face:s.side==='+z'?'Upper':'Underside',u:distance(x-p.x),v:distance(y-p.y),diameter:8,label:'Frame insert axis · '+(model.thickness<18?'confirm thin stock fitting':s.kind==='through'?'Ø8 through (trial)':'Ø8 × 16.5 mm (trial)')});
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
      put(p.id,{id:f.id,face:'Underside',u:distance(f.x-p.x),v:distance(f.y-p.y),label:'Rubber foot insert centre · '+(model.thickness>=18?'Ø9 × 14 mm (trial)':'select shallow insert')});
    }
    for(const s of model.shelfSupports){
      const p=panels.get(s.panelId);
      const [,y,z]=s.sidePosition;
      put(p.id,{id:s.id,face:s.face==='+x'?'Right (+X)':'Left (−X)',u:distance(y-p.y),v:distance(z-p.z),label:'Sekura 2 support, '+String.fromCharCode(216)+s.boreDiameter+' mm x '+s.boreDepth+' mm (trial)'});
    }
    if(model.fittings.hinges){
      let num=0;
      for(const hole of SetDetail.primitives(model)){
        if(hole.kind!=='hole'||hole.axis!==1)continue;
        const p=panels.get(hole.panelId);
        if(p?.kind!=='door')continue;
        const diameter=distance(2*hole.radius);
        put(p.id,{id:'C-'+(++num),face:'Inside',u:distance(hole.center[0]-p.x),v:distance(hole.center[2]-p.z),diameter,
          label:(diameter===35?'Hinge cup':'Hinge fixing')+' · Ø'+diameter+' × '+hole.depth+' mm (trial)'});
      }
    }
    return result;
  }
  function stationRows(stations){
    return Array.from(stations,([id,points])=>points.map(s=>[id,s.id,s.face,s.u,s.v??'',s.label])).flat();
  }
  function stationsCsv(model,stations=stationsByPanel(model)){
    const datum=new Map(model.panels.map(p=>[p.id,stationDatum(p)]));
    const scope=model.brace?['C04 blind insert holes excluded pending workshop trial']:[];
    return csv([...stationHead,'Datum',...(model.brace?['Scope']:[])],stationRows(stations).map(row=>[...row,datum.get(row[0]),...scope]));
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

  // All plotted dimensions come from the unscaled model, never from screen pixels.
  const accent='#a33e2f',graphite='#333e40';
  function dimension(svg,x1,y1,x2,y2,value,ink=graphite){
    const vertical=x1===x2&&y1!==y2,midX=(x1+x2)/2,midY=(y1+y2)/2;
    const style={stroke:ink,'stroke-width':1.35};
    svg.append(line(x1,y1,x2,y2,style));
    for(const [x,y] of [[x1,y1],[x2,y2]])svg.append(line(x-5,y+5,x+5,y-5,style));
    const short=Math.hypot(x2-x1,y2-y1)<value.length*10+24;
    const x=vertical?midX-11:short?Math.max(x1,x2)+10:midX;
    const y=vertical?(short?Math.min(y1,y2)-10:midY):midY-9;
    svg.append(label(x,y,value,{fill:ink,'font-size':17,'font-weight':600,'text-anchor':short?'start':'middle',
      transform:vertical?'rotate(-90 '+x+' '+y+')':'',stroke:'#fff','stroke-width':4,'paint-order':'stroke'}));
  }
  function boardView(U,V,name,topOrigin=false){
    const sc=Math.min(990/U,535/V),w=U*sc,h=V*sc,L=100,T=79,R=L+w,B=T+h,O=topOrigin?T:B;
    const svg=drawing(w+200,h+158,name+' · dimensions in mm');
    const ext={stroke:'#a3aaa8','stroke-width':1};
    svg.append(rec(0,0,w+200,h+158,'#fff'),label(17,23,'mm',{'text-anchor':'start','font-size':14}));
    const overall=topOrigin?B+48:T-36;
    for(const x of [L,R])svg.append(line(x,topOrigin?B:T,x,overall,ext));
    for(const y of [T,B])svg.append(line(R,y,R+52,y,ext));
    dimension(svg,L,overall,R,overall,mm(U));dimension(svg,R+52,T,R+52,B,mm(V));
    function offset(u,v){
      const x=L+u*sc,y=O+(topOrigin?1:-1)*(v||0)*sc,dy=O+(topOrigin?-35:49);
      const guide={stroke:accent,'stroke-width':1.4,'stroke-dasharray':'5 4','pointer-events':'none'};
      svg.append(line(L,O,L,dy,ext),line(x,y,x,dy,guide));
      dimension(svg,L,dy,x,dy,(topOrigin?'X ':'U ')+mm(u),accent);
      if(v!==null){
        svg.append(line(L,O,L-46,O,ext),line(x,y,L-46,y,guide));
        if(v===0)svg.append(label(L-46,O-12,'V 0',{fill:accent,'font-size':17}));
        else dimension(svg,L-46,O,L-46,y,(topOrigin?'Y ':'V ')+mm(v),accent);
      }
    }
    return {svg,sc,w,h,L,T,R,B,offset};
  }
  function sheetDrawing(page,active=-1){
    const {sheet,batch}=page,{svg,L,T,w,h,sc,offset}=boardView(stock.length,stock.width,batch.title,true);
    svg.append(rec(L,T,w,h,'#f0f1ed',{stroke:'#525954'}));
    const trim=stock.trim*sc;
    svg.append(rec(L+trim,T+trim,w-2*trim,h-2*trim,'none',{stroke:'#92988f','stroke-dasharray':'4 3'}));
    sheet.cuts.forEach((cut,i)=>{
      const x=L+sc*cut.x,y=T+sc*cut.y,cw=cut.width*sc,ch=cut.height*sc;
      const selected=i===active,dim=mm(cut.width)+' × '+mm(cut.height);
      const block=rec(x,y,cw,ch,selected?'#ffe7cf':colour(batch.material),{stroke:selected?accent:'#574c3d','stroke-width':selected?3:1,'data-item':i});
      block.append(svgNode('title',{},cut.label+' · '+cut.id+' · '+dim+' mm'));svg.append(block);
      const text={fill:selected||!['ember','forest','blue','grey'].includes(batch.material)?'#302a24':'white','font-size':16,'pointer-events':'none'};
      const wide=Math.max(cw,ch),thin=Math.min(cw,ch),cx=x+cw/2,cy=y+ch/2;
      if(ch>cw)text.transform='rotate(-90 '+cx+' '+cy+')';
      const id='#'+(i+1)+'  '+cut.id;
      if(thin>19&&wide>36){
        const both=thin>44&&wide>dim.length*9+8;
        svg.append(label(cx,cy+(both?-4:5),wide>id.length*9+6?id:'#'+(i+1),{...text,'font-weight':650}));
        if(both)svg.append(label(cx,cy+17,dim,text));
      }
    });
    if(active>=0)offset(sheet.cuts[active].x,sheet.cuts[active].y);
    return svg;
  }
  function drillDrawing(p,points,active){
    const side=p.kind==='upright',front=p.kind==='back'||p.kind==='door';
    const {svg,sc,L,T,B,w,h,offset}=boardView(side?p.d:p.w,side||front?p.h:p.d,p.id);
    svg.append(rec(L,T,w,h,'#f5e5cb',{stroke:'#876443','stroke-width':1.5}));
    const mark=(pt,i)=>{
      const x=L+pt.u*sc,y=B-pt.v*sc,sel=i===active;
      if(pt.v===null){
        svg.append(line(x,T-5,x,B+5,{stroke:sel?accent:'#a57757','stroke-width':sel?3:1.5,'stroke-dasharray':'7 5','data-item':i}));
        return;
      }
      const radius=Math.max(4,(pt.diameter||0)*sc/2);
      const dot=svgNode('circle',{cx:x,cy:y,r:radius,fill:sel?accent:graphite,stroke:'white','stroke-width':1,'data-item':i});
      dot.append(svgNode('title',{},pt.id+' · '+pt.face+' · '+mm(pt.u)+' / '+mm(pt.v)+' mm'));
      svg.append(dot);
      if(sel)svg.append(svgNode('circle',{cx:x,cy:y,r:radius+5,stroke:accent,'stroke-width':2,fill:'none','pointer-events':'none'}));
    };
    points.forEach((pt,i)=>{if(i!==active)mark(pt,i);});
    const pt=points[active];
    if(pt){offset(pt.u,pt.v);mark(pt,active);}
    return svg;
  }

  // One viewport for both plans. The select also reaches coincident and tiny features.
  function inspector(root,items,draw,describe,filename,headers,rows,initial=0){
    const tools=el('div',undefined,'sk-tools'),box=el('div',undefined,'sk-paper'),info=el('div',undefined,'sk-readout');
    const choose=el('select'),zoom=el('span'),schedule=table(['Ref',...headers],rows.map((r,i)=>[i+1,...r]));
    const expand=btn('Expand',()=>{
      const modal=root.closest('dialog');const big=modal.classList.toggle('sk-expanded');
      expand.textContent=big?'Restore':'Expand';expand.setAttribute('aria-pressed',big);
      fit();modal.scrollTop=0;
    });
    if(root.closest('dialog')?.classList.contains('sk-expanded'))expand.textContent='Restore';
    choose.setAttribute('aria-label','Selected feature');
    items.forEach((s,i)=>choose.add(new Option('#'+(i+1)+' · '+s,i)));
    let index=initial,scale=1;
    function fit(){scale=1;resize();box.scrollTo(0,0);}
    function resize(){
      const svg=box.firstChild,r=svg.viewBox.baseVal;
      svg.style.width='min('+(scale*100)+'%,calc(var(--plan-height) * '+(scale*r.width/r.height)+'))';
      zoom.textContent=Math.round(scale*100)+'%';
      less.disabled=scale<=1;more.disabled=scale>=8;
    }
    function magnify(f){
      const old=scale,svg=box.firstChild;
      const target=svg.querySelector('[data-item="'+index+'"]');
      const point=target.getBoundingClientRect(),sheet=svg.getBoundingClientRect();
      const x=old===1?point.left+point.width/2-sheet.left:box.scrollLeft+box.clientWidth/2;
      const y=old===1?point.top+point.height/2-sheet.top:box.scrollTop+box.clientHeight/2;
      scale=Math.min(8,Math.max(1,scale*f));resize();
      box.scrollTo(x*scale/old-box.clientWidth/2,y*scale/old-box.clientHeight/2);
    }
    const less=btn('−',()=>magnify(.5)),more=btn('+',()=>magnify(2));
    less.setAttribute('aria-label','Zoom out');more.setAttribute('aria-label','Zoom in');
    const save=btn('Save SVG',()=>{
      const svg=draw(index),{width,height}=svg.viewBox.baseVal,bounds={width,height};

      svg.setAttribute('width',bounds.width);
      const head=filename+' · '+items[index]+' · '+describe(index);
      const lines=[],limit=Math.max(20,Math.floor((bounds.width-24)/7.8));
      for(const word of head.split(/\s+/)){
        if(!lines.length||lines.at(-1).length+word.length+1>limit)lines.push(word);
        else lines[lines.length-1]+=' '+word;
      }
      const pad=20*lines.length+18;
      svg.setAttribute('viewBox','0 -'+pad+' '+bounds.width+' '+(bounds.height+pad));
      svg.setAttribute('height',bounds.height+pad);
      svg.prepend(rec(0,-pad,bounds.width,pad,'white'));
      lines.forEach((t,k)=>svg.append(label(12,-pad+21+k*20,t,{'font-size':13,'text-anchor':'start'})));
      download(new XMLSerializer().serializeToString(svg),'image/svg+xml',filename+'-'+(index+1)+'.svg');
    });
    tools.append(choose,less,zoom,more,btn('Fit',fit),expand,save);
    const trs=[...schedule.querySelectorAll('tbody tr')];
    function select(i){
      index=i;choose.value=String(i);
      const oldX=box.scrollLeft,oldY=box.scrollTop;
      box.replaceChildren(draw(i));resize();box.scrollTo(oldX,oldY);
      info.textContent=describe(i);
      trs.forEach((tr,j)=>tr.classList.toggle('sk-current',i===j));
    }
    trs.forEach((tr,i)=>{
      tr.cells[0].replaceChildren(btn('#'+(i+1),()=>{select(i);fit();tools.scrollIntoView({block:'center'});}));
    });
    choose.onchange=()=>{select(+choose.value);fit();};
    let drag;
    box.onpointerdown=e=>{
      if(scale>1&&e.pointerType==='mouse'&&e.button===0)drag={x:e.clientX,y:e.clientY,left:box.scrollLeft,top:box.scrollTop};
    };
    box.onpointermove=e=>{
      if(!drag||!e.buttons)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)<4&&!drag.moved)return;
      box.setPointerCapture(e.pointerId);drag.moved=true;
      box.scrollTo(drag.left-dx,drag.top-dy);
    };
    box.onpointercancel=()=>{drag=null;};
    box.onclick=e=>{if(drag?.moved){drag=null;return;}const target=e.target.closest('[data-item]');if(target)select(+target.dataset.item);};
    info.setAttribute('aria-live','polite');box.tabIndex=0;
    root.append(tools,box,info,schedule);select(index);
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
      holder.replaceChildren();
      holder.append(note('Select a cut to dimension its top-left corner from the sheet edges. Grain runs left to right →'));
      const rows=sheet.cuts.map(c=>[c.id,c.label,mm(c.width),mm(c.height),mm(c.x),mm(c.y)]);
      inspector(holder,sheet.cuts.map(c=>c.id+' · '+c.label),i=>sheetDrawing(item,i),i=>{
        const c=sheet.cuts[i];return c.id+'   ·   '+mm(c.width)+' × '+mm(c.height)+' × '+item.batch.thickness+' mm   ·   X '+mm(c.x)+' from left   ·   Y '+mm(c.y)+' from top';
      },'PLYBOX-sheet-'+(page+1),['Panel','Part','Length','Width','X','Y'],rows);
    }
    const buttons=el('div',undefined,'sk-buttons');buttons.append(prev,next);controls.append(chooser,counter,buttons);
    root.append(controls,caption,holder,note('All sizes in mm. Each layout allows 10 mm edge trim and a 4 mm saw kerf. Back blanks include a provisional fit allowance.'));refresh();
  }

  function cableElevation(model,left,bottom,scale,highlight){
    const w=model.size.w,h=model.size.h-model.feetHeight;
    const {inset:i,cableDiameter}=model.brace;
    const g=svgNode('g',{transform:'translate('+left+' '+(bottom-model.feetHeight*scale)+') scale('+scale+' '+(-scale)+')'});
    g.append(svgNode('title',{},'C04 prototype · '+braceSpan(model)+' nominal eye centres'));
    for(const x of [0,w])for(const z of [0,h]){
      const transform='translate('+x+' '+z+') scale('+(x?-1:1)+' '+(z?-1:1)+')';
      g.append(svgNode('path',{transform,d:'M18 32 L32 18 H92 V30 L30 92 H18 Z',fill:accent}));
    }
    const cable={stroke:highlight?accent:graphite,'stroke-width':Math.max(cableDiameter,1.25/scale),'stroke-linecap':'round'};
    g.append(line(i,i,w-i,h-i,cable),line(i,h-i,w-i,i,cable));
    return g;
  }
  function project(model,view,options={}){
    const plan=view==='Plan',side=view==='Side',rear=view==='Rear';
    const brace=options.brace===false?null:model.brace;
    const depth=brace?overallDepth(model):model.size.d;
    const shiftY=brace?.run===1?brace.rearAllowance:0;
    const W=380,H=198,realW=side?depth:model.size.w,realH=plan?depth:model.size.h;
    const scale=Math.min((W-74)/realW,(H-52)/realH),width=realW*scale,height=realH*scale;
    const left=(W-width)/2+4,bottom=(H+height)/2-5;
    const svg=drawing(W,H,(options.title||view)+' · '+mm(realW)+' × '+mm(realH)+' mm');
    const rank=p=>plan?p.z+p.h:side?p.x+p.w:rear?p.y+p.d:-p.y;
    const cable=brace&&!plan&&!side?cableElevation(model,left,bottom,scale,options.brace==='active'):null;
    // Run 1 faces the opposite way. Looking into the bays, panels obscure the rear cables.
    const behind=rear?brace?.run===1:brace?.run===0;
    if(cable&&behind)svg.append(cable);
    let panels=model.panels;
    if(options.filter)panels=panels.filter(options.filter);
    if(!plan&&options.feet!==false){
      const drawn=new Set(panels.map(p=>p.id));
      for(const f of model.feet){
        if(!drawn.has(f.panelId))continue;
        const centre=side?f.y+shiftY:rear?realW-f.x:f.x;
        const foot=rec(left+(centre-f.diameter/2)*scale,bottom-(f.z+f.height)*scale,
          f.diameter*scale,f.height*scale,options.feet==='active'?'#b85c4b':'#393b38',{rx:Math.min(1,f.height*scale/4)});
        svg.append(foot);
      }
    }
    const items=[...panels].sort((a,b)=>rank(a)-rank(b));
    for(const p of items){
      const u=side?p.y+shiftY:rear?realW-p.x-p.w:p.x,v=plan?p.y+shiftY:p.z;
      const pw=side?p.d:p.w,ph=plan?p.d:p.h;
      const fill=options.active?(options.active(p)?'#b85c4b':'#dbd9d0'):colour(p.finish);
      svg.append(rec(left+u*scale,bottom-(v+ph)*scale,Math.max(.3,pw*scale),Math.max(.3,ph*scale),fill,{stroke:'#665e52','stroke-width':.65}));
    }
    if(cable&&!behind)svg.append(cable);
    if(brace&&(side||plan)){
      const y=brace.run===0?model.size.d:0,pad=brace.rearAllowance;
      if(side){
        for(const z of [model.feetHeight+9,model.size.h-9])
          svg.append(rec(left+y*scale,bottom-(z+7)*scale,pad*scale,14*scale,graphite));
      }else{
        for(const x of [119,model.size.w-119])
          svg.append(rec(left+(x-16)*scale,bottom-(y+pad)*scale,32*scale,pad*scale,graphite));
      }
    }
    const dx=bottom+9,dy=left-7,right=left+width,top=bottom-height;
    svg.append(line(left,dx,right,dx),line(left,dx-3,left,dx+3),line(right,dx-3,right,dx+3),label(left+width/2,dx+14,mm(realW)+' mm'));
    const cy=(top+bottom)/2;
    svg.append(line(dy,bottom,dy,top),line(dy-3,bottom,dy+3,bottom),line(dy-3,top,dy+3,top),label(dy-6,cy,mm(realH)+' mm',{transform:'rotate(-90 '+(dy-6)+' '+cy+')'}));
    return svg;
  }
  function figure(title,diagram){const f=el('figure');f.append(el('figcaption',title),diagram);return f;}
  const viewsFor=model=>model.brace||model.cells.some(c=>c.run===1)?['Front','Side','Plan','Rear']:['Front','Side','Plan'];
  const braceView=model=>model.brace.run===1?'Front':'Rear';
  const viewTitle=(model,v)=>model.brace&&braceView(model)===v?v+' · C04 cable X · prototype':v;
  function drawings(model){
    const container=el('div',undefined,'sk-drawings');
    for(const v of viewsFor(model))container.append(figure(viewTitle(model,v),project(model,v)));return container;
  }
  function exportDrawings(model){
    const views=viewsFor(model),height=Math.ceil(views.length/2)*218;
    const svg=drawing(780,height+(model.brace?42:0),'PLYBOX construction set dimensioned drawings · '+dim(model));
    views.forEach((view,i)=>{
      const box=project(model,view),x=(i%2)*390,y=Math.floor(i/2)*218;
      svg.append(label(x+195,y+15,viewTitle(model,view),{'font-weight':650,'font-size':14}));
      box.setAttribute('x',x);box.setAttribute('y',y+18);box.setAttribute('width',390);box.setAttribute('height',198);svg.append(box);
    });
    if(model.brace)svg.append(label(390,height+13,braceDepth(model)),
      label(390,height+32,'C04 prototype · '+braceSpan(model)+' nominal eye centres · Verify on the squared sample before ordering.',{fill:accent}));
    download(new XMLSerializer().serializeToString(svg),'image/svg+xml','PLYBOX-construction-set-drawings.svg');
  }

  const joints={
    brace:['C04 cable X · prototype','Four identical steel corners carry two adjustable 3 mm cables across the open back. Each plate sits 3 mm inside the rear edge. Short collars on one diagonal and tall collars on the other separate the wires by 1.5 mm at the crossing. A screw in each folded return leaves the outside faces clear. The frame connectors stay in place.'],
    blind:['Frame corner','The end of an upright meets the broad face of a horizontal panel. Confirm the connector pockets, insert and tool access on the chosen stock.'],
    through:['Stacked uprights','An upright on each side of a shared horizontal meets the same centreline. Trial the two-sided station before specifying the machining.'],
    seam:['Panel seam','Two horizontal blanks meet above the upright. Confirm the bearing and seam fitting on a physical sample.'],
    back:['Removable back','Each back serves one opening. Seat the lower pins in the base. Retract the upper catches, tilt the back into place and release into the underside sockets. Trial fit before production.'],
    door:['Inset door','Check the inset hinge and push latch against the door thickness, reveals and shelf positions.'],
    drawer:['Drawer and lift-off cover','A stationary panel closes the top of the drawer. Lift it off the Sekura 2 supports to access the drawer. The outer rail stays on the upright while the inner rail travels with the drawer. Check travel and clearance with the selected fittings.'],
    foot:['Rubber foot','The Ø38 × 20 mm rubber foot follows the Furniture Studio’s Adam Hall 4909 detail. An M6 bolt secures it to an insert in the underside of the base. Select the insert and bolt lengths for the measured board thickness.'],
    depth:['Depth splice','The rear run meets the front run along a pair of upright edges. Check the proposed splice and lateral stability with panels removed.']
  };
  function braceSummary(model){
    const info=el('div',undefined,'sk-brace');
    info.append(el('strong','C04 prototype · '+braceSpan(model)+' nominal eye centres'),
      para(braceDepth(model)+' Square the frame and measure both diagonals before ordering.'),
      note('The guide price excludes the brace. '+braceQuote+' Stability, anchorage and load capacity need separate checks.'));
    return info;
  }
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
      drawer:['drawer-cover','Partially withdrawn drawer, exposed runner and Sekura 2 support'],
      brace:['c04','Folded steel bracket with cable eye and a soft wall stop at the lower corner']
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
      if(id==='drawer')holder.append(runnerInfo(model));
      if(id==='brace')holder.append(model.brace?braceSummary(model):note('Reference only. This design does not include a cable X.'));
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
    const cards=[...Object.keys(plates),...available.filter(id=>!plates[id])];
    if(model.brace)cards.sort((a,b)=>Number(b==='brace')-Number(a==='brace'));
    for(const id of cards){
      const card=btn('',()=>enlarge(id,card),'sk-plate');
      card.setAttribute('aria-haspopup','dialog');
      const caption=el('span',joints[id][0]+(id==='brace'&&!model.brace?' · reference':''));
      caption.append(el('b','↗'));
      card.append(graphic(id),caption);
      grid.append(card);
    }
    const actions=el('div',undefined,'sk-buttons');
    actions.append(btn('Print workshop pack',()=>printSpec(model,config,true)),btn('Export hardware CSV',()=>download(
      hardwareCsv(model),'text/csv;charset=utf-8','PLYBOX-trial-hardware.csv')));
    if(model.brace){
      const info=braceSummary(model),inspect=btn('Inspect the C04 corner ↗',()=>enlarge('brace',inspect));
      inspect.setAttribute('aria-haspopup','dialog');info.append(inspect);root.append(info);
    }
    root.append(el('h3','Fittings for this design'),table(['Fitting','Quantity'],hardware(model).map(f=>[f.name,f.quantity ])),...(f.runnerPairs?[runnerInfo(model)]:[]),actions,el('h3','Joint details'),note('Reference details for 18 mm ply. Select a drawing to enlarge it. The schedule above lists the fittings in your design.'),grid);
  }
  function drillingView(root,model){
    if(model.brace)root.append(note(braceReview));
    const allStations=stationsByPanel(model);
    const panels=model.panels.filter(p=>allStations.has(p.id));
    if(!panels.length){root.append(note('No joint stations in this design.'));return;}
    const selector=el('select');selector.setAttribute('aria-label','Panel for drilling map');
    for(const p of panels)selector.add(new Option(p.id+' · '+p.name,p.id));
    const holder=el('div'),face=el('select'),filters=el('div',undefined,'sk-buttons');
    face.setAttribute('aria-label','Drilling face');
    filters.append(selector,face);
    function refresh(){
      const p=panels.find(p=>p.id===selector.value);
      const points=allStations.get(p.id).filter(pt=>!face.value||pt.face===face.value||pt.v===null).sort((a,b)=>Number(a.v===null)-Number(b.v===null));
      const rows=points.map(s=>[s.id,s.face,mm(s.u),s.v===null?'—':mm(s.v),s.label]);
      holder.replaceChildren(note(stationDatum(p)+' · Same orientation for both faces.'+(points.some(pt=>pt.v===null)?' Dashed lines mark upright centres.':'')));
      inspector(holder,points.map(s=>s.id+' · '+s.face+' · '+mm(s.u)+' / '+(s.v===null?'—':mm(s.v))),i=>drillDrawing(p,points,i),i=>{
        const s=points[i];return s.face+'   ·   U '+mm(s.u)+(s.v===null?'':'   ·   V '+mm(s.v))+' mm   ·   '+s.label+(model.brace?' · C04 holes excluded':'');
      },'PLYBOX-'+p.id.replaceAll(':','-'),stationHead.slice(1),rows,Math.max(0,points.findIndex(pt=>pt.v!==null)));
    }
    selector.onchange=()=>{
      face.replaceChildren(new Option('All faces',''));
      for(const f of new Set(allStations.get(selector.value).filter(pt=>pt.v!==null).map(pt=>pt.face)))face.add(new Option(f,f));
      refresh();
    };
    face.onchange=refresh;
    root.append(filters,note('Reference positions only. Confirm tooling and fitting templates before drilling. Runner screw positions are excluded.'),holder,
      btn('Export all joint stations',()=>download(stationsCsv(model,allStations),'text/csv;charset=utf-8','PLYBOX-joint-stations.csv')));
    selector.onchange();
  }

  function buildSteps(model){
    const steps=[
      ['Lay out the bases',p=>p.kind==='horizontal'&&p.level===0,'Match each base panel to its run and mark the upright centrelines.'+
        (model.feet.length?' Fit the inserts from the underside and bolt on the rubber feet before standing the base on the floor.':'')],
      ['Build the frame',p=>p.kind==='upright'||p.kind==='horizontal'&&p.level>0,'Build one tier at a time. Check the outer dimensions and diagonals as the shared uprights and horizontals go together.'],
      ['Fit the backs',p=>p.kind==='back','Fit each removable back in its designated bay. Check that the catches remain reachable.'],
      ['Install the drawer covers',p=>p.kind==='fixedShelf','Rest the cover on four supports. Check that the drawer travels freely without moving the cover.'],
      ['Fit the adjustable shelves',p=>p.kind==='shelf','Press four supports into the uprights at the same height. Rest the shelf on all four flat pads.'],
      ['Install drawers and doors',p=>p.kind==='door'||p.kind.startsWith('drawer'),'Fit the selected opening hardware. Check front alignment and travel against the adjacent bays.']
    ].filter(s=>model.panels.some(s[1]));
    if(model.brace)steps.splice(2,0,['Review the C04 cable X',()=>false,
      'Keep the frame connectors in place. Check the four folded corners and both diagonals against the sample. On the trial drawing, 6.5 mm collars on one diagonal and 11 mm on the other locate the cable axes 5 and 9.5 mm behind the ply. Confirm the 3 mm eye thickness and 3 mm plate recess on the sample. Check locknut access, wire separation and pad clearance. The workshop must verify the fixings and tension before use.','brace']);
    return steps;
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
      const braceStep=active[3]==='brace';
      const brace=braceStep?'active':steps.slice(0,step).some(s=>s[3]==='brace');
      for(const run of [0,1])if(model.cells.some(c=>c.run===run))plots.append(figure(braceStep?'Cable side':run?'Rear run':'Front run',
        project(model,braceStep?braceView(model):run?'Rear':'Front',{filter:p=>p.run===run&&visible(p),active:active[1],feet:step===0?'active':true,brace})));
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
    function activate(i){container.closest('dialog')?.classList.remove('sk-expanded');for(const [j,b] of controls.entries()){b.setAttribute('aria-selected',String(i===j));b.tabIndex=i===j?0:-1;}
      content.setAttribute('aria-labelledby',controls[i].id);content.replaceChildren();items[i][1](content);}
    tabs.onkeydown=e=>{const i=controls.indexOf(e.target);if(i<0)return;
      const k=e.key==='ArrowRight'?(i+1)%controls.length:e.key==='ArrowLeft'?(i+controls.length-1)%controls.length:e.key==='Home'?0:e.key==='End'?controls.length-1:-1;
      if(k<0)return;e.preventDefault();activate(k);controls[k].focus();};
    container.append(tabs,content);activate(0);
  }
  function spec(root,model,config){
    if(model.brace)root.append(braceSummary(model));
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
      el('p',(model.cells.length)+' bays · '+model.panels.length+' panels · guide price '+amount(estimate(model).total)+' before delivery'+(model.brace?' · excludes C04 brace':'')));
    spec(page,model,config);
    if(workshop){
      const stages=el('ol');for(const [title,,detail] of buildSteps(model)){const stage=el('li');stage.append(el('b',title+' '),document.createTextNode(detail));stages.append(stage);}
      const sheets=layout(model).pages;
      page.append(el('h3','Build sequence'),stages,el('h3','Cutting layouts'),note('2440 × 1220 mm stock · 10 mm trim · 4 mm kerf. Grain runs along the long edge.'));
      const cuts=el('div',undefined,'sk-cut-print');
      sheets.forEach(({batch,sheet,i},index)=>cuts.append(figure('Sheet '+(index+1)+' · '+finishName(batch.material)+' · '+batch.thickness+' mm',sheetDrawing({batch,sheet,i}))));
      page.append(cuts,el('h3','Joint and fitting stations'),note('For horizontals, U is from the left end and V is from the front-run edge. For uprights, U is from the front-run edge and V is from the panel bottom. Confirm all positions and tooling against the actual fittings.'+(model.brace?' '+braceReview:'')),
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
    const dialog=el('dialog',undefined,'sk-dialog');if(type==='kit')dialog.classList.add('sk-workshop');dialog.id='set-kit-dialog';dialog.setAttribute('aria-labelledby','sk-title');
    const backFocus=document.activeElement,frame=el('div',undefined,'sk-frame'),header=el('header',undefined,'sk-header'),heading=el('div'),title=el('h2',{kit:'Explore your kit',spec:'Design specification',estimate:'Your kit estimate'}[type]);
    title.id='sk-title';heading.append(el('small',config.name||'Construction set'),title);
    const close=btn('×',()=>dialog.close(),'sk-close');close.setAttribute('aria-label','Close');header.append(heading,close);
    const body=el('div',undefined,'sk-body'),stats=el('div',undefined,'sk-stats'),price=estimate(model);
    for(const [value,key] of [[model.cells.length,'Bays'],[model.panels.length,'Panels'],[amount(price.total),model.brace?'Guide excludes brace':'Guide price']]){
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
      body.append(figure(model.brace?'Cable side':'Front elevation',project(model,model.brace?braceView(model):'Front')),para(dim(model)+' overall (W × H × D)'),finishStats(model));
      if(model.brace)body.append(braceSummary(model));
      body.append(para(price.oversize?'The workshop will review the oversized panels before pricing.':model.brace?'The guide covers the panels, finishes and standard fittings before delivery.':'Your guide price covers the cut panels, laminate finishes and fittings shown in this design. Delivery is quoted separately.'),
        btn('Prepare quote enquiry',()=>{dialog.close();SetEnquiry.show(model,config,price);},'sk-primary'));
    }
    frame.append(header,body);dialog.append(frame);(document.fullscreenElement||document.body).append(dialog);
    dialog.addEventListener('close',()=>{dialog.remove();if(backFocus?.isConnected&&!document.querySelector('dialog[open]'))backFocus.focus?.({preventScroll:true});},{once:true});
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});dialog.showModal();
  }
  return {estimate,show,layout,partsCsv,stationsCsv,hardware,hardwareCsv};
})();
