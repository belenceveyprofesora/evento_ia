// =============================================================
// Comunicación con GitHub + ajustes (usuario, repo, rama, ruta, token).
//
// Cómo funciona, en resumen:
//  * El sitio NO tiene servidor. Los datos viven en un archivo JSON dentro de
//    un repositorio PÚBLICO de GitHub, en una rama aparte ("data").
//  * LEER no necesita token (el repo es público). ESCRIBIR sí.
//  * Siempre se usa la API de GitHub ("contents"), nunca la URL de Pages ni una
//    ruta relativa, porque Pages puede tardar minutos en actualizarse.
//  * El token se guarda SOLO en el localStorage de este navegador. Nunca está en
//    el código, nunca se muestra completo y nunca se imprime en la consola.
// =============================================================

import { CONFIG } from './config.js';
import { fechaHoraCommit } from './util.js';

const API = 'https://api.github.com';
const LS_AJUSTES = 'ains.ajustes';

/**
 * Error con un "codigo" que la interfaz traduce a un mensaje claro:
 * auth (401) | permiso (403) | limite (403/429) | no_encontrado (404) |
 * conflicto (409) | red (sin conexión) | formato (JSON roto) | otro
 */
export class ErrorGithub extends Error {
  constructor(codigo, estado = 0) {
    super(codigo);
    this.codigo = codigo;
    this.estado = estado;
  }
}

// ---------------------------------------------------------------
// Ajustes (localStorage)
// ---------------------------------------------------------------

export function leerAjustesGuardados() {
  try { return JSON.parse(localStorage.getItem(LS_AJUSTES)) || {}; } catch { return {}; }
}

/** Guarda (fusiona) ajustes. Un valor vacío borra esa clave. */
export function guardarAjustes(cambios) {
  const actuales = leerAjustesGuardados();
  for (const [k, v] of Object.entries(cambios)) {
    const limpio = typeof v === 'string' ? v.trim() : v;
    if (limpio === '' || limpio == null) delete actuales[k]; else actuales[k] = limpio;
  }
  localStorage.setItem(LS_AJUSTES, JSON.stringify(actuales));
}

/** "Olvidar token": borra SOLO el token. Ni los otros ajustes ni los datos se tocan. */
export function olvidarToken() {
  guardarAjustes({ token: '' });
}

/**
 * Deduce usuario y repositorio de la URL de GitHub Pages:
 *   https://USUARIO.github.io/REPOSITORIO/pagina.html
 * Si el sitio está en https://USUARIO.github.io/ (sitio de usuario), el repo es
 * "USUARIO.github.io".
 */
export function deducirDeLaUrl() {
  const m = location.hostname.match(/^([^.]+)\.github\.io$/i);
  if (!m) return {};
  const usuario = m[1];
  const primero = location.pathname.split('/').filter(Boolean)[0];
  const repo = primero && !/\.html?$/i.test(primero) ? primero : `${usuario}.github.io`;
  return { usuario, repo };
}

/** Ajustes finales: lo que el usuario guardó manda; si falta, se deduce o se usa el defecto. */
export function ajustesEfectivos() {
  const g = leerAjustesGuardados();
  const d = deducirDeLaUrl();
  return {
    usuario: g.usuario || d.usuario || '',
    repo: g.repo || d.repo || '',
    rama: g.rama || CONFIG.RAMA_DEFECTO,
    ruta: g.ruta || CONFIG.RUTA_DEFECTO,
    token: g.token || ''
  };
}

/** Lista de datos que faltan para poder GUARDAR (usuario, repo y token). */
export function datosFaltantes(a = ajustesEfectivos()) {
  const falta = [];
  if (!a.usuario) falta.push('usuario');
  if (!a.repo) falta.push('repositorio');
  if (!a.token) falta.push('token');
  return falta;
}

/** Muestra solo el final del token: "••••••••a1b2". Nunca el token completo. */
export function tokenEnmascarado(token) {
  return token ? '••••••••' + token.slice(-4) : '';
}

