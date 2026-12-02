/* Premium responsive size grid. Keeps product size selection callback and lightweight GSAP feedback. */
window.wfInitSizePicker = function(root, productSizes, onSelect) {
  window.__wfSizePickerCleanup?.();
  const gs = window.gsap;
  const grid = root?.querySelector('[data-grid]');
  const head = root?.querySelector('[data-head]');
  const status = root?.querySelector('[data-status]');
  if (!grid || !Array.isArray(productSizes) || !productSizes.length) return;
  const sizes = [...new Set(productSizes.map(v => String(v ?? '').trim()).filter(Boolean))];
  let chosen = '';
  const buttons = sizes.map((size, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wf-size-option';
    button.textContent = size;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => choose(size, button));
    grid.append(button);
    if (gs) gs.fromTo(button, {opacity:0, y:8}, {opacity:1, y:0, duration:.32, delay:Math.min(i*.035,.28), ease:'power2.out'});
    return button;
  });
  function choose(size, button) {
    if (!size || chosen === size) return;
    chosen = size;
    buttons.forEach(b => {
      const active = b === button;
      b.classList.toggle('is-selected', active);
      b.setAttribute('aria-pressed', String(active));
    });
    if (head) head.textContent = 'Size · ' + size;
    if (status) { status.textContent = ''; status.classList.remove('wf-size-error'); }
    if (gs) gs.fromTo(button, {scale:.96}, {scale:1, duration:.42, ease:'elastic.out(1,.55)'});
    onSelect?.(size);
  }
  if (head) head.textContent = 'Choose a size';
  window.__wfSizePickerCleanup = () => {
    buttons.forEach(b => b.replaceWith(b.cloneNode(true)));
    if (gs) gs.killTweensOf(buttons);
  };
};
