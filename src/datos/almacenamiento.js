/**
 * almacenamiento.js
 * 
 * Persistencia simple con localStorage para guardar/cargar
 * definiciones de productos, telas y configuración.
 * Si no hay datos guardados, carga los datos semilla.
 */

var NestingTextil = window.NestingTextil || {};

NestingTextil.almacenamiento = {

  CLAVE_PRODUCTOS: 'nestingTextil_productos',
  CLAVE_TELAS: 'nestingTextil_telas',
  CLAVE_UMBRAL: 'nestingTextil_umbral',

  /**
   * Guarda las definiciones de productos en localStorage.
   */
  guardarProductos: function(definiciones) {
    try {
      localStorage.setItem(this.CLAVE_PRODUCTOS, JSON.stringify(definiciones));
      return true;
    } catch (e) {
      console.error('Error guardando productos:', e);
      return false;
    }
  },

  /**
   * Carga las definiciones de productos. Si no existen, retorna los datos semilla.
   */
  cargarProductos: function() {
    try {
      var datos = localStorage.getItem(this.CLAVE_PRODUCTOS);
      if (datos) {
        return JSON.parse(datos);
      }
    } catch (e) {
      console.error('Error cargando productos:', e);
    }
    return NestingTextil.datosSemilla.definicionesProductos;
  },

  /**
   * Guarda las definiciones de telas.
   */
  guardarTelas: function(telas) {
    try {
      localStorage.setItem(this.CLAVE_TELAS, JSON.stringify(telas));
      return true;
    } catch (e) {
      console.error('Error guardando telas:', e);
      return false;
    }
  },

  /**
   * Carga las definiciones de telas. Si no existen, retorna las semilla.
   */
  cargarTelas: function() {
    try {
      var datos = localStorage.getItem(this.CLAVE_TELAS);
      if (datos) {
        return JSON.parse(datos);
      }
    } catch (e) {
      console.error('Error cargando telas:', e);
    }
    return NestingTextil.datosSemilla.telas;
  },

  /**
   * Guarda el umbral de desperdicio.
   */
  guardarUmbral: function(umbral) {
    try {
      localStorage.setItem(this.CLAVE_UMBRAL, JSON.stringify(umbral));
      return true;
    } catch (e) {
      console.error('Error guardando umbral:', e);
      return false;
    }
  },

  /**
   * Carga el umbral de desperdicio.
   */
  cargarUmbral: function() {
    try {
      var datos = localStorage.getItem(this.CLAVE_UMBRAL);
      if (datos) {
        return JSON.parse(datos);
      }
    } catch (e) {
      console.error('Error cargando umbral:', e);
    }
    return NestingTextil.datosSemilla.umbralDesperdicio;
  },

  /**
   * Resetea todo a datos semilla.
   */
  resetear: function() {
    localStorage.removeItem(this.CLAVE_PRODUCTOS);
    localStorage.removeItem(this.CLAVE_TELAS);
    localStorage.removeItem(this.CLAVE_UMBRAL);
  }
};

window.NestingTextil = NestingTextil;
