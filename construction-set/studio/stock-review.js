/* Review in finished mm only. The nominal model and price inputs stay untouched. */
(function () {
  'use strict';
  const round = n => Math.round(n * 1e6) / 1e6;
  const number = v => typeof v === 'number' || (typeof v === 'string' && /^(?:\d+\.?\d*|\.\d+)$/.test(v.trim())) ? +v : NaN;
  const total = (rows,key) => rows.reduce((n,p)=>n+p[key],0);
  const max = (rows,key) => Math.max(0,...rows.map(p=>p[key]));
  const key = r => r.finish+'|'+number(r.thickness);

  function review(model, records, policy='standard', baseline=null) {
    const {panels,tiers,feetHeight,brace,size,counts}=model;
    const n = counts.cells / tiers;
    const extending = policy==='extension';
    const holds=[], hold=s=>{if(!holds.includes(s))holds.push(s);};
    const out={policy,holds,supported:false,released:false,axes:[],gaps:{},feetHeight,
      size:{...size,d:size.d+(brace?.rearAllowance||0)},brace:!!brace};
    const stock=new Map();
    for(const p of panels) {
      if(stock.has(key(p)))continue;
      const matches=Array.isArray(records)?records.filter(r=>r && key(r)===key(p)):[];
      const r=matches[0]||{}, label=p.finish+' '+p.thickness+' mm';
      const [min,working,high,cutTol,boreTol,faceA,faceB]=['min','working','max','cutTol','boreTol','faceA','faceB']
        .map(k=>number(r[k]??(p.finish==='birch' && k.startsWith('face')?0:NaN)));
      if(matches.length!==1 || !String(r.lot??'').trim() ||
        ![min,working,high,cutTol,boreTol].every(Number.isFinite) ||
        !(0<min && min<=working && working<=high && cutTol>=0 && boreTol>=0)){
        hold(label+' · enter one lot, positive min ≤ working ≤ max and both ± tolerances.');
        continue;
      }
      if([6,12,18,24,30].some(g=>g!==p.thickness && [min,high].some(v=>Math.abs(g-v)<=Math.abs(p.thickness-v)))){
        hold(label+' · measured stock is closer to a different nominal gauge. Check the specification.');
        continue;
      }
      if(!(faceA>=0 && faceB>=0 && faceA===faceB && faceA+faceB<min) || (p.finish!=='birch' && !faceA)){
        hold(label+' · check balanced laminate faces within the finished thickness.');
        continue;
      }
      stock.set(key(p),{measured:working,min,max:high,cutTol,boreTol,faceA,faceB,lot:String(r.lot).trim(),
        variation:Math.max(working-min,high-working)});
    }
    const nominal=panels.map(({id,length,width,thickness,finish,kind})=>
      ({id,length,width,thickness,finish,kind,measured:null,...stock.get(key({finish,thickness}))}));
    out.rows=nominal;
    if(!['standard','fixed','extension'].includes(policy))hold('Unknown stock policy.');
    if(!tiers || model.runs!==1 || model.thickness!==18 || model.widthClear!==360 ||
       model.heightClear!==396 || model.moduleSize.d!==396 || model.fittings.seamKits ||
       model.heights.flat().some(t=>t && t!==tiers) || model.warnings.length)
      hold('Manual review required outside a rectangular 18 mm standard frame with continuous panels in one run.');
    if(model.thickness===12 && feetHeight)hold('The 14 mm foot bore exceeds a 12 mm base.');
    if(extending && !(tiers===2 && n===2 && panels.length===9 && baseline?.supported &&
       Array.isArray(baseline.rows) && baseline.rows.length===5 && baseline.rows.every(p=>p?.id) &&
       Array.isArray(baseline.axes) && baseline.axes.length===3 && baseline.axes.every(Number.isFinite) &&
       [baseline.openings?.w,baseline.openings?.h,baseline.size?.w].every(Number.isFinite) && baseline.brace===!!brace &&
       baseline.feetHeight===feetHeight && baseline.holds?.length===0))
      hold('Extension requires a matching two-bay starter record without unresolved holds. Keep all original machining.');
    if(holds.length)return out;

    const rows=nominal.map(p=>({...p}));
    const caps=rows.filter(p=>p.kind==='horizontal'), posts=rows.filter(p=>p.kind==='upright');
    const lower=posts.slice(0,n+1);
    if(extending) {
      const oldCaps=baseline.rows.filter(p=>p.kind==='horizontal');
      const oldPosts=baseline.rows.filter(p=>p.kind==='upright');
      if(oldCaps.length!==2 || oldPosts.length!==3 ||
        ![caps[0],caps.at(-1),...lower].every((p,i)=>{
          const prior=[...oldCaps,...oldPosts][i];
          if(prior.finish!==p.finish || prior.thickness!==p.thickness ||
             !Number.isFinite(prior.measured) || !(prior.length>0))return false;
          Object.assign(p,{...prior,id:p.id,reusedFrom:prior.id});
          return true;
        })) {
        hold('Retained board identity or finish changed. Do not re-machine.');
        return out;
      }
    }
    const w=extending?baseline.openings.w:policy==='fixed'?(size.w-total(lower,'measured'))/n:360;
    const h=extending?baseline.openings.h:policy==='fixed'?(size.h-feetHeight-total(caps,'measured'))/tiers:396;
    const span=extending?baseline.size.w:n*w+total(lower,'measured');
    if(policy==='fixed' && rows.length>posts.length+caps.length && (w!==360||h!==396)){
      hold('Fixed envelope changes the opening. Re-detail all fitted parts. Nominal blanks retained.');
      return out;
    }
    if(w<=26 || h<=6 || span+max(caps,'cutTol')>2420){
      hold('Check clear openings and sheet length manually.');
      return out;
    }
    // The left service face points right. All other access faces point left.
    let x=0;
    out.axes=lower.map((p,i)=>{
      const axis=x+(i?5:p.measured-5);
      x+=p.measured+w;
      return round(axis);
    });
    if(extending)out.axes=[...baseline.axes];
    for(let i=0;i<posts.length;i++){
      if(posts[i].measured!==lower[i%(n+1)].measured){
        hold('Upper stock changes the service faces or outside edges. Match the original datums without redrilling.');
        out.axes=[];
        return out;
      }
    }
    out.rows=rows;
    out.supported=true;
    out.openings={w:round(w),h:round(h)};
    out.size={w:round(span),h:round(feetHeight+h*tiers+total(caps,'measured')),d:out.size.d};
    if(brace)out.eyeSpan=round(Math.hypot(span-2*brace.inset,out.size.h-feetHeight-2*brace.inset));
    for(const p of posts)if(!p.reusedFrom)p.length=round(h);
    for(const p of caps)if(!p.reusedFrom)p.length=round(span);
    const bore=max(rows,'boreTol'), cut=max(rows,'cutTol');
    // Conservative stack. Assign the full transverse error to one opening.
    const spread=Array.from({length:n+1},(_,i)=>max(posts.filter((_,j)=>j%(n+1)===i),'variation'));
    const dx=max(caps,'cutTol')+spread.reduce((a,b)=>a+b,0);
    const dz=tiers*max(posts,'cutTol')+total(caps,'variation');
    out.tolerances={w:round(max(caps,'cutTol')),h:round(dz),d:round(cut)};
    out.axisTolerance=round(dx+2*bore);
    if(dx>=w || dz>=h || cut>=396 || out.axisTolerance>=5)hold('Stock spread or machining allowance consumes the opening or 5 mm axis setback.');
    if(policy==='fixed' && (cut || dz))hold('Fixed dimensions are targets. Confirm the permitted installed envelope against the tolerance stack.');
    const cover=(p,depth)=>round(p.min-depth-p.boreTol);
    out.blindCover=Math.min(cover(caps[0],16.5),cover(caps.at(-1),16.5));
    if(out.blindCover<=0)hold('Blind 16.5 mm bore risks breakthrough at minimum stock.');
    if(posts.some(p=>cover(p,11)<=0))hold('Check the 11 mm upright pocket depth.');
    if(tiers>1){
      out.tipGap=Math.min(...caps.slice(1,-1).map(p=>round(p.min-16-2*p.boreTol)));
      if(out.tipGap<=0)hold('Check the 16 mm centre minimum and opposing 8 mm tips at worst tolerance.');
    }
    if(feetHeight){
      out.footCover=cover(caps[0],14);
      if(out.footCover<=0)hold('Check 14 mm foot bore, flange seat and screw engagement.');
    }
    const gaps=out.gaps;
    for(const p of rows){
      if(p.kind==='horizontal'||p.kind==='upright')continue;
      if(p.kind==='back'){
        gaps.back=round(1-(Math.max(dx,dz)+cut)/2-2*bore);
        hold('Check B01 or alternate back fixings, 1 mm gaps and rear inset on a sample.');
        if(p.min!==6 || p.max!==6)hold('Back thickness changes the B01 angle contact plane.');
      }
      if(p.kind==='door'){
        gaps.door=round(3-(Math.max(dx,dz)+cut)/2-2*bore);
        hold('Check 3 mm door reveals, hinge swing and catch alignment.');
        if(cover(p,13)<=0)hold('Door cup risks breakthrough at 13 mm.');
      }
      if(p.kind==='drawerSide'){
        const side=round(13-(dx+3*cut+4*p.variation)/2-2*bore);
        gaps.runner=side;
        hold('Check 13 mm runner gaps and release travel on a sample.');
        if(side<=12.7)hold('Runner clearance may close against the 12.7 mm rail.');
      }
      if(p.kind==='fixedShelf'||p.kind==='shelf'){
        gaps.shelf=round(1.5-(dx+cut)/2-2*bore);
        hold('Verify shelf supports and 1.5 mm side gaps.');
      }
    }
    if(Object.values(gaps).some(g=>g<=0))hold('Worst-case clearance closes. Review the fit before cutting.');
    return out;
  }
  globalThis.PBStock={review};
})();
