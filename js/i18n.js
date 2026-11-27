// =============================================================
// Idiomas (español / inglés).
// Todos los textos de la interfaz están en este archivo. Para sumar un idioma,
// copiá un bloque, traducilo y agregalo a IDIOMAS.
// En el HTML, un elemento con data-i18n="clave" se traduce solo.
// Los datos personales (nombre, cargo, empresa) NO se traducen.
// =============================================================

const IDIOMAS = ['es', 'en'];
const LS_IDIOMA = 'ains.idioma';

const T = {
  es: {
    'marca': 'AI Next Step 2026',
    'idioma.etiqueta': 'Idioma',
    'cargando': 'Cargando…',
    'inicio.titulo': 'AI Next Step 2026',
    'inicio.texto': 'Un encuentro para intercambiar casos de éxito de aplicación de la IA.',
    'inicio.pase': 'Mi pase',
    'inicio.agenda': 'Agenda de participantes',

    'pase.pagina': 'Mi pase · AI Next Step 2026',
    'pase.titulo': 'Tu pase para AI Next Step 2026',
    'pase.texto': 'Ingresá tu DNI para ver tu tarjeta de presentación.',
    'pase.campo': 'Ingresá tu DNI',
    'pase.ayuda': 'Podés escribirlo con o sin puntos.',
    'pase.boton': 'Ver mi pase',
    'pase.error_formato': 'Ingresá un DNI válido (7 u 8 números).',
    'pase.no_encontrado': 'No encontramos un pase con ese DNI.',
    'pase.no_encontrado_ayuda': 'Revisá que esté bien escrito. Si ya fuiste aprobado/a y el problema continúa, escribinos.',
    'pase.bloqueado': 'Hiciste demasiados intentos. Probá de nuevo en {min} minutos.',
    'pase.preparando': 'Preparando tu pase…',
    'pase.id': 'Número ID',
    'pase.descargar_png': 'Descargar imagen (PNG)',
    'pase.descargar_pdf': 'Descargar PDF',
    'pase.compartir': 'Compartir',
    'pase.enlace_copiado': 'Enlace copiado',
    'pase.otro': 'Consultar otro DNI',
    'pase.qr_texto': 'Escaneá para conectar en LinkedIn',
    'pase.sin_linkedin': 'Tu pase no tiene un LinkedIn cargado, por eso no incluye código QR.',
    'pase.alt_tarjeta': 'Pase de {nombre}, {cargo}. Número ID {dni}.',
    'pase.alt_qr': 'Código QR que abre el perfil de LinkedIn de {nombre}',
    'pase.abrir_linkedin': 'Abrir LinkedIn de {nombre}',
    'pase.compartir_texto': 'Mi pase para AI Next Step 2026',

    'agenda.pagina': 'Agenda de participantes · AI Next Step 2026',
    'agenda.titulo': 'Agenda de participantes',
    'agenda.buscar': 'Buscar por nombre, empresa o cargo',
    'agenda.filtros': 'Filtros',
    'agenda.filtros_activos': 'Filtros ({n} activos)',
    'agenda.perfil': 'Perfil',
    'agenda.industria': 'Industria',
    'agenda.resultados': 'Mostrando {n} de {total}',
    'agenda.resultados_anuncio': '{n} resultados',
    'agenda.sin_resultados': 'No hay participantes con esos filtros.',
    'agenda.sin_resultados_ayuda': 'Probá quitando algún filtro.',
    'agenda.limpiar': 'Limpiar filtros',
    'agenda.quitar': 'Quitar filtro {nombre}',
    'agenda.ver_linkedin': 'Ver en LinkedIn',
    'agenda.ver_linkedin_de': 'Ver en LinkedIn a {nombre}',
    'agenda.cerrada': 'La agenda estará disponible al finalizar la jornada.',
    'agenda.mas': 'Mostrar más',
    'agenda.listo': 'Ver resultados',
    'agenda.cerrar': 'Cerrar',
    'agenda.foto_de': 'Foto de {nombre}',
    'agenda.vacia': 'Todavía no hay participantes cargados.',

    'err.auth': 'El token no es válido o venció. Cargá uno nuevo en los ajustes de GitHub.',
    'err.permiso': 'Tu token no tiene permiso para escribir en este repositorio. Revisá que sea de este repo y tenga el permiso «Contents: Read and write».',
    'err.limite': 'GitHub alcanzó el límite de consultas desde esta conexión. Esperá unos minutos e intentá de nuevo (o cargá un token).',
    'err.no_encontrado': 'No se encontró el repositorio, la rama o el archivo. Revisá la configuración (usuario, repositorio, rama y ruta).',
    'err.conflicto': 'El archivo cambió en el servidor mientras trabajabas. No se subió nada para no pisar esos cambios. Recargá los datos del servidor y volvé a guardar; tu borrador se conserva.',
    'err.red': 'No hay conexión. Revisá tu internet e intentá de nuevo.',
    'err.formato': 'El archivo de datos no tiene un formato válido (JSON).',
    'err.otro': 'Ocurrió un error inesperado al hablar con GitHub.',
    'err.sin_repo': 'No se pudo saber dónde están los datos. Abrí la página desde su dirección de GitHub Pages (https://USUARIO.github.io/REPOSITORIO/) o configurá el repositorio en el panel de administración.',
    'err.sin_datos': 'Todavía no hay datos publicados.',
    'reintentar': 'Reintentar'
  },

  en: {
    'marca': 'AI Next Step 2026',
    'idioma.etiqueta': 'Language',
    'cargando': 'Loading…',
    'inicio.titulo': 'AI Next Step 2026',
    'inicio.texto': 'An event to exchange success stories on applying AI.',
    'inicio.pase': 'My pass',
    'inicio.agenda': 'Attendee directory',

    'pase.pagina': 'My pass · AI Next Step 2026',
    'pase.titulo': 'Your AI Next Step 2026 pass',
    'pase.texto': 'Enter your national ID (DNI) to see your digital card.',
    'pase.campo': 'Enter your national ID (DNI)',
    'pase.ayuda': 'You can type it with or without dots.',
    'pase.boton': 'View my pass',
    'pase.error_formato': 'Enter a valid DNI (7 or 8 digits).',
    'pase.no_encontrado': "We couldn't find a pass with that DNI.",
    'pase.no_encontrado_ayuda': 'Check that it is typed correctly. If you were approved and the problem continues, write to us.',
    'pase.bloqueado': 'Too many attempts. Please try again in {min} minutes.',
    'pase.preparando': 'Preparing your pass…',
    'pase.id': 'ID Number',
    'pase.descargar_png': 'Download image (PNG)',
    'pase.descargar_pdf': 'Download PDF',
    'pase.compartir': 'Share',
    'pase.enlace_copiado': 'Link copied',
    'pase.otro': 'Look up another DNI',
    'pase.qr_texto': 'Scan to connect on LinkedIn',
    'pase.sin_linkedin': 'Your pass has no LinkedIn profile on file, so it has no QR code.',
    'pase.alt_tarjeta': 'Pass for {nombre}, {cargo}. ID Number {dni}.',
    'pase.alt_qr': "QR code that opens {nombre}'s LinkedIn profile",
    'pase.abrir_linkedin': "Open {nombre}'s LinkedIn",
    'pase.compartir_texto': 'My pass for AI Next Step 2026',

    'agenda.pagina': 'Attendee directory · AI Next Step 2026',
    'agenda.titulo': 'Attendee directory',
    'agenda.buscar': 'Search by name, company or role',
    'agenda.filtros': 'Filters',
    'agenda.filtros_activos': 'Filters ({n} active)',
    'agenda.perfil': 'Profile',
    'agenda.industria': 'Industry',
    'agenda.resultados': 'Showing {n} of {total}',
    'agenda.resultados_anuncio': '{n} results',
    'agenda.sin_resultados': 'No attendees match these filters.',
    'agenda.sin_resultados_ayuda': 'Try removing a filter.',
    'agenda.limpiar': 'Clear filters',
    'agenda.quitar': 'Remove filter {nombre}',
    'agenda.ver_linkedin': 'View on LinkedIn',
    'agenda.ver_linkedin_de': "View {nombre} on LinkedIn",
    'agenda.cerrada': 'The directory will be available at the end of the event.',
    'agenda.mas': 'Show more',
    'agenda.listo': 'Show results',
    'agenda.cerrar': 'Close',
    'agenda.foto_de': 'Photo of {nombre}',
    'agenda.vacia': 'No attendees have been added yet.',

    'err.auth': 'The token is invalid or has expired. Load a new one in the GitHub settings.',
    'err.permiso': 'Your token is not allowed to write to this repository. Check that it belongs to this repo and has the "Contents: Read and write" permission.',
    'err.limite': 'GitHub reached its request limit for this connection. Wait a few minutes and try again (or load a token).',
    'err.no_encontrado': 'The repository, branch or file was not found. Check the settings (user, repository, branch and path).',
    'err.conflicto': 'The file changed on the server while you were working. Nothing was uploaded so nothing gets overwritten. Reload the server data and save again; your draft is kept.',
    'err.red': 'No connection. Check your internet and try again.',
    'err.formato': 'The data file is not valid JSON.',
    'err.otro': 'An unexpected error occurred while talking to GitHub.',
    'err.sin_repo': 'Could not work out where the data lives. Open the page from its GitHub Pages address (https://USER.github.io/REPOSITORY/) or set the repository in the admin panel.',
    'err.sin_datos': 'No data has been published yet.',
    'reintentar': 'Try again'
  }
};

