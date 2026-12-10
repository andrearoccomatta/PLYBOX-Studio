// All dimensions are millimetres. The viewport and schedule consume the same solids.
globalThis.Plybox = (() => {
  const finishes = {
    ember: ['Vermilion', '#c54631'],
    birch: ['Natural birch', '#d9b785'],
    chalk: ['Chalk', '#ebe6d9'],
    ochre: ['Ochre', '#d7a541'],
    forest: ['Forest', '#465d4e'],
    blue: ['Cobalt', '#385ba0'],
    grey: ['Graphite', '#575957']
  };
  const common = {
    w: 1260,
    h: 480,
    d: 400,
    t: 18,
    nx: 1,
    ny: 1,
    nz: 1,
    front: 'mixed',
    bayMask: 0,
    edits: {},
    surfaces: {},
    bodyFinish: 'birch',
    frontFacing: null,
    back: true,
    shelves: true,
    finish: 'ember'
  };
  const presets = {
    sideboard: {
      ...common,
      name: 'Low sideboard'
    },
    shelving: {
      ...common,
      name: 'Open shelving',
      w: 980,
      h: 1320,
      d: 320,
      front: 'open',
      finish: 'birch'
    },
    nightstand: {
      ...common,
      name: 'Bedside cabinet',
      w: 420,
      h: 500,
      d: 360,
      front: 'closed',
      finish: 'forest'
    },
    starter: {
      ...common,
      name: 'Starter cube 400',
      w: 400,
      h: 400,
      d: 400,
      front: 'open',
      finish: 'birch',
      shelves: false
    }
  };
  const bounds = {
    w: [100, 2400],
    h: [100, 2400],
    d: [100, 2400],
    nx: [1, 10],
    ny: [1, 10],
    nz: [1, 2]
  };

  function normalise(raw) {
    const p = {
      ...presets.sideboard
    };
    if (!raw || typeof raw !== 'object') return p;
    for (const [key, [lo, hi]] of Object.entries(bounds)) {
      if (Number.isFinite(raw[key])) p[key] = Math.max(lo, Math.min(hi, Math.round(raw[key])));
    }
    if ([12, 18, 24, 30].includes(raw.t)) p.t = raw.t;
    for (const key of ['back', 'shelves'])
      if (typeof raw[key] === 'boolean') p[key] = raw[key];
    if (['mixed', 'open', 'closed', 'custom'].includes(raw.front)) p.front = raw.front;
    if (Number.isInteger(raw.bayMask)) p.bayMask = raw.bayMask & 31;
    if (Object.hasOwn(finishes, raw.finish)) p.finish = raw.finish;
    if (Object.hasOwn(finishes, raw.bodyFinish)) p.bodyFinish = raw.bodyFinish;
    // Older designs used a directional finish. Keep its effect on door and
    // back veneers until the user chooses a new whole-design finish.
    if (Object.hasOwn(finishes, raw.frontFacing)) p.frontFacing = raw.frontFacing;
    p.surfaces = {};
    for (const [key, changes] of Object.entries(raw.surfaces || {})) {
      if (!/^[0-9]\.[0-9]\.[01]\.(top|base|left|right|back|divider[1-4]|front[0-4]|shelf[0-4]-[1-6])$/.test(key) ||
          !changes || typeof changes !== 'object') continue;
      const faces = {};
      const panel=key.slice(key.lastIndexOf('.')+1);
      for (const face of broadFaces(panelGrain(panel))) if (typeof changes[face] === 'string' && Object.hasOwn(finishes,changes[face]))
        faces[face] = changes[face];
      if (Object.keys(faces).length) p.surfaces[key] = faces;
    }
    p.edits = {};
    if (raw.edits && typeof raw.edits === 'object') {
      for (const [key, data] of Object.entries(raw.edits)) {
        if (!/^[0-9]\.[0-9]\.[01]\.[0-4]$/.test(key) || !data || typeof data !== 'object') continue;
        const edit = {};
        if (typeof data.closed === 'boolean') edit.closed = data.closed;
        if (Object.hasOwn(finishes, data.finish)) edit.finish = data.finish;
        if (Number.isInteger(data.shelves)) edit.shelves = Math.max(0, Math.min(6, data.shelves));
        if (Object.keys(edit).length) p.edits[key] = edit;
      }
    }
    if (typeof raw.name === 'string' && raw.name.trim()) p.name = raw.name.trim().slice(0, 60);
    return p;
  }

  function faceGrain(piece) {
    return piece.grain===1 || (piece.panel==='back' && piece.sx>piece.sy) ? 0 : 1;
  }
  function partSize(piece) {
    const {
      sx,
      sy,
      sz,
      grain
    } = piece;
    const size = grain === 1 ? [sx, sz, sy] : grain === 0 ? [sy, sz, sx] :
      faceGrain(piece)===0 ? [sx,sy,sz] : [sy,sx,sz];
    return size.map(value => Math.round(value * 10) / 10);
  }

  const directions = ['xp','xn','yp','yn','zp','zn'];
  const faceNames = {xp:'Right',xn:'Left',yp:'Upper',yn:'Lower',zp:'Front',zn:'Rear'};
  function panelGrain(panel) {
    if (panel==='back' || panel?.startsWith('front')) return 2;
    if (panel==='left' || panel==='right' || panel?.startsWith('divider')) return 0;
    return 1;
  }
  const broadFaces=grain=>directions.slice(grain*2,grain*2+2);
  function defaultFinish(piece, face) {
    if (face[0] !== 'xyz'[piece.grain]) return 'edge';
    return face === 'zp' && piece.frontFacing ? piece.frontFacing : piece.material;
  }
  function faceFinish(piece, face) {
    if (face[0] !== 'xyz'[piece.grain]) return 'edge';
    return piece.faces?.[face] ?? defaultFinish(piece,face);
  }
  function panelName(piece) {
    const id = piece.panel;
    const names = {top:'Top panel',base:'Base panel',left:'Left side',right:'Right side',back:'Back panel'};
    if (Object.hasOwn(names,id)) return names[id];
    if (id.startsWith('divider')) return 'Divider '+id.slice(7);
    if (id.startsWith('front')) return 'Bay '+(Number(id.slice(5))+1)+' · Front';
    const [bay,shelf] = id.slice(5).split('-');
    return 'Bay '+(Number(bay)+1)+' · Shelf '+shelf;
  }
  const stockName=key=>finishes[key][0]+(key==='birch'?'':' laminate');
  function finishSpec(piece) {
    if (piece.round) return {stock:[], description:'Hardware', key:'hardware'};
    const axis = 'xyz'[piece.grain], a = axis+'p', b = axis+'n';
    const front=faceFinish(piece,a), reverse=faceFinish(piece,b);
    const stock=[...new Set([front,reverse])].sort();
    const desc=front===reverse ? [stockName(front)] :
      [faceNames[a]+' face '+stockName(front),faceNames[b]+' face '+stockName(reverse)];
    return {stock,description:desc.join(' · '),key:front+'/'+reverse};
  }

  // The two rod axes sit 5.5 mm apart, within the overall depth of the cabinet.
  const rearTie=Object.freeze({diameter:4,recess:17,firstAxis:6.5,axisGap:5.5,tail:8.5,lugThickness:2,mountSetback:12});
  function makeKit(p, bays, surfaces) {
    const {
      w,
      h,
      d,
      t
    } = p, inner = h - 2 * t, braceSpace=p.back?0:rearTie.recess, rear=p.back?t:braceSpace;
    const bayWidth = (w - (bays.length + 1) * t) / bays.length;
    const pieces = [];

    function add(label, panel, x, y, z, sx, sy, sz, material = p.bodyFinish, round = false) {
      pieces.push({
        label,
        panel,
        faces: surfaces[panel],
        frontFacing: panel ? p.frontFacing : null,
        x: x - w / 2,
        y: y + 20,
        z: z - d / 2,
        sx,
        sy,
        sz,
        grain:panelGrain(panel),
        material,
        round
      });
    }
    for (const y of [t / 2, h - t / 2]) add('Top / base', y<h/2?'base':'top', w / 2, y, (d+braceSpace)/2, w, t, d-braceSpace);
    // The full-width back laps every upright end and fits between the two caps.
    for (const x of [t / 2, w - t / 2]) add('Side', x<w/2?'left':'right', x, h / 2, (d+rear)/2, t, inner, d-rear);
    if (p.back) add('Back', 'back', w / 2, h / 2, t / 2, w, inner, t);
    for (const [c, bay] of bays.entries()) {
      const x = t + c * (bayWidth + t) + bayWidth / 2;
      if (c > 0) add('Divider', 'divider'+c, x - bayWidth / 2 - t / 2, h / 2, (d + rear) / 2, t, inner, d - rear);
      const sd = d - rear - (p.front === 'open' && !bay.closed ? 0 : t + 10);
      for (let level = 1; level <= bay.shelves; level++)
        add('Shelf', 'shelf'+c+'-'+level, x, t + level * inner / (bay.shelves + 1), rear + sd / 2, bayWidth - 3, t, sd);
      if (bay.closed) add('Front', 'front'+c, x, h / 2, d - t / 2 - 5, bayWidth - 6, inner - 6, t, bay.finish);
    }
    const depthFeet = d<=600 ? 2 : Math.floor(d/500)+2;
    const insetX=Math.min(40,w/4), insetZ=Math.min(40,d/4);
    for (let c = 0; c <= bays.length; c++)
      for (let j = 0; j < depthFeet; j++)
        add('Foot', null, c===0 ? insetX : c===bays.length ? w-insetX : t/2+c*(bayWidth+t), -10,
          insetZ + (d - 2*insetZ) * j / (depthFeet - 1), 38, 20, 38, 'hardware', true);
    return pieces;
  }

  function build(input) {
    const p = normalise(input);
    const {
      w,
      h,
      d,
      t,
      nx,
      ny,
      nz
    } = p, gap = 20;
    const width = w * nx + gap * (nx - 1),
      height = (h + gap) * ny,
      depth = d * nz + gap * (nz - 1);
    const cols = Math.floor((w - 2 * t) / 500) + 1,
      inner = h - 2 * t;
    const maxShelves = Math.min(6, Math.max(0, Math.floor((inner - 20) / (t + 20))));
    const defaultShelves = p.shelves && inner >= 240 ? Math.max(1, Math.floor(inner / 500)) : 0;
    const instances = [],
      modulesList = [],
      kits = new Map(),
      schedule = new Map();
    const moduleSurfaces=new Map();
    for(const [key,faces] of Object.entries(p.surfaces)){
      const split=key.lastIndexOf('.'), id=key.slice(0,split);
      if(!moduleSurfaces.has(id))moduleSurfaces.set(id,{});
      moduleSurfaces.get(id)[key.slice(split+1)]=faces;
    }
    for (let z = 0; z < nz; z++)
      for (let y = 0; y < ny; y++)
        for (let x = 0; x < nx; x++) {
          const id = [x, y, z].join('.');
          const offset = [x * (w + gap) - (width - w) / 2, y * (h + gap), z * (d + gap) - (depth - d) /
          2];
          const bays = Array.from({
            length: cols
          }, (_, c) => {
            const edit = p.edits[id + '.' + c] || {};
            const closed = p.front === 'closed' || (p.front === 'custom' && Boolean(p.bayMask & (1 <<
                c))) ||
              (p.front === 'mixed' && c !== Math.floor(cols / 2));
            return {
              closed: edit.closed ?? closed,
              finish: edit.finish ?? p.finish,
              shelves: Math.min(maxShelves, edit.shelves ?? defaultShelves)
            };
          });
          const surfaces=moduleSurfaces.get(id) || {};
          const key = JSON.stringify([bays,surfaces]);
          if (!kits.has(key)) kits.set(key, {
            pieces: makeKit(p, bays, surfaces),
            instances: [],
            index: kits.size
          });
          const kit = kits.get(key);
          kit.instances.push(offset);
          instances.push(offset);
          modulesList.push({
            id,
            offset,
            bays,
            kit
          });
        }
    for (const kit of kits.values())
      for (const piece of kit.pieces) {
        const {
          label,
          material,
          round
        } = piece, size = partSize(piece), spec = finishSpec(piece), key = [label, ...size, spec.key].join('|');
        piece.scheduleKey = key;
        if (!schedule.has(key)) schedule.set(key, {
          label,
          size,
          material,
          spec,
          key,
          round,
          qty: 0
        });
        schedule.get(key).qty += kit.instances.length;
        if (piece.faces) schedule.get(key).locations ??= [];
      }
    for (const [i,mod] of modulesList.entries()) {
      for (const part of mod.kit.pieces) {
        const row=schedule.get(part.scheduleKey);
        if(row.locations)row.locations.push((modulesList.length>1 ? 'Module '+(i+1)+' · ' : '')+panelName(part));
      }
    }
    return {
      pieces: modulesList[0].kit.pieces,
      instances,
      modulesList,
      kits: [...kits.values()],
      unit: [w, h, d, t],
      schedule: [...schedule.values()],
      width,
      height,
      depth,
      modules: instances.length,
      cols,
      maxShelves
    };
  }

  function encode(p) {
    return new URLSearchParams({
      v: '1',
      design: JSON.stringify(normalise(p))
    }).toString();
  }

  // A v1 link can omit values in this permanent baseline. Keep these values
  // independent of the current shop presets so a saved design never changes.
  const linkDefaults = Object.freeze({
    w:1260,h:480,d:400,t:18,nx:1,ny:1,nz:1,front:'mixed',bayMask:0,
    edits:{},surfaces:{},bodyFinish:'birch',frontFacing:null,back:true,
    shelves:true,finish:'ember',name:'Low sideboard'
  });
  function shareHash(input) {
    const state=normalise(input), changes={};
    for (const [key,value] of Object.entries(state)) {
      if (key==='edits' || key==='surfaces') {
        if (Object.keys(value).length) changes[key]=value;
      } else if (value!==linkDefaults[key]) changes[key]=value;
    }
    return new URLSearchParams({v:'1',design:JSON.stringify(changes)}).toString();
  }
  function kitSummary(model) {
    const panels=model.schedule.filter(row=>!row.round);
    const count=label=>panels.reduce((n,p)=>n+(p.label===label?p.qty:0),0);
    const quantity=(n,label)=>n+' '+label+(n===1?'':'s');
    const batches=new Map();
    for (const row of panels) {
      const stock=row.spec.stock.map(stockName).join(' / ');
      batches.set(stock,(batches.get(stock)||0)+row.qty);
    }
    const total=panels.reduce((n,p)=>n+p.qty,0);
    return {
      size:[model.width,model.height,model.depth].join(' × ')+' mm',
      construction:[quantity(model.modules,'module'),quantity(count('Front'),'door'),
        count('Shelf')+' '+(count('Shelf')===1?'shelf':'shelves'),count('Back')?'Panel back':'Open back'].join(' · '),
      panels:model.unit[3]+' mm nominal · '+quantity(total,'panel'),
      finishes:[...batches].map(([name,n])=>name+' × '+n).join(' · ')
    };
  }
  function designUrl(href) {
    const url = new URL(href);
    if (url.origin === 'https://andrearoccomatta.github.io' && url.pathname.startsWith('/PLYBOX-Studio/')) {
      return new URL('https://plybox.xyz/');
    }
    return new URL(url.pathname, url);
  }

  function decode(hash) {
    const fields = new URLSearchParams(hash.replace(/^#/, ''));
    if (fields.get('v') !== '1' || !fields.has('design')) return null;
    try {
      const value = JSON.parse(fields.get('design'));
      return value && typeof value === 'object' && !Array.isArray(value) ? normalise({...linkDefaults,...value}) : null;
    } catch {
      return null;
    }
  }
  return {
    finishes,
    presets,
    bounds,
    partSize,
    rearTie,
    faceGrain,
    directions,broadFaces,faceNames,stockName,defaultFinish,faceFinish,panelName,finishSpec,
    normalise,
    build,
    encode,shareHash,designUrl,kitSummary,
    decode
  };
})();
