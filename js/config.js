// =============================================================
// Configuración general de la aplicación.
// Todo lo que se pueda querer cambiar sin tocar el resto del código está acá.
// (Los colores y tipografías viven en css/estilos.css, como variables.)
// =============================================================

export const CONFIG = {
  // Valores por defecto de GitHub. El panel de ajustes del admin puede pisarlos.
  RAMA_DEFECTO: 'data',
  RUTA_DEFECTO: 'data/datos.json',

  // Privacidad: el repositorio es público, así que NO se guarda el email de los
  // participantes en datos.json. Si algún día querés guardarlo, poné true
  // (pero cualquiera podría leerlo desde GitHub).
  GUARDAR_EMAIL: false,

  // Agenda: cuántas tarjetas se muestran por tanda ("Mostrar más").
  AGENDA_POR_PAGINA: 24,

  // Límite de intentos fallidos de DNI en la página del pase.
  // OJO: es solo una barrera de cortesía en el navegador; no puede impedir
  // que alguien lea el JSON público directamente (ver LEEME.md).
  INTENTOS_MAX_DNI: 5,
  BLOQUEO_MINUTOS: 5,

  // Fotos: se recortan a cuadrado y se achican antes de guardarlas.
  FOTO_LADO_PX: 360,
  FOTO_CALIDAD_JPEG: 0.78,

  // Cierre de sesión del panel por inactividad (en minutos). 0 = desactivado.
  // Al cerrar la sesión se olvida el token del navegador (los datos no se tocan).
  ADMIN_INACTIVIDAD_MIN: 30
};
