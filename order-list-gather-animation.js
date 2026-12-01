/* Wajiha Fusion — Order List gather animation.
   Visual-only enhancement: existing app.js remains the sole owner of cart/order data. */
(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const style = document.createElement('style');
  style.textContent = `
    #wfShopDock [data-dock-action="order-list"].wf-order-arrival {
      animation: wfOrderGatherPulse .68s cubic-bezier(.2,.8,.2,1);
      box-shadow: 0 0 0 3px rgba(190,184,235,.42), 0 8px 24px rgba(76,57,143,.2);
    }
    @keyframes wfOrderGatherPulse {
      0% { transform: scale(1); filter: drop-shadow(0 0 0 rgba(198,190,240,0)); }
      38% { transform: scale(1.13); filter: drop-shadow(0 0 9px rgba(198,190,240,.9)); }
      100% { transform: scale(1); filter: drop-shadow(0 0 0 rgba(198,190,240,0)); }
    }`;
  document.head.appendChild(style);
  const dock = () => document.querySelector('#wfShopDock [data-dock-action="order-list"]');
  const image = () => document.querySelector('#mainProductImage');
  const addButtons = '#addCart, #wfCartPlus';

  document.addEventListener('click', (event) => {
    const button = event.target.closest(addButtons);
    if (!button) return;
    const before = Number(document.querySelector('#dockOrderListCount')?.textContent || 0);
    window.setTimeout(() => {
      const after = Number(document.querySelector('#dockOrderListCount')?.textContent || 0);
      if (after <= before) return; // validation blocked the add
      const source = image(), target = dock();
      if (!source || !target) return;
      const from = source.getBoundingClientRect(), to = target.getBoundingClientRect();
      if (!from.width || !from.height || !to.width || !to.height) return;

      const flyer = source.cloneNode(false);
      flyer.removeAttribute('srcset');
      flyer.alt = '';
      Object.assign(flyer.style, {
        position: 'fixed', zIndex: '99999', pointerEvents: 'none', margin: '0',
        left: from.left + 'px', top: from.top + 'px',
        width: Math.min(from.width, 260) + 'px', height: Math.min(from.height, 300) + 'px',
        objectFit: 'contain', borderRadius: '14px',
        background: '#f0effa', padding: '5px',
        border: '1px solid #c9c4ed',
        boxShadow: '0 14px 36px rgba(48,38,100,.24)',
        transformOrigin: 'center center', willChange: 'transform,opacity'
      });
      document.body.appendChild(flyer);
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.top + to.height / 2 - (from.top + from.height / 2);
      flyer.animate([
        { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1, borderRadius: '14px' },
        { transform: `translate(${dx * .48}px,${dy * .48 - 72}px) scale(.58) rotate(-7deg)`, opacity: 1, borderRadius: '50%', offset: .58 },
        { transform: `translate(${dx}px,${dy}px) scale(.13) rotate(8deg)`, opacity: .08, borderRadius: '50%' }
      ], { duration: 720, easing: 'cubic-bezier(.22,.72,.18,1)', fill: 'forwards' })
        .finished.catch(() => {}).finally(() => flyer.remove());

      target.classList.remove('wf-order-arrival');
      void target.offsetWidth;
      target.classList.add('wf-order-arrival');
      window.setTimeout(() => target.classList.remove('wf-order-arrival'), 700);
    }, 40);
  }, false);
})();