/* Finished model coordinates are millimetres: X across, Y away from the front run, Z up. */
(function (scope) {
  'use strict';
  const maxColumns = 10, maxTiers = 10, standard = 396;
  const nominalThicknesses = [12,18,24,30];
  const finishIds = ['birch','ember','chalk','ochre','forest','blue','grey'];
  const limits = {w:[240,1200],h:[200,1200],d:[200,900]};
  const maxBlankLength = 2420;
  const rubberFoot = {diameter:38, height:20, edgeInset:40};
  const round = n => Math.round(n * 100) / 100;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const finish = (id, fallback) => finishIds.includes(id) ? id : fallback;
  const getNumber = (n, fallback) => Number.isFinite(n) ? n : fallback;

  function readHeights(input, warnings) {
    const rows = Array.isArray(input) ? input : [[1],[]];
    const width = clamp(Math.max(1,...rows.slice(0,2).map(row=>Array.isArray(row)?row.length:0)),1,maxColumns);
    let invalid = rows.length > 2;
    const grid = [0,1].map(run => {
      const row = rows[run] ?? [];
      if (!Array.isArray(row) || row.length > maxColumns) invalid = true;
      return Array.from({length:width}, (_, col) => {
        const n = Array.isArray(row) ? row[col] ?? 0 : 0;
        const height = clamp(Math.trunc(getNumber(n,0)),0,maxTiers);
        if (height !== n) invalid = true;
        return height;
      });
    });
    if (invalid) warnings.push('Use 0–10 tiers in each of up to ten columns and two depth runs.');
    return grid;
  }

  // Heights describe solid columns growing from the base; test for edge-connected islands in plan.
  function connected(grid) {
    const occupied = new Set();
    for (let r=0; r<2; r++) grid[r].forEach((h,c) => {if (h) occupied.add(r*maxColumns+c);});
    if (!occupied.size) return false;
    const queue = [occupied.values().next().value]; occupied.delete(queue[0]);
    for (let i=0; i<queue.length; i++) {
      const n=queue[i], col=n%maxColumns;
      for (const next of [col>0?n-1:-1,col<maxColumns-1?n+1:-1,n<maxColumns?n+maxColumns:n-maxColumns]) {
        if (occupied.delete(next)) queue.push(next);
      }
    }
    return !occupied.size;
  }

  function occupiedRuns(row, level) {
    const runs = [];
    for (let i=0; i<row.length; i++) {
      if (row[i]<Math.max(1,level)) continue;
      const start=i;
      while (i+1<row.length && row[i+1]>=Math.max(1,level)) i++;
      runs.push([start,i+1]); // End is the boundary after the last bay.
    }
    return runs;
  }

  // C04 mounts to the four corners of a single uninterrupted rear opening.
  // Keep the frame envelope independent of the pad projection and foot height.
  function rearBracing(cfg, frame) {
    const {size, runs, heights, cells, tiers, thickness, moduleSize, fittings, feetHeight, counts}=frame;
    const run=cells[0]?.run;
    const cols=heights[run]?.flatMap((n,i)=>n?[i]:[]) || [];
    const endBay=c=>c.col===cols[0] || c.col===cols.at(-1);
    let braceLimit='';
    if(runs!==1)braceLimit='Use one depth run so the rear corners stay clear.';
    else if(cols.at(-1)-cols[0]+1!==cols.length || cells.length!==cols.length*tiers)
      braceLimit='Make the grid rectangular with all columns the same height.';
    else if(thickness!==18 || moduleSize.w!==396 || moduleSize.h!==432 || moduleSize.d!==396)
      braceLimit='Choose standard modules and 18 mm plywood for this prototype.';
    else if(size.w>maxBlankLength || fittings.seamKits)braceLimit='Use continuous horizontal panels that fit one sheet length.';
    else if(cells.some(c=>endBay(c) && (c.tier===0 || c.tier===tiers-1) && c.front==='drawer'))
      braceLimit='Keep drawers out of the four corner bays to leave room for the folded brackets.';
    if(cfg.brace!=='C04' || counts.backs || braceLimit)return {brace:null,braceLimit};
    const inset=48, rearAllowance=18;
    const eyeSpan=Math.hypot(size.w-2*inset,size.h-feetHeight-2*inset);
    const brace={revision:'C04',run,eyeSpan,inset,rearAllowance,installedDepth:round(size.d+rearAllowance),
      cableDiameter:3,wireCentres:[5,9.5],plateInset:3,plateThickness:3};
    // Drill both ends of each corner upright. Move those uprights with the corners
    // on extension, leaving any intervening uprights undrilled for the brace.
    Object.assign(fittings,{braceBrackets:4,braceCables:2,braceScrews:8,braceInserts:4+4*Math.min(2,tiers),bracePads:4,bracePivots:4});
    return {brace,braceLimit};
  }

  function build(input={}) {
    const cfg = input || {};
    const warnings=[], reviewNotes=[];
    const heights=readHeights(cfg.heights,warnings);
    const thickness=nominalThicknesses.includes(cfg.thickness) ? cfg.thickness : 18;
    if (cfg.thickness != null && cfg.thickness!==thickness) warnings.push('Choose 12, 18, 24 or 30 mm plywood.');
    const sizeDefault={w:standard,h:standard+2*thickness,d:standard};
    const moduleSize={...sizeDefault};
    if (cfg.customSize) {
      for (const axis of ['w','h','d']) {
        const raw=cfg.moduleSize?.[axis] ?? sizeDefault[axis];
        moduleSize[axis]=round(clamp(getNumber(raw,sizeDefault[axis]),...limits[axis]));
        if (raw!==moduleSize[axis]) warnings.push('Module '+axis+' must be within '+limits[axis].join('–')+' mm.');
      }
    }
    const {w,h,d}=moduleSize, pitchX=round(w-thickness), pitchZ=round(h-thickness);
    const widthClear=round(w-2*thickness), heightClear=round(h-2*thickness);
    const firstRun=heights.findIndex(row=>row.some(Boolean));
    const firstCol=heights[0].findIndex((_,c)=>heights[0][c] || heights[1][c]);
    if (firstCol===-1) warnings.push('Keep at least one bay in the design.');
    else if (!connected(heights)) warnings.push('Connect each bay to a neighbouring side or an aligned bay in the other depth run.');
    const columns=heights[0].length, tiers=Math.max(...heights.flat()), runs=heights.filter(r=>r.some(Boolean)).length;
    const standardBay=thickness===18 && w===396 && h===432 && d===396;
    const useB01=standardBay && tiers===1 && runs===1;
    const feetHeight=cfg.feet!==false && firstCol!==-1 ? rubberFoot.height : 0;
    const xAt=c=>round((c-firstCol)*pitchX), yAt=r=>round((r-firstRun)*d), zAt=k=>round(feetHeight+k*pitchZ);
    const panels=[], cells=[], nodes=[], depthConnections=[], feet=[], shelfSupports=[], shelfBores=[], b01=[], cutsBySpec=new Map();
    const counts={cells:0,panels:0,structural:0,uprights:0,shortHorizontals:0,longHorizontals:0,squares:0,longs:0,backs:0,shelves:0,drawerDecks:0,doors:0,drawers:0};
    const fittings={bodies:0,inserts:0,blinds:0,through:0,depthSeams:0,backKits:0,seamKits:0,hinges:0,latches:0,runnerPairs:0,shelfSupports:0,rubberFeet:0,footInserts:0,footBolts:0};
    const frameFinish=finish(cfg.frameFinish,'birch'), backFinish=finish(cfg.backFinish,'birch'), frontFinish=finish(cfg.frontFinish,'birch');
    const backs=new Set(Array.isArray(cfg.backs) ? cfg.backs : []);

    function panel(id,kind,name,xyz,size,grain,stock,baseFinish,extra={}) {
      const [pw,pd,ph]=size.map(round),[x,y,z]=xyz.map(round);
      const axes={x:pw,y:pd,z:ph};
      const surfaceAxes=['x','y','z'].filter(axis=>axis!==stock);
      const other=surfaceAxes.find(axis=>axis!==grain);
      const p={id,kind,name,x,y,z,w:pw,d:pd,h:ph,grain,stockAxis:stock,
        length:axes[grain],width:axes[other],thickness:axes[stock],
        finish:finish(cfg.finishes?.[id],baseFinish),...extra};
      panels.push(p);
      const key=[kind,p.length,p.width,p.thickness,p.finish].join('|');
      let cut=cutsBySpec.get(key);
      if (!cut) {
        cut={kind,name,length:p.length,width:p.width,thickness:p.thickness,finish:p.finish,qty:0,ids:[],
          illustrative:!!p.illustrative,note:p.note || ''};
        cutsBySpec.set(key,cut);
      }
      cut.qty++; cut.ids.push(id);
      return p;
    }

    let legacySplit=false, shelvesLimited=false;
    for (let run=0;run<2;run++) {
      const row=heights[run], y=yAt(run);
      for (let level=0;level<=Math.max(...row);level++) {
        const z=zAt(level);
        for (const [start,end] of occupiedRuns(row,level)) {
          const segments=[];
          const surface=level===0?'base':row.slice(start,end).some(height=>height>level)?'middle':'top';
          const override=cfg.seams?.[surface];
          const pattern=['continuous','perBay','leftPair','rightPair'].includes(override) ? override : cfg.seam || 'continuous';
          // At an interior joint the two blank edges meet exactly at the shared upright centre.
          const edge=b=>round(xAt(b)+(b===start?0:b===end?thickness:thickness/2));
          for (let a=start;a<end;) {
            let b=a+1;
            let target=end;
            if (pattern==='perBay') target=b;
            if (pattern==='leftPair') target=Math.min(end,a+2);
            // When an odd number of bays is left, put the single bay to the left of the pairs.
            if (pattern==='rightPair') target=Math.min(end,a+((end-a)%2?1:2));
            // Only reproduce implicit splits from a saved, pre-R04 design.
            // Never substitute an unverified joint to make a new layout fit.
            if (cfg.panelRule==='legacy') {
              while (b<target && edge(b+1)-edge(a)<=maxBlankLength) b++;
              if (b<target) legacySplit=true;
            } else b=target;
            const length=round(edge(b)-edge(a));
            const id='H-'+run+'-'+level+(a?'-'+a:'');
            const cap=panel(id,'horizontal','Horizontal panel',[edge(a),y,z],[length,d,thickness],
              'x','z',frameFinish,{run,level,surface,firstColumn:a,lastColumn:b-1});
            segments.push(cap);
            if (b===a+1) counts.shortHorizontals++; else counts.longHorizontals++;
            a=b;
          }
          for (let boundary=start;boundary<=end;boundary++) {
            const left=row[boundary-1]||0,right=row[boundary]||0;
            const stack=Math.max(left,right), above=level<stack, below=level>0 && level<=stack;
            const serviceSide=right>left?'+x':'-x';
            const stationPanels=segments.filter(p=>p.firstColumn<=boundary && p.lastColumn+1>=boundary);
            const kind=stationPanels.length>1?'seam':above&&below?'through':'blind';
            const centre=round(xAt(boundary)+thickness/2);
            nodes.push({id:'J-'+run+'-'+boundary+'-'+level,run,boundary,level,x:centre,y,z:round(z+thickness/2),
              panelId:stationPanels[0].id,panelIds:stationPanels.map(p=>p.id),above,below,serviceSide,kind,insertCount:kind==='seam'?0:2});
            if (kind==='seam') fittings.seamKits++;
            else {
              fittings.inserts+=2;
              fittings.bodies+=2*(Number(above)+Number(below));
              if (kind==='through') fittings.through+=2; else fittings.blinds+=2;
            }
            if (above) {
              panel('U-'+run+'-'+boundary+'-'+level,'upright','Upright',[xAt(boundary),y,z+thickness],
                [thickness,d,heightClear],'z','x',frameFinish,{run,boundary,tier:level,serviceSide});
              counts.uprights++;
            }
          }
          // Each base blank has an independent, inset mounting at each end. A continuous
          // blank also gets a row under each intervening upright. No insert lands on a seam.
          if (level===0 && feetHeight) {
            const rows=d<=600 ? 2 : Math.floor(d/500)+2;
            for (const cap of segments) {
              const inset=rubberFoot.edgeInset;
              const positions=[cap.x+inset];
              for (let c=cap.firstColumn+1;c<=cap.lastColumn;c++) positions.push(xAt(c)+thickness/2);
              positions.push(cap.x+cap.w-inset);
              for (const [col,x] of positions.entries()) for (let j=0;j<rows;j++) {
                feet.push({id:'F-'+cap.id+'-'+col+'-'+j,panelId:cap.id,run,x:round(x),
                  y:round(y+inset+(d-2*inset)*j/(rows-1)),z:0,diameter:rubberFoot.diameter,height:feetHeight});
              }
            }
          }
        }
      }
      for (let col=0;col<row.length;col++) for (let tier=0;tier<row[col];tier++) {
        const id=[run,col,tier].join(':'), bay=cfg.bays?.[id] || {};
        const front=['open','door','drawer'].includes(bay.front)?bay.front:'open';
        const requestedShelves=clamp(Math.trunc(getNumber(bay.shelves,0)),0,3);
        // The drawer and its cover keep their height when adjustable shelves are added.
        const coverLevel=front==='drawer' ? (standardBay ? (heightClear-thickness)/2 : round(Math.min(260,heightClear*.46))) : 0;
        const shelfZoneBottom=front==='drawer' ? coverLevel+thickness : 0;
        const minGap=20;
        const maxShelves=front==='drawer' ? clamp(Math.floor((heightClear-shelfZoneBottom-minGap)/(thickness+minGap)),0,3) : 3;
        const shelves=Math.min(requestedShelves,maxShelves);
        if (shelves<requestedShelves) shelvesLimited=true;
        const back=backs.has(id), x=round(xAt(col)+thickness), z=round(zAt(tier)+thickness);
        const adjustable=standardBay && front!=='drawer' && shelves===1;
        const shelfOffset=adjustable && [-32,32].includes(bay.shelfOffset) ? bay.shelfOffset : 0;
        const cell={id,run,col,tier,x,y,z,w:widthClear,h:heightClear,d,front,shelves,maxShelves,back,outward:run===0?-1:1,
          adjustable,shelfOffset};
        cells.push(cell);
        function addBayPanel(prefix,kind,name,dx,dy,dz,pw,pd,ph,grain,stock,colour,extra={}) {
          return panel(prefix+'-'+id,kind,name,[x+dx,run===0?y+dy:y+d-dy-pd,z+dz],[pw,pd,ph],
            grain,stock,colour,{run,col,tier,cellId:id,outward:cell.outward,...extra});
        }
        // Four supports per panel. The spare pin positions use the same upright
        // datum, irrespective of the shelf height selected by the customer.
        function supportPanel(p) {
          const setback=Math.min(col%2?76:40,p.d/3);
          // Alternate adjacent columns to separate opposing Ø5 × 8.5 bores.
          const stagger=(col-firstCol)%2*32;
          const ys=standardBay ? [75+stagger,342-stagger].map(depth=>run===0?y+depth:y+d-depth)
            : [p.y+setback,p.y+p.d-setback];
          for (const side of [0,1]) for (const [index,depth] of ys.entries()) {
            const xSeat=round(x+side*widthClear), ySeat=round(depth);
            for (const offset of adjustable?[-32,0,32]:[0]) {
              const zSeat=round(p.z-shelfOffset+offset), occupied=offset===shelfOffset;
              const bore={id:'K-'+p.id+'-'+side+'-'+index+(adjustable?'-Z'+(zSeat-z-5):''),
                panelId:'U-'+run+'-'+(col+side)+'-'+tier,shelfId:p.id,occupied,
                face:side?'-x':'+x',x:xSeat,y:ySeat,z:zSeat,
                sidePosition:[xSeat,ySeat,round(zSeat-5)],boreDiameter:5,boreDepth:8.5};
              shelfBores.push(bore);
              if (occupied) shelfSupports.push(bore);
            }
          }
        }
        if (back) {
          const panel=addBayPanel('B','back','Removable back',1,d-6-(useB01?5:0),1,widthClear-2,6,heightClear-2,'z','y',backFinish,
            {illustrative:true,openingWidth:widthClear,openingHeight:heightClear,
              note:useB01?'B01 trial. Check the four face fixings, 5 mm inset and rear access.':'Provisional blank. Confirm stock, release catches and clearance.'});
          if (useB01) {
            panel.backSystem='B01';
            for (const top of [false,true]) {
              const cap=panels.find(p=>p.kind==='horizontal' && p.run===run && p.level===Number(top) &&
                p.firstColumn<=col && p.lastColumn>=col);
              for (const screwX of [x+50,x+widthClear-50]) {
                b01.push({panelId:panel.id,capId:cap.id,cellId:id,top,
                  x:screwX,y:run===0?y+d-26:y+26,z:top?z+heightClear:z});
              }
            }
          }
          counts.backs++; fittings.backKits++;
        }
        if (front==='door') {
          // Hinge the outer doors away from the centre, viewed from this run.
          const rightmost=(row[col-cell.outward]??0)<=tier;
          cell.hingeSide=standardBay && rightmost && row[col+cell.outward]>tier ? 'right' : 'left';
          addBayPanel('D','door','Inset door',3,5,3,widthClear-6,thickness,heightClear-6,'z','y',frontFinish);
          counts.doors++; fittings.hinges+=heightClear>800?3:2; fittings.latches++;
        }
        if (front==='drawer') {
          const faceHeight=round(coverLevel-6);
          const innerWidth=widthClear-26, wall=12, floor=6, drawerZ=10;
          const runnerLength=Math.floor((d-thickness-5-(back?14:8))/50)*50;
          const wallH=round(Math.min(faceHeight-18,260));
          cell.runnerLength=runnerLength;
          if (standardBay) cell.runnerAxis=64;
          // Accuride 3832TR: 300–700 mm in 50 mm steps. Drawer box no wider than slide.
          if(runnerLength>=300 && runnerLength<=700 && innerWidth<=runnerLength && wallH>=45.7)
            cell.runnerCode='DZ3832-'+String(runnerLength/10).padStart(4,'0')+'TR';
          addBayPanel('DF','drawerFront','Drawer front',3,5,3,widthClear-6,thickness,faceHeight,'x','y',frontFinish);
          const dy=5+thickness;
          addBayPanel('DS-L','drawerSide','Drawer side',13,dy,drawerZ+floor,wall,runnerLength,wallH,'y','x','birch');
          addBayPanel('DS-R','drawerSide','Drawer side',13+innerWidth-wall,dy,drawerZ+floor,wall,runnerLength,wallH,'y','x','birch');
          addBayPanel('DI','drawerInnerFront','Drawer box front',13+wall,dy,drawerZ+floor,innerWidth-2*wall,wall,wallH,'x','y','birch');
          addBayPanel('DB','drawerBack','Drawer box back',13+wall,dy+runnerLength-wall,drawerZ+floor,innerWidth-2*wall,wall,wallH,'x','y','birch');
          addBayPanel('DU','drawerBase','Drawer bottom',13,dy,drawerZ,innerWidth,runnerLength,floor,'x','z','birch');
          const coverDepth=d-5-(standardBay || back?14:8);
          const sideGap=standardBay?1.5:.5;
          const cover=addBayPanel('T','fixedShelf','Lift-off drawer cover',sideGap,5,coverLevel,widthClear-2*sideGap,coverDepth,thickness,'x','z',frameFinish);
          supportPanel(cover);
          counts.drawerDecks++;
          counts.drawers++; fittings.runnerPairs++;
        }
        const inset=front==='door'?thickness+17:standardBay?5:12;
        const shelfDepth=d-inset-(standardBay || back?14:8);
        for (let i=0;i<shelves;i++) {
          const gap=(heightClear-shelfZoneBottom-shelves*thickness)/(shelves+1);
          const shelf=addBayPanel('S'+(i+1),'shelf','Adjustable shelf',1.5,inset,
            shelfZoneBottom+(i+1)*gap+i*thickness+shelfOffset,widthClear-3,shelfDepth,thickness,'x','z',frameFinish);
          supportPanel(shelf); counts.shelves++;
        }
      }
    }

    for (let tier=0;tier<tiers;tier++) {
      const boundaries=new Set();
      for (let c=0;c<columns;c++) if (heights[0][c]>tier && heights[1][c]>tier) {
        boundaries.add(c); boundaries.add(c+1);
      }
      for (const boundary of boundaries) depthConnections.push({tier,boundary});
    }
    fittings.depthSeams=depthConnections.length;
    fittings.shelfSupports=shelfSupports.length;
    fittings.backAngles=b01.length;
    fittings.rubberFeet=fittings.footInserts=fittings.footBolts=feet.length;
    counts.cells=cells.length; counts.panels=panels.length;
    counts.structural=counts.uprights+counts.shortHorizontals+counts.longHorizontals;
    counts.squares=panels.filter(p=>(p.kind==='horizontal'||p.kind==='upright') && p.length===p.width).length;
    counts.longs=counts.longHorizontals;
    const restrictedAccess=cfg.restrictedAccess===true;
    const longest=panels.reduce((v,p)=>Math.max(v,p.length,p.width),0);
    const oversize=panels.some(p=>p.length>maxBlankLength || p.width>1200);
    const holds=[];
    if (oversize) holds.push('A panel exceeds the usable 2420 × 1200 mm sheet. Review stock or separate units before quoting. No automatic cut has been added.');
    if (fittings.seamKits) holds.push((legacySplit?'Original sheet splits retained. ':'')+
      fittings.seamKits+' horizontal '+(fittings.seamKits===1?'seam needs':'seams need')+' a separate, tested fixing. Confirm appearance, support and price before manufacture.');
    if (restrictedAccess) reviewNotes.push('Restricted delivery access. Confirm packed dimensions and route with the customer.');
    if (b01.length) reviewNotes.push('B01 trial. Check four angles per back, rear screw access, a 5 mm recess and 1 mm perimeter gaps. Test for rotation and rattle.');
    else if (counts.backs) reviewNotes.push('The 6 mm removable back and its 1 mm perimeter clearance are provisional until a catch is tried in the finished stock.');
    if (counts.drawers) reviewNotes.push(standardBay
      ? 'D01 trial. Verify the runner centre 64 mm above the bay floor, 13 mm side gaps, release travel and screw positions on a sample.'
      : 'Drawer widths allow 13 mm per side. Confirm the runners, machining and opening clearance with the workshop.');
    if (standardBay && counts.doors) reviewNotes.push('Check the unsprung inset hinges, 3 mm gaps and magnetic catch with both centres 16 mm below the top panel.');
    if (shelfSupports.length) reviewNotes.push('Sekura 2 supports allow lift-off. Check bore depth, panel movement and drawer clearance on a sample before production.');
    if (shelvesLimited) reviewNotes.push('Adjustable shelves have been limited to allow at least 20 mm between panels in short openings.');
    if (feetHeight && thickness===12) reviewNotes.push('A 13 mm foot insert is too long for this 12 mm base. Select and sample-fit a matching shallow M6 fixing before drilling.');
    if (counts.doors && thickness===12) reviewNotes.push('The reference hinge needs a 13 mm cup bore. Select a hinge suitable for the 12 mm door and confirm the mounting pattern before machining.');
    if (panels.some(p=>p.finish!=='birch')) reviewNotes.push('Confirm pressed stock thickness and balance both faces for the chosen laminates.');
    if (tiers>1 || runs>1 || cells.some(c=>!c.back))
      reviewNotes.push('Workshop review covers stability, anchoring and bracing for this layout.');
    if (thickness!==18) reviewNotes.push('Check connector embedment in the selected core before machining.');
    const size=panels.reduce((v,p)=>({w:Math.max(v.w,round(p.x+p.w)),h:Math.max(v.h,round(p.z+p.h)),d:Math.max(v.d,round(p.y+p.d))}),{w:0,h:0,d:0});
    const {brace,braceLimit}=rearBracing(cfg,{size,runs,heights,cells,tiers,thickness,moduleSize,fittings,feetHeight,counts});
    if(brace)reviewNotes.push('C04 cable X prototype. Quote separately. Retain the lower uprights in the two-bay trial. Check socket patterns before extending. Verify fixings, cable lengths, wall clearance and stability on the assembled frame before manufacture.');
    const braceConflict=cfg.brace==='C04' && !brace;
    if (braceConflict) holds.push('C04 is inactive. '+(braceLimit||'The back panels occupy the cable space.')+' Review stability and restraint before quoting.');
    reviewNotes.unshift(...holds);
    const delivery={longest,oversize,legacySplit,braceConflict,review:holds.length>0,holds};
    return {restrictedAccess,delivery,heights,thickness,moduleSize,brace,braceLimit,blank:standard,pitchX,pitchZ,widthClear,heightClear,longLength:round(2*w-thickness),
      columns,tiers,runs,panels,cells,nodes,depthConnections,feetHeight,feet,shelfSupports,shelfBores,b01,cuts:[...cutsBySpec.values()],fittings,counts,size,warnings,reviewNotes};
  }
  // A v2 design saved before R04 may have per-piece finishes on automatic
  // divisions. Preserve its physical panel IDs on reopen, without changing
  // the behaviour of new jobs or normal-length older designs.
  function readSaved(d) {
    if(d.panelRule===undefined && build(d).delivery.oversize)
      return {...d,panelRule:'legacy'};
    return d;
  }
  const api={build,readSaved,maxBlankLength,maxColumns,maxTiers,nominalThicknesses,finishIds,limits};
  if (scope) scope.SetModel=api;
  if (typeof module!=='undefined' && module.exports) module.exports=api;
})(typeof window==='undefined'?null:window);
