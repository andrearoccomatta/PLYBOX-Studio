/* Compare independent flat-pack kits without editing the Studio design or production data. */
globalThis.PBTransport=(()=>{
  'use strict';
  const drafts=new WeakMap();
  const example={heights:[[2,2,2,2],[]],thickness:18,feet:true,brace:'C04'};
  const references=[774,1152,1530];
  const frame=p=>p.kind==='horizontal'||p.kind==='upright';
  const sum=(items,f)=>items.reduce((n,item)=>n+f(item),0);
  const money=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'});
  const pounds=n=>n==null?'—':money.format(n/100);
  const diff=(n,format=String)=>n==null?'—':(n>0?'+':n<0?'−':'')+format(Math.abs(n));

  function describe(units){
    const prices=units.map(m=>SetKit.estimate(m).total);
    const count=k=>sum(units,m=>m.counts[k]);
    const fitting=k=>sum(units,m=>m.fittings[k]||0);
    return {units,width:sum(units,m=>m.size.w),height:units[0].size.h,
      depth:Math.max(...units.map(m=>m.brace?.installedDepth??m.size.d)),
      longest:Math.max(...units.map(m=>m.delivery.longest)),
      guide:prices.every(Number.isFinite)?sum(prices,p=>p):null,
      uprights:count('uprights'),horizontals:count('shortHorizontals')+count('longHorizontals'),
      structural:count('structural'),bodies:fitting('bodies'),blinds:fitting('blinds'),
      through:fitting('through'),feet:fitting('rubberFeet'),seams:fitting('seamKits'),
      cables:fitting('braceCables')};
  }

  // Reindex all retained options, including rear-run bays and panel-specific finishes.
  // Each new outside wall takes the finish of the formerly shared upright.
  function unit(config,source,run,start,cols){
    const heights=[[],[]],bays={},backs=[],finishes={};
    heights[run]=Array(cols).fill(source.tiers);
    const originalIds=new Map();
    for(const cell of source.cells){
      if(cell.col<start||cell.col>=start+cols)continue;
      const id=[run,cell.col-start,cell.tier].join(':');
      originalIds.set(id,cell.id);
      if(cell.back)backs.push(id);
      if(config.bays?.[cell.id])bays[id]=config.bays[cell.id];
    }
    const options={...config,heights,bays,backs,finishes,seam:'continuous',seams:{}};
    let m=SetModel.build(options);
    if(config.brace==='C04'&&!m.brace)return {reason:m.counts.backs?
      'A back occupies the C04 cable space in a separate unit. Review the brace layout first.':
      'A new corner conflicts with C04. Check drawers and bracing before comparing kits.'};
    if(Object.keys(config.finishes||{}).length){
      for(const p of m.panels){
        if(p.kind==='horizontal'){
          const surfaces=source.panels.filter(q=>q.kind==='horizontal'&&q.level===p.level&&
            q.lastColumn>=start&&q.firstColumn<start+cols);
          if(new Set(surfaces.map(q=>q.finish)).size>1)
            return {reason:'A continuous replacement panel would combine different finishes. Resolve those finishes first.'};
          finishes[p.id]=surfaces[0].finish;
        }else{
          const oldId=p.kind==='upright'?['U',run,start+p.boundary,p.tier].join('-'):
            p.id.slice(0,-p.cellId.length)+originalIds.get(p.cellId);
          if(Object.hasOwn(config.finishes,oldId))finishes[p.id]=config.finishes[oldId];
        }
      }
      m=SetModel.build(options);
    }
    return {model:m};
  }
  function compare(config){
    const m=SetModel.build(config);
    const result={access:config.restrictedAccess===true,current:m.cells.length?describe([m]):null};
    const stop=reason=>({...result,reason});
    if(m.warnings.length)return stop(m.warnings[0]);
    const run=m.cells[0].run,row=m.heights[run],cols=row.filter(Boolean).length;
    if(m.runs!==1||m.cells.length!==cols*m.tiers)
      return stop('Use one rectangular run with equal-height columns to compare separate units.');
    if(m.thickness!==18||m.moduleSize.w!==396||m.moduleSize.h!==432||m.moduleSize.d!==396)
      return stop('The separate-unit comparison uses standard modules in 18 mm ply. Review custom dimensions individually.');
    if(cols<=2)return stop('This run already fits a single one- or two-bay unit. Compare separate kits with three or more columns.');
    const units=[];
    for(let i=0;i<cols;i+=2){
      const part=unit(config,m,run,row.findIndex(Boolean)+i,Math.min(2,cols-i));
      if(part.reason)return stop(part.reason);
      units.push(part.model);
    }
    return {...result,split:describe(units)};
  }

  // Keep the optional measured outside length separate from the padded estimate.
  const blank=v=>v==null||v==='';
  function numeric(v){
    return /^\d+(\.\d{1,2})?$/.test(v)&&+v<=1e9?Math.round(+v*100):null;
  }
  function packing(bare,padding,limit,measured){
    const pad=numeric(padding),cap=numeric(limit),actual=numeric(measured);
    const forecast=pad===null?null:(Math.round(bare*100)+2*pad)/100;
    const length=blank(measured)?forecast:actual!==null&&actual>=bare*100?actual/100:null;
    return {forecast,length,margin:cap>0&&length!==null?(cap-Math.round(length*100))/100:null};
  }
  function totals(values){
    // Costs and differences in integer pence. Unentered costs remain unknown.
    const add=(...items)=>items.every(Number.isFinite)?sum(items,n=>n):null;
    const get=k=>numeric(values[k]);
    const current=add(get('build'),get('pack')),split=add(get('units'),get('unitPack'),get('links'));
    const delivered=add(current,get('freight')),separate=add(split,get('unitFreight'));
    return {delivered,separate,breakEven:split===null||current===null?null:split-current,
      delta:delivered===null||separate===null?null:separate-delivered};
  }

  const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
  const box=(cls,...children)=>{const e=el('div',null,cls);e.append(...children);return e;};
  const h=s=>el('h3',s),p=s=>el('p',s);
  // This elevation is for comparison only. Never pass the combined drawing to a cut list.
  function elevation(route,paired,joins){
    const panels=[],feet=[];
    let offset=0;
    for(const m of route.units){
      for(const panel of m.panels.filter(frame))panels.push({...panel,x:panel.x+offset});
      for(const foot of m.feet)feet.push({...foot,x:foot.x+offset});
      offset+=m.size.w;
    }
    const drawing={panels,feet,size:{w:route.width,h:route.height,d:route.depth}};
    const svg=SetKit.project(drawing,'Front',{title:paired?'Separate units':'Current frame',
      active:q=>q.kind==='upright'&&joins.some(x=>paired?(q.x===x||q.x+q.w===x):q.x===x)});
    const guide=route.guide===null?'Guide on request':pounds(route.guide*100)+' guide';
    return box('pt-view',el('b',paired?route.units.length+' complete units':'Current frame'),svg,
      el('strong',[route.width,route.height,route.depth].join(' × ')+' mm'),el('span',guide));
  }
  function comparison(root,current,split){
    const widths=split.units.map(m=>m.size.w);
    let pos=0;
    const joins=widths.slice(0,-1).map(n=>(pos+=n));
    root.append(box('pt-pair',elevation(current,false,joins.map((x,i)=>x-18*(i+1))),
      elevation(split,true,joins)),
      el('strong',widths.join(' + ')+' = '+split.width+' mm · +'+(split.width-current.width)+' mm overall','pt-width'),
      p('The highlighted 18 mm shared upright becomes two 18 mm sides at each join. Widths assume flush contact. Add any gap or spacer before checking the room. Dimensions are nominal W × H × D, including selected feet and any C04 rear pads.'),
      p('Each unit has its own continuous horizontals, sides and fittings.'+
        (widths.at(-1)===396?' The last unit is one bay wide.':'')+
        (current.seams?' The current panel seams still share uprights. They do not form independent units.':'')+
        ' Check door handing, drawer travel and service access again at the new ends.'));
    const rows=[['Longest panel · mm','longest'],['Horizontals','horizontals'],['Uprights','uprights'],
      ['Frame panels','structural'],['Connector bodies','bodies'],['Blind inserts','blinds'],['Through inserts','through'],
      ['Seam kits','seams'],['Feet','feet'],['C04 cables','cables']]
      .filter(([,k])=>current[k]||split[k]).map(([label,k])=>[label,current[k],split[k],diff(split[k]-current[k])]);
    const premium=split.guide===null||current.guide===null?null:100*(split.guide-current.guide);
    rows.push(['Studio guide',pounds(current.guide===null?null:100*current.guide),
      pounds(split.guide===null?null:100*split.guide),diff(premium,pounds)]);
    root.append(SetKit.table(['For one order','Current','Separate','Change'],rows),
      p('Studio guides include selected bay fittings and finishes, even where the elevation shows only the frame. Separate units each incur setup and any laminate minimum. Guides exclude C04, links, special machining, packing and freight.'));
    if(split.cables){
      if(!current.cables)root.append(el('b','HOLD · C04 is inactive on the current frame. The separate units show a provisional brace layout only.','wr-flag'));
      root.append(p('C04 needs a new cable pair per unit. Verify each eye span on the squared frame and quote the braces separately.'));
    }
    root.append(h('Removable link · development only'),
      box('pt-hold',el('b','HOLD · No drilling or CNC release'),
        p('Concept for a sample only. A removable furniture connector bolt and sleeve could clamp the two broad side faces through a nominal 36 mm stack. Both heads must remain accessible from inside the bays.'),
        p('Check finished thickness, flush alignment, edge distance, thread engagement and clamping damage. Keep clear of connector pockets, shelf bores, hinges, runners and C04 corners. No hole positions or fastener sizes are approved.'),
        p('Check each unit independently for racking, tipping, loads, bracing and wall restraint, then test the linked assembly. The link cannot substitute for these checks.')));
  }

  function publicExample(){
    // A dated retail comparison only. Never add these to the workshop's
    // ex-VAT amounts, or imply that one reference parcel is an entire kit.
    const details=el('details',null,'pt-guide');
    const link=(label,url)=>{
      const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
    };
    details.append(el('summary','UK example · How length affects the price'),
      p('Parcelforce online guide effective 5 October 2026. One example parcel per row, up to 10 kg, with 25 mm padding at each end and a 446 × 68 mm cross-section. Rates include applicable VAT and exclude additional collection charges.'),
      SetKit.table(['Panel','Packed','Service','Guide'],[
        ['774 mm','824 mm','express48','£14.20'],
        ['1,152 mm','1,202 mm','express48','£14.20'],
        ['1,530 mm','1,580 mm','express48large','£59.75']
      ]),
      p('The longest parcel exceeds the standard 1,500 mm limit. The large service requires collection. Check availability, contents, cover, packed size and weight with the carrier. This example is separate from your quotes.'),
      link('Rate guide · p. 4','https://www.royalmail.com/sites/royalmail.com/files/2026-10/pfw-uk-and-international-online-prices-october-2026-v1.pdf#page=4'),
      el('span','  ·  '),link('Parcel limits','https://www.royalmail.com/rmg-help/pf/Large_Parcel_helpicon'));
    return details;
  }
  function render(container,config,quotes){
    const state=drafts.get(config)||{live:quotes||{pad:'25'},study:{pad:'25'},example:false};
    drafts.set(config,state);
    const data=state.example?state.study:state.live;
    const {current,split,reason}=compare(state.example?example:config);
    const root=box('pt-delivery');
    const toggle=el('button',state.example?'Return to current design':'Try 4 × 2 example');
    toggle.type='button';
    toggle.onclick=()=>{state.example=!state.example;render(container,config,quotes);container.scrollTop=0;};
    root.append(box('pt-header',h(state.example?'Example · 4 × 2 open frame':'Delivery options'),toggle));
    if(state.example)root.append(el('b','Illustration only · Your design is unchanged.','wr-flag'));
    if(!state.example&&config.restrictedAccess===true)root.append(box('pt-hold',el('b','Restricted access flagged by customer'),
      p('Measure the delivery route, doors, lifts, stair turns and assembly space before choosing a pack.')));
    if(current?.units[0].delivery.review)root.append(box('pt-hold',el('b','Current frame · HOLD'),...current.units[0].delivery.holds.map(p)));
    if(split)comparison(root,current,split);
    else root.append(p(reason));
    container.replaceChildren(root);
    if(!current)return;
    const controls=[];
    function field(label,key,minimum=0){
      const input=el('input'),wrap=el('label',null,'wr-input');
      input.type='number';input.inputMode='decimal';input.min=String(minimum);input.step='0.01';
      input.autocomplete='off';input.value=data[key]??'';input.placeholder='—';
      input.oninput=()=>{data[key]=input.validity.badInput?'?':input.value;refresh();};
      controls.push({input,key,minimum});wrap.append(el('span',label),input);return wrap;
    }
    const routes=[['Current',current,'actual'],...(split?[['Separate',split,'unitActual']]:[])];
    const checks=box('pt-checks'),rates=box('pt-rates'),costs=box('pt-costs');
    const invalid=el('p',null,'pt-invalid');
    invalid.setAttribute('role','alert');costs.setAttribute('role','status');
    root.append(h('Packed length'),
      p('For a flat pack, add protection at both ends of the longest panel. The initial 25 mm per end is illustrative. A measured outer length overrides the estimate for that route.'),
      box('pt-fields',field('Carrier maximum · mm','limit',0.01),field('Padding per end · mm','pad'),
        ...routes.map(([label,r,key])=>field(label+' measured · mm',key,r.longest))),invalid,checks,
      p('Length check only. Confirm the actual longest parcel including fittings and any C04 cables. Weigh each parcel and check girth, service limits, handling and access with the carrier.'),
      h('Workshop packing trial'),
      p('Protect finished faces with clean interleaves, pad corners and support long panels against bending. Cover projecting fittings. Bag and label hardware by unit, isolate cables and metalwork, and mark the assembly order on each parcel. Measure, weigh and trial the packed kit before booking.'),
      h('Compare carrier quotes'),publicExample(),
      p('Use a matching service and destination for these standard panel lengths. Enter actual freight per reference parcel in GBP excluding VAT. These figures do not price the whole order.'),
      box('pt-fields',...references.map(n=>field(n+' mm freight · £','ref'+n))),rates,
      h('Delivered cost · GBP excluding VAT'),
      p('Enter workshop totals for one complete order. Include any braces and their machining in manufacture. Use 0 only for a confirmed zero cost. A blank leaves the quote open.'),
      box('pt-fields',field('Current manufacture · £','build'),field('Current packing · £','pack'),field('Current freight · £','freight')));
    if(split)root.append(box('pt-fields',field('All units made · £','units'),field('All units packed · £','unitPack'),
      field('All units freight · £','unitFreight'),field('Links and fitting · £','links')));
    root.append(costs,p(state.example?'Example entries stay in this session and are excluded from saved jobs.':'Save job to keep these figures in the private file. They are excluded from customer links, estimates and supplier documents. Enter the agreed packing and freight total once in Costs.'));
    function refresh(){
      let error=false;
      for(const {input,key,minimum} of controls){
        const value=numeric(data[key]);
        const bad=!blank(data[key])&&(value===null||value/100<minimum);
        input.setAttribute('aria-invalid',String(bad));error||=bad;
      }
      invalid.textContent=error?'Check highlighted entries. Use non-negative amounts with up to two decimals and a positive carrier limit. Measured length must cover the longest panel.':'';
      const assess=length=>length.margin===null?'Unverified':length.margin<0?(-length.margin)+' mm over':
        length.margin>0?length.margin+' mm spare':'At limit';
      const sizes=routes.map(([label,r,key])=>{
        const pack=packing(r.longest,data.pad,data.limit,data[key]);
        return [label,r.longest,pack.forecast??'—',pack.length??'—',assess(pack)];
      });
      checks.replaceChildren(SetKit.table(['Route','Bare mm','Padded mm','Used mm','Length check'],sizes));
      const base=numeric(data.ref774);
      rates.replaceChildren(SetKit.table(['Panel mm','Padded mm','Length check','Quote','vs 774 mm'],references.map(n=>{
        const pack=packing(n,data.pad,data.limit),rate=numeric(data['ref'+n]);
        return [n,pack.length??'—',assess(pack),pounds(rate),base===null||rate===null?'—':diff(rate-base,pounds)];
      })));
      const t=totals(data);
      costs.replaceChildren(el('strong','Current delivered · '+pounds(t.delivered)));
      if(!split)return;
      costs.append(el('strong','Separate delivered · '+pounds(t.separate)));
      if(t.breakEven===null)costs.append(p('Enter manufacture, packing and link costs to see the freight break-even.'));
      else costs.append(p(t.breakEven===0?'Equal freight gives equal delivered costs.':
        'To break even, freight for all separate units must be '+pounds(Math.abs(t.breakEven))+
        (t.breakEven>0?' lower':' higher')+' than for the current kit.'));
      if(t.delta!==null)costs.append(el('b',t.delta===0?'Delivered costs are equal.':
        (t.delta<0?'Separate units':'Current kit')+' cost '+pounds(Math.abs(t.delta))+' less delivered.'));
      costs.append(p('Cost comparison only. Carrier acceptance, access and the link design remain subject to review.'));
    }
    refresh();
  }
  return {compare,packing,totals,render};
})();
