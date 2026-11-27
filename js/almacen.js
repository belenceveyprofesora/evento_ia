// =============================================================
// Almacén de datos en memoria + los DOS NIVELES DE GUARDADO.
//
//  1) LOCAL (automático): cada cambio se anota en el localStorage como
//     "borrador". NO genera commits. El borrador guarda SOLO lo que todavía no
//     se subió (qué participantes cambiaron, qué fotos, etc.), nunca una copia de
//     los datos leídos del servidor.
//  2) SERVIDOR (manual): solo la función subirCambios() (que llama el botón
//     "Guardar (git)") escribe en GitHub y genera un commit. Si sale bien, se
//     borra el borrador.
//
// Los datos que se ven = datos del servidor + borrador encima.
// =============================================================

import { leerDatos, escribirDatos, escribirDatosYFotos, ajustesEfectivos, urlFoto } from './github.js';

const LS_BORRADOR = 'ains.borrador';

// ---------------------------------------------------------------
// Valores iniciales (datos de ejemplo; se editan desde el panel de admin)
// ---------------------------------------------------------------

export function catalogosPorDefecto() {
  return {
    perfiles: [
      { id: 'profesional', es: 'Profesional', en: 'Professional' },
      { id: 'emprendedor', es: 'Emprendedor/a', en: 'Entrepreneur' },
      { id: 'tecnico', es: 'Técnico/a', en: 'Technical specialist' }
    ],
    industrias: [
      { id: 'tecnologia', es: 'Tecnología y software', en: 'Technology & software' },
      { id: 'salud', es: 'Salud', en: 'Healthcare' },
      { id: 'educacion', es: 'Educación', en: 'Education' },
      { id: 'finanzas', es: 'Finanzas y seguros', en: 'Finance & insurance' },
      { id: 'comercio', es: 'Comercio y retail', en: 'Retail & commerce' },
      { id: 'industria', es: 'Industria y manufactura', en: 'Manufacturing' },
      { id: 'agroindustria', es: 'Agroindustria', en: 'Agribusiness' },
      { id: 'servicios', es: 'Servicios profesionales y consultoría', en: 'Professional services & consulting' },
      { id: 'medios', es: 'Medios y marketing', en: 'Media & marketing' },
      { id: 'publico', es: 'Sector público y ONG', en: 'Public sector & NGOs' },
      { id: 'otra', es: 'Otra', en: 'Other' }
    ]
  };
}

export function configPorDefecto() {
  return {
    agendaActiva: false,
    agendaApertura: '',                       // fecha/hora ISO; vacío = apenas se active
    mensajeAgendaCerrada: { es: '', en: '' }, // vacío = texto estándar
    mensajeContacto: { es: '', en: '' }       // se muestra cuando no se encuentra un DNI
  };
}

export function datosVacios() {
  return { version: 1, actualizado: '', config: configPorDefecto(), catalogos: catalogosPorDefecto(), participantes: [] };
}

/** Completa lo que falte en un JSON leído (por si se editó a mano). */
function normalizarDatos(d) {
  const base = datosVacios();
  return {
    version: d?.version ?? 1,
    actualizado: d?.actualizado ?? '',
    config: { ...base.config, ...(d?.config || {}) },
    catalogos: {
      perfiles: d?.catalogos?.perfiles?.length ? d.catalogos.perfiles : base.catalogos.perfiles,
      industrias: d?.catalogos?.industrias?.length ? d.catalogos.industrias : base.catalogos.industrias
    },
    participantes: Array.isArray(d?.participantes) ? d.participantes : []
  };
}

// ---------------------------------------------------------------
// Estado
// ---------------------------------------------------------------

export const estado = {
  servidor: null,   // último JSON leído de GitHub (null si el archivo no existe aún)
  sha: null,        // sha de ese archivo (hay que mandarlo al escribir)
  existe: false,
  planB: false,     // true si se leyó por el plan B (sin sha; no sirve para escribir)
  borrador: null,   // cambios sin subir: { ts, participantes:{dni:obj|null}, fotos:{dni:dataURL|null}, catalogos, config }
  aplicado: false   // ¿el borrador se está mostrando? (las páginas públicas nunca lo aplican)
};

export const bus = new EventTarget();
let version = 0;
const avisar = () => { version++; bus.dispatchEvent(new Event('cambio')); };

