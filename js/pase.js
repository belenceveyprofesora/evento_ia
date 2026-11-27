// =============================================================
// Página "Mi pase": consulta por DNI y tarjeta con QR.
// Es pública: lee los datos por la API de GitHub SIN token (el repo es público).
// =============================================================

import { iniciarI18n, t, etiqueta, alCambiarIdioma } from './i18n.js';
import { ajustesEfectivos, ErrorGithub } from './github.js';
import { cargarServidor, vista, fotoDe } from './almacen.js';
import { normalizarDni, dniValido, analizarLinkedin, nombreArchivo, descargarBlob } from './util.js';
import { renderizarPase, canvasAPng, canvasAPdf, ANCHO } from './tarjeta.js';
import { CONFIG } from './config.js';

const $ = id => document.getElementById(id);
const LS_FALLOS = 'ains.fallosDni';

iniciarI18n();

// ---------------------------------------------------------------
// Carga de datos: arranca apenas se abre la página, mientras la persona escribe su DNI,
// así la tarjeta aparece enseguida.
// ---------------------------------------------------------------
let promesaDatos = null;

function cargarDatos() {
  const a = ajustesEfectivos();
  promesaDatos = (!a.usuario || !a.repo) ? Promise.reject(new ErrorGithub('sin_repo')) : cargarServidor();
  promesaDatos.catch(() => {}); // el error se muestra recién al consultar
}

const mensajeDeError = e => t('err.' + (e instanceof ErrorGithub ? e.codigo : 'otro')) ;

function mostrarAviso(texto, conReintento = false) {
  const caja = $('aviso');
  caja.replaceChildren(document.createTextNode(texto));
  if (conReintento) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-secundario btn-chico';
    b.textContent = t('reintentar');
    b.addEventListener('click', () => { ocultarAviso(); cargarDatos(); });
    caja.append(document.createElement('br'), b);
  }
  caja.hidden = false;
}
const ocultarAviso = () => { $('aviso').hidden = true; };

// ---------------------------------------------------------------
// Límite de intentos fallidos (barrera de cortesía en el navegador)
// ---------------------------------------------------------------
function minutosBloqueado() {
  let fallos = [];
  try { fallos = JSON.parse(localStorage.getItem(LS_FALLOS)) || []; } catch { /* nada */ }
  const ahora = Date.now();
  fallos = fallos.filter(ts => ahora - ts < 10 * 60000);
  if (fallos.length >= CONFIG.INTENTOS_MAX_DNI) {
    const restante = CONFIG.BLOQUEO_MINUTOS * 60000 - (ahora - fallos[fallos.length - 1]);
    if (restante > 0) return Math.ceil(restante / 60000);
  }
  return 0;
}
function registrarFallo() {
  let fallos = [];
  try { fallos = JSON.parse(localStorage.getItem(LS_FALLOS)) || []; } catch { /* nada */ }
  fallos.push(Date.now());
  localStorage.setItem(LS_FALLOS, JSON.stringify(fallos.slice(-20)));
}

// ---------------------------------------------------------------
// Consulta
// ---------------------------------------------------------------
function errorDni(texto) {
  const c = $('dni-error');
  c.textContent = texto || '';
  c.hidden = !texto;
  $('dni').setAttribute('aria-invalid', texto ? 'true' : 'false');
}

async function consultar(ev) {
  ev.preventDefault();
  errorDni('');
  ocultarAviso();

  const faltan = minutosBloqueado();
  if (faltan) { mostrarAviso(t('pase.bloqueado', { min: faltan })); return; }

  const dni = normalizarDni($('dni').value);
  if (!dniValido(dni)) { errorDni(t('pase.error_formato')); $('dni').focus(); return; }

  $('btn-ver').disabled = true;
  $('estado-carga').innerHTML = '<span class="spinner" aria-hidden="true"></span> ' + t('pase.preparando');
  try {
    await promesaDatos;
  } catch (e) {
    $('estado-carga').textContent = '';
    $('btn-ver').disabled = false;
    mostrarAviso(mensajeDeError(e), true);
    return;
  }
  $('estado-carga').textContent = '';
  $('btn-ver').disabled = false;

  const datos = vista();
  if (!datos.participantes.length) { mostrarAviso(t('err.sin_datos')); return; }
  const p = datos.participantes.find(x => x.dni === dni);
  if (!p) {
    // Mismo mensaje para "no registrado" y "no aprobado": no se revela cuál es el caso.
    registrarFallo();
    const contacto = etiqueta(datos.config.mensajeContacto);
    mostrarAviso(`${t('pase.no_encontrado')} ${t('pase.no_encontrado_ayuda')}${contacto ? ' ' + contacto : ''}`);
    return;
  }
  localStorage.removeItem(LS_FALLOS);
  await mostrarPase(p);
}

