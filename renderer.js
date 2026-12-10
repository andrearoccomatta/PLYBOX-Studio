// A small orthographic renderer for planar furniture parts. Coordinates are in mm.
globalThis.PlyView = (() => {
  const faces = [
    [0, 1, [1, 3, 7, 5]],
    [0, -1, [0, 4, 6, 2]],
    [1, 1, [2, 6, 7, 3]],
    [1, -1, [0, 1, 5, 4]],
    [2, 1, [4, 5, 7, 6]],
    [2, -1, [0, 2, 3, 1]]
  ];
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const cssRGB = c => 'rgb(' + c.map(v => Math.max(0, Math.min(255, v * 255))).join(',') + ')';
  const palette = {
    birch: rgb('#dfc39b'),
    edge: rgb('#bc996d'),
    hardware: rgb('#545048')
  };
  for (const [key, f] of Object.entries(Plybox.finishes))
    if (key !== 'birch') palette[key] = rgb(f[1]);

  function mesh(model) {
    const polys = [];
    const machined=PlyFabrication.openings(model.holes??[]);

    function face(points, normal, colour, kind, uv) {
      polys.push({
        points,
        normal,
        colour,
        kind,
        uv
      });
    }
    function hardwareFace(points,normal,colour) {
      const steel=colour[0]>.35&&Math.abs(colour[0]-colour[2])<.055;
      face(points,normal,colour,steel?-1:0,points.map(()=>[0,0]));
      polys[polys.length-1].detail=true;
    }
    const metal=[.52,.53,.50], socket=[.17,.18,.17];
    function circle(centre,axis,radius,n=12) {
      return Array.from({length:n},(_,i)=>{
        const a=i*2*Math.PI/n, p=centre.slice();
        p[(axis+1)%3]+=radius*Math.cos(a);p[(axis+2)%3]+=radius*Math.sin(a);
        return p;
      });
    }
    function stud(origin,axis,sign,radius,length,colour,socketRadius=0) {
      const end=origin.slice(),normal=[0,0,0];end[axis]+=length*sign;normal[axis]=sign;
      const a=circle(origin,axis,radius),b=circle(end,axis,radius);
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length,n=a[i].map((v,k)=>(v+a[j][k]-2*origin[k])/(2*radius));
        hardwareFace([a[i],a[j],b[j],b[i]],n,colour);
      }
      hardwareFace(b,normal,colour);
      if(socketRadius){
        end[axis]+=.12*sign;
        hardwareFace(circle(end,axis,socketRadius,6),normal,socket);
      }
    }
    function metalBlock(centre,size,colour=metal){
      for(const [axis,sign,indices] of faces){
        const normal=[0,0,0];normal[axis]=sign;
        const points=indices.map(index=>centre.map((v,i)=>v+(index&(1<<i)?1:-1)*size[i]/2));
        hardwareFace(points,normal,colour);
      }
    }
    const hardware=PlyFabrication.hardware({face:hardwareFace,circle,stud,block:metalBlock});
    function poseFaces(p,start){
      if(!p.swing)return;
      const pivot=StudioScene.hingeLine(p);
      for(let i=start;i<polys.length;i++){
        const face=polys[i];
        face.points=face.points.map(pt=>StudioScene.swing(pt,p.swing,pivot));
        face.normal=StudioScene.swing(face.normal,p.swing);
      }
    }
    for (const p of model.pieces) {
      const start=polys.length;
      const {
        x,
        y,
        z,
        sx,
        sy,
        sz
      } = p;
      if (p.round) {
        const ring = [],
          top = [];
        for (let i = 0; i < 10; i++) {
          const angle = i * Math.PI / 5,
            dx = Math.cos(angle) * sx / 2,
            dz = Math.sin(angle) * sz / 2;
          ring.push([x + dx, y - sy / 2, z + dz]);
          top.push([x + dx, y + sy / 2, z + dz]);
        }
        for (let i = 0; i < 10; i++) {
          const j = (i + 1) % 10,
            a = (i + .5) * Math.PI / 5;
          face([ring[i], ring[j], top[j], top[i]], [Math.cos(a), 0, Math.sin(a)], palette.hardware, 0, [
            [0, 0],
            [30, 0],
            [30, 20],
            [0, 20]
          ]);
        }
        face(top, [0, 1, 0], palette.hardware, 0, top.map(v => [v[0] - x, v[2] - z]));
        // The annular sole sits below its recessed fixing.
        const inner=ring.map(([px,py,pz])=>[x+(px-x)*15/sx,py,z+(pz-z)*15/sz]);
        const seat=inner.map(([px,py,pz])=>[px,py+7,pz]);
        for(let i=0;i<ring.length;i++){
          const j=(i+1)%ring.length,angle=(i+.5)*Math.PI/5;
          hardwareFace([ring[i],ring[j],inner[j],inner[i]],[0,-1,0],palette.hardware);
          hardwareFace([inner[i],inner[j],seat[j],seat[i]],[-Math.cos(angle),0,-Math.sin(angle)],socket);
        }
        hardwareFace(seat,[0,-1,0],socket);
        stud([x,y-sy/2+7,z],1,-1,5.2,2.4,metal,2);
        continue;
      }
      const centre = [x, y, z],
        size = [sx, sy, sz],
        // The inset door's catch plate sits 0.5 mm inside its top edge.
        bevel = Math.min(p.panel?.startsWith('front') ? .4 : 1.25, Math.min(...size) / 6);
      const grainAxis = Plybox.faceGrain(p);
      const phase = p.grainOffset ?? grainOffset(p);

      function point(index, locked) {
        return centre.map((v, i) => v + ((index & (1 << i)) ? 1 : -1) * (size[i] / 2 - (locked.includes(
          i) ? 0 : bevel)));
      }

      function surface(pts, n, axis) {
        const edge = !p.book && axis !== p.grain,
          along = edge ? 3 - axis - p.grain : (grainAxis === axis ? (axis + 1) % 3 : grainAxis),
          across = edge ? p.grain : 3 - axis - along;
        const uv = pts.map(pt => [pt[along] - centre[along] + phase, pt[across] - centre[across] + (edge ?
          size[p.grain] / 2 : phase * .37)]);
        const side='xyz'[axis]+(n[axis]>0?'p':'n');
        const material=p.book ? p.material : Plybox.faceFinish(p,side);
        face(pts,n,palette[material],material==='edge'?2:material==='birch'?1:0,uv);
      }
      for (const [axis, sign, indices] of faces) {
        const n = [0, 0, 0];
        n[axis] = sign;
        const corners=indices.map(i=>point(i,[axis]));
        const ops=machined.get(p.panel+'/'+'xyz'[axis]+(sign>0?'p':'n'));
        if(ops)PlyFabrication.machineFace(p,axis,sign,corners,ops,pts=>surface(pts,n,axis),hardwareFace);
        else surface(corners,n,axis);
      }
      // Each pair of adjacent faces shares a narrow physical chamfer.
      for (let axis = 0; axis < 3; axis++)
        for (let other = axis + 1; other < 3; other++)
          for (const sa of [0, 1])
            for (const sb of [0, 1]) {
              const i = (sa << axis) | (sb << other),
                j = i | (1 << (3 - axis - other));
              const n = [0, 0, 0];
              n[axis] = (sa ? 1 : -1) * Math.SQRT1_2;
              n[other] = (sb ? 1 : -1) * Math.SQRT1_2;
              surface([point(i, [axis]), point(j, [axis]), point(j, [other]), point(i, [other])], n,
                axis === p.grain ? other : axis);
            }
      for (let i = 0; i < 8; i++) {
        const n = [0, 1, 2].map(axis => ((i & (1 << axis)) ? 1 : -1) / Math.sqrt(3));
        surface([point(i, [0]), point(i, [1]), point(i, [2])], n, (p.grain + 1) % 3);
      }
      poseFaces(p,start);
    }
    if(model.fittings?.length){
      const owners=new Map(model.pieces.filter(p=>p.panel).map(p=>[p.panel,p]));
      for(const fit of model.fittings){
        const p=owners.get(fit.owner);
        if(!p)continue;
        const start=polys.length,pos=fit.offset.map((v,i)=>v+[p.x,p.y,p.z][i]);
        if(fit.style==='brace')hardware.brace(pos,fit,model.spread??0,p.sz);
        if(fit.style==='pin')stud(pos,fit.axis,fit.sign,2.4,7.5,metal);
        if(fit.style==='connector')hardware.connector(pos,fit.axis,fit.sign,model.spread??0);
        if(fit.style==='hinge'){
          const move=pt=>p.swing?StudioScene.swing(pt,p.swing,StudioScene.hingeLine(p)):pt;
          const lift=Math.max(0,(model.spread??0)-.35)*34;
          hardware.hinge([pos[0],pos[1],pos[2]-lift],move,()=>poseFaces(p,start),lift>0);
          continue;
        }
        if(fit.style==='plate')hardware.plate(pos);
        if(fit.style==='latch'){
          const tip=PlyJoinery.tipOn,[x,axisY,z]=pos;
          const lift=(model.spread??0)*20,y=axisY-lift;
          const door=owners.get(fit.door);
          // The plunger only releases the catch. The hinge carries the rest of the swing.
          const travel=door?.swing?Math.min(tip.stroke,Math.sin(door.swing)*(door.sx-Math.min(42,door.sx/2))):0;
          const length=tip.bodyLength,nose=tip.operatingGap-tip.catchThickness;
          // The flat base seats on the top. The curved nylon shell houses the cartridge.
          metalBlock([x,y+tip.axisDrop-1,z-length/2],[tip.bodyWidth,2,length],socket);
          metalBlock([x,y+3,z-length/2],[tip.bodyWidth,6,length],palette.hardware);
          stud([x,y,z-length],2,1,tip.bodyDrop-tip.axisDrop,length,palette.hardware);
          stud([x,y,z],2,1,5.1,.3,socket);
          stud([x,y,z+.3],2,1,4.5,nose+travel-.55,metal);
          stud([x,y,z+nose+travel-.25],2,1,4.6,.25,socket);
          if(lift)for(const inset of [tip.firstFixingFromDoorRear,tip.firstFixingFromDoorRear+tip.fixingPitch]){
            stud([x,y+tip.axisDrop,z+tip.operatingGap-inset],1,1,1.65,10,metal);
          }
        }
        if(fit.style==='strike'){
          const [x,y,z]=pos,tip=PlyJoinery.tipOn;
          stud(pos,2,-1,tip.catchRadius,tip.catchThickness,metal);
          hardware.screwHead([x,y,z-tip.catchThickness+.65],2,-1,3.2);
        }
        poseFaces(p,start);
      }
    }
    return polys;
  }

  function frame(m, w, h, pose) {
    const {
      yaw,
      pitch,
      zoom
    } = pose, c = Math.cos(yaw), s = Math.sin(yaw), u = Math.cos(pitch), v = Math.sin(pitch);
    const right = [c, 0, -s],
      up = [-s * v, u, -c * v],
      eye = [s * u, v, c * u];
    const span = Math.abs(c) * m.width + Math.abs(s) * m.depth;
    const rise = Math.abs(v) * (Math.abs(s) * m.width + Math.abs(c) * m.depth) + u * m.height;
    const scale = Math.min(w * .80 / Math.max(1, span), h * .69 / Math.max(1, rise)) * zoom;
    const center = [w * (.5 + (pose.panX ?? 0)), h * (.5 + (pose.panY ?? 0))];
    const project = ([x, y, z]) => [center[0] + (x * c - z * s) * scale, center[1] - (-x * s * v + (y - m
      .height / 2) * u - z * c * v) * scale];
    return {
      right,
      up,
      eye,
      scale,
      center,
      project
    };
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const light = [-.35, .82, .45];
  function grainOffset(p) {
    return Math.sin(p.x * .17 + p.y * .11 + p.z * .23) * 240;
  }

  const materialImages = {};
  function textureFace(ctx, poly, screen, image, brightness) {
    const [a,b,c] = poly.uv;
    const u = b[0]-a[0], v = b[1]-a[1], s = c[0]-a[0], t = c[1]-a[1];
    const determinant = u*t-s*v;
    if (Math.abs(determinant) < .001) return;
    const dx = screen[1][0]-screen[0][0], dy = screen[1][1]-screen[0][1];
    const ex = screen[2][0]-screen[0][0], ey = screen[2][1]-screen[0][1];
    const A=(dx*t-ex*v)/determinant, B=(dy*t-ey*v)/determinant;
    const C=(ex*u-dx*s)/determinant, D=(ey*u-dy*s)/determinant;
    const across = poly.kind === 2 ? 19.24 : 500;
    const along = poly.kind === 2 ? 250 : 500;
    const pattern = ctx.createPattern(image, 'repeat');
    if (!pattern) return;
    pattern.setTransform(new DOMMatrix([A*along/image.width,B*along/image.width,
      C*across/image.height,D*across/image.height,
      screen[0][0]-A*a[0]-C*a[1],screen[0][1]-B*a[0]-D*a[1]]));
    ctx.fillStyle = pattern;
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,' + (1-brightness) + ')';
    ctx.fill();
  }

  function painter(ctx, polys, f, instances = [
    [0, 0, 0]
  ]) {
    const visible = polys.filter(p => dot(p.normal, f.eye) > .00001).map(p => [p, p.points.reduce((a,
      v) => a + dot(v, f.eye), 0) / p.points.length]);
    visible.sort((a, b) => a[1] - b[1]);
    const origin = f.project([0, 0, 0]);
    for (const instance of [...instances].sort((a, b) => dot(a, f.eye) - dot(b, f.eye))) {
      const shift = f.project(instance);
      ctx.save();
      ctx.translate(shift[0] - origin[0], shift[1] - origin[1]);
      for (const [p] of visible) {
        const pts = p.points.map(f.project);
        ctx.beginPath();
        pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.closePath();
        const lum = .76 + .24 * Math.max(0, dot(light, p.normal));
        ctx.fillStyle = cssRGB(p.colour.map(a => a * lum));
        ctx.fill();
        ctx.lineWidth = .45;
        ctx.strokeStyle = ctx.fillStyle;
        ctx.stroke();
        if (materialImages[p.kind] && p.points.length === 4)
          textureFace(ctx, p, pts, materialImages[p.kind], lum);
      }
      ctx.restore();
    }
  }

  // Orthographic diagrams retain the nearest triangle at each pixel, including
  // where the base, uprights and shelves meet along a shared line.
  function drawDiagram(ctx, polys, f, layers=[{polys,offset:[0,0,0]}],ratio=1,maps={}) {
    const {width,height}=ctx.canvas;
    const pixels=ctx.createImageData(width,height);
    const depth=new Float32Array(width*height).fill(-Infinity);
    for(const layer of layers)for(const face of layer.polys){
      if(dot(face.normal,f.eye)<=0)continue;
      const pts=face.points.map(p=>{
        const world=p.map((a,i)=>a+layer.offset[i]),xy=f.project(world);
        return [xy[0]*ratio,xy[1]*ratio,dot(world,f.eye)];
      });
      const lightness=.76+.24*Math.max(0,dot(light,face.normal));
      const rgb=face.colour.map(c=>Math.round(c*lightness*255));
      const texture=maps[face.kind];
      const scaleU=texture?texture.width/(face.kind===2?250:500):0;
      const scaleV=texture?texture.height/(face.kind===2?19.24:500):0;
      for(let i=1;i<pts.length-1;i++){
        const [a,b,c]=[pts[0],pts[i],pts[i+1]];
        const uv0=face.uv[0],uv1=face.uv[i],uv2=face.uv[i+1];
        const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1];
        const area=bx*cy-by*cx;
        if(Math.abs(area)<1e-8)continue;
        const minX=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5));
        const maxX=Math.min(width-1,Math.floor(Math.max(a[0],b[0],c[0])-.5));
        const minY=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5));
        const maxY=Math.min(height-1,Math.floor(Math.max(a[1],b[1],c[1])-.5));
        for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
          const dx=x+.5-a[0],dy=y+.5-a[1];
          const u=(dx*cy-dy*cx)/area,v=(bx*dy-by*dx)/area;
          if(u<0 || v<0 || u+v>1)continue;
          const z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]), index=y*width+x;
          if(z<=depth[index])continue;
          depth[index]=z;
          const k=index*4;
          if(texture){
            const tx=Math.floor((uv0[0]+u*(uv1[0]-uv0[0])+v*(uv2[0]-uv0[0]))*scaleU);
            const ty=Math.floor((uv0[1]+u*(uv1[1]-uv0[1])+v*(uv2[1]-uv0[1]))*scaleV);
            const index=4*((tx%texture.width+texture.width)%texture.width+
              (ty%texture.height+texture.height)%texture.height*texture.width);
            for(let c=0;c<3;c++)pixels.data[k+c]=texture.data[index+c]*lightness;
          }else{
            pixels.data[k]=rgb[0];pixels.data[k+1]=rgb[1];pixels.data[k+2]=rgb[2];
          }
          pixels.data[k+3]=255;
        }
      }
    }
    ctx.putImageData(pixels,0,0);
  }

  function gpu(canvas) {
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true
    });
    if (!gl) return null;
    const vert = `attribute vec3 pos,normal,colour;attribute vec2 uv;attribute float kind;
      uniform vec3 right,up,eye,offset;uniform vec2 scale,screenOffset;uniform float middle,clipDepth,lightSpan;
      uniform bool shadowPass;
      varying vec3 lightCoord;
      varying vec3 base,local,N;varying vec2 tex;varying float mat;
      void main(){
        local=pos;vec3 pt=pos+offset-vec3(0.,middle,0.);
        gl_Position=vec4(vec2(dot(pt,right),dot(pt,up))*scale+screenOffset,-dot(pt,eye)/clipDepth,1.);
        vec3 light=normalize(vec3(-.54,.82,.69));
        vec3 across=normalize(cross(vec3(0.,1.,0.),light));
        vec3 clip=vec3(dot(pt,across),dot(pt,cross(light,across)),-dot(pt,light))/lightSpan;
        lightCoord=clip*.5+.5;
        if(shadowPass)gl_Position=vec4(clip,1.);
        base=colour;N=normal;tex=uv;mat=kind;
      }`;
    const frag = `precision highp float;
      uniform vec4 unit;uniform vec3 eye;uniform float shadowSide;
      uniform bool shadowPass,shadowsOn,faceReady,edgeReady;
      uniform sampler2D shadowMap,faceMap,edgeMap;varying vec3 lightCoord;
      varying vec3 base,local,N;varying vec2 tex;varying float mat;
      float shadowCoverage(vec3 n,vec3 light){
        vec2 texel=lightCoord.xy*shadowSide-.5;
        vec2 origin=floor(texel), fraction=fract(texel);
        vec3 across=normalize(cross(vec3(0.,1.,0.),light));
        float facing=dot(n,light);
        vec2 gradient=vec2(dot(n,across),dot(n,cross(light,across))) /
          (facing<0.?min(facing,-.15):max(facing,.15));
        float covered=0., total=0.;
        for(int y=-2;y<=3;y++)for(int x=-2;x<=3;x++){
          vec2 index=vec2(float(x),float(y)), delta=index-fraction;
          vec2 kernel=1.-smoothstep(vec2(0.),vec2(3.),abs(delta));
          float weight=kernel.x*kernel.y;
          vec2 depth=texture2D(shadowMap,(origin+index+.5)/shadowSide).rg;
          float receiver=lightCoord.z+(dot(delta,gradient)-.8)/shadowSide-.00004;
          covered+=weight*step(dot(depth,vec2(1.,1./255.)),receiver);
          total+=weight;
        }
        return covered/total;
      }
      void main(){
        if(shadowPass){float z=gl_FragCoord.z*255.;gl_FragColor=vec4(floor(z)/255.,fract(z),0.,1.);return;}
        vec3 n=normalize(N);vec3 L=normalize(vec3(-.54,.82,.69));
        float diffuse=.72+.26*max(0.,dot(n,L))+.07*max(0.,n.y);
        vec3 surface=base;
        if(mat>1.5 && edgeReady) surface=texture2D(edgeMap,tex/vec2(250.,19.24)).rgb;
        if(mat>.5 && mat<1.5 && faceReady) surface=texture2D(faceMap,tex/500.).rgb;
        vec3 refl=reflect(-eye,n);
        float window=pow(max(0.,dot(refl,normalize(vec3(-.42,.34,.88)))),9.);
        float sheen=(.035+.12*window)*(mat<.5?1.:.32);
        vec2 reflected=local.xy/unit.xy+refl.xy*2.;
        vec2 spot=(reflected-vec2(-.48,.72))*vec2(1.6,.85);
        float softbox=exp(-dot(spot,spot));
        float spec=sheen*(.48+.52*clamp(local.y/unit.y,0.,1.))+.085*softbox*(mat<.5?1.:.25);
        float recess=smoothstep(0.,unit.w*.70,min(min(unit.x*.5-abs(local.x),local.y-20.),
          min(unit.y+20.-local.y,unit.z*.5-local.z)));
        float depth=clamp((unit.z*.5-local.z)/unit.z,0.,1.);
        float occlusion=1.-recess*(.09+.32*depth);
        float bays=floor((unit.x-2.*unit.w)/500.)+1.;
        float pitch=(unit.x-unit.w)/bays;
        float left=mod(local.x+unit.x*.5-unit.w*.5,pitch);
        float seam=min(left,pitch-left);
        float contact=exp(-max(0.,seam-unit.w*.5)*.067)*.17;
        float ends=exp(-abs(local.y-20.-unit.w)*.075)+exp(-abs(local.y-20.-unit.y+unit.w)*.075);
        occlusion*=1.-recess*depth*(contact+.12*min(1.,ends));
        float bounce=.965+.038*clamp(local.y/unit.y,0.,1.);
        if(shadowsOn) diffuse*=1.-.25*shadowCoverage(n,L);
        vec3 lit=(surface*diffuse*bounce+vec3(1.,.98,.91)*spec)*occlusion;
        if(mat<-.5){
          float strip=pow(max(0.,1.-abs(refl.y*.88+refl.x*.3-.20)),8.);
          float rim=pow(1.-abs(dot(n,eye)),3.);
          lit=surface*(.52+.26*max(n.y,0.)+.14*max(n.x,0.)+.20*strip)+vec3(.09+.18*strip+.11*rim);
          if(shadowsOn)lit*=1.-.16*shadowCoverage(n,L);
        }
        gl_FragColor=vec4(lit,1.);
      }`;

    function shader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, vert));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let offset = 0,
      count = 0;
    for (const [name, size] of [
        ['pos', 3],
        ['normal', 3],
        ['colour', 3],
        ['uv', 2],
        ['kind', 1]
      ]) {
      const i = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 48, offset * 4);
      offset += size;
    }
    const loc = Object.fromEntries(['right', 'up', 'eye', 'scale', 'screenOffset', 'middle', 'clipDepth', 'offset',
      'unit','shadowSide','lightSpan','shadowPass','shadowsOn','shadowMap','faceMap','edgeMap','faceReady','edgeReady'
    ].map(k => [k, gl.getUniformLocation(prog, k)]));
    gl.enable(gl.DEPTH_TEST);
    const shadowSide=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    gl.uniform1f(loc.shadowSide,shadowSide);
    const shadowTarget=gl.createFramebuffer(), shadowTexture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,shadowTexture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,shadowSide,shadowSide,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const depthBuffer=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER,depthBuffer);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,shadowSide,shadowSide);
    gl.bindFramebuffer(gl.FRAMEBUFFER,shadowTarget);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,shadowTexture,0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depthBuffer);
    const shadowsOn=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.uniform1i(loc.shadowsOn,shadowsOn?1:0);
    let dirtyShadow=true;
    const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
    const textures = {};
    for (const [kind,name] of [[1,'faceMap'],[2,'edgeMap']]) {
      gl.activeTexture(gl.TEXTURE0 + kind);
      textures[kind] = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, textures[kind]);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([215,191,156]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.uniform1i(loc[name], kind);
    }
    gl.activeTexture(gl.TEXTURE0);
    function drawInstances(kits){
      for(const kit of kits)for(const offset of kit.instances){
        gl.uniform3fv(loc.offset,offset);
        gl.drawArrays(gl.TRIANGLES,kit.start,kit.count);
      }
    }
    return {
      maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      setMaterial(kind,image) {
        gl.activeTexture(gl.TEXTURE0 + kind);
        gl.bindTexture(gl.TEXTURE_2D, textures[kind]);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        if(anisotropy) gl.texParameterf(gl.TEXTURE_2D,anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,
          Math.min(16,gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        gl.uniform1i(kind === 1 ? loc.faceReady : loc.edgeReady,1);
        gl.activeTexture(gl.TEXTURE0);
      },
      upload(polys) {
        count = polys.reduce((n, p) => n + 3 * (p.points.length - 2), 0);
        const data = new Float32Array(count * 12);
        let at = 0;
        for (const p of polys)
          for (let i = 1; i < p.points.length - 1; i++)
            for (const j of [0, i, i + 1]) {
              data.set(p.points[j], at);
              data.set(p.normal, at + 3);
              data.set(p.colour, at + 6);
              data.set(p.uv[j], at + 9);
              data[at + 11] = p.kind;
              at += 12;
            }
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        dirtyShadow=true;
      },
      draw(f, w, h, m) {
        gl.uniform1f(loc.middle,m.height/2);
        gl.uniform1f(loc.lightSpan,Math.hypot(m.width,m.height,m.depth)*.57+60);
        if(dirtyShadow && shadowsOn){
          gl.bindFramebuffer(gl.FRAMEBUFFER,shadowTarget);
          gl.bindTexture(gl.TEXTURE_2D,null);
          gl.uniform1i(loc.shadowPass,1);
          gl.disable(gl.DITHER);
          gl.viewport(0,0,shadowSide,shadowSide);
          gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
          drawInstances(m.kits);
          gl.bindFramebuffer(gl.FRAMEBUFFER,null);
          gl.enable(gl.DITHER);
          dirtyShadow=false;
        }
        gl.uniform1i(loc.shadowPass,0);gl.bindTexture(gl.TEXTURE_2D,shadowTexture);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        for (const name of ['right', 'up', 'eye']) gl.uniform3fv(loc[name], f[name]);
        gl.uniform2f(loc.scale, 2 * f.scale / w, 2 * f.scale / h);
        gl.uniform2f(loc.screenOffset, 2 * f.center[0] / w - 1, 1 - 2 * f.center[1] / h);
        gl.uniform1f(loc.middle, m.height / 2);
        gl.uniform1f(loc.clipDepth, m.width + m.height + m.depth);
        gl.uniform4fv(loc.unit, m.unit);
        drawInstances(m.kits);
      }
    };
  }

  function create(canvas, background, overlay, onMaterialsChanged) {
    let engine;
    const softwareMaps={};
    try {
      engine = gpu(canvas);
    } catch (e) {
      console.warn('Canvas preview fallback', e);
    }
    if (!engine && !canvas.getContext('2d')) {
      const next = canvas.cloneNode(false);
      canvas.replaceWith(next);
      canvas = next;
    }
    const full = (engine?.maxTexture ?? 4096) >= 4096 && !navigator.connection?.saveData;
    const maps=[[1,'plywood-face-1k.webp'],[2,'plywood-edge.webp']];
    if(full) maps.push([1,'plywood-face-4k.webp']);
    for(const [kind,filename] of maps){
      const picture = new Image();
      picture.onload = () => {
        if((materialImages[kind]?.width ?? 0) > picture.width) return;
        let bitmap = picture;
        if(engine && picture.width > engine.maxTexture) {
          bitmap = document.createElement('canvas');
          bitmap.width = engine.maxTexture;
          bitmap.height = Math.max(1,picture.height * bitmap.width / picture.width);
          bitmap.getContext('2d').drawImage(picture,0,0,bitmap.width,bitmap.height);
        }
        materialImages[kind] = bitmap;
        if(!engine){
          const copy=document.createElement('canvas');
          copy.width=bitmap.width;copy.height=bitmap.height;
          const raster=copy.getContext('2d');raster.drawImage(bitmap,0,0);
          try{softwareMaps[kind]=raster.getImageData(0,0,copy.width,copy.height);}catch{/* Local file preview can restrict pixel reads. */}
        }
        try { engine?.setMaterial(kind,bitmap); }
        catch(error) { if(location.protocol !== 'file:') throw error; }
        canvas.dataset[kind === 1 ? 'facePixels' : 'edgePixels'] = String(bitmap.width);
        onMaterialsChanged?.();
      };
      picture.src = filename;
    }
    const released=new Set();
    let model, source, construction, batches, isolated=false, selected = null, surface = null, joint='module',
      scene = 'studio',
      amount = .6;
    const pose = {
      yaw: .49,
      pitch: .26,
      zoom: 1,
      panX: 0,
      panY: 0
    };

    function draw(dimensions = false) {
      if (!model) return;
      const {
        width: w,
        height: h
      } = canvas.getBoundingClientRect();
      if (!w || !h) return;
      const targetRatio=Math.max(engine ? 1.5 : 1,devicePixelRatio || 1);
      const ratio=Math.min(targetRatio,2.5,Math.sqrt(3600000/(w*h)));
      for (const c of [canvas, background, overlay]) {
        if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) {
          c.width = Math.round(w * ratio);
          c.height = Math.round(h * ratio);
        }
      }
      const f = frame(model, w, h, pose);

      function context(c) {
        const ctx = c.getContext('2d');
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, w, h);
        return ctx;
      }
      const bg = context(background);
      if (!isolated && scene !== 'assembly' && f.eye[1]>=0) StudioScene.ground(bg, model, f, scene === 'room');
      if (engine) engine.draw(f, w, h, {
        ...model,
        kits: batches.map(b => b.kit)
      });
      else {
        const ctx = context(canvas);
        const layers=batches.flatMap(batch=>batch.kit.instances.map(offset=>({polys:batch.polys,offset})));
        drawDiagram(ctx,[],f,layers,ratio,softwareMaps);
      }
      const info = context(overlay);
      if (surface) StudioScene.surfaceMarker(info,model,f,surface);
      else if (scene !== 'assembly') StudioScene.outline(info, model, f, selected);
      if (!isolated && dimensions && scene !== 'assembly') {
        const {
          width: W,
          height: H,
          depth: D
        } = model;

        function measure(a, b, ox, oy, label) {
          const A = f.project(a),
            B = f.project(b);
          if (Math.hypot(A[0] - B[0], A[1] - B[1]) < 36) return;
          info.lineWidth = 1;
          info.strokeStyle = '#827d70';
          info.beginPath();
          for (const P of [A, B]) {
            info.moveTo(...P);
            info.lineTo(P[0] + ox * 1.15, P[1] + oy * 1.15);
          }
          info.moveTo(A[0] + ox, A[1] + oy);
          info.lineTo(B[0] + ox, B[1] + oy);
          info.stroke();
          const x = (A[0] + B[0]) / 2 + ox,
            y = (A[1] + B[1]) / 2 + oy;
          info.font = '11px monospace';
          const tw = info.measureText(label).width;
          info.fillStyle = '#f3f1eb';
          info.fillRect(x - tw / 2 - 4, y - 8, tw + 8, 16);
          info.fillStyle = '#413e37';
          info.textAlign = 'center';
          info.fillText(label, x, y + 4);
        }
        measure([-W / 2, 0, D / 2], [W / 2, 0, D / 2], 0, 20, W + ' mm');
        measure([-W / 2, 0, D / 2], [-W / 2, H, D / 2], -16, 0, H + '');
        measure([W / 2, 0, -D / 2], [W / 2, 0, D / 2], 14, 12, D + '');
      }
    }

    function rebuild() {
      if (!source) return;
      model = scene === 'assembly' ? StudioScene.exploded(source, surface?.id ?? selected?.id, amount) : StudioScene.releasedModel(source,released);
      if(scene==='assembly'&&joint!=='module'){
        const mod=source.modulesList.find(m=>m.id===model.modulesList[0].id);
        model=StudioScene.jointSample(source,mod,construction.plans.get(mod.kit),joint,amount)??model;
      }
      if(isolated && surface){
        const mod=source.modulesList.find(m=>m.id===surface.id);
        const p=mod?.kit.pieces.find(p=>p.panel===surface.panel);
        if(p){
          const pieces=[{...p,x:0,y:p.sy/2,z:0,grainOffset:grainOffset(p)}],instances=[[0,0,0]];
          const kit={pieces,instances,index:0};
          model={...source,pieces,instances,kits:[kit],modulesList:[{...mod,kit,offset:instances[0]}],
            width:p.sx,height:p.sy,depth:p.sz};
        }
      }
      const kits = [...model.kits];
      if (scene === 'room' && model.unit[0] >= 245 && model.unit[2] >= 170) {
        const off = [model.width / 2 - model.unit[0] / 2, model.height, model.depth / 2 - model.unit[2] /
          2
        ];
        const books = [];
        for (const [i, finish] of ['forest', 'ember'].entries()) {
          for (const [y, sy, material] of [
              [1, 2, finish],
              [11, 18, 'chalk'],
              [21, 2, finish]
            ]) {
            books.push({
              x: i * 8,
              y: y + i * 22,
              z: i * 3,
              sx: 210 - (material === 'chalk' ? 3 : 0),
              sy,
              sz: 148 - (material === 'chalk' ? 3 : 0),
              grain: 1,
              material,
              book: true
            });
          }
        }
        kits.push({
          pieces: books,
          instances: [off]
        });
      }
      let total = 0;
      batches = kits.map(kit => {
        const original=scene==='assembly'?source.modulesList.find(m=>m.id===model.modulesList[0].id).kit:(kit.sourceKit??kit);
        const plan=kit.plan??construction.plans.get(original);
        const spread=scene==='assembly'?amount:0;
        const holes=spread?plan?.holes:plan?.holes.filter(h=>h.type==='cup');
        const polys = mesh({...kit,holes,fittings:plan?.fittings,spread}),
          count = polys.reduce((n, p) => n + (p.points.length - 2) * 3, 0);
        const batch = {
          kit: {
            ...kit,
            start: total,
            count
          },
          polys
        };
        total += count;
        return batch;
      });
      if (engine) engine.upload(batches.flatMap(b => b.polys));
    }
    return {
      pose,
      draw,
      setJoint(key){joint=key;rebuild();},
      hasHinge(id){
        const mod=source.modulesList.find(m=>m.id===id)??source.modulesList[0];
        return construction.plans.get(mod.kit).fittings.some(f=>f.style==='hinge');
      },
      isReleased(id,bay){return released.has(id+'.front'+bay);},
      pressDoor(id,bay){
        const mod=source.modulesList.find(m=>m.id===id);
        if(!mod?.bays[bay]?.closed||isolated||scene==='assembly')return;
        const key=id+'.front'+bay;
        if(released.has(key))released.delete(key);else released.add(key);
        rebuild();
      },
      latchAll(){if(released.size){released.clear();rebuild();}},
      setModel(m) {
        source = m;
        for(const key of released){
          const [id,bay]=key.split('.front');
          if(!m.modulesList.find(mod=>mod.id===id)?.bays[Number(bay)]?.closed)released.delete(key);
        }
        construction=PlyJoinery.designPlan(m);
        rebuild();
      },
      setSelection(value) {
        selected = value;
        if (scene === 'assembly') rebuild();
      },
      setSurface(value) {
        const moduleChanged=surface?.id!==value?.id;
        const panelChanged=surface?.panel!==value?.panel;
        surface=value;
        if ((scene==='assembly' && moduleChanged)||(isolated&&(moduleChanged||panelChanged))) rebuild();
      },
      isolate(value){isolated=value;rebuild();},
      setScene(mode, spread) {
        scene = mode;
        amount = spread;
        rebuild();
      },
      hit(x, y, parts = false) {
        const {
          width: w,
          height: h
        } = canvas.getBoundingClientRect();
        return StudioScene.pick(model, frame(model, w, h, pose), w, h, x, y, parts || scene === 'assembly');
      }
    };
  }
  return {
    create,
    mesh,
    drawDiagram,
    frame,
    painter,
    grainOffset
  };
})();