let idioma = 'es';
let fijo = false;
const oyentes = [];

/** Traduce una clave. Los {marcadores} se reemplazan con "vars". */
export function t(clave, vars = {}) {
  const texto = T[idioma]?.[clave] ?? T.es[clave] ?? clave;
  return texto.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
}

export const idiomaActual = () => idioma;

/** Elige el texto del idioma actual en un objeto { es, en } (catálogos, mensajes editables). */
export function etiqueta(obj) {
  if (!obj) return '';
  return obj[idioma] || obj.es || obj.en || '';
}

export function alCambiarIdioma(fn) { oyentes.push(fn); }

/** Traduce todo el HTML marcado con data-i18n*. */
export function traducirPagina() {
  document.documentElement.lang = idioma;
  for (const n of document.querySelectorAll('[data-i18n]')) n.textContent = t(n.dataset.i18n);
  for (const n of document.querySelectorAll('[data-i18n-placeholder]')) n.setAttribute('placeholder', t(n.dataset.i18nPlaceholder));
  for (const n of document.querySelectorAll('[data-i18n-aria]')) n.setAttribute('aria-label', t(n.dataset.i18nAria));
}

export function ponerIdioma(nuevo) {
  if (!IDIOMAS.includes(nuevo)) return;
  idioma = nuevo;
  if (!fijo) localStorage.setItem(LS_IDIOMA, nuevo); // se recuerda la elección en el dispositivo
  traducirPagina();
  marcarSelector();
  oyentes.forEach(fn => fn(nuevo));
}

