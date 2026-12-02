/* Premium responsive size grid with a separate selected-size pill. */
window.wfInitSizePicker = function(root, productSizes, onSelect) {
  window.__wfSizePickerCleanup?.();
  const gs = window.gsap;
  const grid = root?.querySelector('[data-grid]');
  const head = root?.querySelector('[data-head]');
  const headLabel = root?.querySelector('[data-head-label]');
  const status = root?.querySelector('[data-status]');
  if (!grid || !Array.isArray(productSizes) || !productSizes.length) return;
  grid.replaceChildren();
  const sizes = [...new Set(productSizes.map(v => String(v ?? '').trim()).filter(Boolean))];
  let chosen = '';
  const buttons = sizes.map((size, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wf-size-option';
    const label = document.createElement('span');
    label.className = 'wf-size-option-label';
    label.textContent = size;
    const check = document.createElement('span');
    check.className = 'wf-size-check';
    check.setAttribute('aria-hidden', 'true');
    check.innerHTML = '<svg viewBox="0 0 24 24"><path d="m5 12 4.5 4.5L19 7"/></svg>';
    button.append(label, check);
    button.setAttribute('aria-label', 'Select size ' + size);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => choose(size, button));
    grid.append(button);
    if (gs) gs.fromTo(button, {opacity:0, y:8}, {opacity:1, y:0, duration:.28, delay:Math.min(i*.025,.2), ease:'power2.out'});
    return button;
  });
  function choose(size, button) {
    if (!size) return;
    chosen = size;
    buttons.forEach(b => {
      const active = b === button;
      b.classList.toggle('is-selected', active);
      b.setAttribute('aria-pressed', String(active));
    });
    if (headLabel) headLabel.textContent = 'Size · ' + size;
    else if (head) head.textContent = 'Size · ' + size;
    if (head) head.classList.add('has-selection');
    if (status) { status.textContent = ''; status.classList.remove('wf-size-error'); }
    if (gs) gs.fromTo(button, {scale:.96}, {scale:1, duration:.38, ease:'elastic.out(1,.55)'});
    onSelect?.(size);
  }
  if (headLabel) headLabel.textContent = 'Choose a size';
  else if (head) head.textContent = 'Choose a size';
  if (head) head.classList.remove('has-selection');
  window.__wfSizePickerCleanup = () => {
    if (gs) gs.killTweensOf(buttons);
    grid.replaceChildren();
  };
};
