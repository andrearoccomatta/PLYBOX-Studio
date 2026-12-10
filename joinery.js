// Drilling positions use the assembled module coordinate system in millimetres.
globalThis.PlyJoinery = (() => {
  const supplies = {
    brace:'Satin stainless tie rod, M4 threads at both ends',
    lowShoe:'Corner shoe pair, 6.5 mm rod axis · made to module angle',
    highShoe:'Corner shoe pair, 12 mm rod axis · made to module angle',
    braceScrew:'4 × 25 mm pan-head wood screw for corner shoe',
    rodWasher:'M4 plain washer, 0.8 mm thick',
    rodNut:'M4 stainless locking nut, 5 mm high',
    connector: '7 × 50 mm Confirmat connector',
    pin: 'Round shelf pin · JET PRESS SUP028A',
    foot: '38 × 20 mm foot · Adam Hall 4909',
    insert: 'M6 × 13 mm flanged timber insert',
    bolt: 'M6 button-head foot screw · sample-fit length',
    hinge: 'Blum unsprung inset hinge · 70T3750.TL',
    plate: 'Blum 0 mm screw-on CLIP plate · 173H7100',
    hingeScrew: 'Hinge / plate fixing screws to suit 18 mm ply',
    latch: 'Blum TIP-ON long magnetic latch with screw-on catch plate · 956A1004',
    adapter: 'Blum long inline adapter · 956A1201',
    adapterScrew: 'Ø3.5 mm countersunk chipboard screw for inline adapter · select length on sample',
    restraint: 'Furniture restraint kit · match fixings to wall'
  };
  const notes = {
    bracePilot:'Each corner shoe spans two panels. Drill one pilot in the rear edge of the cap and one in the rear edge of the side. Transfer the shoe holes with the cabinet clamped square. Trial a Ø2.5 mm stopped pilot up to 23 mm deep in an offcut for the 4 × 25 mm screw.',
    connector:'Ø7 through and countersink to the head. Clamp the mating panels square and use the matched 5/7 mm Confirmat step drill.',
    pilot:'Ø5 centred in the mating edge. Allow 32 mm screw penetration beyond the 18 mm outer panel. Set the depth stop on an offcut for your connector.',
    pin:'Ø5 × 8 mm blind. Fit the stopped round pin from the bay side. Its 4.8 mm bearing sits just below the shelf.',
    insert:'Ø9 × 14 mm blind from below. Use a depth stop and test the insert in an offcut of the actual ply.',
    cup:'Ø35 × 13 mm blind on the rear of the door. Transfer the two fixing holes with the actual hinge or Blum jig.',
    plate:'Hinge centre height. Register the compatible mounting jig to the actual door inset and transfer its two screw holes. This mark is a reference line.',
    adapter:'Screw the 956A1201 baseplate directly to the underside of the top. Check both marked centres against the real plate with the door at its finished inset. Centres are 32 mm apart. Select Ø3.5 mm screws for 10–12 mm purchase in the actual top and trial stopped pilots on an offcut.',
    strike:'Centre of the supplied Ø15 mm screw-on catch on the rear of the door. Transfer from the fitted magnet with the Blum template, placing the screw 3 mm farther from the underside of the top than the plunger axis. Check the rim sits flat inside the finished edge. Pre-bore for the supplied Ø3.5 × 15 mm countersunk screw and check depth against the finished door.'
  };
  const processes = {
    bracePilot:'Corner shoe pilot',
    connector:'Connector head', pilot:'Mating pilot', pin:'Shelf pin', insert:'Foot insert',
    cup:'Hinge cup', plate:'Plate reference', adapter:'Adapter screw centre', strike:'Catch plate screw centre'
  };
  // Blum 956A1004 magnetic unit, 956A1201 long inline plate, screw-on catch.
  // The axial operating gap is independent of the perimeter reveal.
  const tipOn={axisDrop:8,bodyDrop:14.5,bodyWidth:14,bodyLength:79,stroke:38,
    operatingGap:3.1,catchOffset:3,catchRadius:7.5,catchThickness:1.2,
    firstFixingFromDoorRear:22,fixingPitch:32};
  const axisOf=face=>'xyz'.indexOf(face[0]);
  // Axes on the face drawing always follow the labelled assembled edges, even on reverse faces.
  function faceLayout(panel,face) {
    const axis=axisOf(face);
    if(axis===1) return {width:panel.sx,height:panel.sz,u:'from left',v:'from front'};
    if(axis===0) return {width:panel.sz,height:panel.sy,u:'from front',v:'from bottom'};
    return {width:panel.sx,height:panel.sy,u:'from left',v:'from bottom'};
  }
  function modulePlan(kit,unit) {
    const [w,h,d,t]=unit, pieces=kit.pieces, boards=new Map(pieces.filter(p=>p.panel).map(p=>[p.panel,p]));
    const holes=[], fittings=[], counts={}, issues=[];
    const base=boards.get('base'), top=boards.get('top'), back=boards.get('back');
    if(t!==18)issues.push('The hardware and blind-hole depths are detailed for 18 mm plywood.');
    if(w<300||w>1800||h<300||h>750||d<250||d>600)
      issues.push('This low-cabinet detail covers modules 300–1800 mm wide, 300–750 mm high and 250–600 mm deep.');
    const count=(id,n=1)=>counts[id]=(counts[id]||0)+n;
    function mark(p,face,point,type,mate) {
      const [x,y,z]=point, left=x-p.x+p.sx/2, bottom=y-p.y+p.sy/2, front=p.z+p.sz/2-z,axis=axisOf(face);
      holes.push({panel:p.panel,face,type,mate,u:axis===0?front:left,v:axis===1?front:bottom,
        offset:[x-p.x,y-p.y,z-p.z]});
    }
    // A fitting stays with its owner when the assembly is exploded.
    function fitting(p,point,axis,sign,style) {
      const item={owner:p.panel,offset:point.map((v,i)=>v-[p.x,p.y,p.z][i]),axis,sign,style};
      fittings.push(item);
      return item;
    }
    function connect(p,other,face,point) {
      const axis=axisOf(face), sign=face[1]==='p'?1:-1;
      mark(p,face,point,'connector',other.panel);
      const contact=point.slice();contact[axis]-=sign*t;
      mark(other,face,contact,'pilot',p.panel);
      fitting(p,point,axis,sign,'connector');count('connector');
    }
    function stations(start,end,inset,maxSpacing) {
      const margin=Math.min(inset,(end-start)/3);
      const a=start+margin,b=end-margin,n=Math.max(1,Math.ceil((b-a)/maxSpacing));
      return Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
    }
    const uprights=pieces.filter(p=>p.label==='Side'||p.label==='Divider').sort((a,b)=>a.x-b.x);
    if(!back){
      const left=uprights[0],right=uprights.at(-1),rear=left.z-left.sz/2;
      const low=base.y+base.sy/2,high=top.y-top.sy/2;
      const lx=left.x+left.sx/2,rx=right.x-right.sx/2,tie=Plybox.rearTie;
      for(const outer of [false,true]){
        const a=[lx,outer?high:low,rear],b=[rx,outer?low:high,rear];
        const rod=fitting(base,a,2,-1,'brace');
        rod.dx=b[0]-a[0];rod.dy=b[1]-a[1];rod.thickness=t;
        rod.axisDepth=tie.firstAxis+(outer?tie.axisGap:0);
        rod.span=Math.hypot(rod.dx,rod.dy);rod.cutLength=rod.span+2*tie.tail;
        for(const [point,side,sx] of [[a,left,1],[b,right,-1]]){
          const bottom=point[1]===low,cap=bottom?base:top,sy=bottom?1:-1;
          mark(side,'zn',[side.x,point[1]+sy*tie.mountSetback,rear],'bracePilot','Corner shoe');
          mark(cap,'zn',[point[0]+sx*tie.mountSetback,cap.y,rear],'bracePilot','Corner shoe');
        }
        count('brace');count(outer?'highShoe':'lowShoe');count('braceScrew',4);
        count('rodWasher',2);count('rodNut',2);
      }
    }
    for(const post of uprights){
      const rear=post.z-post.sz/2, front=post.z+post.sz/2;
      const screwDepths=stations(rear,front,64,320);
      for(const z of screwDepths){
        connect(top,post,'yp',[post.x,top.y+t/2,z]);
        connect(base,post,'yn',[post.x,base.y-t/2,z]);
      }
      if(back)for(const y of stations(post.y-post.sy/2,post.y+post.sy/2,64,320))
        connect(back,post,'zn',[post.x,y,back.z-t/2]);
    }
    for(const p of pieces.filter(p=>p.round)){
      mark(base,'yn',[p.x,base.y-t/2,p.z],'insert','Foot');
      count('foot');count('insert');count('bolt');
    }
    for(const shelf of pieces.filter(p=>p.label==='Shelf')){
      const bay=Number(shelf.panel.slice(5).split('-')[0]),inset=Math.min(bay%2?76:40,shelf.sz/3);
      for(const [post,sign] of [[uprights[bay],1],[uprights[bay+1],-1]]){
        for(const z of [shelf.z-shelf.sz/2+inset,shelf.z+shelf.sz/2-inset]){
          const point=[post.x+sign*t/2,shelf.y-t/2-2.4,z];
          mark(post,sign>0?'xp':'xn',point,'pin',shelf.panel);
          fitting(post,point,0,sign,'pin');count('pin');
        }
      }
    }
    for(const door of pieces.filter(p=>p.label==='Front')){
      const bay=Number(door.panel.slice(5)),post=uprights[bay];
      const shelves=pieces.filter(p=>p.panel?.startsWith('shelf'+bay+'-'));
      const lower=door.y-door.sy/2,upper=door.y+door.sy/2;
      const doorRear=door.z-door.sz/2, underside=top.y-top.sy/2;
      const latchX=door.x+door.sx/2-Math.min(42,door.sx/2);
      const latchY=underside-tipOn.axisDrop, noseZ=doorRear-tipOn.operatingGap;
      const firstScrewZ=doorRear-tipOn.firstFixingFromDoorRear;
      for(const z of [firstScrewZ,firstScrewZ-tipOn.fixingPitch])
        mark(top,'yn',[latchX,underside,z],'adapter',door.panel);
      const catchCentre=[latchX,latchY-tipOn.catchOffset,doorRear];
      mark(door,'zn',catchCentre,'strike','TIP-ON magnet');
      const latch=fitting(top,[latchX,latchY,noseZ],2,1,'latch');
      latch.door=door.panel;
      fitting(door,catchCentre,2,-1,'strike');
      count('latch');count('adapter');count('adapterScrew',2);
      if(noseZ-tipOn.bodyLength<(back?back.z+back.sz/2:-d/2))
        issues.push(Plybox.panelName(door)+' needs more depth behind the door for the long TIP-ON adapter.');
      if(shelves.some(p=>p.y+p.sy/2>underside-tipOn.bodyDrop))
        issues.push(Plybox.panelName(door)+' needs clearance below the top for the push latch. Lower the upper shelf or reduce the shelf count.');
      const free=y=>shelves.every(p=>Math.abs(y-p.y)>t/2+30);
      const offsets=[72,88,56,104,120,136];
      const lo=offsets.map(v=>lower+v).find(y=>y<door.y-36&&free(y));
      const hi=offsets.map(v=>upper-v).find(y=>y>door.y+36&&free(y));
      if(lo===undefined||hi===undefined){
        issues.push(Plybox.panelName(door)+' needs more clearance between the shelves and the hinge arms. Change the shelf count or detail the hinges separately.');
        continue;
      }
      for(const y of [lo,hi]){
        const cup=[door.x-door.sx/2+21.5,y,door.z-t/2];
        mark(door,'zn',cup,'cup',post.panel);
        fitting(door,cup,2,-1,'hinge');
        // Only the centre height is transferable without the physical plate and jig.
        const plate=[post.x+t/2,y,door.z-t/2];
        mark(post,'xp',plate,'plate',door.panel);
        fitting(post,[plate[0],y,plate[2]-37],0,1,'plate');
        count('hinge');count('plate');count('hingeScrew',4);
      }
    }
    count('restraint');
    return {holes,fittings,counts,issues};
  }
  function designPlan(model) {
    const plans=new Map(model.kits.map(kit=>[kit,modulePlan(kit,model.unit)]));
    const issues=[...new Set([...plans.values()].flatMap(p=>p.issues))],counts={};
    if(model.modulesList.some(m=>m.offset[1]>0||m.id.split('.')[2]!=='0'))
      issues.push('Stacked and back-to-back layouts need inter-module joints and stability detailing. These feet are for floor-standing modules.');
    if(!issues.length)for(const kit of model.kits)for(const [key,qty] of Object.entries(plans.get(kit).counts))
      counts[key]=(counts[key]||0)+qty*kit.instances.length;
    return {plans,counts,issues};
  }
  return {supplies,processes,notes,tipOn,faceLayout,modulePlan,designPlan};
})();
