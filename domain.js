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
  if (new URLSearchParams(location.search).has('enquire')) {
    const load = file => new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=new URL(file,studio).href;script.onload=resolve;script.onerror=reject;
      document.head.append(script);
    });
    const ready=document.readyState==='complete' ? Promise.resolve() :
      new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
    Promise.all([ready,load('model.js?v=21'),load('kit.js?v=21'),load('pricing.js?v=21'),load('enquiry.js?v=2')])
      .then(()=>PlyEnquiry.open(logo)).catch(()=>{
        const message=document.getElementById('form01-message'),form=document.getElementById('form01');
        if(message)message.value='Please quote my PLYBOX design. '+location.origin+'/'+location.hash;
        form?.scrollIntoView();
      });
    return;
  }
  const frame = document.createElement('iframe');
  frame.title = 'PLYBOX Furniture Studio';
  frame.allow = 'fullscreen; clipboard-write';
  frame.referrerPolicy = 'origin';
  frame.style.cssText = 'display:block;border:0;width:100%;height:85vh;background:#faf9f6';
  const landing = document.querySelector('.site-wrapper');
  function display() {
    const shared = location.hash.startsWith('#v=1&design=');
    const full = !location.hash || shared;
    const target = new URL(studio);
    const query = new URLSearchParams(location.search);
    for (const key of ['example','inspect','stock','build']) {
      if (query.has(key)) target.searchParams.set(key, query.get(key));
    }
    if (shared) target.hash = location.hash;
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
