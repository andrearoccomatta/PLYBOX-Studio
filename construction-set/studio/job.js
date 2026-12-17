/* Local workshop job. Keep commercial inputs outside portable designs and links. */
globalThis.PBJob = (()=>{
  'use strict';
  const key=r=>r.finish+'/'+r.thickness;
  const unique=a=>[...new Set(a)];
  const flag='QUOTATION ONLY · NO CNC RELEASE';
  const format='PLYBOX workshop R04';
  const status=j=>j.originalConfig?'EXPERIMENTAL · '+flag:flag;
  const patterns={continuous:'Continuous',perBay:'One panel per bay',leftPair:'Pairs from the left',rightPair:'Pairs from the right'};
  const surfaces={top:'Top',middle:'Shared shelves',base:'Base'};
  const fields=['lot','min','working','max','cutTol','boreTol','faceA','faceB'];
  const checks=['Check finished stock at all corners and centre, flatness and balanced faces.',
    'P01 · Prove the corner and shared insert in finished offcuts. Check cover, engagement and tool access.',
    'Confirm each machining face, datum and signed supplier drawing. Review all omitted fixings.',
    'Check front and moving hardware, feet, rear access and clearances on a sample.',
    'Verify restraint, racking, cable adjustment where fitted and stability independently.',
    'Inspect the labelled first article, record the result and retain a reference part.'];
  const expenses=['Sheet stock and laminate','Setup and programming','Panel saw and CNC','Edges and finishing','Hardware including bracing','Labour','Packing and delivery','Fees and remakes'];
  const specKeys=['length','width','trim','kerf','copies'];
  function start(config,jobId){
    const model=SetModel.build(config),seen=new Map();
    for(const p of model.panels)if(!seen.has(key(p)))seen.set(key(p),{finish:p.finish,thickness:p.thickness,
      lot:'',min:'',working:'',max:'',cutTol:'',boreTol:'',faceA:p.finish==='birch'?0:'',faceB:p.finish==='birch'?0:''});
    return {format,jobId,revision:1,config:structuredClone(config),ref:SetEnquiry.designId(config),
      records:[...seen.values()],policy:'standard',baseline:null,settings:{length:2440,width:1220,trim:10,kerf:4,copies:1},
      remnants:[],deliveryQuotes:{pad:'25'},costs:{},checks:[],notes:'',source:'',scope:'all',selected:[],stage:'Review'};
  }
  // Keep technical choices in the private job. The original is immutable, even
  // after a save/reopen or a round trip through the two-bay extension trial.
  function construction(config){
    const seams={};
    for(const k of Object.keys(surfaces))if(config.seams?.[k])seams[k]=config.seams[k];
    return {thickness:config.thickness??18,seam:config.seam??'continuous',seams,
      brace:config.brace==='C04',legacy:config.panelRule==='legacy'};
  }
  const sameSeams=(a,b)=>a.seam===b.seam&&Object.keys(surfaces).every(k=>a.seams[k]===b.seams[k]);
  function preview(j,choice){
    if(!SetModel.nominalThicknesses.includes(choice.thickness)||!['continuous','perBay'].includes(choice.seam)||
       typeof choice.brace!=='boolean'||!choice.seams||typeof choice.seams!=='object'||Array.isArray(choice.seams)||
       !Object.entries(choice.seams).every(([k,v])=>Object.hasOwn(surfaces,k)&&Object.hasOwn(patterns,v)))
      throw Error('Choose a supported nominal gauge and horizontal pattern.');
    const config=structuredClone(j.originalConfig||j.config);
    const original=construction(config),current=construction(j.config);
    config.heights=structuredClone(j.config.heights);
    if(original.thickness!==choice.thickness){
      config.thickness=choice.thickness;
      // Preserve custom dimensions and dormant custom sizes exactly.
      const s=config.moduleSize;
      if(!config.customSize&&s?.w===396&&s.d===396&&s.h===396+2*original.thickness)s.h=396+2*choice.thickness;
    }
    if(original.seam!==choice.seam)config.seam=choice.seam;
    if(!Object.keys(surfaces).every(k=>original.seams[k]===choice.seams[k]))config.seams=structuredClone(choice.seams);
    if(original.legacy&&(!choice.legacy||!sameSeams(original,choice)))config.panelRule='review';
    if(choice.brace)config.brace='C04';
    else delete config.brace;
    const model=SetModel.build(config);
    if(model.delivery.oversize&&!config.panelRule)config.panelRule='review';
    const conflict=choice.brace&&!model.brace
      ? 'C04 cannot be fitted. '+(model.braceLimit||'The rear opening has backs. Keep them here or edit the layout in Studio.')+
        ' Resolve the conflict or explicitly switch off C04 for this job.'
      : '';
    const changed=choice.thickness!==current.thickness||choice.brace!==current.brace||
      !sameSeams(choice,current)||(config.panelRule==='legacy')!==current.legacy;
    return {config,model,conflict,changed};
  }
  function reconfigure(j,choice,validate){
    const {config,model,conflict,changed}=preview(j,choice);
    if(!changed)return j;
    if(conflict)throw Error(conflict);
    if(model.warnings.length||!validate(config))throw Error('Check the design and the proposed construction settings.');
    if(j.revision>=99999)throw Error('Start a new job before changing this issue.');
    const next=start(config,j.jobId),original=j.originalConfig||j.config;
    next.revision=j.revision+1;
    next.settings={...j.settings,copies:1};
    if(JSON.stringify(construction(config))!==JSON.stringify(construction(original)))next.originalConfig=structuredClone(original);
    return next;
  }
  const plain=s=>typeof s==='string'&&s.length<=120;
  function restore(data,valid){
    const fail=()=>{throw Error('Select an R03 or R04 workshop job with valid design and stock records.')};
    const old=data?.format==='PLYBOX workshop R03';
    if((!old&&data?.format!==format)||!/^PB-[0-9A-F]{10}$/.test(data.jobId)||!valid(data.config)||
       !Number.isInteger(data.revision)||data.revision<1||data.revision>99999)fail();
    if(data.ref!==SetEnquiry.designId(data.config)||!['standard','fixed','extension'].includes(data.policy))fail();
    const j=start(old?SetModel.readSaved(data.config):data.config,data.jobId);
    if(data.originalConfig){
      if(old||!valid(data.originalConfig))fail();
      j.originalConfig=structuredClone(data.originalConfig);
      if(SetEnquiry.designId(preview(j,construction(j.config)).config)!==j.ref)fail();
    }
    if(!Array.isArray(data.records)||!Array.isArray(data.remnants)||data.remnants.length>100)fail();
    for(const rec of j.records){
      const src=data.records.find(r=>key(r)===key(rec));
      for(const f of fields){if(!src||!(plain(src[f])||Number.isFinite(src[f])))fail();rec[f]=src[f];}
    }
    for(const k of specKeys){
      const n=Number(data.settings[k]);if(!Number.isFinite(n)||n<0||n>10000)fail();j.settings[k]=n;
    }
    for(const r of data.remnants){
      if(!plain(r.id)||!plain(r.lot)||!j.records.some(p=>key(p)===key(r))||
         ![r.length,r.width].every(n=>Number.isFinite(n)&&n>0&&n<=10000)||j.remnants.some(x=>x.id===r.id))fail();
      j.remnants.push({id:r.id,lot:r.lot,length:r.length,width:r.width,finish:r.finish,thickness:r.thickness});
    }
    if(data.baseline){
      if(data.baseline.baseline||data.baseline.jobId!==j.jobId)fail();
      j.baseline=restore(data.baseline,valid);
    }
    if(!!j.baseline!==(data.policy==='extension'))fail();
    if(j.baseline&&(!trial(SetModel.build(j.baseline.config))||!trial(SetModel.build(j.config))||j.baseline.config.heights[0][0]!==1||j.config.heights[0][0]!==2))fail();
    if(data.record){
      const current=PBParts.build(SetModel.build(j.config),j.jobId);
      if(JSON.stringify(current)!==JSON.stringify(data.record.manifest))fail();
    }
    if(data.deliveryQuotes!==undefined){
      const q=data.deliveryQuotes;
      if(!q||typeof q!=='object'||Array.isArray(q))fail();
      for(const k of ['limit','pad','actual','unitActual','ref774','ref1152','ref1530','build','pack','freight','units','unitPack','unitFreight','links']){
        if(Object.hasOwn(q,k)){
          if(!plain(q[k]))fail();
          j.deliveryQuotes[k]=q[k];
        }
      }
    }
    j.policy=data.policy;j.revision=data.revision;
    j.notes=String(data.notes||'').slice(0,2000);j.source=String(data.source||'').slice(0,100);
    j.checks=checks.map((_,i)=>data.checks?.[i]===true);
    if(['Review','Sample requested','Sample inspected'].includes(data.stage))j.stage=data.stage;
    if(['all','upgrade','replace','pilot'].includes(data.scope))j.scope=data.scope;
    j.selected=Array.isArray(data.selected)?data.selected.filter(plain).slice(0,4000):[];
    for(const [k,v] of Object.entries(data.costs||{}))if(/^(?:[1-9]|[1-4]\d|50)$/.test(k)&&Array.isArray(v))j.costs[k]=v.slice(0,9).map(x=>plain(x)?x:'');
    return j;
  }
  function trial(m){
    return !!m.brace&&m.brace.run===0&&m.feet.length===6&&m.heights[0]?.length===2&&m.heights[0].every(x=>x===m.tiers)&&[1,2].includes(m.tiers)&&
      m.panels.every(p=>p.finish==='birch'&&['horizontal','upright'].includes(p.kind));
  }
  function cycle(j){
    const next=structuredClone(j),from=SetModel.build(j.config);
    if(!trial(from))throw Error('Choose the open Two-bay starter template with feet.');
    if(from.tiers===2&&j.baseline){
      const back=structuredClone(j.baseline);back.revision=j.revision+1;reset(back);return back;
    }
    next.config.heights=[[from.tiers===1?2:1,from.tiers===1?2:1],[]];
    if(!SetModel.build(next.config).brace)throw Error('The extra tier conflicts with C04. Choose a continuous shared shelf in Construction before extending.');
    next.ref=SetEnquiry.designId(next.config);next.revision++;
    next.baseline=from.tiers===1?structuredClone(j):null;
    next.policy=next.baseline?'extension':'standard';
    next.scope=next.baseline?'upgrade':'all';next.selected=[];next.costs={};next.remnants=[];next.deliveryQuotes={pad:'25'};
    next.source='';next.notes='';reset(next);return next;
  }
  function reset(j){j.stage='Review';j.checks=[];}
  function calculate(j){
    const model=SetModel.build(j.config),manifest=PBParts.build(model,j.jobId);
    const base=j.baseline,b=base&&SetModel.build(base.config);
    const previous=base&&PBStock.review(b,base.records,base.policy);
    const stock=PBStock.review(model,j.records,j.policy,previous);
    const diff=base&&PBParts.compare(PBParts.build(b,j.jobId),manifest);
    const holds=unique([...manifest.holds,...stock.holds,...model.warnings,...model.reviewNotes]);
    if(j.originalConfig){
      holds.unshift('Experimental workshop change. Confirm dimensions, panel finishes, joints and hardware against the customer design before quoting.');
      if(j.originalConfig.brace==='C04'&&!j.config.brace)holds.unshift('C04 excluded in Workshop. Review racking, restraint and stability independently.');
    }
    const measured=stock.supported&&stock.rows.every(p=>Number.isFinite(p.measured));
    const bySlot=new Map(stock.rows.map(p=>[p.id,p]));
    const rows=manifest.parts.map(p=>{
      const r=bySlot.get(p.slot);
      return {...p,...(measured&&r?{length:r.length,width:r.width,measured:r.measured}:{}),lot:r?.lot||j.records.find(t=>key(t)===key(p))?.lot||''};
    });
    let selected=rows;
    if(j.scope==='upgrade'){
      if(!diff||diff.kept.length!==5||diff.added.length!==4||!trial(model))throw Error('The upgrade needs a compatible five-panel starter.');
      selected=rows.filter(p=>diff.added.some(a=>a.id===p.id));
      if(!measured||stock.holds.length)holds.unshift('Nominal comparison only. Verify the retained kit and new lot together.');
    }else if(j.scope==='replace'){
      selected=rows.filter(p=>j.selected.includes(p.id));
      holds.unshift('Match the existing part mark, grain, service face and actual drilling before replacement.');
    }else if(j.scope==='pilot'){
      if(!trial(model)||model.tiers!==2)throw Error('Use a two-tier trial for the prototype sheet.');
      selected=[...manifest.parts,...Array.from({length:8},(_,i)=>({id:(i<4?'Bedside-':'P01-')+(1+i%4),length:i<4?396:200,width:396,thickness:18,finish:'birch'}))];
      holds.unshift('Nominal pilot only. Add four bedside frame blanks and four test pieces. Prove P01 first.');
    }
    const s=j.settings;
    if(![s.width,s.length].every(n=>n>=100&&n<=10000)||!(s.kerf>0&&s.kerf<=25)||!(s.trim>=0&&s.trim<Math.min(s.width,s.length)/2)||!(Number.isInteger(s.copies)&&s.copies>=1&&s.copies<=50))
      throw Error('Check sheet dimensions, trim, kerf and quantity.');
    const remnants=j.remnants.filter(r=>j.scope!=='pilot'&&j.records.some(t=>key(r)===key(t)&&String(t.lot).trim()&&t.lot===r.lot));
    if(remnants.length<j.remnants.length)holds.push('Unmatched remnants excluded. Check lot references.');
    if(measured && stock.rows.some(r=>r.reusedFrom) && j.scope==='all'){
      holds.unshift('Full-kit layout includes existing boards for comparison. Use Four extra panels for the order.');
    }
    const plan=PBCut.plan(selected,{...s,remnants});
    if(plan.oversize.length)holds.unshift('Oversize parts excluded from layout. Reconsider the seams before quoting.');
    return {model,manifest,stock,diff,rows,selected,plan,holds,measured,experimental:!!j.originalConfig,config:j.config,jobId:j.jobId,ref:j.ref,revision:j.revision};
  }
  function economics(row=[],qty=1){
    if(!Number.isInteger(qty)||qty<1||row.length!==9||Array.from({length:9},(_,i)=>row[i]).some(x=>!/^\d+(\.\d{1,2})?$/.test(x)||Number(x)>1e9)||!(Number(row[8])>0))return null;
    const cost=row.slice(0,8).reduce((a,b)=>a+Math.round(b*100),0)/100/qty,price=+row[8];
    return {cost,margin:100*(1-cost/price),target:Math.ceil(cost/0.6*100-1e-7)/100};
  }
  function snapshot(j,v){
    const {manifest,stock,holds,rows,model}=v;
    return {...j,status:status(j),release:false,record:{manifest,stock,holds,rows,hardware:SetKit.hardware(model).map(({name,id,quantity})=>({name,id,quantity}))}};
  }
  return {start,restore,cycle,trial,calculate,economics,snapshot,key,checks,expenses,reset,flag,status,construction,preview,reconfigure,surfaces,patterns};
})();
