/* Wajiha Fusion dock: routes every tab to the existing storefront feature. */
(()=>{const dock=document.getElementById('wfShopDock');if(!dock)return;
 const tabs=[...dock.querySelectorAll('[data-dock-action]')],cartDrawer=document.getElementById('cartDrawer'),cartTab=dock.querySelector('[data-dock-action="cart"]'),count=document.getElementById('cartCount'),badge=dock.querySelector('[data-dock-count]');
 const activate=name=>tabs.forEach(t=>{const on=t.dataset.dockAction===name;t.classList.toggle('is-active',on);if(on)t.setAttribute('aria-current','page');else t.removeAttribute('aria-current')});
 const openCart=()=>{document.getElementById('cartToggle')?.click();requestAnimationFrame(()=>cartDrawer?.classList.add('is-wf-open'));activate('cart')};
 const closeCart=()=>{cartDrawer?.classList.remove('is-wf-open');};
 const sync=()=>{if(badge)badge.textContent=count?.textContent||'0';if(badge)badge.hidden=Number(badge.textContent)===0};
 new MutationObserver(sync).observe(count||dock,{childList:true,characterData:true,subtree:true});sync();
 document.getElementById('cartToggle')?.addEventListener('click',()=>requestAnimationFrame(()=>cartDrawer?.classList.add('is-wf-open')));
 document.querySelectorAll('[data-close-cart]').forEach(el=>el.addEventListener('click',closeCart));
 tabs.forEach(tab=>{let startY=0,dragged=false;tab.addEventListener('pointerdown',e=>{startY=e.clientY;dragged=false});tab.addEventListener('pointerup',e=>{if(tab.dataset.dockAction==='cart'&&startY-e.clientY>24){dragged=true;openCart()}});tab.addEventListener('click',e=>{if(dragged){e.preventDefault();dragged=false;return}const action=tab.dataset.dockAction;
  if(action==='home'){activate('home');window.scrollTo({top:0,behavior:'smooth'})}
  if(action==='search'){activate('search');document.getElementById('searchToggle')?.click()}
  if(action==='saved'){activate('saved');document.getElementById('wishlistToggle')?.click()}
  if(action==='cart'){if(cartDrawer&&!cartDrawer.classList.contains('hidden')){closeCart();cartDrawer.classList.add('hidden')}else openCart()}
  if(action==='account'){activate('account');document.getElementById('accountToggle')?.click()}
 })});
 const observer=new MutationObserver(()=>{if(cartDrawer?.classList.contains('hidden')){cartDrawer.classList.remove('is-wf-open');if(!['home','search','saved','account'].some(n=>dock.querySelector('[data-dock-action="'+n+'"]').classList.contains('is-active')))activate('home')}});
 if(cartDrawer)observer.observe(cartDrawer,{attributes:true,attributeFilter:['class']});
})();
