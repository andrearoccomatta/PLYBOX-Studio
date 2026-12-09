// Run on plybox.xyz, using the site's configured Carrd contact form and delivery.
globalThis.PlyEnquiry = (() => {
  function element(tag,text){
    const node=document.createElement(tag);
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function open(logo){
    const form=document.getElementById('form01'),message=form?.querySelector('textarea[name="message"]');
    if(!message)throw Error('Contact form unavailable');
    const state=Plybox.decode(location.hash);
    if(!state){location.replace('/');return;}
    const white=new URLSearchParams(location.search).get('stock')==='white';
    const model=Plybox.build(state),quote=PlyPricing.estimate(model,white);
    const ref=PlyPricing.reference(state,white),price=PlyPricing.display(quote);
    const design=new URL('/',location.href);design.hash=Plybox.encode(state);
    if(white)design.searchParams.set('stock','white');
    const dimensions=[model.width,model.height,model.depth].join(' × ')+' mm';
    const shell=element('main');shell.id='ply-enquiry';
    const card=element('section'),brand=element('div'),mark=element('img');
    mark.src=logo;mark.alt='';brand.className='ply-brand';brand.append(mark,element('b','PLYBOX'));
    const back=element('a','← Back to your design');back.href=design.href;
    const summary=element('div');summary.className='ply-summary';
    const details=element('div');details.append(element('strong',state.name),element('small',dimensions));
    const amount=element('div');amount.append(element('small',quote.review?'Guide price':'Kit estimate'),element('strong',price));
    summary.append(details,amount);
    card.append(brand,back,element('h1','Request a quote'),summary,
      element('p','Send your design to PLYBOX. We’ll confirm the final price and delivery before you order.'));
    for(const [name,title] of [['name','Name'],['email','Email'],]){
      const field=form.elements.namedItem(name);
      const label=element('label',title);label.htmlFor=field.id;field.before(label);
    }
    const postcode=element('input');postcode.type='text';postcode.id='ply-postcode';
    postcode.maxLength=20;postcode.autocomplete='postal-code';
    const postalLabel=element('label','Delivery postcode');postalLabel.htmlFor=postcode.id;
    const postal=element('div');postal.className='ply-postcode';
    postal.append(postalLabel,postcode);message.parentElement.before(postal);
    const note=element('textarea');note.id='ply-note';note.rows=3;
    const noteLabel=element('label','Anything else? (optional)');noteLabel.htmlFor=note.id;
    message.before(noteLabel,note);message.hidden=true;message.style.display='none';
    const limit=message.maxLength>0?message.maxLength:16384;
    const large=design.href.length>limit-1200;
    if(large){
      const link=element('a','Download your design file');
      link.download=ref+'.json';
      link.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,ref,design:state,stock:white?'white':'birch'})],{type:'application/json'}));
      card.append(element('p','This design has many custom finishes. Keep the design file to share when PLYBOX replies.'),link);
    }
    const brief=[ref,state.name,dimensions,'Website estimate '+price+' before delivery.',
      large?'Detailed design file to follow.':design.href].join('\n');
    note.maxLength=limit-brief.length-80;
    // The native form also supports keyboard and challenge-based submission.
    // Its registered message field always contains the current design brief.
    function updateBrief(){
      message.value=[note.value.trim(),brief,postcode.value.trim()?'Delivery postcode: '+postcode.value.trim():''].filter(Boolean).join('\n\n');
    }
    form.addEventListener('input',updateBrief);
    form.addEventListener('submit',updateBrief,true);
    updateBrief();
    const submit=form.querySelector('button[type="submit"] .label');
    if(submit)submit.textContent='Send quote request';
    const style=element('style');
    style.textContent=`
html:has(#ply-enquiry),body:has(#ply-enquiry){overflow:auto!important;height:auto!important;background:#f3f2eb!important}
body:has(#ply-enquiry)>.site-wrapper{display:none}
#ply-enquiry{display:block;min-height:100dvh;color:#232323;text-align:left;font:15px/1.5 system-ui,sans-serif;padding:clamp(16px,4vw,52px) 16px}
#ply-enquiry section{background:#fff;border:1px solid #e2e2e2;border-radius:12px;max-width:560px;margin:0 auto;padding:clamp(20px,4vw,38px)}
#ply-enquiry .ply-brand{display:flex;align-items:center;gap:9px;margin-bottom:24px;font:bold 24px Arial;letter-spacing:-1.4px}
#ply-enquiry .ply-brand img{width:24px;height:28px}
#ply-enquiry a{color:#8e3834;text-decoration:underline}
#ply-enquiry h1{font:600 clamp(27px,6vw,36px)/1.15 system-ui;letter-spacing:-.05em;margin:15px 0}
#ply-enquiry p{font:14px/1.5 system-ui;color:#565656;margin:12px 0 18px}
#ply-enquiry .ply-summary{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:15px;background:#f5f5f5;border-radius:6px}
#ply-enquiry .ply-summary div{display:grid;gap:3px}#ply-enquiry .ply-summary div:last-child{text-align:right}
#ply-enquiry .ply-summary strong{font-weight:650}#ply-enquiry small{font-size:12px}
#ply-enquiry #form01{margin:0;width:100%;text-align:left}
#ply-enquiry #form01 label{display:block;color:#353b31;font:600 13px/1.4 system-ui;text-align:left;margin:0 0 4px}
#ply-enquiry #form01 input:not([type=hidden]),#ply-enquiry #form01 textarea{color:#262e25;background:#fff;border:1px solid #c2c8bb;border-radius:5px;padding:9px 12px;width:100%;font:16px/1.35 system-ui;text-align:left;box-sizing:border-box}
#ply-enquiry #form01 textarea{min-height:85px}#ply-enquiry #form01 button{background:#ab4943;color:white;border-radius:6px;font:600 14px/1.2 system-ui}
#ply-enquiry .ply-postcode{width:100%}
`;
    document.head.append(style);
    shell.append(card);document.body.append(shell);card.append(form);
    card.append(element('small',ref));
    document.title='Request a quote · PLYBOX';window.scrollTo(0,0);
  }
  return {open};
})();
