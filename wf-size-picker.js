/* Animorio "The size picker" integration. Original visual treatment and motion; storefront supplies each product's existing size options. */
window.wfInitSizePicker = function(root, productSizes, onSelect) {
  window.__wfSizePickerCleanup?.();
  const gs = window.gsap;
  const row = root?.querySelector('[data-row]');
  const head = root?.querySelector('[data-head]');
  const line = root?.querySelector('[data-line]');
  const status = root?.querySelector('[data-status]');
  const rulerPath = root?.querySelector('[data-ruler]');
  const framePath = root?.querySelector('[data-frame]');
  if (!row || !gs || !Array.isArray(productSizes) || !productSizes.length) return;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  const sizes=productSizes.map(v=>String(v??'').trim()).filter(Boolean);
  const items=sizes.map((size,i)=>{
    const el=document.createElement('label'); el.className='size__opt';
    const input=document.createElement('input'); input.type='radio'; input.name='wf-product-size'; input.value=size; input.setAttribute('aria-label',size);
    const mark=document.createElement('span'); mark.className='size__mark'; mark.textContent=size;
    const ring=document.createElement('span'); ring.className='size__ring';
    el.append(input,mark,ring); row.append(el);
    return {size,el,input,mark,base:sizes.length>1?mix(54,136,i/(sizes.length-1)):95,w:50,weight:300,hover:0,x0:0,x1:0};
  });
  let chosen=-1,awake=false,lead=1,H=64,busyUntil=0;
  const frame={left:0,right:0,vl:0,vr:0,draw:0,set:false,alpha:1};
  const ruler={draw:0};
  function measure(){
    H=row.clientHeight;
    items.forEach(it=>{it.x0=it.el.offsetLeft;it.x1=it.x0+it.el.offsetWidth;});
  }
  function axes(it){
    it.mark.style.fontVariationSettings="'wdth' "+clamp(it.w+it.hover*7,50,150)+", 'wght' "+clamp(it.weight+it.hover*60,100,900);
  }
  function draw(){
    const it=items[chosen];
    if(it){
      const a=frame.left+.75,b=Math.max(a,frame.right-.75),stretch=Math.max(0,frame.right-frame.left-(it.x1-it.x0)),dy=Math.min(3,stretch*.035);
      framePath.setAttribute('d',"M"+a+" "+(.75+dy)+"H"+b+"V"+(H-.75-dy)+"H"+a+"Z");
      framePath.style.strokeDashoffset=String(1-frame.draw);framePath.style.opacity=frame.draw>.001?frame.alpha:0;
    } else framePath.style.opacity=0;
    const x0=items[0].x0,xn=items[items.length-1].x1,end=mix(x0,xn,ruler.draw),y=H+10;
    let d=ruler.draw>.001?"M"+x0+" "+y+"H"+end:"";
    items.map(it=>it.x0).concat([xn]).forEach((x,i)=>{if(x<=end+.5)d+="M"+(Math.round(x)+.5)+" "+y+"V"+(y-(i===0||i===items.length?7:4));});
    rulerPath.setAttribute('d',d);
  }
  function tick(time,delta){
    const dt=Math.min(delta/1000,1/30),it=items[chosen];
    items.forEach(axes);measure();
    if(it){
      if(!frame.set){frame.left=it.x0;frame.right=it.x1;frame.set=true;}
      else {
        const fast=24,slow=15.36,wl=lead<0?fast:slow,wr=lead>0?fast:slow;
        const steps=Math.max(1,Math.ceil(dt/(1/240))),h=dt/steps;
        for(let i=0;i<steps;i++){
          frame.vl+=(wl*wl*(it.x0-frame.left)-2*.78*wl*frame.vl)*h;frame.left+=frame.vl*h;
          frame.vr+=(wr*wr*(it.x1-frame.right)-2*.78*wr*frame.vr)*h;frame.right+=frame.vr*h;
        }
      }
    }
    draw();
    const resting=!it||(Math.abs(frame.left-it.x0)<.05&&Math.abs(frame.right-it.x1)<.05&&Math.abs(frame.vl)<.05&&Math.abs(frame.vr)<.05);
    if(gs.ticker.time>busyUntil&&resting){gs.ticker.remove(tick);awake=false;}
  }
  function wake(sec=.1){busyUntil=Math.max(busyUntil,gs.ticker.time+sec);if(!awake){awake=true;gs.ticker.add(tick);}}
  function choose(i){
    const it=items[i];if(!it||i===chosen)return;
    const old=chosen;chosen=i;lead=old<0?1:Math.sign(i-old);it.input.checked=true;
    if(old>=0)gs.to(items[old],{w:items[old].base,weight:300,duration:.55,ease:'power3.out'});
    gs.timeline().to(it,{w:Math.min(150,it.base+16),weight:810,duration:.3,ease:'power2.out'}).to(it,{w:it.base+12,weight:760,duration:.8,ease:'elastic.out(1,.45)'});
    gs.to(frame,{draw:1,duration:.35,ease:'power2.out'});gs.to(frame,{alpha:1,duration:.2});
    head.textContent="Size · "+it.size;line.textContent="Size · "+it.size+" · selected";status.textContent="Size "+it.size+" selected.";
    onSelect?.(it.size);wake(1.4);
  }
  items.forEach((it,i)=>{
    it.input.addEventListener('change',()=>choose(i));
    it.el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')gs.to(it,{hover:1,duration:.3,onUpdate:()=>wake()});});
    it.el.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')gs.to(it,{hover:0,duration:.4,onUpdate:wake});});
    it.el.addEventListener('pointerdown',()=>gs.to(it.mark,{scale:.94,duration:.12}));
    it.el.addEventListener('pointerup',()=>gs.to(it.mark,{scale:1,duration:.55,ease:'elastic.out(1,.4)'}));
  });
  function fit(){
    row.style.setProperty('--fs','44px');items.forEach(axes);
    const avail=root.querySelector('.wf-size-stage').clientWidth-32,wide=row.offsetWidth*1.06;
    row.style.setProperty('--fs',(wide>avail?Math.max(18,44*avail/wide):44)+'px');
    measure();if(items[chosen]){frame.left=items[chosen].x0;frame.right=items[chosen].x1;}draw();
  }
  head.textContent='Choose a size';line.textContent='Select your size below';
  fit();
  items.forEach((it,i)=>{it.w=50;it.weight=160;gs.to(it,{w:it.base,weight:300,duration:1.1,delay:.15+i*.08,ease:'expo.out'});gs.fromTo(it.mark,{opacity:0,y:10},{opacity:1,y:0,duration:.8,delay:.15+i*.08,ease:'power3.out'});});
  gs.to(ruler,{draw:1,duration:.9,delay:.2,ease:'power3.inOut',onUpdate:wake});
  const resize=()=>{fit();wake(.2);};window.addEventListener('resize',resize);fit();wake(2.2);
  window.__wfSizePickerCleanup=()=>{window.removeEventListener('resize',resize);gs.ticker.remove(tick);gs.killTweensOf(items);gs.killTweensOf(frame);gs.killTweensOf(ruler);};
};