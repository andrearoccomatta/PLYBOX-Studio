// PLYBOX retail tariff. Prices are estimates for a finished kit, before delivery.
globalThis.PlyPricing=(()=>{
  const corePerSquareMetre={12:191,18:231,24:351,30:370};
  // Retail guide allowances. A workshop confirms the actual pressed board and machining.
  const firstLaminateStock={12:385,18:420,24:530,30:580};
  const decorSetup=150, laminatePerFaceSquareMetre=25;
  const format=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:0,minimumFractionDigits:0});
  function compareFinishes(model){
    let core=0,fabrication=0,laminateArea=0,oversize=false;
    const decors=new Set();
    for(const kit of model.kits){
      const copies=kit.instances.length;
      let modulePrice=56,back=false;
      for(const piece of kit.pieces){
        if(!piece.panel)continue;
        const [length,width,t]=Plybox.partSize(piece),area=length*width/1e6;
        oversize ||= length>2420 || width>1200;
        core+=area*corePerSquareMetre[t]*copies;
        for(const face of Plybox.broadFaces(piece.grain)){
          const finish=Plybox.faceFinish(piece,face);
          if(finish==='birch')continue;
          decors.add(finish);
          laminateArea+=area*copies;
        }
        modulePrice+=12+2*(length+width)/1000*1.15;
        if(piece.label==='Front')modulePrice+=38;
        if(piece.label==='Back')back=true;
      }
      if(!back)modulePrice+=82;
      fabrication+=modulePrice*copies;
    }
    const [w,h,d,t]=model.unit;
    // A small special order still has to fund a pressed blank. The minimum
    // replaces a lower core + first-colour allowance; the core is charged once.
    let material=core;
    if(decors.size){
      material=Math.max(core+decorSetup,firstLaminateStock[t])
        +(decors.size-1)*decorSetup+laminateArea*laminatePerFaceSquareMetre;
    }
    const total=fabrication+material;
    const review=decors.size>0 || oversize || t!==18 || w<300 || w>1800 || h<300 || h>750 || d<250 || d>600;
    return {retail:oversize?null:Math.ceil(total),review,birchRetail:oversize?null:Math.ceil(fabrication+core)};
  }
  function estimate(model){
    const {retail,review}=compareFinishes(model);
    return {retail,review};
  }
  const display=q=>q.retail===null?'On request':format.format(q.retail);
  function reference(state,white=false){
    const key=Plybox.encode(state)+(white?'W':'B');
    let h=2166136261;
    for(const c of '#'+key)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
    return 'PB-'+h.toString(16).toUpperCase().padStart(8,'0');
  }
  const tariff=Object.freeze({corePerSquareMetre:Object.freeze(corePerSquareMetre),
    firstLaminateStock:Object.freeze(firstLaminateStock),decorSetup,laminatePerFaceSquareMetre});
  return {compareFinishes,estimate,display,reference,tariff};
})();
