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
    if (typeof raw.name === 'string' && raw.name.trim()) p.name = raw.name.trim().slice(0, 60);
    return p;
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
    } = p;
    const gap = 20,
      foot = 20;
    const width = w * nx + gap * (nx - 1),
      height = (h + gap) * ny,
      depth = d * nz + gap * (nz - 1);
    const cols = Math.floor((w - 2 * t) / 500) + 1;
    const rows = p.shelves && h - 2 * t >= 240 ? Math.max(2, Math.floor((h - 2 * t) / 500) + 1) : 1;
    const innerH = h - 2 * t,
      bay = (w - (cols + 1) * t) / cols;
    const rear = p.back ? t : 0;
    const shelfDepth = d - rear - (p.front === 'open' ? 0 : t + 10);
    const pieces = [],
      instances = [],
      schedule = new Map();

    function part(label, x, y, z, sx, sy, sz, grain, material = 'birch', round = false) {
      pieces.push({
        x,
        y,
        z,
        sx,
        sy,
        sz,
        grain,
        material,
        round
      });
      const dims = grain === 1 ? [sx, sz, sy] : grain === 0 ? [sy, sz, sx] : [sy, sx, sz];
      const size = dims.map(n => Math.round(n * 10) / 10);
      const key = [label, ...size, material].join('|');
      if (!schedule.has(key)) schedule.set(key, {
        label,
        size,
        material,
        qty: 0,
        round
      });
      schedule.get(key).qty += nx * ny * nz;
    }
    for (let iz = 0; iz < nz; iz++)
      for (let iy = 0; iy < ny; iy++)
        for (let ix = 0; ix < nx; ix++) {
          instances.push([ix * (w + gap) - (width - w) / 2, iy * (h + gap), iz * (d + gap) - (depth - d) /
            2
          ]);
          if (ix + iy + iz > 0) continue;
          const add = (label, x, y, z, ...rest) => part(label, x - w / 2, y + foot, z - d / 2, ...rest);
          for (const y of [t / 2, h - t / 2]) add('Top / base', w / 2, y, d / 2, w, t, d, 1);
          for (const x of [t / 2, w - t / 2]) add('Side', x, h / 2, d / 2, t, innerH, d, 0);
          if (p.back) add('Back', w / 2, h / 2, t / 2, w - 2 * t, innerH, t, 2);
          for (let c = 0; c < cols; c++) {
            const x = t + c * (bay + t) + bay / 2;
            if (c > 0) add('Divider', x - bay / 2 - t / 2, h / 2, (d + rear) / 2, t, innerH, d - rear, 0);
            for (let r = 1; r < rows; r++) add('Shelf', x, t + r * innerH / rows, rear + shelfDepth / 2,
              bay, t, shelfDepth, 1);
            const closed = p.front === 'closed' || (p.front === 'custom' && Boolean(p.bayMask & (1 <<
              c))) || (p.front === 'mixed' && c !== Math.floor(cols / 2));
            if (closed) add('Front', x, h / 2, d - t / 2 - 5, bay - 6, innerH - 6, t, 2, p.finish);
          }
          const feetZ = Math.max(2, Math.floor(d / 500) + 2);
          for (let c = 0; c <= cols; c++)
            for (let j = 0; j < feetZ; j++)
              add('Spacer', 40 + (w - 80) * c / cols, -foot / 2, 40 + (d - 80) * j / (feetZ - 1), 30,
                foot, 30, 1, 'hardware', true);
        }
    return {
      pieces,
      instances,
      unit: [w, h, d, t],
      schedule: [...schedule.values()],
      width,
      height,
      depth,
      modules: nx * ny * nz,
      cols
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
    normalise,
    build,
    encode,
    decode
  };
})();
