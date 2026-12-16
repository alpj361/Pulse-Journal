/**
 * Qué funciones están disponibles en esta versión de la app.
 *
 * La versión que va a la App Store lleva solo los feeds (Guatemala, Congreso
 * con el buscador legal, Observatorio), los posts con su análisis, las notas y
 * su historial. Lo demás sigue en el código, apagado aquí, mientras se
 * reestructura: nada se borra, y para volver a mostrar una función basta con
 * cambiar su valor a `true`.
 *
 * Son constantes del código, no banderas remotas: lo que está en `false` no
 * tiene entrada en la app para nadie, tampoco para la revisión de Apple, y
 * no se puede encender sin publicar una versión nueva.
 */
export const FUNCIONES = Object.freeze({
  /** El mapa (el mundito del inicio y su hoja). */
  mapa: false,
  /** Colaboradores: la hoja, el perfil en Ajustes y la conexión de agentes (MCP). */
  colaboraciones: false,
  /** Espacios y el Codex como biblioteca: la pestaña, los íconos del inicio y «agregar a un espacio». */
  espacios: false,
  /** Las fichas de ítem: la ficha de una persona o institución en el feed y la del Codex. */
  fichas: false,
  /** Compras dentro de la app (RevenueCat): la sección de plan en Ajustes. */
  compras: false,
  /** La sección «Uso» de Ajustes: lo gastado de cada cupo. */
  uso: false,
});

/** `true` si la función está disponible en esta versión. */
export const disponible = (clave) => FUNCIONES[clave] === true;
