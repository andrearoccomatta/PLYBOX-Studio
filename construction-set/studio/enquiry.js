/* Single-step Studio enquiry. Carrd handles submission on the PLYBOX domain. */
globalThis.SetEnquiry = (() => {
  'use strict';
  // Quotation revision is independent of the portable-design format and CS2 ID.
  const revision = 'R04';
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

  // The readable brief and portable snapshot travel only in the submitted
  // form. No customer details go into a share link, clipboard or saved design.
  function brief(title, ref, summary, postcode, notes, code, max=limit) {
    const lines=[
      'PLYBOX quote request · '+ref+' · '+revision,
      title.replace(/\s+/g,' ')+' · '+summary.size,
      summary.priceLabel+': '+summary.price,
      'Delivery postcode: '+postcode.trim().toUpperCase().replace(/\s+/g,' '),
      summary.delivery,
      notes.trim() && 'Customer note: '+notes.trim(),
      '',
      summary.items, summary.base, summary.stock, summary.finish,
      summary.review && 'Workshop review: '+summary.review,
      summary.shelves && 'Shelf levels: '+summary.shelves,
      summary.fittings
    ];
    const description=lines.filter(line=>typeof line==='string' && line.length).join('\n');
    const withDesign=description+'\n\nStudio · My designs → Open a design code\n'+code;
    if(code && withDesign.length<=max)return {message:withDesign,complete:true};
    const message=description+'\n\nSummary only. Ask for the Studio design file before quoting.';
    if(message.length>max)throw Error('size');
    return {message,complete:false};
  }

  function contactForm(details, makeBrief){
    const host=document.referrer && new URL(document.referrer).origin==='https://www.plybox.xyz'
      ? 'https://www.plybox.xyz' : 'https://plybox.xyz';
    return new Promise((resolve,reject)=>{
      const {port1,port2}=new MessageChannel();
      let pending=false,timer;
      function finish(status){
        clearTimeout(timer);
        port1.close();
        if(status==='sent' && pending)resolve();
        else reject(Error(status));
      }
      timer=setTimeout(()=>finish('unavailable'),6000);
      port1.onmessage=({data})=>{
        if(data?.status!=='ready')return finish(data?.status || 'failed');
        if(pending || !Number.isInteger(data.limit) || data.limit<1)return;
        clearTimeout(timer);
        if(!details){port1.close();resolve(data);return;}
        try{
          const {message}=makeBrief(Math.min(limit,data.limit));
          pending=true;
          timer=setTimeout(()=>finish('unknown'),50000);
          port1.postMessage({...details,message});
        }catch(error){finish(error.message==='summary'?'summary':'size');}
      };
      window.parent.postMessage(details?'plybox:quote:1':'plybox:quote:check',host,[port2]);
    });
  }

  async function show(model, config, estimate) {
    if(document.getElementById('set-enquiry'))return;
    const design=JSON.parse(JSON.stringify(config));
    const snapshot=Promise.resolve().then(()=>SetLibrary.encode(design)).catch(()=>'');
    // Direct GitHub Pages links have no contact form. Continue on the official
    // domain with this same design, before asking for any personal data.
    if(window.parent===window){
      const code=await snapshot;
      if(code){location.assign('https://plybox.xyz/?quote=1#set='+code);return;}
    }
    const ref=designId(design),summary=designSummary(model,design,estimate);
    const title=design.name || 'Modular storage';
    const active=document.activeElement;
    const dialog=el('dialog',undefined,'set-enquiry');
    dialog.id='set-enquiry';
    dialog.setAttribute('aria-labelledby','set-enquiry-title');
    const form=el('form'),header=el('header'),heading=el('h2','Request a quote');
    heading.id='set-enquiry-title';
    const close=el('button','×','enquiry-close');
    close.type='button';close.setAttribute('aria-label','Close quote request');
    close.addEventListener('click',()=>dialog.close());
    header.append(heading,close);
    const spec=el('div',undefined,'enquiry-summary');
    const identity=el('div'),price=el('div');
    identity.append(el('strong',title),el('small',summary.size.split(' including ')[0]));
    const priced=summary.priceLabel==='Guide price';
    price.append(el('small',priced?'Guide price':'Workshop review'),
      el('strong',priced?gbp.format(estimate.total):'On request'));
    spec.append(identity,price);
    const included=el('p',priced
      ? 'Your design is included. '+(model.brace?'Delivery and the cable brace are quoted separately.':'Delivery is quoted separately.')
      : 'Your design is included. We’ll review it and confirm the price with delivery.');
    const originalNotice=included.textContent;
    const grid=el('div',undefined,'enquiry-fields');
    function field(id,label,autocomplete,max,type='text'){
      const box=el('label',label),input=el(type==='textarea'?'textarea':'input');
      input.name=id;input.id='set-enquiry-'+id;box.htmlFor=input.id;
      input.maxLength=max;
      if(type==='textarea'){input.rows=2;box.append(el('span',' (optional)'));}
      else{
        input.type=type;input.autocomplete=autocomplete;input.required=true;
        input.addEventListener('input',()=>input.setCustomValidity(''));
      }
      box.append(input);grid.append(box);
      return input;
    }
    const name=field('name','Name','name',120);
    const post=field('postcode','Delivery postcode','postal-code',20);
    post.autocapitalize='characters';
    const email=field('email','Email','email',254,'email');
    const note=field('notes','Notes',null,1200,'textarea');
    const send=el('button','Send enquiry','enquiry-primary');send.type='submit';
    const status=el('p','','enquiry-status');
    status.setAttribute('role','alert');
    const hint=el('p','We’ll reply by email. No payment or commitment.','enquiry-hint');
    let sending=false;
    let warned=false;
    function preview(code,max){
      try{
        const result=brief(title,ref,summary,post.value,note.value,code,max);
        warned=!result.complete;
        included.textContent=warned
          ? 'We’ll send a summary and ask for the full design file by email.'
          : originalNotice;
      }catch{included.textContent='Please shorten your notes so the enquiry fits.';}
    }
    // Check the receiving form without releasing the design or contact data.
    Promise.all([snapshot,contactForm()]).then(([code,info])=>{
      if(!dialog.open || sending)return;
      name.maxLength=info.nameMax;email.maxLength=info.emailMax;
      const update=()=>preview(code,info.limit);
      update();
      note.addEventListener('input',update);
      post.addEventListener('input',update);
    }).catch(()=>{
      if(dialog.open && !sending)status.textContent='Couldn’t connect to PLYBOX. Please check your connection and try again.';
    });
    function lock(value){
      sending=value;
      send.disabled=close.disabled=value;
      for(const input of [name,email,post,note])input.readOnly=value;
      send.textContent=value?'Sending…':'Send enquiry';
      form.setAttribute('aria-busy',String(value));
    }
    dialog.addEventListener('cancel',event=>{if(sending)event.preventDefault();});
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(sending)return;
      for(const [input,error] of [[name,'Enter your name.'],[post,'Enter a delivery postcode.'],[email,'Enter your email.']]){
        if(!input.value.trim()){input.setCustomValidity(error);input.reportValidity();return;}
      }
      lock(true);status.textContent='';
      try{
        const code=await snapshot;
        let complete=false;
        await contactForm({name:name.value.trim(),email:email.value.trim()},max=>{
          const result=brief(title,ref,summary,post.value,note.value,code,max);
          if(!result.complete && !warned){
            preview(code,max);
            throw Error('summary');
          }
          complete=result.complete;
          return result;
        });
        sending=false;close.disabled=false;
        heading.textContent='Enquiry sent';
        close.setAttribute('aria-label','Close confirmation');
        heading.tabIndex=-1;
        const thanks=el('p','We’ll reply to '+email.value.trim()+' about your '+title+' and delivery.');
        const done=el('button','Back to design','enquiry-primary');
        done.type='button';done.addEventListener('click',()=>dialog.close());
        const receipt=el('section',undefined,'enquiry-receipt');
        receipt.append(header,thanks,el('p','Design reference '+ref,'enquiry-ref'));
        if(!complete){
          const download=el('a','Download design file');
          download.href=URL.createObjectURL(new Blob([JSON.stringify({product:'PLYBOX Construction Set',version:2,design})],{type:'application/json'}));
          download.download='PLYBOX-'+ref+'.json';
          dialog.addEventListener('close',()=>URL.revokeObjectURL(download.href),{once:true});
          receipt.append(el('p','We received the summary. We’ll ask for the full design file when we reply.'),download);
        }
        receipt.append(done);
        dialog.replaceChildren(receipt);dialog.scrollTop=0;heading.focus();
      }catch(error){
        lock(false);
        status.textContent=({
          unavailable:'Couldn’t connect to PLYBOX. Check your connection and try again.',
          busy:'An enquiry is already being processed. Please wait.',
          invalid:'Please check your name and email address and try again.',
          summary:'Only the summary fits. Select Send enquiry to send it.',
          size:'Your enquiry is too long. Shorten the notes and try again.',
          unknown:'We couldn’t confirm delivery. Your enquiry may have been sent. Please wait before retrying.'
        })[error.message] || 'We couldn’t send your enquiry. Your details are still here. Please try again.';
        status.scrollIntoView({block:'nearest'});
      }
    });
    form.append(header,spec,included,grid,status,send,hint);
    dialog.append(form);
    (document.fullscreenElement||document.body).append(dialog);
    dialog.addEventListener('close',()=>{
      dialog.remove();
      if(active?.isConnected)active.focus({preventScroll:true});
    },{once:true});
    dialog.showModal();
    name.focus({preventScroll:true});
  }
  return {show,designSummary,designId,brief};
})();