function marcarSelector() {
  for (const b of document.querySelectorAll('#selector-idioma button')) {
    b.setAttribute('aria-pressed', String(b.dataset.lang === idioma));
  }
}

/**
 * Idioma inicial: el guardado en el dispositivo; si no hay, el del navegador;
 * y si tampoco coincide con uno disponible, español.
 * { fijo: 'es' } deja la página en un solo idioma (el panel de admin) y oculta el selector.
 */
export function iniciarI18n(opciones = {}) {
  fijo = !!opciones.fijo;
  const guardado = localStorage.getItem(LS_IDIOMA);
  const delNavegador = (navigator.language || 'es').slice(0, 2).toLowerCase();
  idioma = opciones.fijo || (IDIOMAS.includes(guardado) ? guardado : (IDIOMAS.includes(delNavegador) ? delNavegador : 'es'));

  const cont = document.getElementById('selector-idioma');
  if (cont && !fijo) {
    cont.setAttribute('role', 'group');
    cont.setAttribute('aria-label', 'Idioma / Language');
    for (const l of IDIOMAS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.lang = l;
      b.textContent = l.toUpperCase();
      b.lang = l;
      b.addEventListener('click', () => ponerIdioma(l));
      cont.append(b);
    }
  }
  traducirPagina();
  marcarSelector();
}
