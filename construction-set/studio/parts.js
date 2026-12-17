/* Proposed part marks and nominal machining in the panel's own axes, in mm. */
(function(scope){
  'use strict';
  if(typeof module!=='undefined' && module.exports){
    require('./detail.js');
    require('./kit.js');
  }

  function mark(p,model,job){
    const run=p.run+1;
    if(p.kind==='horizontal'){
      const role={base:'B',middle:'M',top:'T'}[p.surface];
      // A cap keeps its mark as its slot moves up. Only middle levels need a tier.
      const key=role+run+'.'+(p.firstColumn+1)+(role==='M'?'.'+p.level:'');
      return {role,id:job+'-'+key};
    }
    if(p.kind==='upright'){
      const row=model.heights[p.run];
      const role=row[p.boundary-1]>p.tier && row[p.boundary]>p.tier?'D':'U';
      return {role,id:job+'-'+role+[run,p.boundary+1,p.tier+1].join('.')};
    }
    return {role:p.kind,id:job+'-A-'+p.id.replaceAll(':','.')};
  }

  // The bracket envelope follows viewer.js cableParts. Check both run directions
  // against its geometry in parts.test.cjs. Plugging a seat leaves the cut intact.
  function braceSeats(p,m,put){
    if(!m.brace)return;
    const rear=m.brace.run===1?26:m.size.d-26;
    const socket=(face,u,v,plugged=false)=>put({label:'C04 socket',face,u,v,
      state:plugged?'plugged':'occupied',diameter:10.1,depth:11,status:'HOLD'});
    if(p.surface==='base'||p.surface==='top'){
      for(const x of [68,m.size.w-68])socket(p.surface==='base'?'+Z':'-Z',x-p.x,rear-p.y);
    }
    if(p.kind==='upright' && (p.tier===0 || p.tier===m.tiers-1) && (p.x===0 || p.x+p.w===m.size.w)){
      const face=p.x===0?'+X':'-X';
      socket(face,rear-p.y,50,p.tier>0);
      socket(face,rear-p.y,p.h-50,p.tier<m.tiers-1);
    }
  }

  const faces={'Right (+X)':'+X','Left (−X)':'-X',Upper:'+Z',Underside:'-Z'};
  function localFeatures(p,m,stations,nodes){
    const rows=[],through=new Set();
    const put=f=>rows.push({status:'TRIAL',state:'occupied',...f});
    for(const s of stations){
      if(s.face==='Centreline')continue;
      const node=nodes.get(s.id);
      const f={face:faces[s.face]||s.face,u:s.u,v:s.v,label:s.label,diameter:s.diameter};
      if(node && p.kind==='horizontal'){
        if(node.kind==='through'){
          const key=[s.id,s.u,s.v].join('/');
          if(through.has(key))continue;
          through.add(key);
          Object.assign(f,{face:'both Z',label:'Frame through',depth:p.thickness});
        }else Object.assign(f,{label:'Frame blind',depth:Math.min(16.5,p.thickness-1)});
        if(p.thickness<18)f.status='HOLD';
      }else if(node){
        Object.assign(f,{label:'Frame pocket',diameter:15,depth:Math.min(11,p.thickness-1),lobes:[3.6,14.8,26]});
        if(p.thickness<18)f.status='HOLD';
      }else if(s.id.startsWith('F-')){
        if(p.thickness>=18)Object.assign(f,{label:'Foot socket',diameter:9,depth:14});
        else f.status='HOLD';
      }else if(s.id.startsWith('K-')){
        // The fitted support can move between the same three holes.
        f.label=s.label.replace(/Spare position|Fit support/,'Support bore');
        if(s.spare)f.state='spare';
      }else if(s.id.startsWith('B01-') && p.kind==='horizontal')f.status='HOLD';
      put(f);
    }
    braceSeats(p,m,put);
    return rows;
  }

  // Ignore assembly coordinates, station numbers and occupancy. Compare the
  // full sorted geometry, never just the short code printed on the mark.
  function signature(p,features){
    const cuts=features.map(f=>JSON.stringify([f.face,f.u,f.v,f.label,f.diameter,f.depth,f.lobes])).sort();
    return JSON.stringify([p.kind,p.length,p.width,p.thickness,p.finish,p.grain,p.stockAxis,p.face,cuts]);
  }
  // A half-turn about Y swaps both broad faces and the top/bottom ends.
  // Only group plain birch ends if their cuts are symmetric about mid-height.
  // The physical mark, actual signed face and comparison signature stay as built.
  function patternKey(p,rows){
    if(p.role!=='U'||p.finish!=='birch'||p.face!=='-X'||p.grain!=='z')return p.signature;
    const turned=rows.map(f=>({...f,v:Math.round((p.h-f.v)*100)/100}));
    if(signature(p,turned)!==p.signature)return p.signature;
    return signature({...p,face:'+X'},turned.map(f=>({...f,face:'+X'})));
  }
  function code(key){
    let n=2166136261;
    for(let i=0;i<key.length;i++)n=Math.imul(n^key.charCodeAt(i),16777619);
    return (n>>>0).toString(36).toUpperCase().padStart(7,'0');
  }

  function build(model,jobId='TRIAL'){
    const job=String(jobId).trim()||'TRIAL';
    const stations=scope.SetKit.stationsByPanel(model);
    const nodes=new Map(model.nodes.map(n=>[n.id,n]));
    const features=[],holds=[],patterns=new Map();
    const f=model.fittings;
    if(f.bodies)holds.push('P01 trial required. Reconcile the housing and pocket with the fitting drawing. Verify the blind joint and opposed screws on actual stock.');
    if(model.feet.length)holds.push('Confirm the foot flange seat and insert depth on the finished base.');
    if(model.brace)holds.push('C04 seats show viewer envelopes only. Confirm insert pilots and depths on a sample.');
    if(model.b01.length)holds.push('B01 receivers need confirmed insert pilots and depths.');
    if(model.thickness<18)holds.push('Confirm thin-stock connectors and drilling depths.');
    if(f.hinges)holds.push('Hinge plate, latch and strike pilots are missing.');
    if(f.runnerPairs)holds.push('Runner fixings and drawer joinery require a separate schedule.');
    if(f.seamKits||f.depthSeams)holds.push('Seam fixings require a separate schedule.');
    const incomplete=!!(f.hinges||f.runnerPairs||f.seamKits||f.depthSeams||model.warnings.length);
    const parts=model.panels.map(p=>{
      const rows=localFeatures(p,model,stations.get(p.id)||[],nodes);
      const face=[...new Set(rows.map(r=>r.face))].sort().join(' / ')||'—';
      const part={...p,...mark(p,model,job),slot:p.id,face,complete:!incomplete};
      part.signature=signature(part,rows);
      const key=patternKey(part,rows),base=code(key);
      let pattern=base,i=1;
      while(patterns.has(pattern)&&patterns.get(pattern)!==key)pattern=base+'-'+(++i);
      patterns.set(pattern,key);
      part.pattern=pattern;
      for(const row of rows)features.push({part:part.id,slot:p.id,...row});
      return part;
    });
    return {parts,features,holds};
  }

  function checked(register){
    const rows=new Map(register.parts.map(p=>[p.id,[]]));
    for(const f of register.features)rows.get(f.part)?.push(f);
    return new Map(register.parts.filter(p=>p.complete && signature(p,rows.get(p.id))===p.signature)
      .map(p=>[p.id,p.signature]));
  }
  function compare(before,after){
    const old=checked(before),next=checked(after);
    const same=p=>old.has(p.id)&&old.get(p.id)===next.get(p.id);
    return {kept:after.parts.filter(same),added:after.parts.filter(p=>!same(p)),removed:before.parts.filter(p=>!same(p))};
  }

  scope.PBParts={build,compare};
  if(typeof module!=='undefined'&&module.exports)module.exports=scope.PBParts;
})(globalThis);
