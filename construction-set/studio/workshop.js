/* Local-only review. Private job files stay separate from saved customer designs. */
globalThis.PBWorkshop=(()=>{
  'use strict';
  const el=(tag,value,cls)=>{const e=document.createElement(tag);if(value!=null)e.textContent=value;if(cls)e.className=cls;return e;};
  const fmt=n=>Number.isFinite(n)?Number(n.toFixed(3)):'—';
  const size=s=>[s.w,s.h,s.d].map(fmt).join(' × ');
  const name=p=>Plybox.stockName(p.finish)+' · '+p.thickness+' mm';
  const roles={B:'Base',T:'Top',M:'Middle',U:'Outer upright',D:'Divider'};
  const scopes={all:'Full kit',upgrade:'Four extra panels',replace:'Replacement parts',pilot:'17-blank pilot'};
  const sections=['Job','Construction','Materials','Production','Cutting','Delivery','Costs','Documents'];
  const from=(tag,cls,...children)=>{const e=el(tag,null,cls);e.append(...children);return e;};
  const row=(...x)=>from('div','wr-row',...x);
  const info=s=>el('p',s),h=s=>el('h3',s);
  const button=(label,fn,cls)=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b;};
  const table=(heads,rows)=>SetKit.table(heads,rows);
  const val=(label,value)=>from('div','wr-metric',el('small',label),el('strong',value));
  const summary=(...cells)=>from('div','wr-metrics',...cells);
  const opt=(title,items,selected,fn)=>{
    const input=el('select');
    for(const [key,label] of Object.entries(items))input.add(new Option(label,key));
    input.value=selected;input.onchange=()=>fn(input.value);
    return from('label','wr-input',el('span',title),input);
  };
  function field(label,r,k,text=false){
    const input=el('input');input.type=text?'text':'number';input.maxLength=100;
    if(!text){input.min='0';input.step='any';}
    input.value=r[k]??'';
    input.oninput=()=>{r[k]=input.value;};
    return from('label','wr-input',el('span',label),input);
  }
  function check(label,yes,fn){
    const input=el('input');input.type='checkbox';input.checked=!!yes;input.onchange=()=>fn(input.checked);
    return from('label','wr-check',input,el('span',label));
  }
  function save(data,type,file){
    const a=el('a'),url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=file;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  function csv(rows){
    const escape=x=>{const s=String(x??'');return '"'+((typeof x==='string'&&/^\s*[=+@-]/.test(s)?"'":'')+s).replaceAll('"','""')+'"';};
    return '\uFEFF'+rows.map(r=>r.map(escape).join(',')).join('\r\n');
  }
  const newID=()=>'PB-'+Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
  function constructionEditor(content,j,apply){
    const J=PBJob,original=j.originalConfig||j.config,source=J.construction(original);
    const inputs={},preview=el('div',null,'wr-preview'),message=el('p',null,'wr-decision');
    const applyButton=button('Apply to job',()=>apply(draft),'wr-primary');
    const discard=button('Discard changes',()=>load(j.config));
    let draft,dirty=false;
    function select(key,label,choices){
      const field=opt(label,choices,'',value=>{
        if(key==='thickness')draft.thickness=+value;
        else{
          if(key==='seam')draft.seam=value;
          else if(value)draft.seams[key]=value;
          else delete draft.seams[key];
          draft.legacy=false;
          if(inputs.legacy)inputs.legacy.checked=false;
        }
        refresh();
      });
      inputs[key]=field.querySelector('select');
      inputs[key].id='wr-'+(Object.hasOwn(J.surfaces,key)?'seam-':'')+key;
      return field;
    }
    const settings=from('div','wr-settings',
      row(select('thickness','Nominal plywood thickness',Object.fromEntries(SetModel.nominalThicknesses.map(n=>[n,n+' mm']))),
        select('seam','Horizontal panels',{continuous:J.patterns.continuous,perBay:J.patterns.perBay})),
      info('Use Materials for measured stock. Each surface follows the horizontal setting unless you choose a different pattern.'),
      from('div','wr-surfaces',...Object.entries(J.surfaces).map(([k,title])=>select(k,title,{'':'Follow horizontal setting',...J.patterns}))));
    if(source.legacy){
      const legacy=check('Keep the saved automatic splits for long panels',false,yes=>{
        draft.legacy=yes;
        if(yes){
          draft.seam=source.seam;draft.seams=structuredClone(source.seams);
          inputs.seam.value=source.seam;
          for(const k of Object.keys(J.surfaces))inputs[k].value=source.seams[k]||'';
        }
        refresh();
      });
      inputs.legacy=legacy.querySelector('input');
      settings.append(legacy,info('Changing any pattern switches to explicit splits. Rechecking this box restores the original horizontal settings.'));
    }
    const brace=check('Include C04 cable X · prototype',false,yes=>{draft.brace=yes;refresh();});
    inputs.brace=brace.querySelector('input');inputs.brace.id='wr-brace';
    settings.append(brace,message);
    message.setAttribute('aria-live','polite');
    content.append(h('Construction · experimental'),
      info('These changes affect only this private job. The Studio design, shared links and customer guide price stay unchanged. No production release.'),
      from('div','wr-construction',settings,preview),
      info('Applying starts a new issue for one full kit. It clears stock measurements, remnants, replacement selections, costs, delivery quotes, supplier details, checks and notes.'+
        (j.baseline?' It also ends the starter reuse trial.':'')+' Save the current job before editing to keep that record.'),
      row(applyButton,discard,...(j.originalConfig?[button('Restore original settings',()=>load(original))]:[])));
    function load(config){
      draft=J.construction(config);
      inputs.thickness.value=String(draft.thickness);inputs.seam.value=draft.seam;
      for(const k of Object.keys(J.surfaces))inputs[k].value=draft.seams[k]||'';
      inputs.brace.checked=draft.brace;
      if(inputs.legacy)inputs.legacy.checked=draft.legacy;
      refresh();
    }
    function refresh(){
      const {model:m,changed,conflict}=J.preview(j,draft);
      dirty=changed;discard.disabled=!dirty;applyButton.disabled=!dirty||!!conflict;
      message.className='wr-decision'+(conflict?' wr-blocked':'');
      message.textContent=conflict||(m.brace
        ? 'Four corner brackets and two cables · '+fmt(m.brace.eyeSpan)+' mm nominal eye centres. Quote separately and check on a sample.'
        : 'Without C04. Review stability and restraint before manufacture. '+(m.braceLimit||(m.counts.backs?'Back panels occupy the rear opening.':'')));
      const horizontal=m.panels.filter(p=>p.kind==='horizontal');
      const lines=Object.entries(J.surfaces).map(([k,label])=>{
        const quantities=new Map();
        for(const p of horizontal)if(p.surface===k)quantities.set(p.length,(quantities.get(p.length)||0)+1);
        return [label,[...quantities].map(([length,n])=>n+' × '+fmt(length)).join(' · ')||'—'];
      });
      const view=m.brace?.run===1?'Front':'Rear';
      preview.replaceChildren(el('strong',(dirty?'Draft':'Current job')+' · '+view.toLowerCase()+' view'),
        SetKit.project(m,view,{brace:'active'}),
        el('strong',size({...m.size,d:m.brace?.installedDepth??m.size.d})+' mm nominal'),
        table(['Surface','Qty × length (mm)'],lines),
        info(m.panels.length+' panels · '+m.fittings.seamKits+' horizontal seams · '+m.feet.length+' feet'));
      if(m.fittings.seamKits)preview.append(info('Seams meet over shared uprights. Verify the separate joint and any individual panel finishes.'));
      if(m.delivery?.review)preview.append(info('Review lengths and access in Delivery before quoting.'));
    }
    load(j.config);
    return ()=>dirty;
  }
  function open(config,validate){
    const J=PBJob;
    let j=J.start(config,newID()),page='Job',index=0,selector=0;
    const dialog=el('dialog',null,'wr'),content=el('section',null,'wr-body'),nav=el('nav'),sub=el('small'),err=el('p',null,'wr-error');
    dialog.setAttribute('aria-label','Workshop review');err.setAttribute('role','alert');
    const file=el('input');file.type='file';file.accept='.json';file.hidden=true;
    const prefix=()=>j.jobId+'-r'+j.revision;
    function record(){
      if(unapplied())return;
      try{const v=J.calculate(j);save(JSON.stringify(J.snapshot(j,v),null,2),'application/json',prefix()+'-private.json');}
      catch(e){warn(e.message);}
    }
    file.onchange=async()=>{
      try{
        const f=file.files[0];if(!f)return;
        if(f.size>16000000)throw Error('Maximum file size is 16 MB.');
        const data=JSON.parse(await f.text());
        const imported=data.product==='PLYBOX Construction Set'&&data.version===2&&validate(data.design)?
          J.start(SetModel.readSaved(data.design),newID()):J.restore(data,validate);
        pending=()=>false;j=imported;index=selector=0;render('Job');
      }catch{warn('Check the file. Use an R03 or R04 job or a Studio version 2 design.');}finally{file.value='';}
    };
    function warn(s){err.textContent=s;content.scrollTop=0;}
    function go(text,section){return button(text,()=>render(section),'wr-primary');}
    function update(){J.reset(j);j.costs={};index=0;render(page);}
    let pending=()=>false;
    function unapplied(){
      if(!pending())return false;
      warn(page==='Construction'?'Apply or discard your construction changes first.':'Apply measurements or recalculate before saving or changing tabs.');return true;
    }
    const close=button('Close',()=>dialog.close());
    dialog.append(from('header','wr-head',from('div','wr-brand',el('b','PLYBOX'),el('strong','Workshop'),sub),
      row(button('Open file',()=>!unapplied()&&file.click()),button('Save job',record,'wr-primary'),close)),nav,err,content,file);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);
    function render(next){
      if(unapplied())return;pending=()=>false;page=next;err.textContent='';content.replaceChildren();content.scrollTop=0;
      sub.textContent=prefix()+'   /   R04 · '+(j.originalConfig?'Experimental':'Private')+' · No production release';
      nav.replaceChildren(...sections.map(s=>{
        const b=button(s,()=>render(s),s===page?'active':'');
        if(s===page)b.setAttribute('aria-current','page');
        return b;
      }));
      nav.querySelector('.active').scrollIntoView({block:'nearest',inline:'nearest'});
      let v;
      try{v=J.calculate(j);}catch(e){
        content.append(h('Check the job'),info(e.message),button('Reset cutting inputs',()=>{j.settings=J.start(j.config,j.jobId).settings;j.remnants=[];j.scope='all';update();}));
        return;
      }
      const {model:m,stock:t,manifest:a,plan:p,diff}=v;
      const {access,longest}=SetKit.deliverySummary(m);
      const down=(label,suffix,rows)=>button(label,()=>!unapplied()&&save(csv(rows.map((r,i)=>[...(i?[j.jobId,j.revision,j.ref,J.status(j),access,longest]:['Job','Issue','Design','R04 status','Delivery access','Longest panel']),...r])),'text/csv;charset=utf-8',prefix()+'-'+suffix+'.csv'));
      const holds=()=>from('ul','wr-holds',...v.holds.map(s=>el('li',s)));
      const isTrial=J.trial(m);
      const scope=()=>opt('Parts to nest',{all:scopes.all,...(diff?{upgrade:scopes.upgrade}:{}),replace:scopes.replace,...(isTrial&&m.tiers===2?{pilot:scopes.pilot}:{})},j.scope,k=>{if(!unapplied()){j.scope=k;update();}});
      const partData=[['Part mark','Position','Role','Pattern','L','W','Nominal','Measured','Finish','Face','Grain','Lot','Basis'],
        ...v.rows.map(r=>[r.id,r.slot,roles[r.role]||r.name,r.pattern,r.length,r.width,r.thickness,r.measured??'',r.finish,r.face,r.grain,r.lot,v.measured?'Proposed':'Nominal'])];
      const features=[['Part mark','Face','U','V','Feature','Ø envelope','Depth','State','Status','Basis'],...a.features.map(f=>[f.part,f.face,f.u,f.v,f.label,f.diameter,f.depth,f.state,f.status,'Nominal only'])];
      const datum='Nominal features only. Horizontal U runs from left and V from the front-run edge. Upright U runs from the front-run edge and V from the bottom. Door and back U runs from left and V from bottom, viewed in the front-run direction. Confirm pilots on samples.';
      const view=from('div','wr-view',SetKit.project(m,'Front'));
      const heading=from('div','wr-intro',el('small',j.ref+'   /   '+j.stage),el('h2',j.config.name||'Construction set'),
        info(size({...m.size,d:m.brace?.installedDepth??m.size.d})+' mm nominal installed · '+m.panels.length+' panels'),
        el('b',J.status(j),'wr-flag'));
      if(page==='Job'){
        content.append(from('div','wr-hero',heading,view),summary(val('Blank formats',new Set(a.parts.map(r=>[r.length,r.width,r.thickness,r.finish].join())).size),
          val('Machining patterns',new Set(a.parts.map(r=>r.pattern)).size),val('Features incl. holds',a.features.length),val('Review items',v.holds.length)));
        if(j.originalConfig)content.append(info('Experimental job issue · original design '+SetEnquiry.designId(j.originalConfig)+'. Use Construction to restore its settings.'));
        if(j.config.brace==='C04'&&!m.brace)content.append(el('p','C04 requested but incompatible. No cable kit is included. Resolve the conflict in Construction.','wr-decision wr-blocked'));
        content.append(row(go('Review construction','Construction'),go('Check delivery','Delivery')));
        if(isTrial){
          content.append(h('Two-bay reuse trial'),info('Keep the marked top. Add one middle with six shared inserts, three uprights, 12 connectors, four C04 inserts and four plugs. Exchange both cable assemblies. Store the original pair.'),
            row(button(m.tiers===1?'Add a second tier':'Return to starter',()=>{
              try{j=J.cycle(j);index=selector=0;render('Job');}catch(e){warn(e.message);}
            },'wr-primary'),
            el('strong',fmt(m.brace.eyeSpan)+' mm between eyes · verify on sample')));
          if(diff)content.append(down('Extension schedule CSV','extension',[
            ['Item','Keep','Add','Store','Note'],
            ...a.parts.map(r=>{const kept=diff.kept.some(k=>k.id===r.id);return [r.id,Number(kept),Number(!kept),0,roles[r.role]+' · '+r.pattern];}),
            ['Frame connectors',12,12,0,'Reuse existing captive screws'],['Blind inserts',12,0,0,'Remain in base and top'],['Through inserts',0,6,0,'Middle only'],
            ['Rubber feet with bolts and inserts',6,0,0,'Base remains intact'],['C04 bracket assemblies',4,0,0,'Keep matched pivot and collar sets on their diagonals'],
            ['C04 screws',8,0,0,'Verify engagement'],['C04 inserts',8,4,0,'HOLD · factory fit on end panels'],['C04 plugs',0,4,0,'Unused positions'],
            ['Short cables',0,0,2,'Save for return'],['Long cables',0,2,0,'Measure eye centres on the squared frame']
          ]),info(diff.kept.length+' nominal matches · '+diff.added.length+' new · '+diff.removed.length+' set aside. Eight original C04 seats must be factory fitted.'),
            table(['Mark','Role','Decision','Studio position'],a.parts.map(r=>[r.id,roles[r.role],diff.kept.some(k=>k.id===r.id)?(r.role==='T'?'Raise 414 mm nominal':'Keep'):'Add',r.slot])));
        }
        content.append(h('Job record'),info('Save job downloads a private file with costs, delivery quotes and inspection notes. Reopen it here to continue. Closing this workspace discards unsaved entries. Studio designs and public links stay unchanged.'),
          row(go('Review stock','Materials'),button('New issue',()=>{j.revision++;J.reset(j);render('Job');})),h('Review before manufacture'),holds());
      }else if(page==='Construction'){
        pending=constructionEditor(content,j,draft=>{
          try{
            const next=J.reconfigure(j,draft,validate);
            J.calculate(next);
            j=next;index=selector=0;pending=()=>false;render('Job');
          }catch(e){warn(e.message);}
        });
      }else if(page==='Delivery'){
        PBTransport.render(content,j.config,j.deliveryQuotes);
      }else if(page==='Materials'){
        content.append(h('Finished stock · mm'),info('Measure all corners and centre after pressing. Working thickness includes both skins. Enter shop tolerances as ± mm. Applying changes clears cost entries and checks.'),
          el('strong',j.baseline?'Extension · preserve recorded starter interfaces':'New build'));
        const draft=structuredClone(j.records);let policy=j.policy;
        pending=()=>JSON.stringify(draft)!==JSON.stringify(j.records)||policy!==j.policy;
        if(!j.baseline)content.append(opt('Dimension rule',{standard:'Standard · keep clear openings',fixed:'Bespoke · keep outer envelope'},policy,x=>policy=x));
        for(const r of draft)content.append(h(name(r)),row(...['Lot reference','Minimum','Working','Maximum','Cut ±','Bore ±','Face A skin','Face B skin'].map((label,i)=>field(label,r,['lot','min','working','max','cutTol','boreTol','faceA','faceB'][i],!i))));
        content.append(button('Apply measurements',()=>{j.records=draft;j.policy=policy;update();},'wr-primary'),
          h(t.supported?'Proposed fit · mm':'Nominal schedule retained'));
        if(t.supported)content.append(summary(val('Installed',size(t.size)),val('Clear opening',fmt(t.openings.w)+' × '+fmt(t.openings.h)),val('Blind cover',fmt(t.blindCover)),val('Opposing tip gap',fmt(t.tipGap))),
          info('Insert axes X · '+t.axes.map(fmt).join(' / ')+' mm. Confirm 5 mm setback from the access face and both mating boards.'),
          info('Axis variation ± '+fmt(t.axisTolerance)+' mm'+(Number.isFinite(t.eyeSpan)?' · projected cable eye span '+fmt(t.eyeSpan)+' mm · verify before ordering':'')),
          info('Estimated variation W / H / D · ± '+[t.tolerances.w,t.tolerances.h,t.tolerances.d].map(fmt).join(' / ')+' mm. '+Object.entries(t.gaps).map(([k,n])=>k+' gap '+fmt(n)).join(' · ')));
        content.append(holds(),go('Check components','Production'));
      }else if(page==='Production'){
        content.append(h(v.measured?'Proposed measured blanks':'Nominal blanks'),info('The schedule lists the full design. Cutting filters it by scope. L follows the grain. Use the part mark and issue together. Mark the concealed face and front edge.'),row(scope(),down('Parts CSV','parts',partData)));
        if(j.scope==='replace')content.append(info('Select replacement parts to nest. Verify the original job issue before ordering.'),from('div','wr-select',...a.parts.map(r=>check(r.id+' · '+r.name,j.selected.includes(r.id),yes=>{
          j.selected=yes?[...j.selected,r.id]:j.selected.filter(id=>id!==r.id);update();}))));
        content.append(table(partData[0],partData.slice(1)),h('Nominal feature register'),info(datum),
          row(opt('Select a part',Object.fromEntries(a.parts.map((r,i)=>[i,r.id+' · '+r.name])),selector,x=>{selector=+x;render(page);}),down('All features CSV','features',features)),
          table(features[0],features.slice(1).filter(r=>r[0]===a.parts[selector]?.id)),holds(),go('Plan the cut','Cutting'));
      }else if(page==='Cutting'){
        const d={...j.settings};
        pending=()=>Object.keys(d).some(k=>String(d[k])!==String(j.settings[k]));
        content.append(h('Batch layout'),row(scope(),...Object.keys(d).map(k=>field(k==='copies'?'Quantity':k+' mm',d,k)),button('Recalculate',()=>{
          pending=()=>false;j.settings=Object.fromEntries(Object.entries(d).map(([k,v])=>[k,v===''?NaN:+v]));update();},'wr-primary')),
          info((j.scope==='pilot'?'Nominal prototype · 9 frame parts + 4 bedside blanks + 4 P01 samples':v.measured?'Proposed measured blanks':'Nominal simulation')+' · '+p.partCount+' parts. Dimensions in mm. X follows grain from left, Y down from top.'),
          summary(val('New sheets',p.newSheets),val('Remnants used',p.usedRemnants),val('Gross yield',p.grossPct+'%'),val('Trimmed yield',p.usablePct+'%')),
          info('Net '+fmt(p.netM2)+' m² · recoverable '+fmt(p.remnantM2)+' m² · trim, kerf and scrap '+fmt(p.scrapM2)+' m² · longest '+p.longest+' mm'),
          info(p.rips+' rips · '+p.crosscuts+' crosscuts · '+p.trimCuts+' edge trims. Recoverable rectangles start at 250 × 120 mm. Verify saw sequence, edge margins and defects.'));
        if(!p.partCount)content.append(go('Select parts first','Production'));
        if(p.oversize.length)content.append(info('Layout incomplete · '+p.oversize.length+' oversize parts. Review sheet size and seams.'));
        if(p.sheets.length){
          const s=p.sheets[index]||p.sheets[0];
          content.append(row(opt('Sheet',Object.fromEntries(p.sheets.map((s,i)=>[i,(i+1)+' · '+name(s)+' · '+s.grossPct+'% '+(s.remnantId||'')])),index,x=>{if(!unapplied()){index=+x;render(page);}}),
            down('Saw sequence CSV','saw',[['Sheet','Material','Source','Order','Cut','X1','Y1','X2','Y2','Length','Part','Copy'],...p.sheets.flatMap((s,i)=>s.operations.map((o,k)=>[i+1,name(s),s.remnantId||'New',k+1,o.type,o.x,o.y,o.x2,o.y2,o.length,o.id,o.copy]))]),
            down('Layout CSV','layout',[['Sheet','Material','Part','Copy','X','Y','Along','Across'],...p.sheets.flatMap((s,i)=>s.cuts.map(c=>[i+1,name(s),c.id,c.copy,c.x,c.y,c.width,c.height]))])),
            sheet(s),table(['Ref','Part','Copy','Along','Across','X','Y'],s.cuts.map((c,i)=>[i+1,c.id,c.copy,c.width,c.height,c.x,c.y])));
        }
        content.append(h('Available remnants'),info('Enter verified usable dimensions after squaring. Match the finish, gauge and lot recorded in Materials. No extra trim is deducted. Check before reuse.'));
        const r={id:'',length:'',width:'',lot:''};let source=j.records[0];
        content.append(row(opt('Stock',Object.fromEntries(j.records.map((r,i)=>[i,name(r)])),0,i=>source=j.records[i]),field('Remnant ID',r,'id',true),field('Lot',r,'lot',true),field('Along',r,'length'),field('Across',r,'width'),button('Add remnant',()=>{
          if(unapplied())return;
          if(!r.id.trim()||!r.lot.trim()||r.lot!==source.lot||j.remnants.length>=100||j.remnants.some(x=>x.id===r.id)||![+r.length,+r.width].every(n=>n>0&&n<=10000))return warn('Use a unique ID, matching nonempty lot and positive dimensions.');
          j.remnants.push({...r,finish:source.finish,thickness:source.thickness,length:+r.length,width:+r.width});update();})));
        for(const r of j.remnants)content.append(row(info(r.id+' · '+name(r)+' · '+r.length+' × '+r.width+' · '+r.lot+(p.sheets.some(s=>s.remnantId===r.id)?' · used':' · unused')),button('Remove',()=>{if(unapplied())return;j.remnants.splice(j.remnants.indexOf(r),1);update();})));
        content.append(go('Review costs','Costs'));
      }else if(page==='Costs'){
        content.append(h('Batch comparison · '+scopes[j.scope]),info('Each batch starts with fresh sheets. The current layout can also use verified remnants. Orders over 10,000 blanks require a smaller batch.'));
        if(!v.selected.length){content.append(go('Select parts first','Production'));return;}
        const compare=[1,10,50].map(copies=>{
          try{
            const b=PBCut.plan(v.selected,{...j.settings,copies});
            return [copies,b.oversize.length?'Incomplete':b.newSheets,b.grossPct+'%',b.rips,b.crosscuts,fmt(b.scrapM2)];
          }catch(e){return [copies,'Review batch size','—','—','—','—','—'];}
        });
        content.append(table(['Qty','Sheets','Gross yield','Rips','Crosscuts','Scrap m²'],compare),h('Private quotation · GBP excluding VAT'),
          info('Measure and confirm each stock lot before quoting. A price shown here is a private scenario.'),info('Enter actual totals for this batch, then the net selling price for one unit. Include delivery once. Use 0 for confirmed zero costs. A blank means the quote is incomplete.'));
        const qty=p.copies,r=j.costs[qty]??=Array(9).fill('');
        const result=el('div');
        const refresh=()=>{
          const e=J.economics(r,qty);
          result.replaceChildren(...(p.oversize.length?[info('Incomplete layout. Resolve oversize blanks first.')]:e?
            [summary(val('Cost per unit','£'+e.cost.toFixed(2)),val('Gross margin',e.margin.toFixed(2)+'%'),val('Price for 40%','£'+e.target.toFixed(2))),
             info(e.margin+1e-8>=40?'Meets the proposed gross margin target.':'Below the proposed 40% gross margin target. Review the quote.')]
            :[info('Pending a positive selling price and all eight costs. Studio prices stay unchanged.')]));
        };
        const fields=row(...[...J.expenses,'Net sale per unit'].map((n,i)=>field(n,r,i)));
        fields.addEventListener('input',refresh);refresh();
        content.append(row(opt('Batch quantity',Object.fromEntries([...new Set([1,10,50,qty])].map(n=>[n,n+' × '+scopes[j.scope]])),qty,n=>{
          if(v.selected.length*n>PBCut.maxParts)return warn('Batch exceeds 10,000 blanks.');
          j.settings.copies=+n;index=0;render(page);}),field('Supplier reference',j,'source',true)),fields,result,
          info('Gross margin is based on entered figures. Overheads and unquoted services can reduce actual profit. Only the private job file contains your costs.'),go('Prepare documents','Documents'));
      }else{
        const full=()=>J.calculate({...j,scope:'all',settings:{...j.settings,copies:1},remnants:[]});
        const hardware=SetKit.hardware(m);
        const rfq=[['Scope','Item','Unit','Qty 1 ex VAT','Qty 10 ex VAT','Qty 50 ex VAT','Supplier notes'],
          ...[...J.expenses,'C04 separate option where fitted','Freight if excluded above','Total excluding options','Lead time','Stock and machining assumptions'].map((x,i)=>['Full kit',i===4?'Fittings excluding C04':i===6?'Packing and delivery if included':x,i===11?'weeks':i===12?'notes':'GBP per batch','','','','']),
          ['Delivery',m.restrictedAccess?'Restricted access flagged. Confirm route, packed sizes and handling.':'Confirm route, packed sizes and handling.','confirm','','','',''],
          ['Delivery','Longest nominal panel',m.delivery.longest+' mm','','','',''],
          ...v.holds.map(s=>['Review',s,'confirm','','','',''])];
        content.append(h('Supplier documents'),info('PDFs and the RFQ describe one complete design. Batch layouts and saw sequences in Cutting follow the selected scope. Use Print and choose Save as PDF.'),
          row(button('Two-page brief',()=>PBBrief.print(full()),'wr-primary'),button('Detailed pack',()=>SetKit.printSpec(m,j.config,true,{...full(),drawSheet:(s,i)=>from('div','wr-print-sheet',h('Sheet '+(i+1)+' · '+name(s)),sheet(s),table(['Ref','Mark','L','W','X','Y'],s.cuts.map((c,k)=>[k+1,c.id,c.width,c.height,c.x,c.y])))})),
          down('Fittings CSV','fittings',[['Item','Fitting','Per kit'],...hardware.map(x=>[x.id,x.name,x.quantity])]),down('Quote request CSV','request',rfq)),
          h('Current cutting scope · '+scopes[j.scope]),info(p.copies+' × '+v.selected.length+' blanks. Exports include the job number and issue. Do not send your private file to suppliers.'),
          row(go('Layout and saw CSV','Cutting'),go('Parts and features','Production')),h('Workshop record'),
          row(opt('Stage',Object.fromEntries(['Review','Sample requested','Sample inspected'].map(s=>[s,s])),j.stage,s=>j.stage=s)),
          ...J.checks.map((s,i)=>check(s,j.checks[i],yes=>j.checks[i]=yes)));
        const note=el('textarea');note.maxLength=2000;note.value=j.notes;note.rows=4;note.oninput=()=>j.notes=note.value;
        content.append(from('label','wr-input',el('span','Inspection notes · private'),note),
          info('These checks document the trial. A separate engineering and workshop sign-off is still required.'),holds(),button('Save private job',record,'wr-primary'));
      }
    }
    render('Job');dialog.showModal();
  }
  function sheet(s){
    const svg=(tag,attr)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [k,v] of Object.entries(attr))e.setAttribute(k,v);return e;};
    const g=svg('svg',{viewBox:[0,0,s.length,s.width].join(' '),class:'wr-sheet',role:'img','aria-label':'Sheet references correspond to the table. Green areas are potential remnants.'});
    function rect(x,y,width,height,fill){g.append(svg('rect',{x,y,width,height,fill,stroke:'#7c7265','stroke-width':1}));}
    rect(0,0,s.length,s.width,'#eeeae3');
    for(const r of s.free)if(r.reusable)rect(r.x,r.y,r.w,r.h,'#c2d4c6');
    s.cuts.forEach((c,i)=>{
      rect(c.x,c.y,c.width,c.height,i%2?'#e9cfaa':'#f3dfc0');
      const txt=svg('text',{x:c.x+c.width/2,y:c.y+c.height/2,'font-size':Math.min(s.length/36,c.width/3,c.height/2),
        'text-anchor':'middle','dominant-baseline':'middle',fill:'#282720'});
      txt.textContent=i+1;g.append(txt);
    });
    return from('div','wr-plot',g,info(s.length+' × '+s.width+' mm · grain → · green areas are potential remnants.'));
  }
  return {open};
})();
