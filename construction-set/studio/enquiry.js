/* The PLYBOX contact form handles delivery. This preview prepares the customer's message. */
globalThis.SetEnquiry = (() => {
  'use strict';
  // Quotation revision is independent of the portable-design format and CS2 ID.
  const revision = 'R04';
  const contact = 'https://plybox.xyz/#contact';
  const limit = 16384; // Maximum message length on the first-party contact form.
  const gbp = new Intl.NumberFormat('en-GB', {style:'currency', currency:'GBP', maximumFractionDigits:0});
  const mm = new Intl.NumberFormat('en-GB', {maximumFractionDigits:2});
  const finishes = {birch:'Natural birch', ember:'Vermilion laminate', chalk:'Chalk laminate',
    ochre:'Ochre laminate', forest:'Forest laminate', blue:'Cobalt laminate', grey:'Graphite laminate'};

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }

  function stable(value) {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.keys(value).sort().map(k => [k, stable(value[k])]));
    }
    return value;
  }

  function designId(config) {
    let hash = 2166136261;
    for (const c of JSON.stringify(stable(config))) hash = Math.imul(hash ^ c.codePointAt(0), 16777619);
    return 'CS2-' + (hash >>> 0).toString(16).padStart(8, '0').toUpperCase();
  }

  function shelfLevels(cells) {
    // Use the same bay addresses as Studio. Group identical positions so even
    // a two-run, 200-bay order leaves room for the customer's note.
    const groups = new Map();
    for (const cell of cells) {
      if (!cell.adjustable) continue;
      const offset=cell.shelfOffset || 0;
      const level=offset ? mm.format(Math.abs(offset))+' mm '+(offset>0?'above':'below')+' centre' : 'centred';
      const label=(cell.run?'Rear':'Front')+' · '+level;
      if (!groups.has(label)) groups.set(label,[]);
      groups.get(label).push(String.fromCharCode(65+cell.col)+(cell.tier+1));
    }
    return Array.from(groups,([label,codes])=>label+' ('+codes.join(', ')+')').join(' / ');
  }

  function designSummary(model, config, estimate) {
    const rows = model.panels;
    const finishCounts = new Map();
    for (const p of rows) finishCounts.set(p.finish, (finishCounts.get(p.finish) || 0) + 1);
    const counts = model.counts;
    const items = [
      [model.cells.length, 'bay'], [counts.doors, 'door'], [counts.drawers, 'drawer'],
      [counts.drawerDecks, 'lift-off drawer cover'], [counts.shelves, 'shelf', 'shelves'],
      [counts.backs, 'removable back']
    ];
    const footCount = model.feet.length, brace=model.brace;
    const {access,longest,holds,quoteOnly}=SetKit.deliverySummary(model);
    const priced=!quoteOnly && Number.isFinite(estimate?.total);
    const price=priced ? gbp.format(estimate.total) + ' before delivery' : 'Quote only · Workshop review required';
    const fittings=[];
    if (model.b01?.length) {
      const allowance=priced && Number.isFinite(estimate.b01Rate)
        ? 'Guide includes a provisional '+gbp.format(estimate.b01Rate)+' per back.'
        : 'Confirm the fitting cost.';
      fittings.push('B01 · '+model.b01.length+' rear angles. '+allowance);
    }
    if (model.cells.some(cell=>cell.front==='drawer' && cell.runnerAxis===64))
      fittings.push('D01 · Check runner clearance and opening travel on a sample.');
    if (brace) fittings.push('C04 · Verify cable lengths, wall clearance and stability.');
    return {
      shelves:shelfLevels(model.cells),
      fittings:fittings.join(' '),
      delivery:access+' · '+longest,
      review:holds.join(' '),
      priceLabel:priced?'Guide price':'Pricing',
      price: brace && priced ? price + ' · excludes C04, please quote separately' : price,
      size: [model.size.w, model.size.h, brace?.installedDepth??model.size.d].map(n => mm.format(n)).join(' × ') + ' mm (W × H × D)' +
        (brace?' including '+brace.rearAllowance+' mm rear pads':''),
      items: items.filter(([n]) => n > 0)
        .map(([n, word, plural]) => n + ' ' + (n === 1 ? word : (plural || word + 's'))).join(' · ') +
        (brace?' · C04 cable X prototype · 4 folded brackets · 2 cables, '+brace.eyeSpan.toFixed(1)+' mm nominal eye centres · workshop review required':''),
      base: footCount ? mm.format(model.size.h - model.feetHeight) + ' mm cabinet on ' + footCount +
        ' rubber feet · ' + mm.format(model.feetHeight) + ' mm ground clearance' : 'Directly on the floor',
      finish: Array.from(finishCounts, ([key,n]) => (finishes[key] || key || 'Natural birch') + ' × ' + n).join(' · '),
      stock: (model.thickness ?? config.thickness) + ' mm nominal frame · ' + rows.length + ' panels'
    };
  }

  function show(model, config, estimate) {
    if (document.getElementById('set-enquiry')) return;
    // Capture the exact configuration behind this estimate, independent of later edits.
    const design = JSON.parse(JSON.stringify(config));
    const payload = JSON.stringify({product:'PLYBOX Construction Set',version:2,revision,design});
    const ref = designId(design);
    const fileName = 'PLYBOX-' + ref + '.json';
    const summary = designSummary(model, design, estimate);
    const title = design.name || 'Modular storage';
    const active = document.activeElement;
    const dialog = el('dialog', undefined, 'set-enquiry');
    dialog.id = 'set-enquiry';
    dialog.setAttribute('aria-labelledby', 'set-enquiry-title');
    const form = el('form');
    const header = el('header'), heading = el('h2','Request a quote');
    heading.id = 'set-enquiry-title';
    const close = el('button','×','enquiry-close');
    close.type='button'; close.setAttribute('aria-label','Close quote request');
    close.addEventListener('click', () => dialog.close());
    header.append(heading,close);

    const detail = el('dl',undefined,'enquiry-summary');
    const pairs = [['Design',title], ['Overall size',summary.size], ['Base',summary.base], ['Configuration',summary.items]];
    if (summary.shelves) pairs.push(['Shelf levels',summary.shelves]);
    if (summary.fittings) pairs.push(['Fittings',summary.fittings]);
    pairs.push(['Delivery',summary.delivery]);
    if(summary.review)pairs.push(['Review',summary.review]);
    pairs.push([summary.priceLabel,summary.price]);
    for (const [label,value] of pairs) {
      const pair = el('div'); pair.append(el('dt',label),el('dd',value)); detail.append(pair);
    }

    const postLabel = el('label','Delivery postcode');
    const post = el('input');
    post.id='set-enquiry-postcode'; post.name='postcode'; post.maxLength=20; post.required=true;
    post.autocomplete='postal-code'; postLabel.htmlFor=post.id;
    const noteLabel=el('label','Delivery or design notes (optional)');
    const note=el('textarea'); note.id='set-enquiry-note'; note.rows=2; note.maxLength=1200; noteLabel.htmlFor=note.id;
    const prepare = el('button','Copy quote request','enquiry-primary'); prepare.type='submit';
    prepare.disabled = true;
    const formIntro = el('p','Copy your design details, then paste them into the PLYBOX enquiry form. Add your name and email there so we can reply with the final price and delivery.');
    const status = el('p', '', 'enquiry-status'); status.setAttribute('role','status');
    const next = el('div', undefined, 'enquiry-next'); next.hidden = true;
    const contactLink = el('a','Open PLYBOX enquiry form ↗','enquiry-primary');
    contactLink.href=contact; contactLink.target='_blank'; contactLink.rel='noopener noreferrer';
    const copyLabel = el('label','Message for PLYBOX');
    const copy = el('textarea'); copy.id='set-enquiry-message'; copyLabel.htmlFor=copy.id; copy.readOnly=true; copy.rows=6;
    const inspect = el('details'); inspect.append(el('summary','View or select the message'),copyLabel,copy);
    next.append(contactLink,inspect);

    const objUrl = URL.createObjectURL(new Blob([payload],{type:'application/json'}));
    const download = el('a','Download design file'); download.href=objUrl; download.download=fileName;
    const fileHint = el('p','','enquiry-file-hint'); fileHint.hidden=true;
    const footer = el('footer');footer.append(el('small',ref+' · '+revision),download);
    const initial = [
      'PLYBOX Construction Set quote request · '+revision, 'Design reference: '+ref, 'Design: '+title,
      'Overall size: '+summary.size, 'Base: '+summary.base, 'Configuration: '+summary.items, 'Panels: '+summary.stock,
      'Panel finishes: '+summary.finish, 'Delivery: '+summary.delivery, summary.priceLabel+': '+summary.price
    ];
    if (summary.review) initial.push('Workshop review: '+summary.review);
    if (summary.shelves) initial.push('Shelf levels · '+summary.shelves);
    if (summary.fittings) initial.push(summary.fittings);
    let designCode = '';

    // A 10 × 10 grid can exceed the live form's message limit. Keep large designs in a portable file.
    function message() {
      const lines = initial.concat('Delivery postcode: '+post.value.trim().toUpperCase());
      if (note.value.trim()) lines.push('Customer note: '+note.value.trim());
      const short = lines.join('\n');
      const full = short+'\n\nOpen in Construction Set Studio under My designs → Paste design code:\n'+designCode;
      const needsFile = !designCode || full.length > limit;
      fileHint.hidden=!needsFile;
      if (needsFile) fileHint.textContent='This design needs a separate file. Download it below and attach it when PLYBOX replies.';
      return needsFile ? short+'\nDesign file: '+fileName+' (to follow by email).' : full;
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!post.value.trim()) {
        post.setCustomValidity('Enter a delivery postcode.');post.reportValidity();return;
      }
      const text = message();
      copy.value=text; next.hidden=false; prepare.disabled=true;
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Manual copy');
        await navigator.clipboard.writeText(text);
        status.textContent='Request copied. Paste it into Message on the PLYBOX form, then press Send.';
        prepare.textContent='Copy again'; prepare.classList.add('enquiry-repeat'); contactLink.focus();
      } catch {
        inspect.open=true; copy.focus(); copy.select();
        status.textContent='Copy the selected message, then paste it into Message on the PLYBOX form and press Send.';
      } finally { prepare.disabled=false; }
    });
    const edit = () => {
      post.setCustomValidity(''); next.hidden=true; status.textContent=''; prepare.textContent='Copy quote request'; prepare.classList.remove('enquiry-repeat');
      message();
    };
    post.addEventListener('input',edit); note.addEventListener('input',edit);
    form.append(header,detail,formIntro,postLabel,post,noteLabel,note,prepare,status,next,fileHint,footer);
    dialog.append(form);document.body.append(dialog);
    dialog.addEventListener('close', () => {
      URL.revokeObjectURL(objUrl); dialog.remove();
      if (active?.isConnected) active.focus();
    },{once:true});
    dialog.showModal();
    Promise.resolve().then(() => window.SetLibrary.encode(design))
      .then(code => { designCode = code; })
      .catch(() => { designCode = ''; })
      .finally(() => { message(); prepare.disabled=false; });
  }
  return {show,designSummary,designId};
})();
