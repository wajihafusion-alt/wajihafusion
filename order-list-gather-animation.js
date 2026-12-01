/* Wajiha Fusion — lavender, deep-purple and gold Order List animation.
   Animation only: app.js remains the sole owner of order/cart data. */
(() => {
  if (window.__wfOrderGatherBound) return;
  window.__wfOrderGatherBound = true;

  const style = document.createElement('style');
  style.textContent = `
    [data-dock-action="order-list"].wf-order-arrival {
      animation: wfOrderGatherPulse .72s cubic-bezier(.2,.8,.2,1);
      box-shadow: 0 0 0 3px rgba(190,184,235,.48), 0 8px 24px rgba(76,57,143,.24);
      border-radius: 16px;
    }
    @keyframes wfOrderGatherPulse {
      0% { transform: scale(1); filter: drop-shadow(0 0 0 rgba(198,190,240,0)); }
      38% { transform: scale(1.13); filter: drop-shadow(0 0 10px rgba(198,190,240,.95)); }
      100% { transform: scale(1); filter: drop-shadow(0 0 0 rgba(198,190,240,0)); }
    }
    .wf-order-flyer {
      position: fixed !important; z-index: 2147483000 !important;
      pointer-events: none !important; margin: 0 !important;
      object-fit: contain !important; border-radius: 14px !important;
      background: #f0effa !important; padding: 5px !important;
      border: 1px solid #c9c4ed !important;
      box-shadow: 0 14px 36px rgba(48,38,100,.25) !important;
      will-change: transform, opacity !important;
    }`;
  document.head.appendChild(style);

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pending = new WeakMap();
  const buttonSelector = '#addCart, #wfCartPlus';
  const orderTab = () => document.querySelector('[data-dock-action="order-list"]');
  const count = () => Number(document.querySelector('#dockOrderListCount')?.textContent || 0);

  // Capture the old count before the product button's own click handler updates it.
  document.addEventListener('click', event => {
    const button = event.target.closest?.(buttonSelector);
    if (button) pending.set(button, count());
  }, true);

  document.addEventListener('click', event => {
    const button = event.target.closest?.(buttonSelector);
    if (!button) return;
    const before = pending.get(button);
    pending.delete(button);
    window.setTimeout(() => {
      if (before === undefined || count() <= before) return; // invalid selection / stock validation
      const target = orderTab();
      if (!target) return;

      target.classList.remove('wf-order-arrival');
      void target.offsetWidth;
      target.classList.add('wf-order-arrival');
      window.setTimeout(() => target.classList.remove('wf-order-arrival'), 760);

      if (reducedMotion) return;
      const source = document.querySelector('#mainProductImage');
      if (!source || !source.getBoundingClientRect().width) return;
      const from = source.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      if (!to.width || !to.height) return;

      const flyer = source.cloneNode(false);
      flyer.removeAttribute('srcset');
      flyer.removeAttribute('sizes');
      flyer.alt = '';
      flyer.className = 'wf-order-flyer';
      Object.assign(flyer.style, {
        left: from.left + 'px', top: from.top + 'px',
        width: Math.min(from.width, 260) + 'px',
        height: Math.min(from.height, 300) + 'px'
      });
      document.body.appendChild(flyer);
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.top + to.height / 2 - (from.top + from.height / 2);
      const animation = flyer.animate([
        { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1, borderRadius: '14px' },
        { transform: `translate(${dx * .48}px,${dy * .48 - 72}px) scale(.58) rotate(-7deg)`, opacity: 1, borderRadius: '50%', offset: .58 },
        { transform: `translate(${dx}px,${dy}px) scale(.13) rotate(8deg)`, opacity: .08, borderRadius: '50%' }
      ], { duration: 760, easing: 'cubic-bezier(.22,.72,.18,1)', fill: 'forwards' });
      animation.onfinish = () => flyer.remove();
      animation.oncancel = () => flyer.remove();
    }, 0);
  }, false);
})();