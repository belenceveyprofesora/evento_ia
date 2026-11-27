// =============================================================
// Utilidades chicas y puras (sin dependencias del resto de la app).
// =============================================================

/** Quita puntos, espacios y guiones del DNI: "30.456.789" -> "30456789". */
export function normalizarDni(texto) {
  return String(texto ?? '').replace(/[\s.\-]/g, '');
}

/** Un DNI válido son solo números, entre 7 y 8 dígitos. */
export function dniValido(dni) {
  return /^\d{7,8}$/.test(dni);
}

/** Pasa a minúsculas y quita tildes, para buscar "Garcia" y encontrar "García". */
export function sinTildes(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Valida una URL de LinkedIn y devuelve { ok, url, handle }.
 * El "handle" es lo que se muestra en el botón de la tarjeta: "in/donagallardo".
 */
export function analizarLinkedin(texto) {
  const crudo = String(texto ?? '').trim();
  if (!crudo) return { ok: false, vacio: true, url: '', handle: '' };
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(crudo) ? crudo : 'https://' + crudo);
  } catch {
    return { ok: false, url: '', handle: '' };
  }
  const host = u.hostname.toLowerCase();
  const esLinkedin = host === 'linkedin.com' || host.endsWith('.linkedin.com');
  if (!esLinkedin || !/^https?:$/.test(u.protocol)) return { ok: false, url: '', handle: '' };
  // Se descarta la query y el hash; se fuerza https.
  const ruta = u.pathname.replace(/\/+$/, '');
  const handle = ruta.replace(/^\//, '');
  return { ok: true, url: 'https://' + host + ruta, handle };
}

/** Iniciales para el avatar sin foto: "Dona Gallardo" -> "DG". */
export function iniciales(nombre, apellido) {
  const a = (String(nombre).trim()[0] || '');
  const b = (String(apellido).trim()[0] || '');
  return (a + b).toUpperCase();
}

/** Hash simple y estable de un texto (para elegir siempre el mismo color de avatar). */
export function hashTexto(texto) {
  let h = 0;
  for (const c of String(texto)) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return h;
}

/** Escapa texto para usarlo dentro de HTML armado con strings. */
export function esc(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const dos = n => String(n).padStart(2, '0');

/** "14:32" en hora local. */
export function horaHHMM(fecha = new Date()) {
  return dos(fecha.getHours()) + ':' + dos(fecha.getMinutes());
}

/** "2026-12-31 10:00" en hora local (se usa en el mensaje del commit). */
export function fechaHoraCommit(fecha = new Date()) {
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())} ${horaHHMM(fecha)}`;
}

/** Nombre de archivo seguro: "AI-Next-Step-2026_Apellido-Nombre". */
export function nombreArchivo(apellido, nombre) {
  const limpio = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `AI-Next-Step-2026_${limpio(apellido)}-${limpio(nombre)}`;
}

/** Crea un elemento DOM: h('button', {class:'x', onclick: fn}, 'texto', otroNodo). */
export function h(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on') && typeof v === 'function') nodo.addEventListener(k.slice(2), v);
    else if (k === 'class') nodo.className = v;
    else nodo.setAttribute(k, v === true ? '' : v);
  }
  for (const hijo of hijos.flat()) {
    if (hijo == null || hijo === false) continue;
    nodo.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return nodo;
}

/** Descarga un Blob como archivo. */
export function descargarBlob(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
