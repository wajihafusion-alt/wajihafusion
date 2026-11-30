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
  const cartItems=document.getElementById('cartItems');
  const badge=dock.querySelector('[data-dock-count]');
  if(!cartTab || !drawer || !panel) return;

  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active='home', drag=null, suppressCartClick=false, openFrame=0;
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
    const n=cartItems?.querySelectorAll('.cart-line').length||0;
    if(badge){badge.textContent=String(n);badge.hidden=n<=0;badge.setAttribute('aria-label',n+' products in cart');}
  };
  if(cartItems)new MutationObserver(syncCount).observe(cartItems,{childList:true,subtree:true});
  syncCount();

  const setProgress=p=>drawer.style.setProperty('--wf-pull-progress',String(clamp(p)));
  const isOpen=()=>drawer.classList.contains('is-wf-open');
  const showDrawer=()=>{
    if(openFrame)cancelAnimationFrame(openFrame);
    openFrame=0;
    drawer.classList.remove('hidden','is-wf-closing','is-wf-dragging');
    setProgress(1);
    openFrame=requestAnimationFrame(()=>{openFrame=0;if(!drawer.classList.contains('is-wf-closing'))drawer.classList.add('is-wf-open')});
    setActive('cart');
  };
  const hideDrawer=()=>{
    if(openFrame)cancelAnimationFrame(openFrame);
    openFrame=0;
    drawer.classList.remove('is-wf-open','is-wf-dragging','is-wf-closing');
    drawer.classList.add('hidden');
    setProgress(1);
    setActive('home');
  };
  const toggleCart=()=>isOpen()?hideDrawer():showDrawer();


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
        document.dispatchEvent(new Event('wf:show-all-products'));
        window.scrollTo({top:0,behavior:reduced?'auto':'smooth'});
      }
      if(action==='search'){const input=document.getElementById('searchInput');const shop=document.getElementById('shop');if(shop)shop.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});if(input){window.setTimeout(()=>{input.focus({preventScroll:true});input.scrollIntoView({behavior:'auto',block:'center'});},reduced?0:450);}}
      if(action==='saved')document.dispatchEvent(new Event('wf:toggle-saved'));
      if(action==='orders')window.location.href='my-orders.html';
    });
  });

  /* Intercept the drawer's old immediate-close handler so it can animate out. */
  document.addEventListener('click',e=>{
    const target=e.target instanceof Element?e.target:e.target?.parentElement;
    const close=target?.closest('[data-close-cart]');
    if(!close || !drawer.contains(close))return;
    e.preventDefault();e.stopImmediatePropagation();
    hideDrawer();
  },true);
  /* app.js owns the header Cart button's click handler; do not register a second opener here. */
  document.getElementById('searchToggle')?.addEventListener('click',()=>setActive('search'));
  document.getElementById('wishlistToggle')?.addEventListener('click',()=>setActive('saved'));
  document.getElementById('accountToggle')?.addEventListener('click',()=>setActive('account'));
  const checkout=document.getElementById('checkoutBtn');
  checkout?.addEventListener('click',()=>{
    const itemCount=cartItems?.querySelectorAll('.cart-line').length||0;
    if(!itemCount)return;
    drawer.classList.remove('is-wf-open','is-wf-dragging','is-wf-closing');
    drawer.classList.add('hidden');
    setProgress(1);
    setActive('cart');
    /* Fallback open: keep checkout usable even if the main app click handler
       was interrupted by another storefront script. */
    const checkoutModal=document.getElementById('checkoutModal');
    if(checkoutModal){
      checkoutModal.classList.remove('hidden');
      checkoutModal.setAttribute('aria-hidden','false');
    }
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