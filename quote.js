// A quote request is prepared in the customer's own email app.
globalThis.PlyQuote=(()=>{
  const salesEmail='';
  const {money,rates}=PlyPricing;
  function element(tag,text,cls){
    const node=document.createElement(tag);if(text!==undefined)node.textContent=text;
    if(cls)node.className=cls;return node;
  }
  function button(label,action,cls='quiet bordered'){
    const node=element('button',label,cls);node.type='button';node.onclick=action;return node;
  }
  function source(title,url){
    const link=element('a',title);link.href=url;link.target='_blank';link.rel='noopener';return link;
  }
  function line(parent,label,value){
    const row=element('div',undefined,'quote-line');row.append(element('span',label),element('strong',value));parent.append(row);
  }
  function show(body,model,state,download,selectedWhite=false){
    body.replaceChildren();
    const data=PlyPricing.estimate(model,{whiteMelamine:selectedWhite});
    const hasWhite=data.rows.some(row=>row.t===18 && row.faces.length===2 && row.faces.every(f=>f.finish==='chalk'));
    selectedWhite=selectedWhite&&hasWhite;
    const link=new URL(location.pathname,location.href);
    link.searchParams.set('inspect','price');
    if(selectedWhite)link.searchParams.set('stock','white');
    link.hash=Plybox.encode(state);
    const reference='PB-'+Array.from(link.hash+(selectedWhite?'W':'B')).reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261).toString(16).toUpperCase().padStart(8,'0');
    const size=[model.width,model.height,model.depth].join(' × ')+' mm';
    const hero=element('section',undefined,'quote-hero');
    hero.append(element('h3',state.name),element('p',size+' overall · '+model.modules+' module'+(model.modules===1?'':'s')));
    hero.append(element('span','Estimated flat-pack kit'),element('strong',data.retail===null?'Workshop review':money(data.retail)));
    hero.append(element('p',data.retail===null?'A workshop quote is needed for this configuration.':'Includes cut and finished panels, drilling, fittings and packing. Delivery is quoted separately.'));
    body.append(hero);
    if(data.issues.length)body.append(element('p',data.issues.join(' '),'kit-warning'));
    if(hasWhite){
      const label=element('label',undefined,'quote-option'),check=element('input');check.type='checkbox';check.checked=selectedWhite;
      check.onchange=()=>show(body,model,state,download,check.checked);
      label.append(check,document.createTextNode('Use matt white melamine for 18 mm panels with Chalk on both faces'));body.append(label);
    }
    const sourcing=element('details',undefined,'quote-details');
    sourcing.append(element('summary','Material and cutting estimate'));
    if(data.oversize)sourcing.append(element('p','A panel exceeds the standard sheet. Send the cut list for workshop pricing.'));
    else{
      line(sourcing,'BB/BB birch stock'+(selectedWhite?' and white melamine':'')+' · '+data.sheets+' sheet'+(data.sheets===1?'':'s'),money(data.material));
      line(sourcing,'Saw cutting · '+data.sawCuts+' cuts + setup',money(data.cutting));
      line(sourcing,'Whole-sheet route',money(data.stockAndSaw));
      line(sourcing,'Plydirect cut-to-size route · includes board and cutting',money(data.cutToSize));
      sourcing.append(element('p','Lower estimated panel cost '+money(data.panelCost)+'. The finish allowance covers colour applied to raw panels and sealing the exposed plywood edges.'));
      sourcing.append(element('p','Board prices checked '+rates.checked+' for 2440 × 1220 mm stock, including supplier VAT. Cut-to-size totals are estimates from sampled Plydirect prices. The separate saw allowance uses £1.80 per cut and £6 setup, including VAT, as a workshop benchmark.'));
      const links=element('p',undefined,'quote-links');
      links.append(source('Plydirect sheets',rates.fullBoard),source('Cut-to-size calculator',rates.cutBoard),source('Saw rates',rates.sawSource));sourcing.append(links);
    }
    body.append(sourcing);
    const actions=element('div',undefined,'quote-actions');
    const saveCut=()=>download(PlyPricing.csv(data,reference),'text/csv;charset=utf-8',reference+'-supplier-cut-list.csv');
    const saveDesign=()=>download(JSON.stringify({version:1,ref:reference,design:state,
      stock:selectedWhite?'white-melamine-on-eligible-panels':'raw-birch',indicativeGBP:data.retail,
      pricingDate:rates.checked},null,2),'application/json','quote.json');
    const customer=element('section',undefined,'quote-order');
    customer.append(element('h3',salesEmail?'Request a workshop quote':'Save your quote request'),element('p',salesEmail?'PLYBOX will confirm the finish, delivery and final price before you order. Include your delivery postcode in the request.':'Download your design and panel schedule for a firm workshop quote. Delivery depends on your postcode.'));
    const message=['Hello PLYBOX,','Please quote this flat-pack design.',state.name+' · '+size,'Reference '+reference,
      data.retail===null?'Price requires workshop review.':'Website estimate '+money(data.retail)+' before delivery.',
      selectedWhite?'Substrate: matt white melamine on eligible Chalk panels.':'Substrate: long-grain BB/BB birch with faces finished after cutting.',
      'Delivery postcode: ','','Design and supplier cut list:',link.href].join('\n');
    const mailBase='mailto:'+salesEmail+'?subject='+encodeURIComponent('PLYBOX quote '+reference)+'&body=';
    const large=(mailBase+encodeURIComponent(message)).length>1900;
    if(salesEmail){
      const cta=element('a','Request quote by email ↗','dark quote-cta');
      const short=message.slice(0,message.lastIndexOf('Design and supplier cut list:'))+'I am attaching the design file for this quote.';
      cta.href=mailBase+encodeURIComponent(large?short:message);
      if(large){customer.append(element('p','This design has many custom details. Download the design file and attach it to the email.'));actions.append(button('Download design file',saveDesign));}
      actions.append(cta);
    }else{
      actions.append(button('Download quote request',saveDesign,'dark'));
    }
    actions.append(button('Download supplier cut list',saveCut));customer.append(actions);
    const draws=new URL(link.href);draws.searchParams.set('inspect','hardware');
    const drawings=element('p',undefined,'quote-links');drawings.append(source('Open workshop drawings and drilling schedules',draws.href));customer.append(drawings);
    customer.append(element('small',reference+' · '+(salesEmail?'Email opens as a draft.':'Design enquiry.')));body.append(customer);
  }
  return {show};
})();
