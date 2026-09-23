/**
 * ═══════════════════════════════════════════════════════════════
 * DOLIOP STUDIO — GOOEY FLUID SIDEBAR ENGINE (sidebar-gooey.js)
 * Controlador de la animación spring/elástica del indicador cóncavo
 * y sincronización del selector de temas en todos los módulos v2.
 * ═══════════════════════════════════════════════════════════════
 */

(function () {
  'use strict';

  function initGooeySidebar() {
    const sidebar = document.querySelector('.fused-sidebar-container');
    if (!sidebar) return;

    const content = sidebar.querySelector('.fused-sidebar-content');
    if (!content) return;

    // Asegurar que existe el indicador fluido con la burbuja blanca
    let indicator = content.querySelector('.sidebar-gooey-indicator');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.className = 'sidebar-gooey-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      indicator.innerHTML = '<div class="gooey-bubble"></div>';
      content.appendChild(indicator);
    }

    function getActiveItem() {
      return sidebar.querySelector('.sidebar-nav-item.active, .sidebar-nesting-launcher.active');
    }

    function updateIndicator(target, animate = true) {
      if (!target || !indicator) return;
      const targetRect = target.getBoundingClientRect();
      const contentRect = content.getBoundingClientRect();
      if (targetRect.height === 0) return;

      const y = targetRect.top - contentRect.top + (targetRect.height / 2) - (48 / 2);

      if (!animate) {
        indicator.style.transition = 'none';
        indicator.style.transform = `translateY(${Math.round(y)}px)`;
        void indicator.offsetHeight; // Forzar reflow
        indicator.style.transition = '';
      } else {
        indicator.style.transform = `translateY(${Math.round(y)}px)`;
      }
    }

    // Posicionamiento inicial instantáneo sin salto visible
    const initialActive = getActiveItem();
    if (initialActive) {
      updateIndicator(initialActive, false);
      // Re-verificar tras renderizado de fuentes y estilos
      requestAnimationFrame(() => updateIndicator(initialActive, false));
      setTimeout(() => updateIndicator(initialActive, false), 50);
      setTimeout(() => updateIndicator(initialActive, true), 150);
    }

    // Manejar cambio de tamaño de ventana (responsive)
    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const currentActive = getActiveItem();
        if (currentActive) updateIndicator(currentActive, false);
      }, 60);
    });

    // Interacción al hacer click / hover
    const navItems = sidebar.querySelectorAll('.sidebar-nav-item, .sidebar-nesting-launcher');
    navItems.forEach((item) => {
      item.addEventListener('mouseenter', function () {
        // Efecto hover sutil
      });
    });

    // ═══ SINCRONIZADOR DE TEMAS VISUALES EN LA BARRA LATERAL ═══
    const themeChips = sidebar.querySelectorAll('.theme-chip-btn');
    const currentTheme =
      document.documentElement.getAttribute('data-theme') ||
      localStorage.getItem('doliop-bento-theme') ||
      localStorage.getItem('doliop_theme') ||
      'warm';

    themeChips.forEach((chip) => {
      const themeVal = chip.getAttribute('data-theme-val');
      if (themeVal === currentTheme) {
        chip.classList.add('active');
        chip.setAttribute('aria-checked', 'true');
      } else {
        chip.classList.remove('active');
        chip.setAttribute('aria-checked', 'false');
      }

      chip.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        const selectedTheme = this.getAttribute('data-theme-val');
        if (!selectedTheme) return;

        // Aplicar tema en DOM
        if (selectedTheme === 'dark' || selectedTheme === 'default') {
          document.documentElement.removeAttribute('data-theme');
        } else {
          document.documentElement.setAttribute('data-theme', selectedTheme);
        }

        // Persistir en almacenamiento
        try {
          localStorage.setItem('doliop-bento-theme', selectedTheme);
          localStorage.setItem('doliop_theme', selectedTheme);
        } catch (err) {}

        // Actualizar estado de chips
        themeChips.forEach((c) => {
          c.classList.toggle('active', c === chip);
          c.setAttribute('aria-checked', c === chip ? 'true' : 'false');
        });

        // Actualizar indicador gooey para el nuevo tema
        const activeItem = getActiveItem();
        if (activeItem) {
          setTimeout(() => updateIndicator(activeItem, true), 30);
        }
      });
    });
  }

  // Ejecución automática al cargar DOM
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGooeySidebar);
  } else {
    initGooeySidebar();
  }

  // Exportar en window por si otros scripts necesitan invocarlo
  window.initGooeySidebar = initGooeySidebar;
})();
