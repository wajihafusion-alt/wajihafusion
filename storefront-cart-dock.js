/* Wajiha Fusion — animated storefront dock + pull-up cart.
   Uses the live #cartItems, #cartTotal and existing COD checkout flow. */
(()=> {
  const dock=document.getElementById('wfShopDock');
  if(!dock || dock.dataset.wfBound==='1') return;
  dock.dataset.wfBound='1';
  const tabs=[...dock.querySelectorAll('[data-dock-action]')];
  const cartTab=dock.querySelector('[data-dock-action="cart"]');
  const drawer=document.getElementById('cartDrawer');
  const panel=drawer?.querySelector('.drawer-panel');
  const cartCount=document.getElementById('cartCount');
  const badge=dock.querySelector('[data-dock-count]');
  if(!cartTab || !drawer || !panel) return;

  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active='home', drag=null, suppressCartClick=false, closeTimer=0, openFrame=0;
  const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
  const setActive=name=>{
    active=name;
    document.body.classList.toggle('wf-non-home-view',name!=='home');
    document.body.classList.toggle('wf-cart-view',name==='cart');
    tabs.forEach(tab=>{
      const selected=tab.dataset.dockAction===name;
      tab.classList.toggle('is-active',selected);
      if(selected && name!=='cart') tab.setAttribute('aria-current','page');
      else tab.removeAttribute('aria-current');
    });
  };
  const syncCount=()=>{
    const n=Number(cartCount?.textContent||0);
    if(badge){badge.textContent=String(n);badge.hidden=n<=0;}
  };
  if(cartCount)new MutationObserver(syncCount).observe(cartCount,{childList:true,characterData:true,subtree:true});
  syncCount();

  const setProgress=p=>drawer.style.setProperty('--wf-pull-progress',String(clamp(p)));
  const isOpen=()=>drawer.classList.contains('is-wf-open');
  const showDrawer=()=>{
    clearTimeout(closeTimer);
    if(openFrame)cancelAnimationFrame(openFrame);
    openFrame=0;
    drawer.classList.remove('hidden','is-wf-closing','is-wf-dragging');
    setProgress(1);
    openFrame=requestAnimationFrame(()=>{openFrame=0;if(!drawer.classList.contains('is-wf-closing'))drawer.classList.add('is-wf-open')});
    setActive('cart');
  };
  const hideDrawer=()=>{
    clearTimeout(closeTimer);
    if(openFrame)cancelAnimationFrame(openFrame);
    openFrame=0;
    drawer.classList.remove('is-wf-open','is-wf-dragging');
    drawer.classList.add('is-wf-closing');
    setProgress(0);
    closeTimer=setTimeout(()=>{
      if(drawer.classList.contains('is-wf-closing')){
        drawer.classList.add('hidden');
        drawer.classList.remove('is-wf-closing');
        setProgress(1);
      }
    },480);
    setActive('home');
  };
  const toggleCart=()=>isOpen()?hideDrawer():showDrawer();
  function beginDrag(e,source){
    if(e.button!==undefined && e.button!==0) return;
    if(source==='panel' && e.target.closest('button')) return;
    clearTimeout(closeTimer);
    const wasOpen=isOpen();
    if(source==='dock' && !wasOpen){
      drawer.classList.remove('hidden','is-wf-closing');
      drawer.classList.remove('is-wf-open');
      setProgress(0);
    } else {
      drawer.classList.remove('hidden','is-wf-closing');
      setProgress(wasOpen?1:0);
    }
    drawer.classList.add('is-wf-dragging');
    const target=e.currentTarget;
    try{target.setPointerCapture(e.pointerId)}catch(_){}
    drag={id:e.pointerId,target,startY:e.clientY,lastY:e.clientY,startProgress:wasOpen?1:0,progress:wasOpen?1:0,moved:0,source,wasOpen};
    if(source==='dock') e.preventDefault();
  }
  function moveDrag(e){
    if(!drag || e.pointerId!==drag.id) return;
    const dy=drag.startY-e.clientY;
    drag.moved=Math.max(drag.moved,Math.abs(dy));
    const travel=Math.max(230,window.innerHeight*.54);
    let p=drag.startProgress+dy/travel;
    if(p>1)p=1+(p-1)*.18;
    if(p<0)p=p*.08;
    drag.progress=p;
    setProgress(p);
    if(drag.source==='dock' && drag.moved>7)e.preventDefault();
  }
  function endDrag(e){
    if(!drag || (e.pointerId!==undefined && e.pointerId!==drag.id)) return;
    const d=drag; drag=null;
    const p=clamp(d.progress);
    drawer.classList.remove('is-wf-dragging');
    if(d.moved<7){
      if(d.source==='dock'){
        suppressCartClick=true;
        setTimeout(()=>suppressCartClick=false,350);
        if(d.wasOpen)hideDrawer();else showDrawer();
      } else setProgress(d.wasOpen?1:0);
      return;
    }
    suppressCartClick=d.source==='dock';
    if(suppressCartClick)setTimeout(()=>suppressCartClick=false,350);
    if(p>=.33)showDrawer();else hideDrawer();
  }

  cartTab.addEventListener('pointerdown',e=>beginDrag(e,'dock'));
  cartTab.addEventListener('pointermove',moveDrag);
  cartTab.addEventListener('pointerup',endDrag);
  cartTab.addEventListener('pointercancel',endDrag);
  const head=drawer.querySelector('.drawer-head');
  if(head){
    head.addEventListener('pointerdown',e=>beginDrag(e,'panel'));
    head.addEventListener('pointermove',moveDrag);
    head.addEventListener('pointerup',endDrag);
    head.addEventListener('pointercancel',endDrag);
  }

  tabs.forEach(tab=>{
    if(tab===cartTab){
      tab.addEventListener('click',e=>{
        if(suppressCartClick){e.preventDefault();e.stopImmediatePropagation();return;}
        toggleCart();
      });
      return;
    }
    tab.addEventListener('click',()=>{
      const action=tab.dataset.dockAction;
      setActive(action);
      if(action==='home'){
        window.dispatchEvent(new Event('wf:show-all-products'));
        window.scrollTo({top:0,behavior:reduced?'auto':'smooth'});
      }
      if(action==='search'){const input=document.getElementById('searchInput');const shop=document.getElementById('shop');if(shop)shop.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});if(input){window.setTimeout(()=>{input.focus({preventScroll:true});input.scrollIntoView({behavior:'auto',block:'center'});},reduced?0:450);}}
      if(action==='saved')document.dispatchEvent(new Event('wf:toggle-saved'));
      if(action==='account')document.getElementById('accountToggle')?.click();
    });
  });

  /* Intercept the drawer's old immediate-close handler so it can animate out. */
  document.addEventListener('click',e=>{
    const close=e.target.closest('[data-close-cart]');
    if(!close || !drawer.contains(close))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!isOpen())return;
    hideDrawer();setActive('home');
  },true);
  /* app.js owns the header Cart button's click handler; do not register a second opener here. */
  document.getElementById('searchToggle')?.addEventListener('click',()=>setActive('search'));
  document.getElementById('wishlistToggle')?.addEventListener('click',()=>setActive('saved'));
  document.getElementById('accountToggle')?.addEventListener('click',()=>setActive('account'));
  const checkout=document.getElementById('checkoutBtn');
  checkout?.addEventListener('click',()=>{
    drawer.classList.remove('is-wf-open','is-wf-dragging','is-wf-closing');
    setProgress(1);
    setActive('cart');
  });

  new MutationObserver(()=>{
    if(drawer.classList.contains('hidden')){
      drawer.classList.remove('is-wf-open','is-wf-dragging','is-wf-closing');
      setProgress(1);
    }
  }).observe(drawer,{attributes:true,attributeFilter:['class']});

  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && isOpen())hideDrawer();
  });
  window.addEventListener('resize',()=>{if(isOpen()&&!drag)setProgress(1)});
})();