// ---------------------------------------------------------------
// Tarjeta
// ---------------------------------------------------------------
let actual = null; // { p, canvas, alto }

async function mostrarPase(p) {
  const res = await renderizarPase({
    participante: p,
    fotoUrl: fotoDe(p),
    etiquetaId: t('pase.id'),
    textoQr: t('pase.qr_texto'),
    escala: 3
  });
  actual = { p, canvas: res.canvas, alto: res.alto };

  const ln = analizarLinkedin(p.linkedin);
  const nombre = `${p.nombre} ${p.apellido}`;
  const lienzo = $('lienzo');
  lienzo.replaceChildren(res.canvas);
  res.canvas.setAttribute('role', 'img');
  res.canvas.setAttribute('aria-label',
    t('pase.alt_tarjeta', { nombre, cargo: p.cargo, dni: p.dni }) + (ln.ok ? ' ' + t('pase.alt_qr', { nombre }) : ''));

  // Enlace invisible sobre el botón de LinkedIn de la tarjeta (el canvas no se puede tocar por partes).
  if (res.zonaLinkedin) {
    const a = document.createElement('a');
    a.className = 'zona-link';
    a.href = ln.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', t('pase.abrir_linkedin', { nombre }));
    Object.assign(a.style, {
      left: res.zonaLinkedin.x * 100 + '%', top: res.zonaLinkedin.y * 100 + '%',
      width: res.zonaLinkedin.w * 100 + '%', height: res.zonaLinkedin.h * 100 + '%'
    });
    lienzo.append(a);
  }

  $('aviso-sin-linkedin').hidden = ln.ok;
  $('aviso-sin-linkedin').textContent = t('pase.sin_linkedin');
  $('titulo-pase').textContent = nombre;
  $('vista-form').hidden = true;
  $('vista-pase').hidden = false;
  if (document.activeElement === document.body || $('vista-form').contains(document.activeElement)) $('titulo-pase').focus({ preventScroll: true });
}

// ---------------------------------------------------------------
// Descargar y compartir
// ---------------------------------------------------------------
const nombreDeArchivo = () => nombreArchivo(actual.p.apellido, actual.p.nombre);

async function descargarPng() {
  descargarBlob(await canvasAPng(actual.canvas), nombreDeArchivo() + '.png');
}

function descargarPdf() {
  descargarBlob(canvasAPdf(actual.canvas, ANCHO, actual.alto), nombreDeArchivo() + '.pdf');
}

/** Menú nativo de compartir si existe; si no, copia el enlace. */
async function compartir() {
  const url = location.href.split(/[?#]/)[0];
  const texto = t('pase.compartir_texto');
  try {
    if (navigator.share) {
      const archivo = new File([await canvasAPng(actual.canvas)], nombreDeArchivo() + '.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) await navigator.share({ files: [archivo], title: texto, text: texto });
      else await navigator.share({ title: texto, text: texto, url });
      return;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return; // la persona cerró el menú
  }
  try {
    await navigator.clipboard.writeText(url);
    $('estado-accion').textContent = t('pase.enlace_copiado');
  } catch {
    $('estado-accion').textContent = url; // último recurso: mostrar el enlace
  }
}

// ---------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------
$('form-dni').addEventListener('submit', consultar);
$('btn-png').addEventListener('click', descargarPng);
$('btn-pdf').addEventListener('click', descargarPdf);
$('btn-compartir').addEventListener('click', compartir);
$('btn-otro').addEventListener('click', () => {
  actual = null;
  $('vista-pase').hidden = true;
  $('vista-form').hidden = false;
  $('estado-accion').textContent = '';
  $('dni').value = '';
  $('dni').focus();
});
// Al cambiar de idioma, la tarjeta se vuelve a dibujar (cambia "Número ID" y el texto del QR).
alCambiarIdioma(() => {
  if (actual) mostrarPase(actual.p);
  errorDni('');
  ocultarAviso();
});

cargarDatos();
