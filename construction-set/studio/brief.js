// Two A4 quotation sheets. All design and job text enters the document as text.
globalThis.PBBrief=(()=>{
  'use strict';
  const css=`
    #pb-brief{display:none;font:9pt/1.35 Arial,sans-serif;color:#262923;background:white;font-variant-numeric:tabular-nums}
    #pb-brief *{box-sizing:border-box;min-width:0;margin:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}
    #pb-brief .sheet{display:flex;flex-direction:column;height:270mm;gap:3mm;overflow:hidden}
    #pb-brief .sheet+.sheet{break-before:page}
    #pb-brief .row{display:flex;align-items:baseline;justify-content:space-between;gap:3mm}
    #pb-brief .cap{color:#903e2e;font-size:8pt;font-weight:bold;letter-spacing:.09em;text-transform:uppercase}
    #pb-brief .mast{border-bottom:.55mm solid #282924;padding-bottom:2mm}
    #pb-brief .word{font:bold 15pt Arial;letter-spacing:-.045em}
    #pb-brief .title{font:bold 19pt Arial;letter-spacing:-.035em}
    #pb-brief .single,#pb-brief td{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #pb-brief .pair{display:grid;grid-template-columns:1fr 1fr;gap:4mm}
    #pb-brief .field{padding:3mm;background:#f4f3ed}
    #pb-brief .metric{font-size:13pt;font-weight:bold}
    #pb-brief .view{border-top:.25mm solid #c7c6bd;padding-top:2mm}
    #pb-brief svg{width:100%;height:49mm;display:block}
    #pb-brief .head{font-size:11pt;font-weight:bold;margin-bottom:1mm}
    #pb-brief table{border-collapse:collapse;table-layout:fixed;width:100%;font:8.5pt Arial;text-align:left}
    #pb-brief th,#pb-brief td{padding:.8mm 1mm;border-bottom:.22mm solid #dcdad2}
    #pb-brief th{background:#f4f3ed}
    #pb-brief .fit{display:grid;grid-template-columns:1fr 1fr;gap:1mm 5mm;font-size:8.5pt}
    #pb-brief .fit div{display:grid;grid-template-columns:8mm auto}
    #pb-brief .end{margin-top:auto;border-top:.4mm solid;padding-top:2mm;font-size:8pt}
    #pb-brief .limited{overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:6;overflow-wrap:anywhere}
    @media print{
      @page{size:A4 portrait;margin:12mm}
      html.pb-print,html.pb-print body{display:block!important;overflow:visible!important;background:white!important;height:auto!important;margin:0!important;padding:0!important}
      .pb-print body>:not(#pb-brief),.pb-print dialog,.pb-print dialog::backdrop{display:none!important}
      .pb-print #pb-brief{display:block!important}
    }`;
  function add(parent,value,cls='',tag='div'){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(value!=null)node.textContent=value;
    parent.append(node);
    return node;
  }
  const dims=(...values)=>values.map(n=>Number(n.toFixed(2))).join(' × ');
  const count=(n,label)=>n+' '+label+(n===1?'':'s');
  const finish=id=>Object.hasOwn(Plybox.finishes,id)?Plybox.stockName(id):id;
  function render({model:m,config,jobId,revision,ref,manifest,plan,stock,experimental,holds=manifest.holds||[]}){
    const doc=document.createElement('article');
    doc.id='pb-brief';
    add(doc,css,'','style');
    const {parts}=manifest, patterns=new Map();
    for(const p of parts){
      if(!patterns.has(p.pattern))patterns.set(p.pattern,{p,n:0});
      patterns.get(p.pattern).n++;
    }
    function page(i,title){
      const sheet=add(doc,null,'sheet');
      const row=add(sheet,null,'row mast');
      add(row,'PLYBOX','word');
      add(row,'Construction Set   /   R04   •   '+(experimental?'Experimental   •   ':'')+title,'cap');
      add(row,'0'+i+' / 02','cap');
      const line=add(sheet,null,'row');
      add(line,config.name||'Construction set','title single');
      const code=add(line,null,'single');
      code.style.flexShrink=0;
      add(code,'Job '+jobId+'   /   Rev '+revision,'','b');
      add(code,'Ref '+ref);
      return sheet;
    }
    const front=page(1,'General arrangement');
    const metrics=add(front,null,'pair field');
    function field(parent,label,value,extra){
      const box=add(parent);
      add(box,label,'cap');
      add(box,value,'metric');
      add(box,extra);
    }
    const size=m.size,pad=m.brace?.rearAllowance||0;
    field(metrics,'Overall • W × H × D • nominal',dims(size.w,size.h,size.d+pad)+' mm',
      (m.feetHeight?'Includes '+m.feetHeight+' mm feet':'No feet')+' · '+(pad?pad+' mm C04 pads':'No rear pads'));
    const s=stock?.supported&&stock.size;
    field(metrics,'Stock review • W × H × D',s?dims(s.w,s.h,s.d)+' mm':'Nominal only',
      s?'Calculated from stock inputs. Check on assembly.':stock?'Review held. See full pack.':'Verify finished board thickness.');
    const views=add(front,null,'pair');
    for(const v of ['Front','Rear','Plan','Side']){
      const item=add(views,null,'view');
      add(item,v,'cap');
      item.append(SetKit.project(m,v));
    }
    const spec=add(front,null,'pair view');
    const left=add(spec);
    add(left,'Material schedule','head');
    const materials=new Map();
    for(const p of parts){
      const key=p.thickness+' mm · '+finish(p.finish);
      materials.set(key,(materials.get(key)||0)+1);
    }
    for(const [name,n] of [...materials].slice(0,5))add(left,n+' × '+name,'single');
    if(materials.size>5)add(left,'Additional finishes in full pack');
    const right=add(spec);
    add(right,'Layout and sheet allowance','head');
    add(right,count(m.cells.length,'bay')+' · '+count(m.tiers,'tier')+' · '+count(m.runs,'depth run'));
    add(right,count(parts.length,'panel')+' · '+count(patterns.size,'machining pattern')+' per set');
    add(right,plan?.oversize?.length?'Incomplete layout · '+count(plan.oversize.length,'oversize panel')+' omitted':
      plan?.sheets?count(plan.newSheets??plan.sheets.length,'new sheet')+' + '+count(plan.usedRemnants||0,'remnant')+' for '+count(plan.copies||1,'set'):'Sheet allowance pending');
    add(right,'Confirm grain, balance and finished thickness.');
    const delivery=SetKit.deliverySummary(m),access=add(front,null,'field');
    add(access,delivery.access+' · '+delivery.longest,'head');
    add(access,'Check packed dimensions, delivery route and wall clearance. Nominal mm. Do not scale.');
    if(delivery.quoteOnly)add(access,'Quote only · Resolve the holds on page 2 before pricing.','cap');
    const back=page(2,'Workshop schedule');
    const schedule=add(back);
    add(schedule,'Nominal blanks per set   /   L along grain   /   '+patterns.size+' patterns','head');
    const table=add(schedule,null,'','table');
    const tr=add(table,null,'','tr');
    ['Pattern','Part','L × W × T  /  mm','Finish','Qty'].forEach((label,i)=>{
      add(tr,label,'','th').style.width=[17,25,28,23,7][i]+'%';
    });
    for(const {p,n} of [...patterns.values()].slice(0,12)){
      const row=add(table,null,'','tr');
      for(const cell of [p.pattern,p.name||p.role,dims(p.length,p.width,p.thickness),finish(p.finish),n])add(row,cell,'','td');
    }
    if(patterns.size>12)add(schedule,'First 12 shown. See full pack for the remaining '+(patterns.size-12)+' patterns.','','b');
    const hardware=add(back);
    add(hardware,'Fittings   /   quantities per assembly','head');
    const grid=add(hardware,null,'fit');
    for(const f of SetKit.hardware(m)){
      const row=add(grid);
      add(row,f.quantity,'','b');
      add(row,f.name.replace('including the five items below','including the B01 items listed'));
    }
    const seq=add(back,null,'view');
    if(delivery.quoteOnly){
      add(seq,'Hold assembly for workshop review','head');
      for(const reason of delivery.holds)add(seq,reason);
    }else{
      add(seq,'Assembly order','head');
      add(seq,SetKit.buildSteps(m).map(([title],i)=>(i+1)+'. '+title).join('   /   '));
    }
    const review=add(back,null,'field');
    const other=holds.filter(text=>!delivery.holds.includes(text));
    add(review,'Workshop holds   /   '+(other.length+delivery.holds.length)+'   •   See full pack for all checks','cap');
    add(review,other.join(' • ')||'Confirm hardware, tooling, stability and anchoring before production.','limited');
    for(const sheet of [front,back]){
      const tail=add(sheet,null,'row end');
      add(tail,'Quotation only • Do not manufacture','cap');
      add(tail,'Use the full pack for part IDs, stock adjustments and machining details.');
    }
    return doc;
  }
  let clear;
  function print(args){
    clear?.();
    const page=render(args);
    document.body.append(page);
    document.documentElement.classList.add('pb-print');
    clear=()=>{
      window.removeEventListener('afterprint',clear);
      document.documentElement.classList.remove('pb-print');
      page.remove();
      clear=null;
    };
    window.addEventListener('afterprint',clear,{once:true});
    try{window.print();}catch(error){clear?.();throw error;}
  }
  return {render,print};
})();
