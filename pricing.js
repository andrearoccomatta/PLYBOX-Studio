// GBP supplier spend including VAT. Prices are a dated example, never a live supplier quote.
globalThis.PlyPricing=(()=>{
  const rates={
    checked:'9 December 2026',
    fullBoard:'https://plydirect.co.uk/product/birch-plywood-full-board/',
    cutBoard:'https://plydirect.co.uk/product/birch-plywood-cut-to-size/',
    sawSource:'https://plywoodwarehouse.co.uk/cutting',
    // 2440 × 1220 long-grain BB/BB. Cut-panel rate per m² plus the fitted £3.60 per blank.
    birch:{12:[173.60,111.92],18:[246.41,138.35],24:[341.81,216.17],30:[366.35,228.54]},
    white:[297.92,167.28], minimumPanel:3.60, saw:1.80, setup:6,
    clearFace:6, colourFace:18, edgeMetre:.75, machinePanel:4, machineDoor:3,
    packModule:12, handleModule:8, rodWorkModule:30, margin:.35
  };
  const round=n=>Math.round((n+Number.EPSILON)*100)/100;
  const money=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n);
  function estimate(model,{whiteMelamine=false}={}){
    const design=PlyJoinery.designPlan(model);
    const rows=[],schedule=[],byPart=new Map();
    let clearArea=0,colourArea=0,edgeMetres=0,doors=0,panels=0,cutToSize=0;
    function add(id,label,size,qty,faces,canFinish=true){
      const [length,width,t]=size,area=length*width/1e6;
      const white=!!(whiteMelamine&&t===18&&canFinish&&faces.every(f=>f.finish==='chalk'));
      const stock=white?'chalk':'birch';
      const tariff=white?rates.white:rates.birch[t];
      if(canFinish){
        panels+=qty;
        edgeMetres+=2*(length+width)/1000*qty;
        if(!white)for(const f of faces){
          if(f.finish==='birch')clearArea+=area*qty;else colourArea+=area*qty;
        }
      }
      cutToSize+=qty*round(rates.minimumPanel+tariff[1]*area);
      const row={id,label,length,width,t,qty,stock,faces};
      rows.push(row);byPart.set(id,row);
      schedule.push({label:id,size,qty,spec:{stock:[stock]}});
    }
    for(const mod of model.modulesList){
      for(const p of mod.kit.pieces){
        if(!p.panel)continue;
        const faces=Plybox.broadFaces(p.grain).map(f=>({side:Plybox.faceNames[f],finish:Plybox.faceFinish(p,f)}));
        add(mod.id+'/'+p.panel,Plybox.panelName(p),Plybox.partSize(p),1,faces);
        if(p.label==='Front'){
          doors++;
          add(mod.id+'/'+p.panel+'-packer','Latch packer',[90,32,18],1,[],false);
        }
      }
    }
    const plan=PlyKit.pack({schedule},4);
    let material=0,sawCuts=0,sheets=0;
    for(const batch of plan.batches){
      const price=batch.material==='chalk'?rates.white[0]:rates.birch[batch.thickness][0];
      material+=price*batch.sheets.length;
      for(const sheet of batch.sheets){
        sheets++;sawCuts+=sheet.sawCuts;
        for(const piece of sheet.cuts)Object.assign(byPart.get(piece.label),{sheet:sheets,x:piece.x,y:piece.y});
      }
    }
    const issues=design.issues.slice();
    if(plan.oversize.length)issues.push('Some grain-aligned panels exceed the usable sheet. A workshop must quote alternative stock.');
    const cutting=round(sawCuts*rates.saw+(sheets?rates.setup:0));
    const hardware=round(Object.entries(design.counts).reduce((s,[id,q])=>s+q*PlyJoinery.supplies[id][1],0));
    const machining=round(panels*rates.machinePanel+doors*rates.machineDoor);
    const finishing=round(clearArea*rates.clearFace+colourArea*rates.colourFace+edgeMetres*rates.edgeMetre);
    const packing=model.modules*rates.packModule,handling=model.modules*rates.handleModule;
    const stockAndSaw=round(material+cutting),cutPanels=round(cutToSize);
    const route=cutPanels<stockAndSaw?'Cut-to-size panels':'Full sheets and workshop cutting';
    const panelCost=Math.min(stockAndSaw,cutPanels);
    const metalwork=round((design.counts.brace||0)*rates.rodWorkModule/2);
    const spend=round(panelCost+hardware+machining+finishing+packing+handling+metalwork);
    const retail=issues.length?null:Math.ceil(spend/(1-rates.margin));
    return {rows,issues,oversize:plan.oversize.length>0,material:round(material),sheets,sawCuts,cutting,
      hardware,machining,finishing,packing,handling,panels,doors,clearArea,colourArea,edgeMetres,
      cutToSize:cutPanels,stockAndSaw,panelCost,route,metalwork,spend,retail,modules:model.modules,whiteMelamine};
  }
  function csv(data,reference=''){
    const headings=['Part ID','Part','Qty','Length along grain (mm)','Width across grain (mm)','Thickness (mm)','Substrate','Face A','Finish A','Face B','Finish B','Cut edges','Sheet','X from sheet end (mm)','Y from sheet edge (mm)'];
    const lines=data.rows.map(r=>[r.id,r.label,r.qty,r.length,r.width,r.t,
      r.stock==='chalk'?'Matt white melamine-faced birch':'Long-grain BB/BB birch',
      r.faces[0]?.side,r.faces[0]&&Plybox.finishes[r.faces[0].finish][0],r.faces[1]?.side,r.faces[1]&&Plybox.finishes[r.faces[1].finish][0],
      r.faces.length?'Exposed ply, sand and seal':'Hidden packer',r.sheet??'Oversize',r.x===undefined?'':round(r.x),r.y===undefined?'':round(r.y)]);
    if(reference){headings.push('Quote reference');for(const line of lines)line.push(reference);}
    return '\uFEFF'+[headings,...lines].map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
  }
  return {rates,money,estimate,csv};
})();
