// PLYBOX retail tariff. Prices are estimates for a finished kit, before delivery.
globalThis.PlyPricing=(()=>{
  const panelRate={12:191,18:231,24:351,30:370};
  const format=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:0,minimumFractionDigits:0});
  // Public retail tariffs per laminated sheet, grouped by finished facing pair.
  const laminateSheet={12:385,18:420,24:530,30:580};
  function estimate(model){
    let total=0,oversize=false;
    const laminated=model.schedule.filter(row=>!row.round && row.spec.stock.some(f=>f!=='birch'));
    const plan=PlyKit.pack({schedule:laminated});
    for(const batch of plan.batches)total+=batch.sheets.length*laminateSheet[batch.thickness];
    for(const kit of model.kits){
      let modulePrice=56,back=false;
      for(const piece of kit.pieces){
        if(!piece.panel)continue;
        const [length,width,t]=Plybox.partSize(piece),area=length*width/1e6;
        oversize ||= length>2420 || width>1200;
        const natural=Plybox.finishSpec(piece).stock.every(f=>f==='birch');
        modulePrice+=12+2*(length+width)/1000*1.15+(natural?area*panelRate[t]:0);
        if(piece.label==='Front')modulePrice+=38;
        if(piece.label==='Back')back=true;
      }
      if(!back)modulePrice+=82;
      total+=modulePrice*kit.instances.length;
    }
    const [w,h,d,t]=model.unit;
    const review=laminated.length>0 || oversize || t!==18 || w<300 || w>1800 || h<300 || h>750 || d<250 || d>600;
    return {retail:oversize?null:Math.ceil(total),review};
  }
  const display=q=>q.retail===null?'On request':format.format(q.retail);
  function reference(state,white=false){
    const key=Plybox.encode(state)+(white?'W':'B');
    let h=2166136261;
    for(const c of '#'+key)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
    return 'PB-'+h.toString(16).toUpperCase().padStart(8,'0');
  }
  return {estimate,display,reference};
})();
