// Workshop sections are drawn in assembly order. Dimensions are in millimetres.
globalThis.PlyJointDetails=(()=>{
  let sheetId=0;
  const sheets={
    connector:{view:'Vertical section',states:['Assembled','Separated'],parts:[
      ['Confirmat screw','7 × 50 mm, countersunk'],['Cap panel','18 mm ply · Ø7 clearance'],['Upright','Ø5 pilot in the centre of the edge']]},
    cup:{view:'Horizontal section · hinge side',states:['Clipped in','Unclipped'],parts:[
      ['Cup in door','Ø35 × 13 mm blind bore'],['Unsprung hinge arm','Pivots on the cup and clips to the plate'],['Mounting plate','Screws to the inside face of the upright']]},
    latch:{view:'Vertical section · free edge',states:['Latched','Released'],parts:[
      ['Straight adapter','Two screws fix its base directly to the underside of the top'],['Magnetic plunger','Long TIP-ON · approximately 38 mm release travel'],['Screw-on catch','Ø15 mm disc on the back of the door, just below its top edge']]},
    pin:{view:'Vertical section · shelf edge',states:['Supported','Lifted'],parts:[
      ['Side or divider','Ø5 × 8 mm blind hole'],['Stopped steel pin','Four per shelf'],['Loose shelf','1.5 mm fitting clearance per side']]},
    insert:{view:'Vertical section · underside',states:['Assembled','Separated'],parts:[
      ['Timber insert','M6 × 13 mm, fitted from below'],['Recessed foot','38 mm diameter × 20 mm high'],['M6 foot screw','Check engagement against the actual foot']]},
    brace:{view:'Rear corner',states:['Corner fixing','Both diagonals'],parts:[
      ['Round tie rod','Ø4 mm satin stainless steel'],['Corner shoe','Bridges the cap and side, with one screw in each'],['M4 locking nut','A washer bears on the lug. Adjust at the corner']]}
  };
  const path=(d,cls)=>'<path class="'+cls+'" d="'+d+'"/>';
  const rect=(x,y,w,h,cls,rx=0)=>'<rect class="'+cls+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'"/>';
  const circ=(x,y,r,cls)=>'<circle class="'+cls+'" cx="'+x+'" cy="'+y+'" r="'+r+'"/>';
  function tag(n,x,y,tx,ty){
    return path('M'+x+' '+y+'L'+tx+' '+ty,'jd-lead')+circ(tx,ty,2,'jd-dot')+circ(x,y,9,'jd-tag')+
      '<text class="jd-number" x="'+x+'" y="'+(y+3.7)+'" text-anchor="middle">'+n+'</text>';
  }
  function arrow(x1,y1,x2,y2){
    const a=Math.atan2(y2-y1,x2-x1),w=3,h=6;
    return path('M'+x1+' '+y1+'L'+x2+' '+y2,'jd-action')+path('M'+[x2-h*Math.cos(a)-w*Math.sin(a),y2-h*Math.sin(a)+w*Math.cos(a)]+'L'+[x2,y2]+'L'+[x2-h*Math.cos(a)+w*Math.sin(a),y2-h*Math.sin(a)-w*Math.cos(a)],'jd-action');
  }
  const move=(x,y,shapes)=>'<g transform="translate('+x+' '+y+')">'+shapes+'</g>';
  function drawing(key,state,brace){
    const id='jd-'+(++sheetId),s=state,metal='jd-metal';
    function ply(x,y,w,h,vertical=false){
      return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="url(#'+id+(vertical?'v':'h')+')" class="jd-board"/>';
    }
    let art='';
    if(key==='connector'){
      const cap=s?76:62,post=s?127:cap+30,head=s?7:cap;
      art=ply(77,cap,183,30)+ply(151,post,30,174-post,true)+
        path('M158 '+cap+'l3.8 4v26h8.4v-26l3.8 -4z','jd-hole')+
        path('M162 '+post+'v'+Math.min(52,173-post)+'l4 2 4 -2v-'+Math.min(52,173-post)+'z','jd-hole')+
        path('M166 3V178','jd-axis');
      art+=move(166,head,path('M-8 0h16L5 4v18H3.7v56L0 85l-3.7 -7V22H-5V4z',metal)+
        Array.from({length:10},(_,i)=>path('M-4 '+(26+i*5)+'l8 -3','jd-thread')).join('')+
        path('M-3 0l1 2h4l1 -2','jd-line'));
      art+=tag(1,222,head+11,173,head+7)+tag(2,61,cap-14,90,cap+10)+tag(3,225,post+30,170,post+27);
    }else if(key==='cup'){
      const dx=s?38:0;
      art=ply(62,28,30,125,true)+ply(97+dx,121,158,30)+
        move(dx,0,path('M109 121v14q0 7 7 7h27q7 0 7-7v-14','jd-hole')+
          path('M105 120h49v4h-5v9q0 6-6 6h-26q-6 0-6-6v-9h-6z',metal)+
          path('M112 121h36v10q0 5-5 5h-25q-6 0-6-5z','jd-dark')+
          path('M122 132l-16-18 -6-19 5-3 8 19 16 17z',metal)+
          path('M134 129l-17-23 -7-15 4-2 9 17 16 20z',metal)+
          path('M99 100l-5-9 -1-34h10l1 29 8 12 -4 4z',metal)+
          circ(107,99,3,'jd-bolt')+circ(125,130,2.5,'jd-bolt'))+
        rect(92,54,4,42,metal,1)+rect(96,61,4,25,'jd-dark',1);
      if(s)art+=arrow(124,74,104,74);
      art+=tag(1,213+dx,159,145+dx,136)+tag(2,182,42,103+dx,78)+tag(3,39,63,94,65);
    }else if(key==='latch'){
      // Side section at the free edge. 1.4 drawing units per mm.
      const underside=68,closedDoor=204,door=closedDoor+(s?38*1.4:0);
      const axis=underside+8*1.4,catchCentre=axis+3*1.4,nose=closedDoor-3.1*1.4;
      const adapterLength=79*1.4,adapterStart=nose-adapterLength;
      art=ply(51,underside-18*1.4,closedDoor+(18+5)*1.4-51,18*1.4)+
        ply(door,underside+3*1.4,18*1.4,94,true);
      for(const z of [22,54]){
        const x=closedDoor-z*1.4;
        art+=move(x,underside,path('M-2.2 1v-13l2.2-3.5 2.2 3.5V1z',metal)+
          path('M-2 -4l4 -2m-4 -2l4 -2','jd-thread'));
      }
      art+=rect(adapterStart,underside,adapterLength,4,metal,1)+
        rect(adapterStart+1,underside+4,adapterLength-1,14.5*1.4-4,'jd-dark',2)+
        rect(nose,axis-4,door-nose-1,8,metal,1)+rect(door-3,axis-5,2,10,'jd-magnet',1)+
        rect(door-1,catchCentre-7.5*1.4,1,15*1.4,metal)+
        move(door,catchCentre,path('M0 -3l3 1.3h14l3 1.7-3 1.7H3L0 3z',metal));
      if(s)art+=path('M'+closedDoor+' 102v47','jd-axis')+arrow(closedDoor+4,135,door-6,135);
      else art+=arrow(265,132,235,132);
      art+=tag(1,64,107,114,underside+2)+tag(2,152,142,s?231:201,axis)+tag(3,s?289:275,46,door,catchCentre);
    }else if(key==='pin'){
      const sy=s?64:89;
      art=ply(97,28,32,130,true)+ply(132,sy,111,27)+
        path('M129 116h-14v9h14z','jd-hole')+
        rect(115,117,33,7,metal,2)+rect(128,116,2.5,9,'jd-dark',1);
      if(s)art+=arrow(193,98,193,110);
      art+=tag(1,62,91,112,102)+tag(2,171,154,141,121)+tag(3,271,sy-9,220,sy+9);
    }else if(key==='insert'){
      const fy=s?18:0,by=s?39:0;
      art=ply(64,35,182,31)+path('M154 66V43h16v23z','jd-hole')+
        path('M155 45h14v17h4v4h-22v-4h4z',metal)+rect(160,49,4,17,'jd-hole')+
        Array.from({length:4},(_,i)=>path('M154 '+(48+i*3.6)+'l16 -2','jd-thread')).join('')+
        move(0,fy,path('M128 67h68l-4 34h-20v-12h-20v12h-20z','jd-dark')+
          path('M150 83h24v6h-24z',metal)+rect(159,67,6,21,'jd-hole'))+
        move(0,by,path('M159 51h6v39h5v4q-8 5-16 0v-4h5z',metal)+
          Array.from({length:4},(_,i)=>path('M159 '+(54+i*4)+'l6 -2','jd-thread')).join(''));
      art+=tag(1,101,18,157,52)+tag(2,236,96+fy,189,83+fy)+tag(3,108,140+by/2,157,92+by);
    }else{
      const angle=Math.atan2(Math.abs(brace?.dy??444),brace?.dx??1224);
      if(s){
        const scale=Math.min(207/(brace?.dx??1224),104/Math.abs(brace?.dy??444));
        const w=(brace?.dx??1224)*scale,h=Math.abs(brace?.dy??444)*scale;
        const a=160-w/2,b=160+w/2,t=90-h/2,d=90+h/2;
        art=ply(a-5,t-5,w+10,5)+ply(a-5,d,w+10,5)+ply(a-5,t,5,h,true)+ply(b,t,5,h,true)+
          path('M'+a+' '+d+'L'+b+' '+t+'M'+a+' '+t+'L'+b+' '+d,'jd-rod');
        for(const [x,y] of [[a,d],[b,t],[a,t],[b,d]])art+=circ(x,y,1.8,'jd-bolt');
        art+=tag(1,120,151,160-w*.19,90+h*.19)+tag(2,268,27,b,t);
      }else{
        art=ply(61,30,197,34)+ply(61,64,34,95,true)+
          path('M73 42h56v12l-22 22-21 15H73z',metal);
        for(const [x,y] of [[115,48],[80,80]])art+=circ(x,y,5,'jd-bolt')+path('M'+(x-2.5)+' '+y+'h5','jd-line');
        const ax=95,ay=64;
        art+='<g transform="translate('+ax+' '+ay+') rotate('+(angle*180/Math.PI)+')">'+
          rect(-15,-2.3,144,4.6,metal,1)+rect(-2,-9,4,18,'jd-dark',.7)+
          rect(-4,-8,2,16,'jd-bolt')+path('M-12 -5l2 -2h5v14h-5l-2 -2z',metal)+'</g>'+
          tag(1,224,137,ax+93*Math.cos(angle),ay+93*Math.sin(angle))+
          tag(2,147,21,119,45)+tag(3,42,114,ax-8*Math.cos(angle),ay-8*Math.sin(angle));
      }
    }
    const pattern=(k,angle)=>'<pattern id="'+id+k+'" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate('+angle+')"><rect width="6" height="6" fill="#f2e1c5"/><path d="M0 .5H6M0 4.5H6" stroke="#cfae83" stroke-width=".65"/></pattern>';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','24 0 280 188');svg.setAttribute('class','joint-drawing jd-svg');
    svg.setAttribute('role','img');svg.setAttribute('aria-label',sheets[key].view+' · '+sheets[key].states[s]+'. '+sheets[key].parts.map(([n],i)=>(i+1)+' '+n).join(', '));
    svg.innerHTML='<defs>'+pattern('h',0)+pattern('v',90)+'</defs>'+art;
    return svg;
  }
  function create(key,{print=false,brace}={}){
    const spec=sheets[key],make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n;};
    const root=make('figure','jd-figure'),bar=make('figcaption','jd-head',spec.view);
    const group=make('div','jd-states'),body=make('div','jd-body'),stage=make('div','jd-stage'),legend=make('ol','jd-legend');
    for(const [name,hint] of spec.parts){
      const li=make('li','');li.append(make('span','jd-index',String(legend.children.length+1)),make('span','jd-key',name),make('small','',hint));legend.append(li);
    }
    if(print){
      stage.classList.add('jd-pair');
      spec.states.forEach((name,i)=>{const side=make('div','');side.append(make('small','jd-phase',name),drawing(key,i,brace));stage.append(side);});
    }else{
      group.setAttribute('role','group');group.setAttribute('aria-label','Joint illustration state');
      function set(i){stage.replaceChildren(drawing(key,i,brace));[...group.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));}
      spec.states.forEach((label,i)=>{const b=make('button','',label);b.type='button';b.onclick=()=>set(i);group.append(b);});
      bar.append(group);set(key==='brace'?1:0);
    }
    body.append(stage,legend);root.append(bar,body);return root;
  }
  return {create};
})();
