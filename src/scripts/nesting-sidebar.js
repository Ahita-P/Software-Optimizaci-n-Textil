/* Sidebar interactions only. Theme application stays with the existing module. */
(function () {
  'use strict';
  const sidebar = document.querySelector('.nesting-sidebar');
  if (!sidebar) return;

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
