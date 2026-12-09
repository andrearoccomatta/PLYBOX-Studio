// Drilling positions use the assembled module coordinate system in millimetres.
globalThis.PlyJoinery = (() => {
  const supplies = {
    brace:['Satin stainless tie rod, M4 threads at both ends',6,'https://www.themetalstore.co.uk/products/stainless-steel-304-round-bar-2m'],
    lowShoe:['Corner shoe pair, 6.5 mm rod axis · made to module angle',4],
    highShoe:['Corner shoe pair, 12 mm rod axis · made to module angle',4],
    braceScrew:['4 × 25 mm pan-head wood screw for corner shoe',.10,'https://www.tcfixings.co.uk/product/timco-classic-pan-head-screws-zyp-40-x-25mm-200/11265'],
    rodWasher:['M4 plain washer, 0.8 mm thick',.05],
    rodNut:['M4 stainless locking nut, 5 mm high',.12],
    connector: ['7 × 50 mm Confirmat connector', .12, 'https://www.tcfixings.co.uk/product/confirmat-countersunk-connector-screw-black-70x50mm/17872'],
    pin: ['Round shelf pin · JET PRESS SUP028A', .12, 'https://www.jetpress.com/component-and-fastener-products/metal-shelf-supports-round-pin/SUP028A'],
    foot: ['38 × 20 mm foot · Adam Hall 4909', 1.25, 'https://www.adamhall.com/shop/en/4909-4909'],
    insert: ['M6 × 13 mm flanged timber insert', .25, 'https://www.ecfibreglasssupplies.co.uk/type-d-insert-nut-m6-x-13mm-yellow-zinc-plated'],
    bolt: ['M6 button-head foot screw · sample-fit length', .18],
    hinge: ['Blum unsprung inset hinge · 70T3750.TL', 3.50, 'https://www.blum.org.uk/products/clip-hinge-110deg-ins-usp-screw'],
    plate: ['Blum 0 mm screw-on CLIP plate · 173H7100', .75, 'https://walzcraft.com/wp-content/uploads/2014/11/I.5-I.8-Blum-Blumotion-Compact-and-Long-Arm-Hinges-for-Face-Frame-Inset-and-Frameless-Cabinets.pdf#page=28'],
    hingeScrew: ['Hinge / plate fixing screws to suit 18 mm ply', .06],
    latch: ['Blum TIP-ON long magnetic latch with screw-on catch plate · 956A1004', 5.50, 'https://www.blum.org.uk/pdf/HI956A1501-cat.pdf'],
    adapter: ['Blum long inline adapter · 956A1201', 1.60, 'https://www.blum.org.uk/pdf/HI956A1501-cat.pdf'],
    packer: ['18 mm plywood offcut · 90 × 32 mm latch packer', 0],
    adapterScrew: ['Adapter and packer fixing screw · sample-fit length', .08],
    restraint: ['Furniture restraint kit · match fixings to wall', 3.50, 'https://www.ikea.com/gb/en/rooms/bedroom/how-to/make-sure-your-furniture-doesnt-tip-over-pubb52df5c0/']
  };
  const notes = {
    bracePilot:'Each corner shoe spans two panels. Drill one pilot in the rear edge of the cap and one in the rear edge of the side. Transfer the shoe holes with the cabinet clamped square. Trial a Ø2.5 mm stopped pilot up to 23 mm deep in an offcut for the 4 × 25 mm screw.',
    connector:'Ø7 through and countersink to the head. Clamp the mating panels square and use the matched 5/7 mm Confirmat step drill.',
    pilot:'Ø5 centred in the mating edge. Allow 32 mm screw penetration beyond the 18 mm outer panel. Set the depth stop on an offcut for your connector.',
    pin:'Ø5 × 8 mm blind. Fit the stopped round pin from the bay side. Its 4.8 mm bearing sits just below the shelf.',
    insert:'Ø9 × 14 mm blind from below. Use a depth stop and test the insert in an offcut of the actual ply.',
    cup:'Ø35 × 13 mm blind on the rear of the door. Transfer the two fixing holes with the actual hinge or Blum jig.',
    plate:'Hinge centre height. Register the compatible mounting jig to the actual door inset and transfer its two screw holes. This mark is a reference line.',
    adapter:'Latch axis and front of adapter, on the underside of the top. Transfer both fixing holes from the actual long adapter through the 18 mm packer. Select screws for 10–12 mm purchase in the top after passing through the adapter and packer. Stop the pilots short of the finished face.',
    strike:'Magnet contact reference on the rear of the door. Transfer the screw-on catch position from the fitted plunger using the Blum template and its 3 mm offset. Use the supplied catch screw and check the depth on an offcut.'
  };
  const processes = {
    bracePilot:'Corner shoe pilot',
    connector:'Connector head', pilot:'Mating pilot', pin:'Shelf pin', insert:'Foot insert',
    cup:'Hinge cup', plate:'Plate reference', adapter:'Adapter reference', strike:'Magnet contact reference'
  };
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
      const latchY=underside-25, noseZ=doorRear-3.1;
      mark(top,'yn',[latchX,underside,noseZ],'adapter',door.panel);
      mark(door,'zn',[latchX,latchY,doorRear],'strike','TIP-ON magnet');
      const latch=fitting(top,[latchX,latchY,noseZ],2,1,'latch');
      latch.door=door.panel;
      latch.space=noseZ-(back?back.z+back.sz/2:-d/2);
      fitting(door,[latchX,latchY,doorRear],2,-1,'strike');
      count('latch');count('adapter');count('packer');count('adapterScrew',2);
      if(shelves.some(p=>p.y+p.sy/2>underside-34))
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
  return {supplies,processes,notes,faceLayout,modulePlan,designPlan};
})();
