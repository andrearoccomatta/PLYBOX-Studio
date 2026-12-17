/* Workshop variant of the shared straight-cut layout. All dimensions in mm.
   X follows grain. Verified remnants are already squared and usable edge to edge. */
globalThis.PBCut=(()=>{
  'use strict';
  const maxCopies=50,maxParts=10000,maxRemnants=500;
  const pct=(used,total)=>total?Math.round(10000*used/total)/100:0;
  const positive=n=>Number.isFinite(n)&&n>0&&n<=100000;
  function key(p){
    if(!p || ![p.length,p.width,p.thickness].every(positive) ||
       !String(p.id??'').trim() || typeof p.finish!=='string' || !p.finish.trim())
      throw new RangeError('Check part and remnant IDs, dimensions, thicknesses and finishes.');
    return JSON.stringify([p.finish,p.thickness]);
  }

  function plan(parts,options={}){
    const {length=2440,width=1220,trim=10,kerf=4,copies=1,remnants=[]}=options;
    if(!positive(length)||!positive(width)||!Number.isFinite(trim)||trim<0||
       2*trim>=Math.min(length,width)||!Number.isFinite(kerf)||kerf<0||kerf>=Math.min(length,width))
      throw new RangeError('Check stock size, edge trim and kerf.');
    if(!Array.isArray(parts)||!Number.isInteger(copies)||copies<1||copies>maxCopies||parts.length*copies>maxParts)
      throw new RangeError('Use 1–50 copies and at most 10,000 parts per run.');
    if(!Array.isArray(remnants)||remnants.length>maxRemnants)
      throw new RangeError('Use at most 500 verified remnants.');

    const groups=new Map(),ids=new Set();
    let longest=0;
    for(const p of parts){
      const k=key(p);
      if(!groups.has(k))groups.set(k,{finish:p.finish,thickness:p.thickness,panels:[],remnants:[]});
      const group=groups.get(k);
      longest=Math.max(longest,p.length);
      for(let copy=1;copy<=copies;copy++)
        group.panels.push({id:p.id,copy,width:p.length,height:p.width});
    }
    for(const r of remnants){
      const group=groups.get(key(r));
      if(ids.has(String(r.id)))throw new RangeError('Use a unique ID for each remnant.');
      ids.add(String(r.id));
      if(group)group.remnants.push(r);
    }

    const sheets=[],oversize=[];
    let newSheets=0,net=0,gross=0,usable=0,recovered=0,rips=0,crosscuts=0,trimCuts=0;
    for(const group of groups.values()){
      const {finish,thickness,panels,remnants}=group;
      remnants.sort((a,b)=>a.length*a.width-b.length*b.width);
      const result=PlyKit.optimise(panels,kerf,{length,width,trim,remnants});
      newSheets+=result.newSheets;
      for(const p of result.oversize)
        oversize.push({id:p.id,copy:p.copy,length:p.width,width:p.height,finish,thickness});
      for(const sheet of result.sheets){
        const area=sheet.length*sheet.width;
        const trimmed=(sheet.length-2*sheet.trim)*(sheet.width-2*sheet.trim);
        Object.assign(sheet,{finish,thickness,grossPct:pct(sheet.used,area),usablePct:pct(sheet.used,trimmed)});
        sheets.push(sheet);
        net+=sheet.used;gross+=area;usable+=trimmed;
        for(const r of sheet.free){
          r.reusable=r.w>=250 && r.h>=120;
          if(r.reusable)recovered+=r.w*r.h;
        }
        for(const op of sheet.operations){
          if(op.type==='trim')trimCuts++;
          else if(op.type==='rip')rips++;
          else crosscuts++;
        }
      }
    }
    return {sheets,oversize,newSheets,usedRemnants:sheets.length-newSheets,longest,
      partCount:parts.length*copies,copies,kerf,trim,length,width,rips,crosscuts,trimCuts,
      grossPct:pct(net,gross),usablePct:pct(net,usable),netM2:net/1e6,
      grossM2:gross/1e6,usableM2:usable/1e6,remnantM2:recovered/1e6,
      scrapM2:Math.max(0,gross-net-recovered)/1e6};
  }
  return {plan,maxCopies,maxParts,maxRemnants};
})();
