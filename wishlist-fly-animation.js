/* Wajiha Fusion — product-to-Saved fly animation only.
   Leaves the existing Saved navigation, wishlist storage and rendering untouched. */
(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  document.addEventListener('click', (event) => {
    const heart = event.target.closest('[data-wishlist]');
    if (!heart) return;

    const id = String(heart.dataset.wishlist || '');
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem('wf_wishlist') || '[]').map(String); } catch (_) {}
    if (!id || saved.includes(id)) return; // Animate additions only, not removals.

    const card = heart.closest('.product-card');
    const source = card?.querySelector('.product-image img');
    const target = document.querySelector('#wfShopDock [data-dock-action="saved"] svg');
    if (!source || !target) return;

    const from = source.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    if (!from.width || !from.height || !to.width || !to.height) return;

    const flyer = source.cloneNode(false);
    flyer.removeAttribute('srcset');
    flyer.alt = '';
    Object.assign(flyer.style, {
      position: 'fixed',
      zIndex: '99999',
      pointerEvents: 'none',
      margin: '0',
      left: from.left + 'px',
      top: from.top + 'px',
      width: from.width + 'px',
      height: from.height + 'px',
      objectFit: 'contain',
      borderRadius: '12px',
      background: '#ffffff',
      boxShadow: '0 12px 36px rgba(68,48,120,.28)',
      transformOrigin: 'center center',
      willChange: 'transform, opacity, border-radius'
    });
    document.body.appendChild(flyer);

    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const scale = Math.max(0.12, Math.min(0.24, Math.min(to.width, to.height) / Math.max(from.width, from.height)));
    const arc = Math.min(110, Math.max(35, Math.abs(dx) * 0.12));

    flyer.animate([
      { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1, borderRadius: '12px', offset: 0 },
      { transform: `translate(${dx * .48}px,${dy * .48 - arc}px) scale(.62) rotate(-8deg)`, opacity: 1, borderRadius: '50%', offset: .58 },
      { transform: `translate(${dx}px,${dy}px) scale(${scale}) rotate(8deg)`, opacity: .12, borderRadius: '50%', offset: 1 }
    ], { duration: 760, easing: 'cubic-bezier(.22,.72,.18,1)', fill: 'forwards' })
      .finished.catch(() => {}).finally(() => flyer.remove());
  }, true);
})();