// ---------------------------------------------------------------
// Borrador local (nivel 1)
// ---------------------------------------------------------------

export function borradorVacio(b) {
  return !b || (!Object.keys(b.participantes || {}).length && !Object.keys(b.fotos || {}).length && !b.catalogos && !b.config);
}

export function leerBorradorGuardado() {
  try {
    const b = JSON.parse(localStorage.getItem(LS_BORRADOR));
    return borradorVacio(b) ? null : { participantes: {}, fotos: {}, catalogos: null, config: null, ...b };
  } catch { return null; }
}

/** Carga el borrador guardado (solo lo usa el panel de admin). */
export function cargarBorrador() {
  estado.borrador = leerBorradorGuardado();
  estado.aplicado = !estado.borrador; // si hay uno, se espera a que la persona decida
  avisar();
}

export function aplicarBorrador() { estado.aplicado = true; avisar(); }

export function descartarBorrador() {
  estado.borrador = null;
  estado.aplicado = true;
  localStorage.removeItem(LS_BORRADOR);
  avisar();
}

export function hayCambiosSinSubir() {
  return !borradorVacio(estado.borrador);
}

/**
 * Escribe el borrador en el localStorage. Si no entra (el navegador da ~5 MB, y
 * las fotos pesan), se vuelve atrás y se avisa con el código 'cuota'.
 */
function persistir() {
  try {
    if (borradorVacio(estado.borrador)) {
      estado.borrador = null;
      localStorage.removeItem(LS_BORRADOR);
    } else {
      estado.borrador.ts = Date.now();
      localStorage.setItem(LS_BORRADOR, JSON.stringify(estado.borrador));
    }
  } catch {
    estado.borrador = leerBorradorGuardado(); // vuelve a lo último que sí se pudo guardar
    avisar();
    const e = new Error('cuota');
    e.codigo = 'cuota';
    throw e;
  }
  avisar();
}

function asegurarBorrador() {
  if (!estado.borrador) estado.borrador = { ts: Date.now(), participantes: {}, fotos: {}, catalogos: null, config: null };
  estado.aplicado = true;
  return estado.borrador;
}

// Compara ignorando el orden de las claves (por si el JSON se editó a mano).
const ordenarClaves = (_, v) => (v && typeof v === 'object' && !Array.isArray(v))
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v;
const iguales = (a, b) => JSON.stringify(a, ordenarClaves) === JSON.stringify(b, ordenarClaves);
const delServidor = dni => (estado.servidor || datosVacios()).participantes.find(p => p.dni === dni);

// ---------------------------------------------------------------
// Vista = servidor + borrador
// ---------------------------------------------------------------

let cacheVista = { v: -1, datos: null };

export function vista() {
  if (cacheVista.v === version && cacheVista.datos) return cacheVista.datos;
  const s = estado.servidor || datosVacios();
  const b = estado.aplicado ? estado.borrador : null;
  let datos = s;
  if (b) {
    const mapa = new Map(s.participantes.map(p => [p.dni, p]));
    for (const [dni, p] of Object.entries(b.participantes)) {
      if (p === null) mapa.delete(dni); else mapa.set(dni, p);
    }
    datos = { ...s, config: b.config || s.config, catalogos: b.catalogos || s.catalogos, participantes: [...mapa.values()] };
  }
  cacheVista = { v: version, datos };
  return datos;
}

export const participanteDe = dni => vista().participantes.find(p => p.dni === dni);
export const esCambioLocal = dni => !!(estado.aplicado && estado.borrador && dni in estado.borrador.participantes);

/** URL (o dataURL del borrador) de la foto de un participante; null si no tiene. */
export function fotoDe(p) {
  const pendiente = estado.aplicado ? estado.borrador?.fotos?.[p.dni] : undefined;
  if (typeof pendiente === 'string') return pendiente;
  if (p.foto) return urlFoto(ajustesEfectivos(), p.foto, p.fotoV);
  return null;
}

// ---------------------------------------------------------------
// Cambios locales (cada uno actualiza el borrador, sin tocar GitHub)
// ---------------------------------------------------------------

function ponerParticipante(b, p) {
  const sv = delServidor(p.dni);
  if (sv && iguales(sv, p)) delete b.participantes[p.dni]; // igual al servidor: no hay cambio
  else b.participantes[p.dni] = p;
}

export function guardarParticipanteLocal(p) {
  const b = asegurarBorrador();
  ponerParticipante(b, p);
  persistir();
}

