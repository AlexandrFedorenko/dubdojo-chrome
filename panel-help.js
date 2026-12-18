/* Keep help controls separate from the native details toggle. */
(function () {
  let active = null;

  function place(help) {
    const anchor = help.button.getBoundingClientRect();
    const tooltip = help.tooltip.getBoundingClientRect();
    const inset = 8;
    const left = Math.min(Math.max(inset, anchor.right - tooltip.width), innerWidth - tooltip.width - inset);
    const above = anchor.top - tooltip.height;
    const below = anchor.bottom;
    const top = below + tooltip.height <= innerHeight - inset || above < inset ? below : above;
    help.tooltip.style.left = left + 'px';
    help.tooltip.style.top = Math.max(inset, top) + 'px';
  }

  function hide() {
    if (!active) return;
    active.tooltip.hidden = true;
    active.button.setAttribute('aria-expanded', 'false');
    active.pinned = false;
    active = null;
  }

  function show(help) {
    if (active !== help) hide();
    active = help;
    help.tooltip.hidden = false;
    help.button.setAttribute('aria-expanded', 'true');
    place(help);
  }

  function leave(help, event) {
    if (active !== help || help.pinned || help.button.matches(':focus-visible')) return;
    if (!help.button.contains(event.relatedTarget) && !help.tooltip.contains(event.relatedTarget)) hide();
  }

  for (const [index, summary] of [...document.querySelectorAll('summary[data-help]')].entries()) {
    const details = summary.parentElement;
    const wrapper = document.createElement('div');
    wrapper.className = 'help-section';
    details.before(wrapper);

    const button = document.createElement('button');
    button.className = 'help-button';
    button.type = 'button';
    button.textContent = '?';
    button.setAttribute('aria-label', 'Подсказка');
    button.setAttribute('aria-expanded', 'false');

    const tooltip = document.createElement('p');
    tooltip.id = 'section-help-' + index;
    tooltip.className = 'section-tooltip';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.textContent = summary.dataset.help;
    tooltip.hidden = true;
    button.setAttribute('aria-describedby', tooltip.id);
    button.setAttribute('aria-controls', tooltip.id);
    wrapper.append(details, button, tooltip);

    const help = { button, tooltip, pinned: false };
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') show(help);
    });
    button.addEventListener('pointerleave', (event) => leave(help, event));
    tooltip.addEventListener('pointerleave', (event) => leave(help, event));
    button.addEventListener('focus', () => {
      if (button.matches(':focus-visible')) show(help);
    });
    button.addEventListener('blur', () => {
      if (active === help) hide();
    });
    button.addEventListener('click', () => {
      if (active === help && help.pinned) {
        hide();
        return;
      }
      show(help);
      help.pinned = true;
    });
  }

  document.addEventListener('pointerdown', (event) => {
    if (active && !active.button.contains(event.target) && !active.tooltip.contains(event.target)) hide();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active) {
      hide();
      event.preventDefault();
    }
  });
  window.addEventListener('resize', hide);
  window.addEventListener('scroll', hide, { capture: true, passive: true });
})();
