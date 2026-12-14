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
    for (const key of ['example','inspect','stock','build','layout']) {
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
})();
