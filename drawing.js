// Orthographic drawings generated from the same local solids as the 3D view.
globalThis.PlyDrawing = function drawing(model, name) {
  const ns = 'http://www.w3.org/2000/svg';

  function svg(tag, attrs = {}, text) {
    const elem = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) elem.setAttribute(key, value);
    if (text !== undefined) elem.textContent = text;
    return elem;
  }
  const sheet = svg('svg', {
    xmlns: ns,
    viewBox: '0 0 900 330',
    role: 'img',
    'aria-label': name + ' orthographic drawings',
    class: 'drawing',
    style: 'font-family:Arial,sans-serif'
  });
  sheet.append(svg('title', {}, name + ' · orthographic drawings'), svg('rect', {
    width: 900,
    height: 330,
    fill: '#fcfbf7'
  }));
  const dims = [model.width, model.height, model.depth];
  const views = [{
      label: 'Front elevation',
      axes: [0, 1, 2],
      sign: [1, -1, 1]
    },
    {
      label: 'Right elevation',
      axes: [2, 1, 0],
      sign: [-1, -1, 1]
    },
    {
      label: 'Plan',
      axes: [0, 2, 1],
      sign: [1, 1, 1]
    }
  ];
  for (const [index, {
      label,
      axes,
      sign
    }] of views.entries()) {
    const [A, B, C] = axes, [a, b, c] = sign, W = dims[A], H = dims[B];
    const scale = Math.min(218 / W, 148 / H),
      ox = index * 300 + 153,
      oy = 150;
    const origin = [0, model.height / 2, 0];
    const x0 = ox - W * scale / 2,
      y0 = oy - H * scale / 2;
    sheet.append(svg('text', {
      x: index * 300 + 16,
      y: 32,
      'font-size': 15,
      'font-weight': 600,
      fill: '#2e342d'
    }, label));
    const defs = svg('defs');
    sheet.append(defs);
    for (const kit of model.kits) {
      const group = svg('g', {
        id: 'ply-drawing-' + index + '-' + kit.index
      });
      if(C===2&&!kit.pieces.some(p=>p.panel==='back')){
        const base=kit.pieces.find(p=>p.panel==='base');
        for(const brace of PlyJoinery.modulePlan(kit,model.unit).fittings.filter(f=>f.style==='brace')){
          const x=base.x+brace.offset[0],y=base.y+brace.offset[1];
          group.append(svg('line',{x1:x,y1:-y,x2:x+brace.dx,y2:-y-brace.dy,stroke:'#747c79','stroke-width':Plybox.rearTie.diameter,'stroke-linecap':'round'}));
        }
      }
      const parts = kit.pieces.map(s => ({
        s,
        xyz: [s.x, s.y, s.z],
        size: [s.sx, s.sy, s.sz]
      })).sort((p, q) => (p.xyz[C] - q.xyz[C]) * c);
      for (const {
          s,
          xyz,
          size
        }
        of parts) {
        const finish=s.round ? 'hardware' : Plybox.faceFinish(s,'xyz'[C]+(c>0?'p':'n'));
        const colour=finish==='hardware'?'#59594f':finish==='edge'?'#c4a77d':
          finish==='birch'?'#e7d2af':Plybox.finishes[finish][1];
        const attrs = {
          fill: colour,
          stroke: '#67675c',
          'stroke-width': .7,
          'vector-effect': 'non-scaling-stroke'
        };
        if (s.round && C === 1) group.append(svg('ellipse', {
          ...attrs,
          cx: xyz[A] * a,
          cy: xyz[B] * b,
          rx: size[A] / 2,
          ry: size[B] / 2
        }));
        else group.append(svg('rect', {
          ...attrs,
          x: xyz[A] * a - size[A] / 2,
          y: xyz[B] * b - size[B] / 2,
          width: size[A],
          height: size[B]
        }));
      }
      defs.append(group);
    }
    for (const mod of [...model.modulesList].sort((l, r) => (l.offset[C] - r.offset[C]) * c)) {
      const v = mod.offset;
      sheet.append(svg('use', {
        href: '#ply-drawing-' + index + '-' + mod.kit.index,
        transform: 'translate(' + (ox + (v[A] - origin[A]) * a * scale) + ' ' + (oy + (v[B] - origin[
          B]) * b * scale) + ') scale(' + scale + ')'
      }));
    }
    const dimY = y0 + H * scale + 15,
      dimX = x0 - 12;
    for (const [x1, y1, x2, y2] of [
        [x0, dimY, x0 + W * scale, dimY],
        [x0, dimY - 3, x0, dimY + 3],
        [x0 + W * scale, dimY - 3, x0 + W * scale, dimY + 3],
        [dimX, y0, dimX, y0 + H * scale],
        [dimX - 3, y0, dimX + 3, y0],
        [dimX - 3, y0 + H * scale, dimX + 3, y0 + H * scale]
      ])
      sheet.append(svg('line', {
        x1,
        y1,
        x2,
        y2,
        stroke: '#77796f',
        'stroke-width': 1
      }));
    const caption = {
      fill: '#51564f',
      'font-size': 12,
      'text-anchor': 'middle'
    };
    sheet.append(svg('text', {
      ...caption,
      x: ox,
      y: dimY + 16
    }, W), svg('text', {
      ...caption,
      transform: 'translate(' + (dimX - 5) + ' ' + oy + ') rotate(-90)'
    }, H));
  }
  sheet.append(svg('line', {
    x1: 16,
    y1: 287,
    x2: 884,
    y2: 287,
    stroke: '#d5d5c9'
  }), svg('text', {
    x: 16,
    y: 311,
    'font-size': 14,
    'font-weight': 600
  }, name), svg('text', {
    x: 884,
    y: 311,
    'font-size': 12,
    'text-anchor': 'end',
    fill: '#62675f'
  }, 'PLYBOX  /  Dimensions in mm · Views fitted independently'));
  return sheet;
};
