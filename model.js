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

  function partSize(piece) {
    const {
      sx,
      sy,
      sz,
      grain
    } = piece;
    const size = grain === 1 ? [sx, sz, sy] : grain === 0 ? [sy, sz, sx] : [sy, sx, sz];
    return size.map(value => Math.round(value * 10) / 10);
  }

  function makeKit(p, bays) {
    const {
      w,
      h,
      d,
      t
    } = p, inner = h - 2 * t, rear = p.back ? t : 0;
    const bayWidth = (w - (bays.length + 1) * t) / bays.length;
    const pieces = [];

    function add(label, x, y, z, sx, sy, sz, grain, material = 'birch', round = false) {
      pieces.push({
        label,
        x: x - w / 2,
        y: y + 20,
        z: z - d / 2,
        sx,
        sy,
        sz,
        grain,
        material,
        round
      });
    }
    for (const y of [t / 2, h - t / 2]) add('Top / base', w / 2, y, d / 2, w, t, d, 1);
    for (const x of [t / 2, w - t / 2]) add('Side', x, h / 2, d / 2, t, inner, d, 0);
    if (p.back) add('Back', w / 2, h / 2, t / 2, w - 2 * t, inner, t, 2);
    for (const [c, bay] of bays.entries()) {
      const x = t + c * (bayWidth + t) + bayWidth / 2;
      if (c > 0) add('Divider', x - bayWidth / 2 - t / 2, h / 2, (d + rear) / 2, t, inner, d - rear, 0);
      const sd = d - rear - (p.front === 'open' && !bay.closed ? 0 : t + 10);
      for (let level = 1; level <= bay.shelves; level++)
        add('Shelf', x, t + level * inner / (bay.shelves + 1), rear + sd / 2, bayWidth, t, sd, 1);
      if (bay.closed) add('Front', x, h / 2, d - t / 2 - 5, bayWidth - 6, inner - 6, t, 2, bay.finish);
    }
    const depthFeet = Math.max(2, Math.floor(d / 500) + 2);
    for (let c = 0; c <= bays.length; c++)
      for (let j = 0; j < depthFeet; j++)
        add('Spacer', 40 + (w - 80) * c / bays.length, -10, 40 + (d - 80) * j / (depthFeet - 1), 30, 20,
          30, 1, 'hardware', true);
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
          const key = JSON.stringify(bays);
          if (!kits.has(key)) kits.set(key, {
            pieces: makeKit(p, bays),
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
        } = piece, size = partSize(piece), key = [label, ...size, material].join('|');
        if (!schedule.has(key)) schedule.set(key, {
          label,
          size,
          material,
          round,
          qty: 0
        });
        schedule.get(key).qty += kit.instances.length;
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

  function decode(hash) {
    const fields = new URLSearchParams(hash.replace(/^#/, ''));
    if (fields.get('v') !== '1' || !fields.has('design')) return null;
    try {
      const value = JSON.parse(fields.get('design'));
      return value && typeof value === 'object' && !Array.isArray(value) ? normalise(value) : null;
    } catch {
      return null;
    }
  }
  return {
    finishes,
    presets,
    bounds,
    partSize,
    normalise,
    build,
    encode,
    decode
  };
})();
