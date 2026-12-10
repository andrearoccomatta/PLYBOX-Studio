// Creates a customer copy in the browser. All measurements are A4 points.
globalThis.PlyReceiptPDF = (() => {
  const margin = 42;
  const family = 'Arial, Helvetica, sans-serif';
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, {granularity: 'grapheme'}) : null;

  function canvas(width, height) {
    const surface = document.createElement('canvas');
    surface.width = Math.max(1, Math.ceil(width));
    surface.height = Math.max(1, Math.ceil(height));
    return surface;
  }

  async function brandImage(doc, logo) {
    if (!logo) return null;
    const source = logo.currentSrc || logo.src;
    if (!source) return null;
    // The public Studio mark is hosted on a different origin from the form.
    // Load only that asset, with CORS, so the canvas can be exported to PDF.
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = source;
    await image.decode();
    const surface = canvas(90, 105);
    surface.getContext('2d').drawImage(image, 0, 0, 90, 105);
    return doc.embedPng(surface.toDataURL('image/png'));
  }

  function foldedLines(value, maxWidth, measure) {
    const result = [];
    for (const paragraph of String(value).replace(/\r\n?/g, '\n').split('\n')) {
      let line = '';
      for (const word of paragraph.trim().split(/\s+/u)) {
        const joined = line ? line + ' ' + word : word;
        if (measure(joined) <= maxWidth) {
          line = joined;
          continue;
        }
        if (line) result.push(line);
        line = '';
        if (measure(word) <= maxWidth) { line = word; continue; }
        const characters = segmenter ? Array.from(segmenter.segment(word), entry => entry.segment) : Array.from(word);
        for (const character of characters) {
          if (line && measure(line + character) > maxWidth) { result.push(line); line = ''; }
          line += character;
        }
      }
      result.push(line);
    }
    return result;
  }

  // The receipt uses the actual front-elevation SVG, including repeated modules,
  // face overrides and rear ties. Preserve the drawing as vectors for printing.
  function drawElevation(page, svg, box, pageHeight, ink) {
    const vb = svg.viewBox.baseVal;
    if (!vb.width || !vb.height) return;
    const scale = Math.min(box.width / vb.width, box.height / vb.height);
    const xOrigin = box.x + (box.width - vb.width * scale) / 2 - vb.x * scale;
    const top = box.top + (box.height - vb.height * scale) / 2 - vb.y * scale;
    const groups = new Map(Array.from(svg.querySelectorAll('defs g[id]'), node => [node.id, node]));
    for (const instance of svg.querySelectorAll('use')) {
      const group = groups.get(instance.getAttribute('href').slice(1));
      if (!group) continue;
      let transform = new DOMMatrix();
      const list = instance.transform.baseVal;
      for (let i = 0; i < list.numberOfItems; i++) transform = transform.multiply(list.getItem(i).matrix);
      const point = (x, y) => ({
        x: xOrigin + (transform.a * x + transform.c * y + transform.e) * scale,
        y: pageHeight - top - (transform.b * x + transform.d * y + transform.f) * scale
      });
      for (const shape of group.children) {
        const number = name => Number(shape.getAttribute(name));
        if (shape.localName === 'rect') {
          const a = point(number('x'), number('y'));
          const b = point(number('x') + number('width'), number('y') + number('height'));
          page.drawRectangle({x: a.x, y: b.y, width: b.x - a.x, height: a.y - b.y,
            color: ink(shape.getAttribute('fill')), borderColor: ink(shape.getAttribute('stroke')), borderWidth: 0.42});
        } else if (shape.localName === 'line') {
          page.drawLine({start: point(number('x1'), number('y1')), end: point(number('x2'), number('y2')),
            color: ink(shape.getAttribute('stroke')), thickness: number('stroke-width') * transform.a * scale});
        }
      }
    }
  }

  async function create(data) {
    const {PDFDocument, PageSizes, StandardFonts, rgb, PDFName, PDFString, PDFHexString, PDFOperator} = PDFLib;
    const doc = await PDFDocument.create();
    const date = data.receivedAt ? new Date(data.receivedAt) : null;
    doc.setTitle('PLYBOX quote request ' + data.request);
    doc.setAuthor('PLYBOX Furniture Studio');
    doc.setSubject(data.title);
    if (date && Number.isFinite(date.getTime())) doc.setCreationDate(date);
    const [regular, bold, mark] = await Promise.all([
      doc.embedFont(StandardFonts.Helvetica), doc.embedFont(StandardFonts.HelveticaBold),
      brandImage(doc, data.logo).catch(() => null)
    ]);
    const [width, height] = PageSizes.A4, content = width - margin * 2;
    const colors = new Map();
    function ink(hex) {
      if (!colors.has(hex)) {
        const n = parseInt(hex.slice(1), 16);
        colors.set(hex, rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255));
      }
      return colors.get(hex);
    }
    const dark = ink('#262624'), muted = ink('#60605c'), accent = ink('#9e453b');
    const divider = ink('#ddddda'), plate = ink('#f5f4f1');
    const measureContext = canvas(1, 1).getContext('2d');
    const nativeCharacters = new Set(regular.getCharacterSet());
    const isNative = value => Array.from(value).every(c => nativeCharacters.has(c.codePointAt(0)));
    const cssFont = (font, size) => (font === bold ? 'bold ' : '') + size + 'px ' + family;
    function measure(text, font, size) {
      if (isNative(text)) return font.widthOfTextAtSize(text, size);
      measureContext.font = cssFont(font, size);
      return measureContext.measureText(text).width;
    }
    let page, top;
    const imageJobs = [];
    // Standard PDF fonts cover the UK catalogue. For other scripts the browser
    // shapes a whole line using system fonts. ActualText preserves its Unicode
    // alongside the visible glyphs for readers, search and copying.
    function label(value, x, baseline, size = 10.5, font = regular, color = dark) {
      if (!value) return;
      if (isNative(value)) {
        page.drawText(value, {x, y: height - baseline, size, font, color});
        return;
      }
      const destination = page;
      const density = 4;
      const surface = canvas((measure(value, font, size) + 5) * density, size * 1.9 * density);
      const ctx = surface.getContext('2d');
      ctx.scale(density, density);
      ctx.font = cssFont(font, size);
      ctx.fillStyle = 'rgb(' + [color.red, color.green, color.blue].map(n => Math.round(n * 255)).join(',') + ')';
      ctx.fillText(value, 2, size * 1.33);
      imageJobs.push(doc.embedPng(surface.toDataURL('image/png')).then(image => {
        const properties = doc.context.obj({ActualText: PDFHexString.fromText(value)});
        destination.pushOperators(PDFOperator.of('BDC', [PDFName.of('Span'), properties]));
        destination.drawText(' ', {x, y: height - baseline, font, size, opacity: 0});
        destination.drawImage(image, {x: x - 2, y: height - baseline + size * 1.33 - surface.height / density,
          width: surface.width / density, height: surface.height / density});
        destination.pushOperators(PDFOperator.of('EMC'));
      }));
    }
    function rightLabel(value, right, baseline, size, font = regular, color = dark) {
      label(value, right - measure(value, font, size), baseline, size, font, color);
    }
    function line(y) {
      page.drawLine({start: {x: margin, y: height - y}, end: {x: width - margin, y: height - y},
        thickness: 0.6, color: divider});
    }
    function nextPage() {
      page = doc.addPage(PageSizes.A4);
      if (mark) page.drawImage(mark, {x: margin, y: height - 54, width: 18, height: 21});
      label('PLYBOX', margin + (mark ? 24 : 0), 50, 17, bold);
      rightLabel(data.request, width - margin, 48, 9, regular, muted);
      line(67);
      top = 92;
    }
    function ensure(space) { if (top + space > height - 69) nextPage(); }
    function section(text) {
      ensure(42);
      label(text, margin, top, 14, bold);
      top += 20;
    }
    function paragraph(text, size = 10.5, color = dark) {
      for (const row of foldedLines(text, content, s => measure(s, regular, size))) {
        ensure(15);
        label(row, margin, top, size, regular, color);
        top += 15;
      }
    }
    function field(key, value) {
      if (!value) return;
      const offset = 112;
      const rows = foldedLines(value, content - offset, s => measure(s, regular, 10.5));
      ensure(19);
      label(key, margin, top, 9.5, regular, muted);
      for (const row of rows) {
        ensure(14);
        label(row, margin + offset, top);
        top += 14;
      }
      line(top - 6);
      top += 9;
    }

    nextPage();
    label('Quote request received', margin, top + 11, 28, bold);
    top += 35;
    label('Design ' + data.ref, margin, top, 10, regular, muted);
    if (date && Number.isFinite(date.getTime())) {
      const issued = date.toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London'});
      rightLabel(issued, width - margin, top, 10, regular, muted);
    }
    top += 16;
    if (data.elevation) {
      const drawingHeight = 141;
      page.drawRectangle({x: margin, y: height - top - drawingHeight, width: content, height: drawingHeight, color: plate});
      label('Front elevation', margin + 12, top + 17, 8.5, regular, muted);
      drawElevation(page, data.elevation, {x: margin + 15, top: top + 22, width: content - 30, height: drawingHeight - 30}, height, ink);
      top += drawingHeight + 22;
    }
    const titleWidth = content - 152;
    const titles = foldedLines(data.title, titleWidth, s => measure(s, bold, 19));
    const designTop = top;
    for (const row of titles) { label(row, margin, top, 19, bold); top += 22; }
    label(data.spec.size + ' overall', margin, top - 4, 10, regular, muted);
    rightLabel(data.quoted ? 'Guide price' : 'Pricing', width - margin, designTop - 6, 9, regular, muted);
    rightLabel(data.price, width - margin, designTop + 15, data.quoted ? 20 : 15, bold);
    if (data.quoted) rightLabel('Before delivery', width - margin, designTop + 29, 9, regular, muted);
    top = Math.max(top + 19, designTop + 51);
    field('Configuration', data.spec.construction);
    field('Stock', data.spec.panels);
    field('Finish by panel', data.spec.finishes);
    top += 12;
    section('Your request');
    field('Name', data.name);
    field('Reply email', data.email);
    field('Delivery postcode', data.postcode);
    if (data.note) field('Your note', data.note);
    if (data.checks?.length) {
      top += 12;
      section('Workshop checks');
      for (const check of data.checks) paragraph(check);
    }
    top += 14;
    section('What happens next');
    paragraph('PLYBOX will email you the confirmed kit price, delivery cost and lead time. You can then accept the quote and arrange payment.');

    const pages = doc.getPages();
    for (const [index, current] of pages.entries()) {
      page = current;
      const footer = height - 37;
      line(footer - 16);
      const text = 'Reopen your design';
      label(text, margin, footer, 10, bold, accent);
      const linkWidth = measure(text, bold, 10);
      page.drawLine({start: {x: margin, y: height - footer - 2}, end: {x: margin + linkWidth, y: height - footer - 2},
        color: accent, thickness: 0.65});
      const link = doc.context.obj({Type: 'Annot', Subtype: 'Link', Rect: [margin - 2, height - footer - 4, margin + linkWidth + 2, height - footer + 11],
        Border: [0, 0, 0], A: {Type: 'Action', S: 'URI', URI: PDFString.of(data.designUrl)}});
      page.node.addAnnot(doc.context.register(link));
      rightLabel((index + 1) + ' / ' + pages.length, width - margin, footer, 9, regular, muted);
    }
    await Promise.all(imageJobs);
    return new Blob([await doc.save()], {type: 'application/pdf'});
  }
  return {create};
})();
