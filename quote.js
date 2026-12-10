globalThis.PlyQuote=(()=>{
  function requestUrl(state,white=false){
    const url=new URL('https://plybox.xyz/');
    url.searchParams.set('enquire','1');
    if(white)url.searchParams.set('stock','white');
    url.hash=Plybox.shareHash(state);
    return url.href;
  }
  function show(body,model,state,white=false){
    const summary=Plybox.kitSummary(model);
    const name=document.createElement('h3');name.textContent=state.name;
    const size=document.createElement('p');size.textContent=summary.size+' overall';
    const specification=document.createElement('p');
    specification.textContent=summary.construction+' · '+summary.finishes;
    const info=document.createElement('p');
    info.textContent='Your kit includes cut panels, fittings and assembly instructions. Request a final price with delivery to your postcode.';
    const action=document.createElement('a');action.className='dark quote-cta';
    action.href=requestUrl(state,white);action.target='_top';action.textContent='Continue to quote request';
    const ref=document.createElement('small');ref.textContent='Design '+PlyPricing.reference(state,white);
    body.classList.add('quote-summary');body.append(name,size,specification,info,action,ref);
  }
  return {requestUrl,show};
})();
