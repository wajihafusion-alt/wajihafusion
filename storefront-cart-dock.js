/* Wajiha Fusion — mobile shop navigation without cart UI. */
(()=> {
  const dock=document.getElementById('wfShopDock');
  if(!dock || dock.dataset.wfBound==='1') return;
  dock.dataset.wfBound='1';
  const tabs=[...dock.querySelectorAll('[data-dock-action]')];
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const setActive=name=>{
    document.body.classList.toggle('wf-non-home-view',name!=='home');
    tabs.forEach(tab=>{
      const selected=tab.dataset.dockAction===name;
      tab.classList.toggle('is-active',selected);
      if(selected)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');
    });
  };
  tabs.forEach(tab=>tab.addEventListener('click',()=>{
    const action=tab.dataset.dockAction;
    setActive(action);
    if(action==='home'){
      document.dispatchEvent(new Event('wf:show-all-products'));
      window.scrollTo({top:0,behavior:reduced?'auto':'smooth'});
    }
    if(action==='search'){
      const input=document.getElementById('searchInput'),shop=document.getElementById('shop');
      if(shop)shop.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
      if(input)window.setTimeout(()=>{input.focus({preventScroll:true});input.scrollIntoView({behavior:'auto',block:'center'});},reduced?0:450);
    }
    if(action==='saved')document.dispatchEvent(new Event('wf:toggle-saved'));
    if(action==='order-list'){
      const modal=document.getElementById('orderListModal');
      if(modal)modal.classList.remove('hidden');
      document.dispatchEvent(new Event('wf:open-order-list'));
    }
    if(action==='orders')window.location.href='my-orders.html';
  }));
  document.getElementById('searchToggle')?.addEventListener('click',()=>setActive('search'));
  document.getElementById('wishlistToggle')?.addEventListener('click',()=>setActive('saved'));
  document.getElementById('accountToggle')?.addEventListener('click',()=>setActive('account'));
})();