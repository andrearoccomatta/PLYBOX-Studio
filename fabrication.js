// Machined panel faces and cabinet hardware, all dimensions in millimetres.
globalThis.PlyFabrication=(()=>{
  const bores={pilot:[2.5,32],bracePilot:[1.25,23],pin:[2.5,8],insert:[4.5,14],cup:[17.5,13],
    adapter:[1.25,10],strike:[1.25,12]};
  function openings(holes){
    const byFace=new Map();
    function add(h,side,shape){
      const key=h.panel+'/'+side;
      if(!byFace.has(key))byFace.set(key,[]);
      byFace.get(key).push({offset:h.offset,...shape});
    }
    for(const h of holes){
      if(h.type==='connector'){
        add(h,h.face,{radius:5.1,through:true});
        add(h,h.face[0]+(h.face[1]==='p'?'n':'p'),{radius:3.5,exit:true});
      }else if(bores[h.type]){
        const [radius,depth]=bores[h.type];add(h,h.face,{radius,depth});
        if(h.type==='cup')for(const side of [-1,1]){
          const offset=h.offset.slice();offset[0]+=9.5;offset[1]+=side*22.5;
          add({...h,offset},h.face,{radius:1.4,depth:10});
        }
      }
    }
    return byFace;
  }
  const timber=[.49,.35,.22],endGrain=[.28,.20,.13];
  function machineFace(panel,axis,sign,corners,operations,surface,inner){
    const a=(axis+1)%3,b=(axis+2)%3,centre=[panel.x,panel.y,panel.z];
    const thickness=[panel.sx,panel.sy,panel.sz][axis],plane=corners[0][axis];
    const x0=Math.min(...corners.map(p=>p[a])),x1=Math.max(...corners.map(p=>p[a]));
    const y0=Math.min(...corners.map(p=>p[b])),y1=Math.max(...corners.map(p=>p[b]));
    function point(x,y,depth=0){
      const p=centre.slice();p[a]=x;p[b]=y;p[axis]=plane-sign*depth;return p;
    }
    const holes=(operations??[]).map(op=>({...op,x:centre[a]+op.offset[a],y:centre[b]+op.offset[b]}))
      .filter(({x,y,radius:r})=>x-r>=x0&&x+r<=x1&&y-r>=y0&&y+r<=y1);
    if(!holes.length){surface(corners);return;}
    // Partition the face around square pockets first, then fill each square up to its circular rim.
    const cuts=[...new Set([x0,x1,...holes.flatMap(h=>[h.x-h.radius,h.x+h.radius])])].sort((u,v)=>u-v);
    for(let i=1;i<cuts.length;i++){
      const left=cuts[i-1],right=cuts[i],middle=(left+right)/2;
      const spans=holes.filter(h=>Math.abs(h.x-middle)<h.radius).sort((u,v)=>u.y-v.y);
      let low=y0;
      function strip(high){
        if(high>low+.00001)surface([point(left,low),point(right,low),point(right,high),point(left,high)]);
      }
      for(const h of spans){strip(h.y-h.radius);low=Math.max(low,h.y+h.radius);}
      strip(y1);
    }
    const steps=24;
    for(const h of holes){
      const circle=(radius,depth=0,square=false)=>Array.from({length:steps},(_,i)=>{
        const c=Math.cos(i*Math.PI*2/steps),s=Math.sin(i*Math.PI*2/steps);
        const r=square?radius/Math.max(Math.abs(c),Math.abs(s)):radius;
        return point(h.x+r*c,h.y+r*s,depth);
      });
      const rim=circle(h.radius),square=circle(h.radius,0,true);
      let last=rim;
      for(let i=0;i<steps;i++){const j=(i+1)%steps;surface([square[i],square[j],rim[j],rim[i]]);}
      if(h.exit)continue;
      function wall(r,depth,slope){
        const next=circle(r,depth);
        for(let i=0;i<steps;i++){
          const j=(i+1)%steps,angle=(i+.5)*2*Math.PI/steps,n=[0,0,0],length=Math.hypot(1,slope);
          n[a]=-Math.cos(angle)/length;n[b]=-Math.sin(angle)/length;n[axis]=sign*slope/length;
          inner([last[i],last[j],next[j],next[i]],n,timber);
        }
        last=next;
      }
      if(h.through){wall(3.5,1.6,1);wall(3.5,thickness,0);}
      else{
        wall(h.radius,Math.min(h.depth,thickness-1),0);
        const n=[0,0,0];n[axis]=sign;inner(last,n,endGrain);
      }
    }
  }
  const steel=[.68,.70,.69],lip=[.79,.80,.77],recess=[.27,.29,.29],iron=[.37,.40,.39];
  function hardware(draw){
    const {face,circle,stud,block}=draw;
    function shell(a,b,axis,colour,inward=false){
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length,u=(axis+1)%3,v=(axis+2)%3,n=[0,0,0];
        const dx=a[j][u]-a[i][u],dy=a[j][v]-a[i][v];
        const length=Math.hypot(dx,dy),dr=Math.hypot(b[i][u]-a[i][u],b[i][v]-a[i][v]);
        n[u]=dy/length;n[v]=-dx/length;
        n[axis]=dr&&b[i][axis]!==a[i][axis]?-(n[u]*(b[i][u]-a[i][u])+n[v]*(b[i][v]-a[i][v]))/(b[i][axis]-a[i][axis]):0;
        const scale=(inward?-1:1)/Math.hypot(...n);
        face([a[i],a[j],b[j],b[i]],n.map(v=>v*scale),colour);
      }
    }
    function screwHead(pos,axis,sign,r){
      stud(pos,axis,sign,r,.6,lip);
      const sizeA=[1,1,1],sizeB=[1,1,1],end=pos.slice();
      end[axis]+=.64*sign;
      sizeA[axis]=sizeB[axis]=.15;
      sizeA[(axis+1)%3]=sizeB[(axis+2)%3]=r*1.28;
      sizeA[(axis+2)%3]=sizeB[(axis+1)%3]=r*.3;
      block(end,sizeA,recess);block(end,sizeB,recess);
    }
    // Folded links lie in the horizontal plane, with their thickness measured along Y.
    function link(from,to,width,height,colour){
      const dx=to[0]-from[0],dz=to[2]-from[2],length=Math.hypot(dx,dz),nx=-dz/length,nz=dx/length;
      const corners=[from,to].flatMap(p=>[-1,1].flatMap(side=>[-1,1].map(up=>
        [p[0]+side*width*nx/2,p[1]+up*height/2,p[2]+side*width*nz/2])));
      for(const [ids,n] of [
        [[0,1,3,2],[-dx/length,0,-dz/length]],[[4,6,7,5],[dx/length,0,dz/length]],
        [[0,4,5,1],[-nx,0,-nz]],[[2,3,7,6],[nx,0,nz]],
        [[0,2,6,4],[0,-1,0]],[[1,5,7,3],[0,1,0]]])face(ids.map(i=>corners[i]),n,colour);
    }
    function hinge([x,y,z],doorPoint,seatCup,detached){
      // Open steel cup with a pressed rim, screw-on ears, twin links and clip arm.
      const ring=(r,d)=>circle([x,y,z+d],2,r,40);
      const rim=ring(18.5,-1),mouth=ring(14.8,-1),bowl=ring(11,9);
      shell(ring(17.1,.2),ring(16.3,9.5),2,steel);
      shell(ring(16.3,9.5),ring(13,12),2,iron);
      face(ring(13,12),[0,0,1],iron);
      shell(ring(18.5,-1),ring(18.5,.2),2,lip);
      for(let i=0;i<rim.length;i++){
        const j=(i+1)%rim.length;face([rim[i],rim[j],mouth[j],mouth[i]],[0,0,-1],lip);
      }
      shell(mouth,bowl,2,iron,true);face(bowl,[0,0,-1],recess);
      for(const side of [-1,1]){
        const yy=y+side*22.5;
        block([x+6,y+side*16.5,z-.75],[19,12,1.5],steel);
        stud([x+9.5,yy,z],2,-1,6.4,1.5,steel);screwHead([x+9.5,yy,z-1.5],2,-1,3.5);
        if(detached)stud([x+9.5,yy,z],2,1,1.7,10,iron);
      }
      stud([x-5,y-7,z+1],1,1,2.7,14,lip);
      seatCup();
      for(const side of [-1,1]){
        link(doorPoint([x-4,y+side*5,z+2]),[x-14,y+side*5,z-10],4,3,lip);
        link(doorPoint([x+2,y+side*5,z+4]),[x-7,y+side*5,z-11],3,2.8,iron);
        link([x-12,y+side*7,z-9],[x-20,y+side*7,z-32],3,3.2,steel);
      }
      stud([x-12,y-8.5,z-10],1,1,2.5,17,iron);
      link([x-12,y,z-11],[x-19,y,z-26],6.5,15,steel);
      // The clip arm is an open channel with rolled sides and an inset adjustment cam.
      block([x-18.3,y,z-34],[3.4,12,20],steel);
      for(const side of [-1,1]){
        link([x-18.7,y+side*6.5,z-24],[x-19.8,y+side*6.5,z-43],5,2.3,lip);
        link([x-17.1,y+side*5.5,z-27],[x-17.7,y+side*5.5,z-40],1.2,1,iron);
      }
      stud([x-16.9,y,z-33],0,1,4.2,1,iron);
      screwHead([x-15.8,y,z-33],0,1,3);
      link([x-19,y,z-42],[x-15,y,z-47],2.8,9,iron);
      block([x-15,y,z-47],[2,10,3],lip);
    }
    function plate([x,y,z]){
      block([x+1,y,z],[2,33,14],steel);
      for(const s of [-1,1]){
        stud([x,y+s*16,z],0,1,6.5,2,steel);
        screwHead([x+2,y+s*16,z],0,1,3.4);
      }
      block([x+3,y,z],[4,14,28],recess);
      for(const s of [-1,1])block([x+5,y+s*4.7,z],[3,2.2,24],lip);
      block([x+4.1,y,z],[2,7.6,18],steel);
      block([x+6,y,z+11],[3,12,3],lip);
      screwHead([x+5.3,y,z-4],0,1,2.8);
    }
    function connector(pos,axis,sign,spread){
      const at=depth=>pos.map((v,i)=>i===axis?v+(spread*55-depth)*sign:v);
      stud(at(.8),axis,sign,5,1,steel,2.1);
      if(!spread)return;
      const profile=(d,r)=>circle(at(d),axis,r);
      shell(profile(.8,5),profile(3.3,3.5),axis,steel);
      shell(profile(3.3,3.5),profile(13,3.5),axis,steel);
      shell(profile(13,2.4),profile(47.5,2.4),axis,iron);
      // Coarse helical thread on the shaft, ending at the tapered tip.
      let last;
      for(let i=0;i<=144;i++){
        const angle=i*Math.PI/6,depth=13+i*2.8/12;
        const crest=[[-.85,2.4],[0,3.45],[.85,2.4]].map(([dd,r])=>{
          const p=at(depth+dd);p[(axis+1)%3]+=r*Math.cos(angle);p[(axis+2)%3]+=r*Math.sin(angle);return p;
        });
        if(last){
          const n=[0,0,0];n[(axis+1)%3]=Math.cos(angle);n[(axis+2)%3]=Math.sin(angle);
          face([last[0],crest[0],crest[1],last[1]],n,lip);
          face([last[1],crest[1],crest[2],last[2]],n,iron);
        }
        last=crest;
      }
      shell(profile(47.5,2.4),profile(50,.35),axis,steel);
    }
    function brace(pos,fit,spread,depth){
      const tie=Plybox.rearTie,[x,y,rear]=pos,ux=fit.dx/fit.span,uy=fit.dy/fit.span;
      const seat=rear-spread*(depth*.5+fit.axisDepth*2),axisZ=seat-fit.axisDepth;
      const satin=[.54,.56,.55],t=fit.thickness,inset=tie.mountSetback;
      function point(along,across=0,rise=0){
        return [x+ux*along-uy*across,y+uy*along+ux*across,axisZ+rise];
      }
      // A turned profile in the rod's own plane. The hexagonal profile is the locknut.
      function turned(from,to,r,n,colour){
        const ring=s=>Array.from({length:n},(_,i)=>{
          const a=2*Math.PI*i/n;return point(s,r*Math.cos(a),r*Math.sin(a));
        });
        const a=ring(from),b=ring(to);
        face(a,[-ux,-uy,0],colour);face(b,[ux,uy,0],colour);
        for(let i=0;i<n;i++){
          const j=(i+1)%n,angle=2*Math.PI*(i+.5)/n,c=Math.cos(angle);
          face([a[i],a[j],b[j],b[i]],[-uy*c,ux*c,Math.sin(angle)],colour);
        }
      }
      turned(-tie.tail,fit.span+tie.tail,tie.diameter/2,16,satin);
      for(const [along,dir] of [[0,1],[fit.span,-1]]){
        const xx=x+along*ux,yy=y+along*uy,sy=Math.sign(uy)*dir;
        const outline=[[-.76*t,-.76*t],[inset+4,-.76*t],[inset+4,-.24*t],[.35*t,.35*t],[-.24*t,inset+4],[-.76*t,inset+4]];
        const pad=outline.map(([a,b])=>[xx+dir*a,yy+sy*b,seat]);
        const outer=pad.map(([a,b,c])=>[a,b,c-2]);
        face(pad,[0,0,1],iron);face(outer,[0,0,-1],satin);
        for(let i=0;i<pad.length;i++){
          const j=(i+1)%pad.length,dx=pad[j][0]-pad[i][0],dy=pad[j][1]-pad[i][1],scale=dir*sy/Math.hypot(dx,dy);
          face([pad[i],pad[j],outer[j],outer[i]],[scale*dy,-scale*dx,0],iron);
        }
        for(const [a,b] of [[inset,-t/2],[-t/2,inset]]){
          const head=[xx+dir*a,yy+sy*b,seat-2];
          stud(head,2,-1,3.7,1.8,satin);screwHead([head[0],head[1],seat-3.8],2,-1,3.3);
        }
        // A 2 mm ear stands perpendicular to the rod. Leave its circular bore open.
        const half=tie.lugThickness/2;
        const rise=fit.axisDepth-2,corners=[[-4.5,-4.5],[4.5,-4.5],[4.5,rise],[-4.5,rise]];
        const edgeNormals=[[0,0,-1],[-uy,ux,0],[0,0,1],[uy,-ux,0]];
        for(let i=0;i<4;i++){
          const a=corners[i],b=corners[(i+1)%4];
          face([point(along-half,...a),point(along+half,...a),point(along+half,...b),point(along-half,...b)],edgeNormals[i],satin);
        }
        for(let i=0;i<16;i++){
          const section=(k,offset)=>{
            const angle=(k/16*2-.25)*Math.PI,c=Math.cos(angle),s=Math.sin(angle);
            const edge=4.5/Math.max(Math.abs(c),Math.abs(s));
            return [point(along+offset,c*2.25,s*2.25),point(along+offset,c*edge,s*edge)];
          };
          for(const sign of [-1,1]){
            const [a,b]=section(i,sign*half),[c,d]=section(i+1,sign*half);
            face([a,b,d,c],[sign*ux,sign*uy,0],satin);
          }
        }
        if(rise>4.5)for(const sign of [-1,1]){
          const coord=along+sign*half;
          face([point(coord,-4.5,4.5),point(coord,4.5,4.5),point(coord,4.5,rise),point(coord,-4.5,rise)],[sign*ux,sign*uy,0],satin);
        }
        const washer=along-dir*half,nut=washer-dir*.8,end=nut-dir*5;
        turned(Math.min(washer,nut),Math.max(washer,nut),4.5,16,satin);
        turned(Math.min(nut,end),Math.max(nut,end),4.04,6,iron);
      }
    }
    return {hinge,plate,connector,screwHead,brace};
  }
  return {openings,machineFace,hardware};
})();
