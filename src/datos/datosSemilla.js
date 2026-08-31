/**
 * datosSemilla.js
 * 
 * Catálogo de productos con moldes de geometría textil realista (curvas de escote, sisas, copas de manga, tiros de short).
 * Medidas proporcionales para lienzos estándar de corte textil (1500 x 2500 mm/px).
 */

var NestingTextil = window.NestingTextil || {};

NestingTextil.datosSemilla = {

  /**
   * Catálogo independiente de materiales (R11 / R9).
   * Define propiedades físicas, dimensiones de rollo y costos económicos.
   */
  materialCatalog: {
    'algodon_24_1': {
      nombre: 'Algodón 24/1 Jersey',
      densidad_kg_m2: 0.18, // 180 gr/m²
      precio_por_m2: 12.5,   // $ / m²
      ancho_rollo: 1500,     // mm (fijo transversal)
      longitud_maxima_rollo: 15000 // mm (15 metros)
    },
    'estampado_floral_A': {
      nombre: 'Estampado Floral A',
      densidad_kg_m2: 0.20, // 200 gr/m²
      precio_por_m2: 22.0,
      ancho_rollo: 1200,
      longitud_maxima_rollo: 8000  // mm (8 metros)
    },
    'rib_cuello_1x1': {
      nombre: 'Rib 1x1 Complemento',
      densidad_kg_m2: 0.25,
      precio_por_m2: 15.0,
      ancho_rollo: 900,
      longitud_maxima_rollo: 6000
    },
    'polar_invierno': {
      nombre: 'Tela Polar Térmica',
      densidad_kg_m2: 0.28,
      precio_por_m2: 18.0,
      ancho_rollo: 1600,
      longitud_maxima_rollo: 12000
    }
  },

  /**
   * Definiciones de telas con referencia a material_id y largo de lienzo (R10 / R11).
   */
  telas: {
    'principal': { material_id: 'algodon_24_1', largo_lienzo: 2500, ancho: 1500, alto: 2500 },
    'estampado_A': { material_id: 'estampado_floral_A', largo_lienzo: 2000, ancho: 1200, alto: 2000 }
  },

  /**
   * Catálogo de productos textiles con geometrías reales de moldería.
   */
  definicionesProductos: {
    'Polo': {
      nombre: 'Polo Clásico',
      prioridad: 1,
      descripcion: 'Polo adulto (Delantero + Trasero + 2 Mangas)',
      moldes: [
        {
          id: 'Polo-Delantero',
          nombre: 'Delantero Polo',
          qty_per_unit: 1,
          fabric_id: 'principal',
          rotaciones_permitidas: [0, 180],
          permitir_espejo: false,
          color: '#3498db',
          // Molde delantero con escote pronunciado, hombros, sisas curvas y ruedo
          svgPath: 'M 130 15 C 150 75 230 75 250 15 L 340 45 C 325 105 295 160 305 200 L 300 520 L 80 520 L 75 200 C 85 160 55 105 40 45 Z'
        },
        {
          id: 'Polo-Trasero',
          nombre: 'Trasero Polo',
          qty_per_unit: 1,
          fabric_id: 'principal',
          rotaciones_permitidas: [0, 180],
          permitir_espejo: false,
          color: '#2980b9',
          // Molde trasero con escote más alto, hombros, sisas y ruedo
          svgPath: 'M 130 15 C 160 35 220 35 250 15 L 340 45 C 325 105 295 160 305 200 L 300 535 L 80 535 L 75 200 C 85 160 55 105 40 45 Z'
        },
        {
          id: 'Polo-Manga',
          nombre: 'Manga Polo',
          qty_per_unit: 2,
          fabric_id: 'principal',
          rotaciones_permitidas: [0, 90, 180, 270],
          permitir_espejo: true,
          color: '#1abc9c',
          // Copa de manga con curva s-curve de sisa y puño
          svgPath: 'M 15 140 C 55 150 75 25 150 15 C 225 25 245 150 285 140 L 255 240 L 45 240 Z'
        }
      ]
    },

    'Short': {
      nombre: 'Short Deportivo',
      prioridad: 1,
      descripcion: 'Short deportivo (1 Delantero + 1 Trasero con tiro)',
      moldes: [
        {
          id: 'Short-Delantero',
          nombre: 'Delantero Short',
          qty_per_unit: 1,
          fabric_id: 'principal',
          rotaciones_permitidas: [0, 180],
          permitir_espejo: false,
          color: '#e67e22',
          // Delantero con tiro curvado, entrepierna, ruedo y costado
          svgPath: 'M 25 20 L 280 15 L 310 380 L 160 380 C 145 270 100 210 25 190 Z'
        },
        {
          id: 'Short-Trasero',
          nombre: 'Trasero Short',
          qty_per_unit: 1,
          fabric_id: 'principal',
          rotaciones_permitidas: [0, 180],
          permitir_espejo: false,
          color: '#d35400',
          // Trasero con tiro profundo de mayor extensión, subida de espalda, entrepierna y ruedo
          svgPath: 'M 15 90 L 270 15 L 320 395 L 160 395 C 130 260 85 180 15 150 Z'
        }
      ]
    },

    'Gorro': {
      nombre: 'Gorro de Invierno / Beanie',
      prioridad: 2,
      descripcion: 'Gorro de invierno (1 Delantero + 1 Trasero + 1 Diadema)',
      moldes: [
        {
          id: 'Gorro-Delantero',
          nombre: 'Delantero Gorro',
          qty_per_unit: 1,
          fabric_id: 'principal',
          rotaciones_permitidas: [0, 180],
          permitir_espejo: false,
          color: '#9b59b6',
          // Domo frontal anatómico de invierno con base recta y lados curvos
          svgPath: 'M 10 200 L 250 200 C 245 110 210 30 130 20 C 50 30 15 110 10 200 Z'
        },
        {
          id: 'Gorro-Trasero',
          nombre: 'Trasero Gorro',
          qty_per_unit: 1,
          fabric_id: 'principal',
          rotaciones_permitidas: [0, 180],
          permitir_espejo: false,
          color: '#8e44ad',
          // Domo posterior de invierno
          svgPath: 'M 10 200 L 250 200 C 245 110 210 30 130 20 C 50 30 15 110 10 200 Z'
        },
        {
          id: 'Gorro-Diadema',
          nombre: 'Diadema / Banda',
          qty_per_unit: 1,
          fabric_id: 'principal',
          rotaciones_permitidas: [0, 180],
          permitir_espejo: false,
          color: '#2c3e50',
          // Tira rectangular de diadema que rodea la base del gorro
          svgPath: 'M 10 10 L 490 10 L 490 90 L 10 90 Z'
        }
      ]
    }
  },

  /**
   * Orden de ejemplo por defecto.
   */
  ordenEjemplo: [
    { producto: 'Polo', cantidad: 100 }
  ],

  /**
   * Umbral de desperdicio por defecto (%).
   */
  umbralDesperdicio: 10
};

window.NestingTextil = NestingTextil;
