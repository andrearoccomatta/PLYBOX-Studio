// Runs on plybox.xyz. The original Carrd form owns delivery and validation.
globalThis.PlyEnquiry=(()=>{
  const scriptBase=document.currentScript.src;
  function loadReceiptScript(file){
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=new URL(file,scriptBase).href;
      script.onload=resolve;script.onerror=()=>{script.remove();reject(Error('PDF unavailable'));};
      document.head.append(script);
    });
  }
  function el(tag,text,cls){
    const n=document.createElement(tag);
    if(text!==undefined)n.textContent=text;
    if(cls)n.className=cls;
    return n;
  }
  function fieldLabel(input,title){
    const label=el('label',title);label.htmlFor=input.id;input.before(label);
  }
  function download(label,name,text,type){
    const a=el('a',label,'ply-download');
    a.download=name;a.href=URL.createObjectURL(text instanceof Blob?text:new Blob([text],{type}));
    return a;
  }
  function prepareReceiptDownload(container,data){
    const status=el('span',undefined,'ply-pdf-status');
    status.setAttribute('role','status');
    const retry=el('button','Try PDF again','ply-pdf-retry');retry.type='button';
    retry.addEventListener('click',prepare);
    async function prepare(){
      container.replaceChildren(status);status.textContent='Preparing your PDF…';
      try{
        if(!globalThis.PDFLib)await loadReceiptScript('vendor/pdf-lib-1.17.1.min.js');
        if(!globalThis.PlyReceiptPDF)await loadReceiptScript('receipt-pdf.js?v=1');
        const blob=await PlyReceiptPDF.create(data);
        const link=download('Download request summary (PDF)',data.request+'.pdf',blob);
        container.replaceChildren(link);
      }catch{
        status.textContent='Your request is saved. The PDF could not be prepared.';
        container.append(retry);
      }
    }
    prepare();
  }
  // Reuse the front-elevation geometry from the specification drawing, including
  // repeated modules, finish overrides, feet and corner ties. Give its symbols
  // separate IDs because the complete drawing can also be open on this page.
  function frontPreview(sheet,title){
    const ns=sheet.namespaceURI;
    const svg=document.createElementNS(ns,'svg'),defs=document.createElementNS(ns,'defs');
    const elevation=document.createElementNS(ns,'g');
    for(const node of sheet.querySelectorAll('g[id^="ply-drawing-0-"]')){
      const copy=node.cloneNode(true);copy.id='quote-'+node.id;defs.append(copy);
    }
    for(const node of sheet.querySelectorAll('use[href^="#ply-drawing-0-"]')){
      const copy=node.cloneNode(false);copy.setAttribute('href','#quote-'+node.getAttribute('href').slice(1));elevation.append(copy);
    }
    svg.append(defs,elevation);svg.classList.add('ply-elevation');
    svg.setAttribute('role','img');svg.setAttribute('aria-label',title+' front elevation');
    return {svg,fit(){
      const b=elevation.getBBox();
      if(b.width && b.height){
        const pad=Math.max(b.width,b.height)*.06;
        svg.setAttribute('viewBox',[b.x-pad,b.y-pad,b.width+2*pad,b.height+2*pad].join(' '));
      }
    }};
  }
  function open(logo){
    const form=document.getElementById('form01'),message=form?.elements.namedItem('message');
    if(!message)throw Error('Contact form unavailable');
    const state=Plybox.decode(location.hash);
    if(!state){location.replace('/');return;}
    const white=new URLSearchParams(location.search).get('stock')==='white';
    const model=Plybox.build(state),quote=PlyPricing.estimate(model,white);
    const spec=Plybox.kitSummary(model),ref=PlyPricing.reference(state,white),price=PlyPricing.display(quote);
    const request='RQ-'+Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
    const design=new URL('/',location.href);design.hash=Plybox.shareHash(state);
    if(white)design.searchParams.set('stock','white');
    const title=state.name.replace(/\s+/g,' ');
    const shell=el('main');shell.id='ply-enquiry';
    const card=el('section'),brand=el('div',undefined,'ply-brand'),mark=el('img');
    mark.src=logo;mark.alt='';brand.append(mark,el('b','PLYBOX'));
    const back=el('a','← Edit design');back.href=design.href;
    const summary=el('div',undefined,'ply-summary');
    const details=el('div');details.append(el('h2',title),el('small',spec.size+' overall'));
    const amount=el('div',undefined,'ply-price');
    amount.append(el('small',quote.retail===null?'Pricing':'Guide price'),el('strong',price));
    if(quote.retail!==null)amount.append(el('small','Before delivery'));
    summary.append(details,amount);
    const lines=el('dl',undefined,'ply-spec');
    for(const [label,value] of [['Configuration',spec.construction],['Stock',spec.panels],['Finish by panel',spec.finishes]]){
      const pair=el('div');pair.append(el('dt',label),el('dd',value));lines.append(pair);
    }
    const heading=el('h1','Request a quote');
    const intro=el('p','Send this design for a workshop check. We’ll email the confirmed kit price, delivery cost and lead time for you to approve.');
    card.append(brand,back,heading,intro,summary,lines);
    let drawings,preview;
    if(typeof globalThis.PlyDrawing==='function' && globalThis.PlyJoinery){
      const sheet=PlyDrawing(model,title);
      preview=frontPreview(sheet,title);summary.prepend(preview.svg);
      drawings=el('details',undefined,'ply-checks');
      drawings.append(el('summary','View dimensioned drawings'),sheet);
      card.append(drawings);
    }
    const materialChecks=[];
    if(model.schedule.some(row=>row.spec.stock.some(f=>f!=='birch'))){
      const hasDoors=model.schedule.some(row=>row.label==='Front');
      materialChecks.push('Confirm the laminate build-up and finished panel thickness'+(hasDoors?' against door clearances and hinge drilling.':'.'));
    }
    if(model.unit[0]>1800)materialChecks.push('Check the long panels, bracing and delivery access.');
    if(materialChecks.length){
      const checks=el('details',undefined,'ply-checks');checks.append(el('summary','What the workshop will check'));
      for(const check of materialChecks)checks.append(el('p',check));
      card.append(checks);
    }
    const name=form.elements.namedItem('name'),email=form.elements.namedItem('email');
    name.autocomplete='name';email.autocomplete='email';
    fieldLabel(name,'Name');fieldLabel(email,'Email');
    const postal=el('div',undefined,'field ply-postcode'),postcode=el('input');
    postcode.type='text';postcode.id='ply-postcode';postcode.required=true;
    postcode.maxLength=20;postcode.autocomplete='postal-code';postcode.placeholder='Delivery postcode';
    postal.append(postcode);fieldLabel(postcode,'Delivery postcode');message.parentElement.before(postal);
    const note=el('textarea');note.id='ply-note';note.rows=3;note.maxLength=1200;
    note.placeholder='Access, timing or anything we should know';
    message.before(note);fieldLabel(note,'Delivery or design notes (optional)');
    message.hidden=true;message.style.display='none';
    const maxLength=message.maxLength>0?message.maxLength:16384;
    const needsFile=design.href.length>maxLength-3600;
    let fileData;
    if(needsFile){
      fileData=JSON.stringify({version:1,ref,design:state,stock:white?'white':'birch'});
      card.append(el('p','This design has more detail than the request form can carry. Download the design file and attach it when you reply to PLYBOX.'),
        download('Download design file',ref+'.json',fileData,'application/json'));
    }
    const recorded=['PLYBOX quote request','Request: '+request,'Design reference: '+ref,'Design: '+title,
      'Overall size: '+spec.size,'Construction: '+spec.construction,'Panels: '+spec.panels,'Finishes: '+spec.finishes,
      'Guide price: '+price+(quote.retail===null?'':' before delivery'),
      ...(materialChecks.length?['Workshop checks: '+materialChecks.join(' ')]:[])].join('\n');
    const reopen=needsFile?'Design file: request '+ref+'.json from the customer before quoting.':'Open design: '+design.href;
    let pending=null,received=false;
    function update(){
      const code=postcode.value.trim().toUpperCase().replace(/\s+/g,' ');
      message.value=[recorded,'Delivery postcode: '+code,reopen,note.value.trim()?'Customer note: '+note.value.trim():''].filter(Boolean).join('\n');
    }
    form.addEventListener('input',update);
    form.addEventListener('keydown',event=>{
      // Carrd also submits on Ctrl+Enter. Keep the same required-field checks.
      if(event.ctrlKey&&event.key==='Enter'){
        event.preventDefault();event.stopImmediatePropagation();form.requestSubmit();
      }
    },true);
    form.addEventListener('submit',event=>{
      if(!postcode.value.trim()){
        event.preventDefault();event.stopImmediatePropagation();
        postcode.setCustomValidity('Enter a delivery postcode.');postcode.reportValidity();return;
      }
      update();
      pending={name:name.value.trim(),email:email.value.trim(),note:note.value.trim(),
        postcode:postcode.value.trim().toUpperCase().replace(/\s+/g,' ')};
    },true);
    postcode.addEventListener('input',()=>postcode.setCustomValidity(''));
    update();
    const button=form.querySelector('button[type="submit"]'),submit=button.querySelector('.label');
    if(submit)submit.textContent='Send quote request';
    const status=el('p','','ply-status');status.setAttribute('role','status');
    const noteBelow=el('small','Requesting a quote is free. You decide whether to order once you have the final price.');
    let restoreAlert=null;
    function quietSuccessPopup(){
      if(restoreAlert)return;
      const nativeAlert=window.alert;
      function duringSubmission(...args){
        const isReceipt=args[0]==='Thank you!' || args[0]==='PLYBOX received your message.';
        if(!isReceipt || !form.isConnected || !button.classList.contains('waiting')){
          return nativeAlert.apply(window,args);
        }
        // Carrd calls its success notification immediately before resetting the
        // form in the same callback. Preserve alerts with the same text from
        // other code or a failure, which do not produce the confirmed receipt.
        queueMicrotask(()=>{if(!received)nativeAlert.apply(window,args);});
      }
      window.alert=duringSubmission;
      restoreAlert=()=>{
        if(window.alert===duringSubmission)window.alert=nativeAlert;
        restoreAlert=null;
      };
    }
    const observer=new MutationObserver(()=>{
      if(received || !pending)return;
      if(button.classList.contains('waiting')){
        quietSuccessPopup();status.textContent='Sending your request…';
      }else if(status.textContent){
        restoreAlert?.();pending=null;
        status.textContent='Your request could not be confirmed. Check your details and try again.';
      }
    });
    observer.observe(button,{attributes:true,attributeFilter:['disabled','class']});
    // Carrd resets the form after it verifies result === true in the server
    // response. A submit, HTTP 200, or a released button is insufficient.
    form.addEventListener('reset',()=>{
      if(!pending || !button.classList.contains('waiting') || received)return;
      received=true;observer.disconnect();restoreAlert?.();
      const receipt=el('h1','Quote request received');receipt.tabIndex=-1;
      const response=el('p','We’ll reply to '+pending.email+' with the confirmed price, delivery and lead time. Your furniture will be ordered only after you accept the quote and arrange payment.');
      const ids=el('p','Request '+request+' · Design '+ref,'ply-reference');
      const copy=el('div',undefined,'ply-pdf-action');
      back.textContent='Reopen your design';
      card.replaceChildren(brand,receipt,ids,response,summary,lines);
      if(drawings)card.append(drawings);
      card.append(copy);
      if(needsFile)card.append(el('p','Keep your design file to attach when PLYBOX replies.'),download('Download design file',ref+'.json',fileData,'application/json'));
      card.append(back);document.title='Quote request received · PLYBOX';
      prepareReceiptDownload(copy,{...pending,request,ref,title,spec,price,quoted:quote.retail!==null,
        checks:materialChecks,designUrl:design.href,receivedAt:new Date(),elevation:preview?.svg,logo:mark});
      window.scrollTo(0,0);receipt.focus({preventScroll:true});
    });
    const style=el('style');
    style.textContent=`
html:has(#ply-enquiry),body:has(#ply-enquiry){overflow:auto!important;height:auto!important;background:#f7f7f7!important}
body:has(#ply-enquiry)>.site-wrapper{display:none}
#ply-enquiry{display:block;min-height:100dvh;color:#252525;text-align:left;font:15px/1.5 system-ui,sans-serif;padding:clamp(16px,4vw,52px) 12px}
#ply-enquiry section{background:#fff;border:1px solid #e2e2e2;border-radius:16px;max-width:630px;margin:0 auto;padding:clamp(18px,4vw,36px)}
#ply-enquiry .ply-brand{display:flex;align-items:center;gap:9px;margin:0 0 18px;font:bold 23px Arial;letter-spacing:-1.2px}
#ply-enquiry .ply-brand img{width:24px;height:28px}
#ply-enquiry a{display:inline-block;color:#913d37;text-decoration:underline;text-underline-offset:3px}
#ply-enquiry h1{font:600 clamp(27px,6vw,36px)/1.12 system-ui;letter-spacing:-.05em;margin:16px 0 8px}
#ply-enquiry h2{font:600 18px/1.25 system-ui;letter-spacing:-.025em}
#ply-enquiry p{font:14px/1.5 system-ui;color:#565656;margin:8px 0 18px}
#ply-enquiry .ply-summary{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;padding:15px;background:#f5f5f5;border-radius:10px}
#ply-enquiry .ply-elevation{grid-column:1/-1;display:block;width:100%;height:130px;margin:0 auto 2px}
#ply-enquiry .ply-summary div{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}
#ply-enquiry .ply-price{text-align:right;flex-shrink:0}#ply-enquiry .ply-price strong{font:650 20px/1.1 system-ui;letter-spacing:-.025em}
#ply-enquiry small{font:12px/1.45 system-ui;color:#555}
#ply-enquiry .ply-spec{margin:12px 0 20px;font:13px/1.5 system-ui}
#ply-enquiry .ply-spec>div{display:grid;grid-template-columns:104px minmax(0,1fr);gap:10px;padding:5px 0;border-bottom:1px solid #eee}
#ply-enquiry .ply-checks{font:13px/1.5 system-ui;margin:0 0 16px}#ply-enquiry .ply-checks summary{cursor:pointer;text-decoration:underline;text-underline-offset:3px}#ply-enquiry .ply-checks p{font-size:13px;margin:6px 0}
#ply-enquiry .drawing{display:block;width:100%;height:auto;margin:10px 0;border:1px solid #e4e4e4;border-radius:7px}
#ply-enquiry dt{color:#646464}#ply-enquiry dd{margin:0;color:#292929}#ply-enquiry .ply-download{margin:0 16px 12px 0}
#ply-enquiry .ply-pdf-action{margin:20px 0 15px}
#ply-enquiry .ply-pdf-action a,#ply-enquiry .ply-pdf-retry{display:inline-block;box-sizing:border-box;border:0;border-radius:7px;background:#a74741;color:white;padding:11px 16px;margin:0;font:600 14px/1.4 system-ui;text-decoration:none;cursor:pointer}
#ply-enquiry .ply-pdf-action a:hover,#ply-enquiry .ply-pdf-retry:hover{background:#873a35}
#ply-enquiry .ply-pdf-status{font:14px/1.5 system-ui;color:#555}
#ply-enquiry .ply-pdf-retry{margin:6px 0 6px 10px}
#ply-enquiry #form01{margin:0;width:100%;text-align:left}
#ply-enquiry #form01 label{display:block;color:#333;font:600 13px/1.4 system-ui;text-align:left;margin:0 0 5px}
#ply-enquiry #form01 input:not([type=hidden]),#ply-enquiry #form01 textarea{color:#252525;background:#fff;border:1px solid #c8c8c8;border-radius:7px;padding:9px 12px;width:100%;font:16px/1.35 system-ui;text-align:left;box-sizing:border-box}
#ply-enquiry #form01 textarea{min-height:85px}#ply-enquiry #form01 button{background:#ab4943;color:white;border-radius:7px;font:600 14px/1.2 system-ui}
#ply-enquiry .ply-postcode{width:100%}#ply-enquiry .ply-status:empty{display:none}
#ply-enquiry #form01~small{display:block;margin:10px 0}#ply-enquiry .ply-reference{font-variant-numeric:tabular-nums}
@media(max-width:480px){#ply-enquiry .ply-elevation{height:110px}#ply-enquiry .ply-summary{padding:11px 13px;gap:8px}}
`;
    document.head.append(style);shell.append(card);document.body.append(shell);
    preview?.fit();
    card.append(form,status,noteBelow);document.title='Request a quote · PLYBOX';window.scrollTo(0,0);
  }
  return {open};
})();