export function borrarParticipanteLocal(dni) {
  const b = asegurarBorrador();
  const sv = delServidor(dni);
  if (sv) {
    b.participantes[dni] = null;                       // null = "borrar este participante"
    if (sv.foto) b.fotos[dni] = null; else delete b.fotos[dni];
  } else {
    delete b.participantes[dni];                       // era nuevo y nunca se subió
    delete b.fotos[dni];
  }
  persistir();
}

/** dataUrl = foto nueva (JPEG); null = quitar la foto. */
export function fijarFotoLocal(dni, dataUrl) {
  fijarFotosLocal([[dni, dataUrl]]);
}

export function fijarCatalogosLocal(catalogos) {
  const b = asegurarBorrador();
  b.catalogos = iguales(catalogos, (estado.servidor || datosVacios()).catalogos) ? null : catalogos;
  persistir();
}

export function fijarConfigLocal(config) {
  const b = asegurarBorrador();
  b.config = iguales(config, (estado.servidor || datosVacios()).config) ? null : config;
  persistir();
}

/** Fotos de varios participantes de una sola vez: [[dni, dataUrl|null], ...] (se escribe el borrador una sola vez). */
export function fijarFotosLocal(entradas) {
  const b = asegurarBorrador();
  for (const [dni, dataUrl] of entradas) {
    const p = { ...participanteDe(dni) };
    const sv = delServidor(dni);
    if (dataUrl) {
      b.fotos[dni] = dataUrl;
      p.foto = `fotos/${dni}.jpg`;
      p.fotoV = String(Date.now());
    } else {
      if (sv?.foto) b.fotos[dni] = null; else delete b.fotos[dni];
      delete p.foto;
      delete p.fotoV;
    }
    ponerParticipante(b, p);
  }
  persistir();
}

/** Aplica varios cambios de participantes de una sola vez (importación). */
export function guardarParticipantesLocal(lista) {
  const b = asegurarBorrador();
  for (const p of lista) ponerParticipante(b, p);
  persistir();
}

// ---------------------------------------------------------------
// Servidor (nivel 2)
// ---------------------------------------------------------------

/** Lee el JSON de GitHub y lo deja en memoria. NO toca el localStorage. */
export async function cargarServidor() {
  const r = await leerDatos(ajustesEfectivos());
  estado.existe = r.existe;
  estado.sha = r.sha;
  estado.planB = !!r.planB;
  estado.servidor = r.existe ? normalizarDatos(r.datos) : null;
  avisar();
  return estado.servidor;
}

const comparar = (a, b) =>
  (a.apellido || '').localeCompare(b.apellido || '', 'es', { sensitivity: 'base' }) ||
  (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' });

/** El JSON completo que se va a subir (servidor + borrador), con participantes ordenados. */
function datosParaSubir() {
  const v = vista();
  return {
    version: 1,
    actualizado: new Date().toISOString(),
    config: v.config,
    catalogos: v.catalogos,
    participantes: [...v.participantes].sort(comparar)
  };
}

/**
 * Sube TODO lo pendiente a GitHub (un solo commit). Es lo único que escribe en
 * el servidor. Si falla, lanza el error y el borrador queda intacto.
 * Si sale bien: se actualiza el sha, se guarda la versión nueva como "servidor"
 * y se borra el borrador.
 */
export async function subirCambios() {
  const a = ajustesEfectivos();
  const datos = datosParaSubir();

  // Fotos pendientes: dataURL "data:image/jpeg;base64,XXXX" -> solo la parte base64.
  const fotos = [];
  for (const [dni, valor] of Object.entries(estado.borrador?.fotos || {})) {
    if (typeof valor === 'string') fotos.push({ ruta: `fotos/${dni}.jpg`, base64: valor.split(',')[1] });
    else if (delServidor(dni)?.foto) fotos.push({ ruta: `fotos/${dni}.jpg`, base64: null });
  }

  const shaNuevo = fotos.length
    ? await escribirDatosYFotos(a, datos, estado.sha, fotos)
    : await escribirDatos(a, datos, estado.sha);

  estado.servidor = normalizarDatos(datos);
  estado.sha = shaNuevo;
  estado.existe = true;
  estado.borrador = null;
  estado.aplicado = true;
  localStorage.removeItem(LS_BORRADOR);
  avisar();
}
