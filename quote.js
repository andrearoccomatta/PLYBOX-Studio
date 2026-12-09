globalThis.PlyQuote=(()=>{
  function show(body,model,state,white=false){
    const q=PlyPricing.estimate(model,white);
    const name=document.createElement('h3');name.textContent=state.name;
    const size=document.createElement('p');
    size.textContent=[model.width,model.height,model.depth].join(' × ')+' mm · '+model.modules+' module'+(model.modules===1?'':'s');
    const info=document.createElement('p');
    info.textContent=q.review?'PLYBOX will review this configuration and confirm the details and delivery before you order.':
      'Includes finished panels, fittings and assembly instructions. PLYBOX will confirm the final price and delivery to your postcode.';
    const url=new URL('https://plybox.xyz/');
    url.searchParams.set('enquire','1');
    if(white)url.searchParams.set('stock','white');
    url.hash=Plybox.encode(state);
    const action=document.createElement('a');action.className='dark quote-cta';action.href=url.href;action.target='_top';
    action.textContent='Enquire with PLYBOX';
    const ref=document.createElement('small');ref.textContent=PlyPricing.reference(state,white);
    body.classList.add('quote-summary');
    body.append(name,size,info,action,ref);
  }
  return {show};
})();
