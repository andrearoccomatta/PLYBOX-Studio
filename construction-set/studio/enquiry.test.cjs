const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const hostCode=fs.readFileSync(require.resolve('../../domain.js'),'utf8');
const formCode=fs.readFileSync(require.resolve('./enquiry.js'),'utf8');
const studio='https://andrearoccomatta.github.io/PLYBOX-Studio/';
const read=path=>fs.readFileSync(require.resolve(path),'utf8');

// Exercise both ends of the channel without making any external requests.
function fixture(path='/'){
  const events={},outgoing=[],alerts=[];
  const frame={contentWindow:{},style:{}};
  const mount={querySelector:()=>({href:studio}),replaceChildren(){},append(f){f.parentNode=this;f.isConnected=true;}};
  const fields={name:{value:'draft'},email:{value:''},message:{value:'unsent contact message',maxLength:16384}};
  const button={classList:{contains:c=>c==='waiting' && button.waiting}};
  const form=new EventTarget();
  form.elements={namedItem:n=>fields[n]};
  form.querySelector=()=>button;
  form.checkValidity=()=>fields.email.value.includes('@');
  form.requestSubmit=b=>{
    assert.equal(b,button);
    outgoing.push(Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value])));
    button.waiting=true;
    button.observe();
  };
  const document={
    getElementById:id=>id==='plybox-mount'?mount:id==='form01'?form:null,
    querySelector:()=>null,createElement:t=>t==='iframe'?frame:{},body:{append:mount.append},
    documentElement:{style:{}},head:{append(){}}
  };
  const host={
    location:new URL(path,'https://plybox.xyz'),document,URL,URLSearchParams,
    history:{replaceState(_s,_t,url){host.location=url;}},
    addEventListener:(type,fn)=>events[type]=fn,removeEventListener:type=>delete events[type],
    alert:t=>alerts.push(t),setTimeout,clearTimeout,queueMicrotask,
    MutationObserver:class{constructor(cb){this.cb=cb;}observe(b){b.observe=this.cb;}disconnect(){button.observe=null;}}
  };
  host.window=host;
  vm.runInNewContext(hostCode,host);
  const open=(overrides={})=>{
    const log=[],port={postMessage:m=>log.push(m.status),close(){}};
    events.message({data:'plybox:quote:1',origin:new URL(studio).origin,source:frame.contentWindow,ports:[port],...overrides});
    return {log,send:data=>port.onmessage({data})};
  };
  function accepted(){
    host.alert('Thank you!');
    form.dispatchEvent(new Event('reset'));
    for(const f of Object.values(fields))f.value='';
    button.waiting=false;
  }
  function failed(){button.waiting=false;button.observe();}
  return {open,accepted,failed,form,frame,fields,host,outgoing,alerts};
}
const request={name:'Test',email:'test@example.invalid',message:'PLYBOX quote request · CS2-00000001'};
test('only the mounted Construction Set can access the quote channel',()=>{
  const f=fixture();
  for(const args of [{origin:'https://elsewhere.invalid'},{source:{}},{data:'other'}])assert.deepEqual(f.open(args).log,[]);
  for(const path of ['/?studio=classic','/?guide=ordering','/#contact'])assert.deepEqual(fixture(path).open().log,[]);
  assert.equal(f.outgoing.length,0);
});
test('opening the dialog checks availability without populating or sending the form',()=>{
  const f=fixture(),check=f.open({data:'plybox:quote:check'});
  assert.deepEqual(check.log,['ready']);
  assert.equal(f.fields.message.value,'unsent contact message');
  assert.equal(f.outgoing.length,0);
  f.form.requestSubmit=null;
  assert.deepEqual(f.open({data:'plybox:quote:check'}).log,['unavailable']);
});
test('an accepted form returns exactly one receipt and preserves any earlier contact draft',async()=>{
  const f=fixture(),a=f.open(),b=f.open();
  assert.deepEqual(a.log,['ready']);
  a.send(request);b.send(request);
  assert.deepEqual(b.log,['ready','busy']);
  assert.deepEqual(f.open().log,['busy']);
  assert.deepEqual(f.outgoing,[request]);
  assert.deepEqual(a.log,['ready']);
  f.accepted();await Promise.resolve();
  assert.deepEqual(a.log,['ready','sent']);
  assert.deepEqual(f.alerts,[]);
  assert.equal(f.fields.name.value,'draft');
  assert.equal(f.fields.email.value,'');
  assert.equal(f.fields.message.value,'unsent contact message');
  assert.equal(f.host.location.href,'https://plybox.xyz/');
});
test('invalid input, an oversized payload and a released button never confirm a quote',async()=>{
  const f=fixture();
  for(const values of [{email:'invalid'},{message:'x'.repeat(16385)},{name:'  '},{message:'other'}]){
    const a=f.open();a.send({...request,...values});await Promise.resolve();assert.deepEqual(a.log,['ready','invalid']);
  }
  assert.equal(f.outgoing.length,0);
  const first=f.open();first.send(request);
  f.failed();await Promise.resolve();
  assert.deepEqual(first.log,['ready','failed']);
  const retry=f.open();retry.send(request);f.accepted();await Promise.resolve();
  assert.deepEqual(retry.log,['ready','sent']);
});
test('standalone transfer opens the same snapshot and clears the temporary fragment',()=>{
  const f=fixture('/?quote=1#set=z2.test');
  assert.equal(f.frame.src,studio+'construction-set/studio/?quote=1#set=z2.test');
  assert.equal(f.host.location.href,'https://plybox.xyz/');
});
test('the header opens one enquiry and the customer sees no clipboard, download or contact detour',()=>{
  assert.match(read('./studio.js'),/\$\('price'\).onclick=\(\)=>SetEnquiry.show\(model,config,estimate\)/);
  assert.doesNotMatch(formCode,/navigator\.clipboard|#contact|window\.open|copy quote/i);
  assert.doesNotMatch(formCode.split("heading.textContent='Enquiry sent'")[0],/download design file/i);
  assert.doesNotMatch(read('./kit.js'),/Prepare quote enquiry/);
});
test('the internal brief keeps guide exclusions and delivery notes without a URL or a truncated design',()=>{
  const env={};
  vm.runInNewContext(formCode,env);
  const summary={size:'1,530 × 866 × 414 mm',priceLabel:'Guide price',price:'£1,240 before delivery · excludes C04',delivery:'Restricted access',items:'8 bays',review:'Confirm brace'};
  const args=['Bookshelf','CS2-12345678',summary,' sw1a  1aa ','Small lift'];
  const normal=env.SetEnquiry.brief(...args,'z2.test');
  assert.equal(normal.complete,true);
  for(const s of ['Restricted access','Confirm brace','excludes C04','Small lift','SW1A 1AA'])assert(normal.message.includes(s));
  assert(normal.message.endsWith('z2.test'));assert.doesNotMatch(normal.message,/https?:/);
  const large=env.SetEnquiry.brief(...args,'z2.'+'X'.repeat(16384));
  assert.equal(large.complete,false);assert.match(large.message,/Summary only/);assert.doesNotMatch(large.message,/z2\./);
  assert.throws(()=>env.SetEnquiry.brief(...args,'z2.test',40),/size/);
});