// ---------------------------------------------------------------
// Base64 con soporte de tildes y ñ
// ---------------------------------------------------------------
// btoa()/atob() solo entienden Latin-1. Para que "Peña", "Ramírez" o "Ñandú"
// no se rompan, primero se pasa el texto a bytes UTF-8 (TextEncoder) y recién
// ahí se codifica en base64. Al leer se hace el camino inverso (TextDecoder).

function bytesABase64(bytes) {
  let bin = '';
  const TROZO = 0x8000; // por trozos, para no reventar la pila con archivos grandes
  for (let i = 0; i < bytes.length; i += TROZO) bin += String.fromCharCode(...bytes.subarray(i, i + TROZO));
  return btoa(bin);
}

export function textoABase64(texto) {
  return bytesABase64(new TextEncoder().encode(texto));
}

export function base64ATexto(base64) {
  // GitHub devuelve el base64 con saltos de línea cada 60 caracteres.
  const bin = atob(base64.replace(/\s/g, ''));
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

// ---------------------------------------------------------------
// Llamadas a la API
// ---------------------------------------------------------------

const rutaCodificada = ruta => ruta.split('/').map(encodeURIComponent).join('/');
const base = a => `${API}/repos/${encodeURIComponent(a.usuario)}/${encodeURIComponent(a.repo)}`;
const urlContenido = a => `${base(a)}/contents/${rutaCodificada(a.ruta)}?ref=${encodeURIComponent(a.rama)}`;
const carpetaDeDatos = a => a.ruta.split('/').slice(0, -1).join('/');

/**
 * Llamada genérica. Con token se envía SIEMPRE el encabezado Authorization.
 * Sin token, la llamada es anónima (sirve para leer repos públicos, con un
 * límite de 60 consultas por hora por conexión a internet).
 * cache:'no-store' evita que el navegador devuelva una copia vieja.
 */
async function pedir(url, { metodo = 'GET', cuerpo, token, crudo = false } = {}) {
  const headers = { Accept: crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';
  let resp;
  try {
    resp = await fetch(url, {
      method: metodo,
      headers,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
      cache: 'no-store'
    });
  } catch {
    // fetch solo falla así cuando no hay conexión (o la bloquea el navegador).
    throw new ErrorGithub('red');
  }
  if (!resp.ok) throw await errorDesdeRespuesta(resp);
  return resp;
}

async function errorDesdeRespuesta(resp) {
  let mensaje = '';
  try { mensaje = (await resp.clone().json()).message || ''; } catch { /* sin cuerpo JSON */ }
  const s = resp.status;
  if (s === 401) return new ErrorGithub('auth', s);
  if (s === 403 || s === 429) {
    // 403 puede ser "sin permiso" o "se acabó el límite de consultas".
    const sinCupo = resp.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(mensaje) || s === 429;
    return new ErrorGithub(sinCupo ? 'limite' : 'permiso', s);
  }
  if (s === 404) return new ErrorGithub('no_encontrado', s);
  if (s === 409) return new ErrorGithub('conflicto', s);
  // Cuando el sha que mandamos ya no es el actual, GitHub a veces contesta 422.
  if (s === 422 && /sha|fast.?forward|does not match/i.test(mensaje)) return new ErrorGithub('conflicto', s);
  return new ErrorGithub('otro', s);
}

// ---------------------------------------------------------------
// LEER
// ---------------------------------------------------------------

/**
 * Lee el JSON de datos desde la API de GitHub:
 *   GET /repos/{usuario}/{repo}/contents/{ruta}?ref={rama}
 * Devuelve { existe, datos, sha }.
 *
 * El "sha" identifica la versión exacta del archivo que acabamos de leer. Hay que
 * guardarlo y mandarlo al escribir: si alguien cambió el archivo en el medio,
 * GitHub rechaza la escritura (409) y así nunca pisamos cambios ajenos.
 */
export async function leerDatos(a) {
  const url = urlContenido(a);
  let resp;
  try {
    resp = await pedir(url, { token: a.token });
  } catch (e) {
    if (e.codigo === 'no_encontrado') {
      // 404 puede ser "el archivo todavía no existe" o "usuario/repo/rama mal escritos".
      // Se distingue preguntando si la rama existe.
      await pedir(`${base(a)}/branches/${encodeURIComponent(a.rama)}`, { token: a.token });
      return { existe: false, datos: null, sha: null };
    }
    // Sin token se puede agotar el cupo de 60 lecturas/hora de la API (por ejemplo,
    // si muchas personas comparten el WiFi del evento). Solo en ese caso se usa
    // raw.githubusercontent.com como plan B: no tiene ese cupo, aunque puede tardar
    // unos minutos en reflejar un cambio. El modo con token nunca usa el plan B.
    if (e.codigo === 'limite' && !a.token) return leerPlanB(a);
    throw e;
  }
  const info = await resp.json();
  let texto;
  if (info.encoding === 'base64' && info.content) {
    texto = base64ATexto(info.content);
  } else {
    // Archivos de más de 1 MB: la API no trae el contenido; se pide en formato "raw".
    texto = await (await pedir(url, { token: a.token, crudo: true })).text();
  }
  try {
    return { existe: true, datos: JSON.parse(texto), sha: info.sha };
  } catch {
    throw new ErrorGithub('formato');
  }
}

async function leerPlanB(a) {
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(a.usuario)}/${encodeURIComponent(a.repo)}/${encodeURI(a.rama)}/${encodeURI(a.ruta)}`;
  let resp;
  try { resp = await fetch(url, { cache: 'no-store' }); } catch { throw new ErrorGithub('red'); }
  if (!resp.ok) throw new ErrorGithub('limite', resp.status);
  try {
    return { existe: true, datos: await resp.json(), sha: null, planB: true };
  } catch {
    throw new ErrorGithub('formato');
  }
}

/**
 * URL pública de una foto (para <img>). Las fotos están en la misma rama, junto
 * al JSON: data/fotos/<dni>.jpg. Se sirven desde raw.githubusercontent.com, que no
 * gasta el cupo de la API y permite dibujarlas en un canvas (CORS abierto).
 * "version" evita ver una foto vieja después de reemplazarla.
 */
export function urlFoto(a, rutaRelativa, version) {
  const carpeta = carpetaDeDatos(a);
  const ruta = (carpeta ? carpeta + '/' : '') + rutaRelativa;
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(a.usuario)}/${encodeURIComponent(a.repo)}/${encodeURI(a.rama)}/${encodeURI(ruta)}`;
  return version ? `${url}?v=${encodeURIComponent(version)}` : url;
}

// ---------------------------------------------------------------
// ESCRIBIR
// ---------------------------------------------------------------

/** "Actualización de datos – 2026-12-31 10:00" */
export function mensajeCommit() {
  return `Actualización de datos – ${fechaHoraCommit()}`;
}

const serializar = datos => JSON.stringify(datos, null, 2) + '\n';

/**
 * Sube SOLO el JSON (un commit):
 *   PUT /repos/{usuario}/{repo}/contents/{ruta}
 *   { message, content (base64), branch, sha }
 *  - sha = versión que leímos. Si el archivo no existe todavía, no se manda y
 *    GitHub lo crea.
 *  - Devuelve el sha NUEVO: hay que guardarlo para la próxima escritura.
 */
export async function escribirDatos(a, datos, shaPrevio) {
  const cuerpo = {
    message: mensajeCommit(),
    content: textoABase64(serializar(datos)),
    branch: a.rama
  };
  if (shaPrevio) cuerpo.sha = shaPrevio;
  const url = `${base(a)}/contents/${rutaCodificada(a.ruta)}`;
  const resp = await pedir(url, { metodo: 'PUT', cuerpo, token: a.token });
  return (await resp.json()).content.sha;
}

/**
 * Sube el JSON + fotos nuevas/borradas en UN SOLO commit.
 * La API "contents" solo sabe escribir un archivo por commit, así que cuando hay
 * fotos se usa la API de Git (blobs -> tree -> commit -> ref), que es lo que
 * hace "git" por dentro. Pasos:
 *   1) leer la punta de la rama   2) comprobar que el JSON no cambió (sha)
 *   3) crear un blob por archivo  4) crear un árbol nuevo
 *   5) crear el commit            6) mover la rama (sin forzar)
 * Si alguien subió algo mientras tanto, el paso 2 o el 6 fallan con "conflicto"
 * y no se pisa nada.
 * "fotos": [{ ruta: 'fotos/123.jpg', base64: '...' | null }]  (null = borrar)
 */
export async function escribirDatosYFotos(a, datos, shaPrevio, fotos) {
  const b = base(a);
  const llamar = async (url, metodo = 'GET', cuerpo) =>
    (await pedir(url, { metodo, cuerpo, token: a.token })).json();

  const refUrl = `${b}/git/ref/heads/${encodeURI(a.rama)}`;
  const cabeza = (await llamar(refUrl)).object.sha;
  const arbolBase = (await llamar(`${b}/git/commits/${cabeza}`)).tree.sha;

  // 2) ¿Sigue siendo el mismo JSON que leímos?
  let shaActual = null;
  try {
    shaActual = (await llamar(urlContenido(a))).sha;
  } catch (e) {
    if (e.codigo !== 'no_encontrado') throw e;
  }
  if ((shaActual || null) !== (shaPrevio || null)) throw new ErrorGithub('conflicto', 409);

  const carpeta = carpetaDeDatos(a);
  const rutaCompleta = rel => (carpeta ? carpeta + '/' : '') + rel;
  const entradas = [];

  // 3) Un blob por foto nueva (de a 5 en paralelo) y entradas "borrar" para las eliminadas.
  const nuevas = fotos.filter(f => f.base64);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(5, nuevas.length) }, async () => {
    while (i < nuevas.length) {
      const f = nuevas[i++];
      const blob = await llamar(`${b}/git/blobs`, 'POST', { content: f.base64, encoding: 'base64' });
      entradas.push({ path: rutaCompleta(f.ruta), mode: '100644', type: 'blob', sha: blob.sha });
    }
  }));
  for (const f of fotos.filter(x => !x.base64)) {
    entradas.push({ path: rutaCompleta(f.ruta), mode: '100644', type: 'blob', sha: null });
  }

  // El JSON también va como blob; su sha es el "sha" que usaremos la próxima vez.
  const blobJson = await llamar(`${b}/git/blobs`, 'POST', { content: serializar(datos), encoding: 'utf-8' });
  entradas.push({ path: a.ruta, mode: '100644', type: 'blob', sha: blobJson.sha });

  // 4) y 5) árbol y commit
  const arbol = await llamar(`${b}/git/trees`, 'POST', { base_tree: arbolBase, tree: entradas });
  const commit = await llamar(`${b}/git/commits`, 'POST', { message: mensajeCommit(), tree: arbol.sha, parents: [cabeza] });
  // 6) mover la rama. force:false => si no es un avance limpio, GitHub rechaza (conflicto).
  await llamar(`${b}/git/refs/heads/${encodeURI(a.rama)}`, 'PATCH', { sha: commit.sha, force: false });
  return blobJson.sha;
}

/** "Probar conexión" del panel: ¿existe el repo y el token tiene permiso de escritura? */
export async function probarConexion(a) {
  const resp = await pedir(base(a), { token: a.token });
  const info = await resp.json();
  // Con tokens fine-grained GitHub no siempre informa los permisos: en ese caso, null.
  return { escritura: info.permissions ? !!info.permissions.push : null };
}
