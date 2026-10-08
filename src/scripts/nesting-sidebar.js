/* Sidebar interactions only. Theme application stays with the existing module. */
(function () {
  'use strict';
  const sidebar = document.querySelector('.nesting-sidebar');
  if (!sidebar) return;

  const rail = sidebar.querySelector('.fused-sidebar-content');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const liquid = document.createElement('div');
  liquid.className = 'sidebar-liquid';
  liquid.setAttribute('aria-hidden', 'true');
  liquid.innerHTML = '<svg class="sidebar-liquid-filter" width="0" height="0"><defs><filter id="sidebar-liquid-merge" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur"/><feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8"/></filter></defs></svg><div class="sidebar-liquid-orbs"><i></i><i></i></div>';
  rail.prepend(liquid);
  let hovered = null;
  let navigating = null;
  function follow(button) {
    hovered = button;
    const bounds = button.getBoundingClientRect(), parent = rail.getBoundingClientRect();
    liquid.style.setProperty('--liquid-x', (bounds.left - parent.left + bounds.width / 2) + 'px');
    liquid.style.setProperty('--liquid-y', (bounds.top - parent.top + bounds.height / 2) + 'px');
    liquid.classList.add('is-visible');
  }
  rail.querySelectorAll('.sidebar-top-box, .sidebar-nav-item, .sidebar-nesting-launcher').forEach(button => {
    button.addEventListener('pointerenter', () => follow(button));
    button.addEventListener('focus', () => follow(button));
    button.addEventListener('pointerdown', () => {
      if (!motion.matches) button.animate([{ transform: 'scale(1)' }, { transform: 'scale(.91,1.04)' }, { transform: 'scale(1.025,.985)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' });
    });
  });
  window.addEventListener('doliop:navigating', ({detail}) => {
    navigating=[...rail.querySelectorAll('a[href]')].find(link=>new URL(link.href).pathname===new URL(detail.href).pathname);
    if(navigating){follow(navigating);navigating.classList.add('is-navigating');navigating.setAttribute('aria-busy','true');}
  });
  function clearNavigation(){navigating?.classList.remove('is-navigating');navigating?.removeAttribute('aria-busy');navigating=null;}
  window.addEventListener('doliop:navigation-cancelled',clearNavigation);
  window.addEventListener('pageshow',event=>{if(event.persisted)clearNavigation();});
  rail.addEventListener('pointerleave', () => { if(navigating)return;hovered = null; liquid.classList.remove('is-visible'); });
  rail.addEventListener('focusout', event => { if (!rail.contains(event.relatedTarget)) { hovered = null; liquid.classList.remove('is-visible'); } });
  new ResizeObserver(() => { if (hovered) follow(hovered); }).observe(rail);

  const control = sidebar.querySelector('.sidebar-theme-control');
  const trigger = sidebar.querySelector('#sidebarThemeTrigger');
  const panel = sidebar.querySelector('#sidebarThemePanel');
  const choices = Array.from(panel.querySelectorAll('.theme-chip-btn'));

  function selectedChoice() {
    return choices.find((choice) => choice.getAttribute('aria-checked') === 'true') || choices[0];
  }

  function syncTabStops() {
    const selected = selectedChoice();
    choices.forEach((choice) => { choice.tabIndex = choice === selected ? 0 : -1; });
  }

  function closePanel(restoreFocus) {
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus();
  }

  trigger.addEventListener('click', () => {
    if (!panel.hidden) {
      closePanel(false);
      return;
    }
    syncTabStops();
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    selectedChoice().focus();
  });

  choices.forEach((choice) => {
    // Let the module's existing theme listener update aria-checked first.
    choice.addEventListener('click', () => { queueMicrotask(syncTabStops); });
    choice.addEventListener('keydown', (event) => {
      const index = choices.indexOf(choice);
      let next;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % choices.length;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + choices.length) % choices.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = choices.length - 1;
      if (next === undefined) return;
      event.preventDefault();
      choices[next].click();
      choices[next].focus();
    });
  });

  control.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || panel.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    closePanel(true);
  });
  control.addEventListener('focusout', (event) => {
    if (!control.contains(event.relatedTarget)) closePanel(false);
  });
  document.addEventListener('pointerdown', (event) => {
    if (!control.contains(event.target)) closePanel(false);
  });
  syncTabStops();
  document.addEventListener('DOMContentLoaded', syncTabStops, { once: true });
})();
