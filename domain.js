// Carrd loads this file from the Studio deployment on the existing PLYBOX domain.
(() => {
  const mount = document.getElementById('plybox-mount');
  if (!mount) return;
  const studio = new URL(mount.querySelector('a').href);
  const logo = new URL('plybox-mark.svg', studio).href;
  const originalMark = document.querySelector('#image01 img');
  if (originalMark) originalMark.src = logo;
  let icon = document.querySelector('link[rel~="icon"]');
  if (!icon) {
    icon = document.createElement('link');
    document.head.append(icon);
  }
  icon.rel = 'icon';
  icon.type = 'image/svg+xml';
  icon.href = logo;
  const query = new URLSearchParams(location.search);
  if (query.has('enquire')) {
    const load = file => new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=new URL(file,studio).href;script.onload=resolve;script.onerror=reject;
      document.head.append(script);
    });
    const ready=document.readyState==='complete' ? Promise.resolve() :
      new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
    Promise.all([ready,load('model.js?v=22'),load('joinery.js?v=24'),load('drawing.js?v=22'),load('pricing.js?v=22'),load('enquiry.js?v=23')])
      .then(()=>PlyEnquiry.open(logo)).catch(()=>{
        const message=document.getElementById('form01-message'),form=document.getElementById('form01');
        if(message)message.value='Please quote my PLYBOX design. '+location.origin+'/'+location.hash;
        form?.scrollIntoView();
      });
    return;
  }
  const frame = document.createElement('iframe');
  const guide=query.get('guide')==='ordering';
  frame.title = guide?'How to order PLYBOX furniture':'PLYBOX Furniture Studio';
  if(guide){
    document.title='How to order made-to-measure plywood furniture | PLYBOX';
    const description=document.querySelector('meta[name="description"]');
    if(description)description.content='Choose plywood finishes, review a design and request a written PLYBOX quote with delivery.';
    let canonical=document.querySelector('link[rel="canonical"]');
    if(!canonical){canonical=document.createElement('link');canonical.rel='canonical';document.head.append(canonical);}
    canonical.href=new URL('?guide=ordering',location.origin).href;
  }
  frame.allow = 'fullscreen; clipboard-write';
  frame.referrerPolicy = 'origin';
  frame.style.cssText = 'display:block;border:0;width:100%;height:85vh;background:#f5f5f5';
  const landing = document.querySelector('.site-wrapper');
  function display() {
    const shared = location.hash.startsWith('#v=1&design=');
    const setLink = location.hash.startsWith('#set=');
    const full = guide || !location.hash || shared || setLink;
    const classic = shared || query.get('studio') === 'classic' || query.has('example');
    const useSet = !guide && full && (setLink || !classic);
    if (!guide) document.title = frame.title = useSet ? 'PLYBOX Construction Set Studio' : 'PLYBOX Furniture Studio';
    const target = guide?new URL('ordering.html',studio):useSet ? new URL('construction-set/studio/',studio) : new URL(studio);
    for (const key of ['example','inspect','stock','build','layout','quote']) {
      if (query.has(key)) target.searchParams.set(key, query.get(key));
    }
    if (shared || setLink) target.hash = location.hash;
    const parent = full ? document.body : mount;
    if (frame.parentNode !== parent) {
      mount.replaceChildren();
      parent.append(frame);
    }
    frame.style.position = full ? 'fixed' : 'static';
    frame.style.inset = full ? '0' : '';
    frame.style.zIndex = full ? '1000' : '';
    frame.style.height = full ? '100%' : '85vh';
    document.documentElement.style.overflow = full ? 'hidden' : '';
    if (landing) landing.inert = full;
    if (frame.src !== target.href) frame.src = target.href;
  }
  display();
  window.addEventListener('hashchange', display);
  // Standalone Studio transfers only the design fragment. Keep the current
  // frame mounted and remove the temporary handoff from the address bar.
  if(query.get('quote')==='1' && location.hash.startsWith('#set=')){
    const url=new URL(location.href);
    url.searchParams.delete('quote');url.hash='';
    history.replaceState(history.state,'',url);
  }

  // The top-level PLYBOX page owns the form, including spam protection and
  // delivery. Only its own embedded Construction Set may request a send.
  const app=new URL('construction-set/studio/',studio);
  function inStudio(){
    return frame.isConnected && frame.parentNode===document.body &&
      new URL(frame.src).pathname===app.pathname;
  }
  let busy=false;
  window.addEventListener('message',event=>{
    const check=event.data==='plybox:quote:check';
    if(event.origin!==app.origin || event.source!==frame.contentWindow ||
      (!check && event.data!=='plybox:quote:1') || !inStudio() || !event.ports[0])return;
    const port=event.ports[0];
    const reply=status=>{port.postMessage({status});port.close();};
    const form=document.getElementById('form01');
    const button=form?.querySelector('button[type="submit"]');
    const fields=['name','email','message'].map(k=>form?.elements.namedItem(k));
    if(!form?.requestSubmit || !button || !fields.every(Boolean))return reply('unavailable');
    const free=()=>!busy && !button.disabled && !button.classList.contains('waiting');
    if(!free())return reply('busy');
    const max=fields.map((f,i)=>Math.min(f.maxLength>0?f.maxLength:Infinity,[120,254,16384][i]));
    // Checking form availability never populates or submits any fields.
    if(check){
      port.postMessage({status:'ready',limit:max[2],nameMax:max[0],emailMax:max[1]});
      port.close();
      return;
    }
    const expiry=setTimeout(()=>port.close(),10000);
    port.onmessage=({data})=>{
      port.onmessage=null;
      clearTimeout(expiry);
      if(!inStudio() || !free())return reply('busy');
      const values=[data?.name,data?.email,data?.message];
      if(!values.every((v,i)=>typeof v==='string' && v.trim() && v.length<=max[i]) ||
        !values[2].startsWith('PLYBOX quote request · '))return reply('invalid');
      busy=true;
      const saved=fields.map(field=>field.value);
      const originalAlert=window.alert;
      let finished=false,waiting=false,timer,observer;
      function finish(status){
        if(finished)return;
        finished=true;
        clearTimeout(timer);
        observer?.disconnect();
        form.removeEventListener('reset',onReset);
        if(window.alert===alertDuringSend)window.alert=originalAlert;
        // Form reset is dispatched just before Carrd clears the fields.
        queueMicrotask(()=>{
          fields.forEach((field,i)=>{field.value=saved[i];});
          busy=false;
          reply(status);
        });
      }
      function onReset(){
        // Carrd resets this form only after accepting the server response.
        if(button.classList.contains('waiting'))finish('sent');
      }
      function alertDuringSend(...args){
        const receipt=['Thank you!','PLYBOX received your message.'].includes(args[0]);
        if(!receipt || !button.classList.contains('waiting'))return originalAlert.apply(window,args);
        // Keep unrelated alerts. Studio supplies the inline receipt.
        queueMicrotask(()=>{if(!finished)originalAlert.apply(window,args);});
      }
      try{
        fields.forEach((field,i)=>{field.value=values[i];});
        if(!form.checkValidity())return finish('invalid');
        form.addEventListener('reset',onReset);
        observer=new MutationObserver(()=>{
          if(button.classList.contains('waiting'))waiting=true;
          else if(waiting)finish('failed');
        });
        observer.observe(button,{attributes:true,attributeFilter:['class','disabled']});
        timer=setTimeout(()=>finish('unknown'),45000);
        window.alert=alertDuringSend;
        // Preserve Carrd's own submit handler. Never follow a default form
        // navigation if the handler failed to load.
        const blockNavigation=e=>{
          if(e.target!==form)return;
          if(!e.defaultPrevented && !button.classList.contains('waiting'))finish('unavailable');
          e.preventDefault();
        };
        window.addEventListener('submit',blockNavigation,{once:true});
        try{form.requestSubmit(button);}
        finally{window.removeEventListener('submit',blockNavigation);}
      }catch{finish('failed');}
    };
    port.postMessage({status:'ready',limit:max[2]});
  });
})();
