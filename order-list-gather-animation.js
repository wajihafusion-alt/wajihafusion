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

  // Checkout hand-off: animate every listed product into the Proceed to Checkout button,
  // then replay the original click so app.js keeps full ownership of checkout behavior.
  let replayCheckoutClick = false;
  let checkoutFlightRunning = false;
  const checkoutStyle = document.createElement('style');
  checkoutStyle.textContent = `
    #orderCheckoutBtn.wf-checkout-flight-active {
      color: #fff8df !important;
      background: linear-gradient(135deg, #4b2d83 0%, #6f4bb0 58%, #9a78d0 100%) !important;
      border: 1px solid #d8b96b !important;
      box-shadow: 0 0 0 3px rgba(216,185,107,.22), 0 10px 28px rgba(65,43,118,.35) !important;
      animation: wfCheckoutButtonPulse .7s ease-in-out infinite alternate;
    }
    #orderCheckoutBtn.wf-checkout-flight-done {
      color: #3b2868 !important;
      background: linear-gradient(135deg, #f4e5ad, #d8b96b) !important;
      border-color: #c5a34e !important;
      box-shadow: 0 8px 24px rgba(153,119,43,.28) !important;
    }
    .wf-checkout-product-flyer {
      position: fixed !important; z-index: 2147483000 !important;
      pointer-events: none !important; object-fit: cover !important;
      border: 2px solid #d8b96b !important; border-radius: 14px !important;
      box-shadow: 0 12px 30px rgba(55,38,104,.3) !important;
      will-change: transform, opacity !important;
    }
    @keyframes wfCheckoutButtonPulse {
      from { transform: scale(1); filter: brightness(1); }
      to { transform: scale(1.035); filter: brightness(1.14); }
    }
    @media (prefers-reduced-motion: reduce) {
      #orderCheckoutBtn.wf-checkout-flight-active { animation: none !important; }
    }`;
  document.head.appendChild(checkoutStyle);

  document.addEventListener('click', event => {
    const button = event.target.closest?.('#orderCheckoutBtn');
    if (!button || replayCheckoutClick || checkoutFlightRunning) return;
    const items = Array.from(document.querySelectorAll('#orderListItems .wf-order-product-image'));
    if (!items.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    checkoutFlightRunning = true;
    button.disabled = true;
    button.classList.remove('wf-checkout-flight-done');
    button.classList.add('wf-checkout-flight-active');

    const targetRect = button.getBoundingClientRect();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const flights = reduced ? Promise.resolve() : Promise.all(items.map((img, index) => new Promise(resolve => {
      const rect = img.getBoundingClientRect();
      if (!rect.width || !rect.height) { resolve(); return; }
      const flyer = img.cloneNode(false);
      flyer.removeAttribute('srcset');
      flyer.removeAttribute('sizes');
      flyer.alt = '';
      flyer.className = 'wf-checkout-product-flyer';
      Object.assign(flyer.style, {
        left: rect.left + 'px', top: rect.top + 'px',
        width: Math.min(rect.width, 112) + 'px',
        height: Math.min(rect.height, 132) + 'px'
      });
      document.body.appendChild(flyer);
      const dx = targetRect.left + targetRect.width / 2 - (rect.left + rect.width / 2);
      const dy = targetRect.top + targetRect.height / 2 - (rect.top + rect.height / 2);
      window.setTimeout(() => {
        const animation = flyer.animate([
          { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
          { transform: `translate(${dx * .58}px,${dy * .58 - 34}px) scale(.52) rotate(-6deg)`, opacity: 1, offset: .68 },
          { transform: `translate(${dx}px,${dy}px) scale(.08) rotate(8deg)`, opacity: .05 }
        ], { duration: 620, easing: 'cubic-bezier(.2,.72,.18,1)', fill: 'forwards' });
        animation.onfinish = () => { flyer.remove(); resolve(); };
        animation.oncancel = () => { flyer.remove(); resolve(); };
      }, index * 85);
    })));

    flights.then(() => {
      button.classList.remove('wf-checkout-flight-active');
      button.classList.add('wf-checkout-flight-done');
      window.setTimeout(() => {
        button.disabled = false;
        checkoutFlightRunning = false;
        replayCheckoutClick = true;
        button.click();
        replayCheckoutClick = false;
        window.setTimeout(() => button.classList.remove('wf-checkout-flight-done'), 900);
      }, 260);
    });
  }, true);
