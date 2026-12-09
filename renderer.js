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

    function face(points, normal, colour, kind, uv) {
      polys.push({
        points,
        normal,
        colour,
        kind,
        uv
      });
    }
    for (const p of model.pieces) {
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
        continue;
      }
      const corners = Array.from({
        length: 8
      }, (_, i) => [x + ((i & 1) ? 1 : -1) * sx / 2, y + ((i & 2) ? 1 : -1) * sy / 2, z + ((i & 4) ?
        1 : -1) * sz / 2]);
      for (const [axis, sign, indices] of faces) {
        const n = [0, 0, 0];
        n[axis] = sign;
        const pts = indices.map(i => corners[i]);
        const isEdge = axis !== p.grain;
        const k = isEdge ? 2 : (p.material === 'birch' ? 1 : 0);
        const primary = axis === 0 ? 2 : 0,
          secondary = axis === 1 ? 2 : 1;
        const uv = pts.map(pt => isEdge ? [pt[(3 - axis - p.grain)], pt[p.grain]] : [pt[primary], pt[
          secondary]]);
        face(pts, n, isEdge ? palette.edge : palette[p.material], k, uv);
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
    const rise = v * (Math.abs(s) * m.width + Math.abs(c) * m.depth) + u * m.height;
    const scale = Math.min(w * .80 / Math.max(1, span), h * .69 / Math.max(1, rise)) * zoom;
    const project = ([x, y, z]) => [w / 2 + (x * c - z * s) * scale, h * .50 - (-x * s * v + (y - m
      .height / 2) * u - z * c * v) * scale];
    return {
      right,
      up,
      eye,
      scale,
      project
    };
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const light = [-.35, .82, .45];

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
      }
      ctx.restore();
    }
  }

  function gpu(canvas) {
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true
    });
    if (!gl) return null;
    const vert = `attribute vec3 pos,normal,colour;attribute vec2 uv;attribute float kind;
    uniform vec3 right,up,eye,offset;uniform vec2 scale;uniform float middle,clipDepth;
    varying vec3 tint,local;varying vec2 tex;varying float mat;
    void main(){local=pos;vec3 pt=pos+offset-vec3(0.,middle,0.);gl_Position=vec4(dot(pt,right)*scale.x,dot(pt,up)*scale.y,-dot(pt,eye)/clipDepth,1.);
    tint=colour*(.77+.23*max(0.,dot(normal,vec3(-.35,.82,.45))));tex=uv;mat=kind;}`;
    const frag = `precision highp float;uniform vec4 unit;varying vec3 tint,local;varying vec2 tex;varying float mat;
    void main(){float shade=1.;
    if(mat>1.5){shade=1.+.038*cos(tex.y*1.4)+.018*cos(tex.y*2.8);}
    else if(mat>.5){float wave=tex.y*.34+sin(tex.x*.011+tex.y*.023)*1.4+sin(tex.x*.036)*.3;
    shade=1.+.012*sin(wave)+.007*sin(wave*2.3)+.020*sin(tex.y*.029+sin(tex.x*.005));}
    float inset=min(min(unit.x*.5-abs(local.x),local.y-20.),min(unit.y+20.-local.y,unit.z*.5-local.z));
    float recessed=smoothstep(0.,unit.w*.65,inset);
    float cavity=.11+.33*smoothstep(4.,unit.z*.88,unit.z*.5-local.z);
    float vertical=clamp((local.y-20.)/unit.y,0.,1.);
    float finishLight=.975+.035*vertical+.012*sin(local.x*.002);
    gl_FragColor=vec4(tint*shade*(1.-cavity*recessed)*finishLight,1.);}`;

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
    const loc = Object.fromEntries(['right', 'up', 'eye', 'scale', 'middle', 'clipDepth', 'offset',
      'unit'].map(k => [k, gl.getUniformLocation(prog, k)]));
    gl.enable(gl.DEPTH_TEST);
    return {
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
      },
      draw(f, w, h, m) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        for (const name of ['right', 'up', 'eye']) gl.uniform3fv(loc[name], f[name]);
        gl.uniform2f(loc.scale, 2 * f.scale / w, 2 * f.scale / h);
        gl.uniform1f(loc.middle, m.height / 2);
        gl.uniform1f(loc.clipDepth, m.width + m.height + m.depth);
        gl.uniform4fv(loc.unit, m.unit);
        for (const offset of m.instances) {
          gl.uniform3fv(loc.offset, offset);
          gl.drawArrays(gl.TRIANGLES, 0, count);
        }
      }
    };
  }

  function shadow(ctx, m, f) {
    const points = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ].map(([x, z]) => f.project([x * m.width * .5, 0, z * m.depth * .5]));
    ctx.save();
    ctx.filter = 'blur(9px)';
    ctx.fillStyle = 'rgba(53,43,30,.20)';
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y + 5) : ctx.moveTo(x, y + 5));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function create(canvas, background, overlay) {
    let engine;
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
    let model, polys;
    const pose = {
      yaw: .49,
      pitch: .26,
      zoom: 1
    };

    function draw(dimensions = false) {
      if (!model) return;
      const {
        width: w,
        height: h
      } = canvas.getBoundingClientRect();
      if (!w || !h) return;
      const ratio = Math.min(devicePixelRatio || 1, 2);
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
      shadow(bg, model, f);
      if (engine) engine.draw(f, w, h, model);
      else painter(context(canvas), polys, f, model.instances);
      const info = context(overlay);
      if (dimensions) {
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
    return {
      pose,
      draw,
      setModel(m) {
        model = m;
        polys = mesh(m);
        if (engine) engine.upload(polys);
      }
    };
  }
  return {
    create,
    mesh,
    frame,
    painter
  };
})();
