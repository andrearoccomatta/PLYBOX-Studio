globalThis.PlyWorkshop = (() => {
  const {supplies,notes,processes,faceLayout}=PlyJoinery;
  const fmt=n=>Number(n.toFixed(1)).toString();
  const money=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n);
  function el(tag,txt,cls) {
    const e=document.createElement(tag);
    if(txt!==undefined)e.textContent=txt;
    if(cls)e.className=cls;
    return e;
  }
  function selector(title,options,value,change) {
    const label=el('label',title,'row'),select=el('select');
    for(const [v,name] of options)select.add(new Option(name,v));
    select.value=value;select.onchange=()=>change(select.value);label.append(select);return label;
  }
  function button(name,fn){
    const b=el('button',name,'quiet bordered');b.type='button';b.onclick=fn;return b;
  }
  function table(headings){
    const t=el('table');const row=t.createTHead().insertRow();
    headings.forEach(h=>row.append(el('th',h)));t.createTBody();return t;
  }
  function blocked(root,issues) {
    if(!issues.length)return false;
    root.append(el('h3','Custom construction detail needed'),...issues.map(s=>el('p',s,'kit-warning')));
    return true;
  }
  function exportRows(rows,name,download){
    const csv=rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
    download(csv,'text/csv;charset=utf-8',name+'.csv');
  }
  const details={
    connector:['Frame screws','The top and base use the same screw positions along every side and divider. Fit one near each end, with intermediate screws when the spacing would exceed 320 mm. On a backed cabinet, the rear screws pass through the back into the uprights.'],
    brace:['Corner-to-corner tie rods','The kit uses smooth Ø4 mm rods with 16 mm of M4 × 0.7 thread at each end. Slip a matching pair of corner shoes over each rod. Fit a washer and locking nut outside each lug. Clamp the cabinet square and attach each shoe to the rear edges of its two meeting panels. Work between opposite nuts to take up slack while keeping the diagonals equal. Two threads should show beyond each nut. The rods pass clear of each other at the centre.'],
    pin:['Shelf supports','Four stopped steel pins carry each shelf. The shelf is cut 3 mm narrower than the bay, leaving 1.5 mm per side. Neighbouring bays use staggered bores so the blind holes in a shared divider stay apart. Fit the pins before sliding in the shelf.'],
    insert:['Screw-on feet','Install one M6 × 13 mm insert in the underside of the base at each marked centre. Pass an M6 button-head screw up through the steel seat of the foot. Select its length on the actual foot: target 8–10 mm of thread past the seat into the insert, with clearance at the end. The head must sit inside the recess.'],
    cup:['Inset doors','Hang each door on the left using two unsprung Blum 70T3750.TL inset hinges and matching 0 mm plates. Use the rear cup centres and the hinge jig. Set the closed front 5 mm behind the cabinet front with a 3 mm perimeter reveal. Check door weight against the hinge chart and test the swing with the shelves installed.'],
    latch:['Magnetic push latch','Under the top at the free edge of each door, fit a 90 × 32 × 18 mm plywood packer and long inline adapter. Centre their width on the adapter reference. Align their front ends and transfer the two fixing holes from the actual adapter. Insert the magnetic TIP-ON. Transfer the supplied screw-on catch to the inside face of the door using the Blum template. Allow at least 3.1 mm at the plunger for activation. Press the door until it catches, then press again to release it. Check that the shelf clears the door throughout the stroke.']
  };
  const applicableJoints=counts=>Object.keys(details).filter(k=>counts[k==='cup'?'hinge':k]);
  const bracing=design=>design.plans.values().next().value.fittings.find(f=>f.style==='brace');
  const rodSize=b=>'Ø4 × '+fmt(b.cutLength)+' mm overall · lug centres '+fmt(b.span)+' mm apart';
  const itemName=(id,brace)=>id==='brace'&&brace?supplies[id][0]+' · '+rodSize(brace):supplies[id][0];
  function cornerSpec(b){
    const angle=fmt(Math.atan2(Math.abs(b.dy),b.dx)*180/Math.PI);
    return 'Shoe fabrication · The rod runs at '+angle+'° to the horizontal. Set the 2 mm steel lug square to it. Centre its Ø4.5 mm bore on the opening corner, 6.5 mm behind the plywood for one pair and 12 mm for the other. Give each 2 mm base plate two Ø4.5 mm clearance holes, 12 mm from the opening corner along each adjoining panel and centred on its thickness. Supply the shoes and threaded rods ready to fit.';
  }
  function topFixingPlan(design){
    const [kit,plan]=design.plans.entries().next().value;
    const top=kit.pieces.find(p=>p.panel==='top');
    const posts=kit.pieces.filter(p=>p.label==='Side'||p.label==='Divider');
    const heads=plan.holes.filter(op=>op.panel==='top'&&op.face==='yp'&&op.type==='connector');
    const scale=Math.min(404/top.sx,118/top.sz),w=top.sx*scale,h=top.sz*scale;
    const left=(460-w)/2,back=31,front=back+h;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    function add(tag,attrs,label){
      const n=document.createElementNS(svg.namespaceURI,tag);
      for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
      if(label)n.textContent=label;
      svg.append(n);
    }
    svg.setAttribute('viewBox','0 0 460 '+(front+26));svg.setAttribute('class','joint-drawing');
    svg.setAttribute('role','img');svg.setAttribute('aria-label','Top fixing plan with '+heads.length+' exposed heads aligned with the uprights, matching the base.');
    add('text',{x:left,y:back-9},'Rear');
    add('rect',{x:left,y:back,width:w,height:h,fill:'#e9d5b4',stroke:'#776955'});
    for(const post of posts){
      const x=left+(post.x-top.x+top.sx/2)*scale;
      const postBack=front-(top.z+top.sz/2-post.z+post.sz/2)*scale;
      add('line',{x1:x,y1:postBack,x2:x,y2:front,stroke:'#777560','stroke-dasharray':'3 3'});
    }
    for(const head of heads)add('circle',{cx:left+head.u*scale,cy:front-head.v*scale,r:2.6,fill:'#393b35'});
    add('text',{x:left,y:front+17},'Front');
    return svg;
  }
  function hardware(root,design,prices,sheetTotal,download,print){
    const custom=blocked(root,design.issues);
    const {counts}=design;
    const brace=bracing(design);
    const detail=el('div'), choices=custom?Object.keys(details).filter(k=>k!=='brace'||brace):applicableJoints(counts);
    function show(key) {
      detail.replaceChildren(PlyJointDetails.create(key,{brace}));
      if(key==='brace'&&brace)detail.append(el('p','Two rods per module · '+rodSize(brace),'kit-instruction'));
      detail.append(el('p',details[key][1],'kit-caption'));
      if(key==='brace'&&brace){
        const shop=el('details',undefined,'jd-plan');shop.append(el('summary','Corner shoe fabrication'),el('p',cornerSpec(brace)));detail.append(shop);
      }
      if(key==='connector'){
        const plan=el('details',undefined,'jd-plan');plan.append(el('summary','Top and base screw layout'),topFixingPlan(design));detail.append(plan);
      }
    }
    const initial=brace?'brace':'connector';
    root.append(selector(custom?'Reference joint for the 18 mm low cabinet':'Joint detail',choices.map(k=>[k,details[k][0]]),initial,show),detail);
    show(initial);
    if(custom)return;
    root.append(el('h3','Hardware for this design'),el('p','Quantities cover all modules. Unit prices are editable GBP budget allowances. Use supplier pack prices and round up when ordering.','kit-caption'));
    const t=table(['Hardware','Qty','£ each']),tot=el('strong',undefined,'kit-total');
    function refresh(){
      const total=Object.entries(counts).reduce((sum,[id,q])=>sum+q*prices[id],0);
      const complete=Object.keys(counts).every(id=>Number.isFinite(prices[id]));
      tot.textContent=complete?'Hardware allowance '+money(total)+(sheetTotal!==null?' · Sheets and hardware '+money(total+sheetTotal):''):'Enter a unit price for each fitting.';
    }
    for(const [id,[name,,url]] of Object.entries(supplies)){
      if(!counts[id])continue;
      const row=t.tBodies[0].insertRow(),cell=row.insertCell();
      if(url){const a=el('a',itemName(id,brace));a.href=url;a.target='_blank';a.rel='noopener';cell.append(a);}else cell.textContent=itemName(id,brace);
      row.insertCell().textContent=counts[id];const price=el('input');
      Object.assign(price,{type:'number',min:0,step:'.01',value:prices[id]??''});
      price.setAttribute('aria-label',name+' unit price in pounds');
      price.oninput=()=>{prices[id]=price.validity.valid&&price.value!==''?price.valueAsNumber:null;refresh();};
      row.insertCell().append(price);
    }
    root.append(t,tot,el('p','Add your sheet prices under Sheet layout for a combined allowance. Cutting, drilling, delivery and site-specific wall fixings are extra.','kit-caption'));
    refresh();
    root.append(button('Print workshop pack',print),button('Download hardware CSV',()=>exportRows([['Fitting','Quantity','Budget GBP each','Reference'],
      ...Object.entries(counts).map(([id,q])=>[itemName(id,brace),q,prices[id]??'',supplies[id][2]||''])],'hardware',download)));
    root.append(el('p','Workshop prototype. Trial the joints in the actual plywood, test the assembled cabinet and fit a restraint suited to the wall before use. No load rating has been established.','kit-caption'));
  }
  function markingMap(p,face,holes){
    const layout=faceLayout(p,face), canvas=el('canvas');canvas.width=1000;canvas.height=410;
    canvas.className='drill-map';canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label','Marking map for '+Plybox.panelName(p)+' '+Plybox.faceNames[face]+' face. Coordinates follow in the table.');
    const g=canvas.getContext('2d'),s=Math.min(830/layout.width,280/layout.height);
    const w=layout.width*s,h=layout.height*s,x=(1000-w)/2,y=(395-h)/2;
    g.fillStyle='#f7f5ed';g.fillRect(0,0,1000,410);
    g.fillStyle='#e1c7a2';g.fillRect(x,y,w,h);g.strokeStyle='#776955';g.strokeRect(x,y,w,h);
    g.font='19px sans-serif';g.fillStyle='#3c4137';g.fillText('U '+layout.u+' →',x,y+h+32);
    g.fillText('↑ V '+layout.v,x,y-13);
    holes.forEach((op,i)=>{
      const px=x+op.u*s,py=y+h-op.v*s;
      g.font='bold 16px sans-serif';
      if(op.type==='plate'){
        g.strokeStyle='#4b5a71';g.setLineDash([8,6]);g.beginPath();g.moveTo(x,py);g.lineTo(x+w,py);g.stroke();
        g.setLineDash([]);g.fillStyle='#4b5a71';g.fillText('Jig '+(i+1),x+8,py-5);
      }else{
        g.fillStyle='#ae4934';g.beginPath();g.arc(px,py,5,0,Math.PI*2);g.fill();
        g.fillText(String(i+1),px+6,py+(op.v>layout.height*.8?18:-6));
      }
    });
    return canvas;
  }
  function drilling(root,model,design,selectedId,download) {
    const custom=blocked(root,design.issues),brace=bracing(design);
    if(custom&&!brace)return;
    if(custom)root.append(el('h3','Rear brace layout for this design'),el('p','Provisional corner shoe centres for the open-back frame · '+rodSize(brace)+'. The full workshop pack requires the low-cabinet dimensions.','kit-caption'));
    if(brace&&!custom)root.append(el('p','Each corner shoe has two fixings. Select the rear edge of the top, base or either side to see its pilot centres.','kit-caption'));
    let mod=model.modulesList.find(m=>m.id===selectedId)||model.modulesList[0],panelId=brace?'left':'base',face=brace?'zn':'yn';
    const controls=el('div'),detail=el('div');
    root.append(el('p','Mark each part in its assembled orientation. U and V are millimetres from the named edges of that panel. The diagram is a locator, not a full-size template.','kit-caption'),controls,detail);
    function refresh(){
      controls.replaceChildren();detail.replaceChildren();
      if(model.modules>1)controls.append(selector('Module',model.modulesList.map((m,i)=>[m.id,'Module '+(i+1)]),mod.id,id=>{
        mod=model.modulesList.find(m=>m.id===id);refresh();
      }));
      const holes=design.plans.get(mod.kit).holes.filter(h=>!custom||h.type==='bracePilot'),boards=mod.kit.pieces.filter(p=>holes.some(h=>h.panel===p.panel));
      const part=boards.find(p=>p.panel===panelId)||boards[0];panelId=part.panel;
      controls.append(selector('Drilled panel',boards.map(p=>[p.panel,Plybox.panelName(p)]),panelId,id=>{panelId=id;refresh();}));
      const sides=[...new Set(holes.filter(h=>h.panel===panelId).map(h=>h.face))];
      if(!sides.includes(face))face=sides[0];
      controls.append(selector('Drilling face',sides.map(f=>[f,Plybox.faceNames[f]+(Plybox.broadFaces(part.grain).includes(f)?' face':' edge')]),face,f=>{face=f;refresh();}));
      const selected=holes.filter(h=>h.panel===panelId&&h.face===face),layout=faceLayout(part,face);
      detail.append(markingMap(part,face,selected));
      const t=table(['Mark','Operation','U '+layout.u,'V '+layout.v]);
      for(const [i,op] of selected.entries()){
        const row=t.tBodies[0].insertRow();
        for(const v of [i+1,processes[op.type],op.type==='plate'?'Jig':fmt(op.u),fmt(op.v)])row.insertCell().textContent=v;
      }
      detail.append(t);
      for(const k of new Set(selected.map(h=>h.type)))detail.append(el('p',notes[k],'kit-caption'));
    }
    refresh();
    if(custom)return;
    root.append(button('Download drilling CSV',()=>{
      const rows=[['Module','Panel','Entry face','Operation','U datum','U (mm)','V datum','V (mm)','Mating part','Method']];
      for(const [i,m] of model.modulesList.entries()){
        const pieces=new Map(m.kit.pieces.map(p=>[p.panel,p]));
        for(const op of design.plans.get(m.kit).holes){
          const p=pieces.get(op.panel),layout=faceLayout(p,op.face);
          rows.push([i+1,Plybox.panelName(p),Plybox.faceNames[op.face],processes[op.type],layout.u,
            op.type==='plate'?'Transfer with jig':fmt(op.u),layout.v,fmt(op.v),op.mate,notes[op.type]]);
        }
      }
      exportRows(rows,'drilling',download);
    }));
  }
  function printPack(root,model,design,name,prices){
    const pack=el('section',undefined,'shop-print');
    root.querySelector('.shop-print')?.remove();
    pack.append(el('h1',name),el('p','Workshop prototype · Cabinet '+[model.width,model.height,model.depth].join(' × ')+
      ' mm (W × H × D, including feet) · '+model.modules+' module(s) · '+(bracing(design)?'Corner tie rods, revision 5':'Screw-fixed frame, revision 4')));
    pack.append(PlyDrawing(model,name));
    pack.append(el('h2','Hardware for the whole design'));
    const bill=table(['Item','Qty','Budget each']);
    for(const [id,qty] of Object.entries(design.counts)){
      const row=bill.tBodies[0].insertRow();
      for(const v of [itemName(id,bracing(design)),qty,Number.isFinite(prices[id])?money(prices[id]):'-'])row.insertCell().textContent=v;
    }
    pack.append(bill);
    if(Object.keys(design.counts).every(id=>Number.isFinite(prices[id])))
      pack.append(el('p','Hardware allowance '+money(Object.entries(design.counts).reduce((total,[id,n])=>total+n*prices[id],0))+'. Plywood and machining are additional.'));
    pack.append(el('h2','Assembly'));
    pack.append(el('p','Mark the front, bottom and left edges before drilling. Trial blind holes in offcuts. Fit the feet, then fasten the base to the uprights from below. Clamp the top flush and start its screws. Compare both frame diagonals. '+(bracing(design)?'Fit the two rear tie rods and their corner shoes.':'Seat the back between the caps and fix it from behind.')+' Tighten the frame by hand, then fit the shelves, doors and wall restraint.'));
    pack.append(el('p','For predrilled parts, use a 4 mm hex key for the frame, the matching insert and foot drivers, a screwdriver, a square and a tape measure. For workshop preparation, use a matched Confirmat step bit, stopped blind-hole drills and the hinge jig.'));
    if(bracing(design))pack.append(el('p','Use a 7 mm spanner for the four M4 rod nuts.'));
    for(const key of applicableJoints(design.counts)){
      const section=el('section',undefined,'print-joint');
      section.append(el('h3',details[key][0]),PlyJointDetails.create(key,{print:true,brace:bracing(design)}),el('p',details[key][1]));pack.append(section);
      if(key==='brace')section.append(el('p',cornerSpec(bracing(design))));
      if(key==='connector')pack.append(el('h3','Top and base screw layout'),topFixingPlan(design));
    }
    pack.append(el('p','Check the physical sample, tool access, hardware fit, stability and intended loads before manufacture. The hardware allowances exclude cutting, drilling, delivery and wall-specific fixings.'));
    pack.append(el('h2','Drilling methods'));
    for(const k of new Set([...design.plans.values()].flatMap(plan=>plan.holes.map(h=>h.type))))
      pack.append(el('p',processes[k]+' — '+notes[k]));
    for(const kit of model.kits){
      const mods=model.modulesList.map((m,i)=>m.kit===kit?i+1:null).filter(n=>n!==null);
      pack.append(el('h2','Panel schedule · Module '+mods.join(', ')),el('p','Make one set per listed module. Dimensions are length along the face grain × width × thickness, in mm.'));
      const cuts=table(['Panel','Cut size (mm)','Broad faces']);
      for(const p of kit.pieces.filter(p=>p.panel)){
        const row=cuts.tBodies[0].insertRow();
        for(const v of [Plybox.panelName(p),Plybox.partSize(p).join(' × '),Plybox.finishSpec(p).description])row.insertCell().textContent=v;
      }
      pack.append(cuts);
      for(const p of kit.pieces.filter(p=>p.panel)){
        const ops=design.plans.get(kit).holes.filter(op=>op.panel===p.panel);
        if(!ops.length)continue;
        pack.append(el('h3',Plybox.panelName(p)+' · Module '+mods.join(', ')));
        for(const face of new Set(ops.map(op=>op.face))){
          const layout=faceLayout(p,face);
          const side=el('section',undefined,'print-face');
          side.append(el('strong',Plybox.panelName(p)+' · '+Plybox.faceNames[face]+(Plybox.broadFaces(p.grain).includes(face)?' face':' edge')));
          const positions=table(['Operation','U '+layout.u+' (mm)','V '+layout.v+' (mm)','Mate']);
          for(const op of ops.filter(op=>op.face===face)){
            const row=positions.tBodies[0].insertRow();
            for(const v of [processes[op.type],op.type==='plate'?'Jig':fmt(op.u),fmt(op.v),op.mate])row.insertCell().textContent=v;
          }
          side.append(positions);pack.append(side);
        }
      }
    }
    root.append(pack);window.print();
  }
  return {hardware,drilling,printPack};
})();
