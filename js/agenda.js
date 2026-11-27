// =============================================================
// Página "Agenda de participantes": búsqueda + filtros por perfil e industria.
// Es pública: lee por la API de GitHub sin token. Nunca muestra DNI ni email.
// =============================================================

import { iniciarI18n, t, etiqueta, alCambiarIdioma } from './i18n.js';
import { ajustesEfectivos, ErrorGithub } from './github.js';
import { cargarServidor, vista, fotoDe } from './almacen.js';
import { sinTildes, analizarLinkedin, iniciales, hashTexto, h } from './util.js';
import { CONFIG } from './config.js';

const $ = id => document.getElementById(id);

// Filtros actuales. Entre categorías distintas se aplica "Y"; dentro de una misma, "O".
const filtro = { q: '', perfiles: new Set(), industrias: new Set() };
let visibles = CONFIG.AGENDA_POR_PAGINA;
let participantes = [];            // ordenados por apellido
let eraAbierta = null;            // para detectar el momento en que se abre la agenda
const textoBuscable = new Map();   // dni -> "nombre apellido empresa cargo" sin tildes

iniciarI18n();

// ---------------------------------------------------------------
// Carga
// ---------------------------------------------------------------
async function cargar() {
  $('aviso').hidden = true;
  $('cargando').hidden = false;
  const a = ajustesEfectivos();
  try {
    if (!a.usuario || !a.repo) throw new ErrorGithub('sin_repo');
    await cargarServidor();
  } catch (e) {
    $('cargando').hidden = true;
    const caja = $('aviso');
    caja.replaceChildren(t('err.' + (e instanceof ErrorGithub ? e.codigo : 'otro')), h('br'),
      h('button', { type: 'button', class: 'btn btn-secundario btn-chico', onclick: cargar }, t('reintentar')));
    caja.hidden = false;
    return;
  }
  $('cargando').hidden = true;
  const datos = vista();
  participantes = [...datos.participantes].sort((x, y) =>
    x.apellido.localeCompare(y.apellido, 'es', { sensitivity: 'base' }) || x.nombre.localeCompare(y.nombre, 'es', { sensitivity: 'base' }));
  for (const p of participantes) textoBuscable.set(p.dni, sinTildes(`${p.nombre} ${p.apellido} ${p.empresa} ${p.cargo}`));
  leerUrl();
  mostrar();
}

/** ¿Ya se puede ver la agenda? Interruptor activo y, si hay, fecha/hora de apertura cumplida. */
function estaAbierta() {
  const c = vista().config;
  if (!c.agendaActiva) return false;
  const apertura = c.agendaApertura ? Date.parse(c.agendaApertura) : NaN;
  return isNaN(apertura) || Date.now() >= apertura;
}

function mostrar() {
  const c = vista().config;
  eraAbierta = estaAbierta();
  if (!eraAbierta) {
    $('contenido').hidden = true;
    $('cerrada').hidden = false;
    $('cerrada').textContent = etiqueta(c.mensajeAgendaCerrada) || t('agenda.cerrada');
    return;
  }
  $('cerrada').hidden = true;
  $('contenido').hidden = false;
  construirFiltros();
  dibujar();
}

// ---------------------------------------------------------------
// URL compartible: ?q=ana&perfil=emprendedor,tecnico&industria=salud
// ---------------------------------------------------------------
function leerUrl() {
  const p = new URLSearchParams(location.search);
  filtro.q = p.get('q') || '';
  filtro.perfiles = new Set((p.get('perfil') || '').split(',').filter(Boolean));
  filtro.industrias = new Set((p.get('industria') || '').split(',').filter(Boolean));
  $('buscar').value = filtro.q;
}

function escribirUrl() {
  const p = new URLSearchParams();
  if (filtro.q) p.set('q', filtro.q);
  if (filtro.perfiles.size) p.set('perfil', [...filtro.perfiles].join(','));
  if (filtro.industrias.size) p.set('industria', [...filtro.industrias].join(','));
  const s = p.toString();
  history.replaceState(null, '', location.pathname + (s ? '?' + s : ''));
}

// ---------------------------------------------------------------
// Filtros
// ---------------------------------------------------------------
function construirFiltros() {
  const cat = vista().catalogos;
  const armar = (contenedor, titulo, lista, conjunto) => {
    contenedor.replaceChildren(h('legend', {}, titulo));
    for (const item of lista) {
      const check = h('input', { type: 'checkbox', value: item.id, checked: conjunto.has(item.id) || null });
      check.addEventListener('change', () => {
        if (check.checked) conjunto.add(item.id); else conjunto.delete(item.id);
        visibles = CONFIG.AGENDA_POR_PAGINA;
        dibujar();
      });
      contenedor.append(h('label', { class: 'checkbox-fila' }, check, etiqueta(item)));
    }
  };
  armar($('filtro-perfil'), t('agenda.perfil'), cat.perfiles, filtro.perfiles);
  armar($('filtro-industria'), t('agenda.industria'), cat.industrias, filtro.industrias);
}

function coincide(p) {
  if (filtro.perfiles.size && !filtro.perfiles.has(p.perfil)) return false;
  if (filtro.industrias.size && !filtro.industrias.has(p.industria)) return false;
  if (filtro.q) {
    const texto = textoBuscable.get(p.dni) || '';
    // Todas las palabras escritas tienen que aparecer (en cualquier orden).
    if (!sinTildes(filtro.q).split(/\s+/).filter(Boolean).every(w => texto.includes(w))) return false;
  }
  return true;
}

const nombreDe = (lista, id) => etiqueta(lista.find(x => x.id === id)) || id;

// ---------------------------------------------------------------
// Dibujo del listado
// ---------------------------------------------------------------
const FONDOS_AVATAR = [
  'linear-gradient(135deg, var(--c-franja-1), var(--c-violeta))',
  'linear-gradient(135deg, var(--c-franja-2), var(--c-violeta))',
  'linear-gradient(135deg, var(--c-franja-1), #0E7490)',
  'linear-gradient(135deg, #6D28D9, var(--c-franja-1))'
];

function avatar(p) {
  return h('div', { class: 'avatar', 'aria-hidden': 'true', style: `background:${FONDOS_AVATAR[hashTexto(p.dni) % FONDOS_AVATAR.length]}` }, iniciales(p.nombre, p.apellido));
}

function tarjeta(p, cat) {
  const url = fotoDe(p);
  let visual;
  if (url) {
    visual = h('img', { class: 'foto-redonda', src: url, alt: t('agenda.foto_de', { nombre: `${p.nombre} ${p.apellido}` }), width: 64, height: 64, loading: 'lazy', decoding: 'async' });
    visual.addEventListener('error', () => visual.replaceWith(avatar(p))); // si la foto no carga, se usa el avatar
  } else {
    visual = avatar(p);
  }
  const ln = analizarLinkedin(p.linkedin);
  const nombre = `${p.nombre} ${p.apellido}`;
  return h('article', { class: 'tarjeta-p' },
    visual,
    h('div', {},
      h('h3', {}, nombre),
      h('p', { class: 'cargo' }, p.cargo),
      h('p', { class: 'empresa' }, p.empresa),
      h('div', { class: 'etiquetas' },
        h('span', { class: 'etiqueta' }, nombreDe(cat.perfiles, p.perfil)),
        h('span', { class: 'etiqueta' }, nombreDe(cat.industrias, p.industria))),
      ln.ok && h('a', { class: 'btn btn-secundario btn-chico', href: ln.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': t('agenda.ver_linkedin_de', { nombre }) }, t('agenda.ver_linkedin'))));
}

function dibujar() {
  const cat = vista().catalogos;
  const lista = participantes.filter(coincide);
  const pagina = lista.slice(0, visibles);

  $('grilla').replaceChildren(...pagina.map(p => tarjeta(p, cat)));
  $('sin-resultados').hidden = lista.length > 0;
  if (!lista.length && !participantes.length) $('sin-resultados').querySelector('p').textContent = t('agenda.vacia');
  $('btn-mas').hidden = lista.length <= visibles;

  $('contador').textContent = t('agenda.resultados', { n: lista.length, total: participantes.length });
  $('anuncio').textContent = t('agenda.resultados_anuncio', { n: lista.length });

  // Etiquetas de filtros activos (cada una se quita con un toque)
  const activos = [
    ...[...filtro.perfiles].map(id => ({ id, conjunto: filtro.perfiles, nombre: nombreDe(cat.perfiles, id) })),
    ...[...filtro.industrias].map(id => ({ id, conjunto: filtro.industrias, nombre: nombreDe(cat.industrias, id) }))
  ];
  $('etiquetas-activas').replaceChildren(...activos.map(a => h('button', {
    type: 'button', class: 'chip', 'aria-label': t('agenda.quitar', { nombre: a.nombre }),
    onclick: () => { a.conjunto.delete(a.id); visibles = CONFIG.AGENDA_POR_PAGINA; construirFiltros(); dibujar(); }
  }, a.nombre)));

  const hayFiltros = activos.length > 0 || !!filtro.q;
  $('btn-limpiar').hidden = !hayFiltros;
  $('btn-filtros').textContent = activos.length ? t('agenda.filtros_activos', { n: activos.length }) : t('agenda.filtros');
  escribirUrl();
}

function limpiar() {
  filtro.q = '';
  filtro.perfiles.clear();
  filtro.industrias.clear();
  $('buscar').value = '';
  visibles = CONFIG.AGENDA_POR_PAGINA;
  construirFiltros();
  dibujar();
}

// ---------------------------------------------------------------
// Panel inferior de filtros (solo en celular/tablet; en escritorio es una barra lateral)
// ---------------------------------------------------------------
function panelFiltros(abrir) {
  $('panel-filtros').classList.toggle('abierto', abrir);
  $('velo').classList.toggle('abierto', abrir);
  $('btn-filtros').setAttribute('aria-expanded', String(abrir));
  if (abrir) $('panel-filtros').querySelector('input')?.focus();
  else if (document.activeElement && $('panel-filtros').contains(document.activeElement)) $('btn-filtros').focus();
}

// ---------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------
let espera;
$('buscar').addEventListener('input', e => {
  clearTimeout(espera);
  espera = setTimeout(() => { filtro.q = e.target.value.trim(); visibles = CONFIG.AGENDA_POR_PAGINA; dibujar(); }, 150); // se actualiza mientras se escribe
});
$('btn-limpiar').addEventListener('click', limpiar);
$('btn-limpiar-2').addEventListener('click', limpiar);
$('btn-mas').addEventListener('click', () => { visibles += CONFIG.AGENDA_POR_PAGINA; dibujar(); });
$('btn-filtros').addEventListener('click', () => panelFiltros(true));
$('btn-cerrar-filtros').addEventListener('click', () => panelFiltros(false));
$('btn-aplicar').addEventListener('click', () => panelFiltros(false));
$('velo').addEventListener('click', () => panelFiltros(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('panel-filtros').classList.contains('abierto')) panelFiltros(false); });

alCambiarIdioma(() => { if (participantes.length || vista().participantes.length) mostrar(); });
// Si llega la hora de apertura con la página abierta, se muestra la agenda sin recargar.
// (Solo se redibuja cuando cambia el estado abierta/cerrada, para no perder el foco ni el scroll.)
setInterval(() => {
  const ahora = estaAbierta();
  if (eraAbierta !== null && ahora !== eraAbierta) mostrar();
  eraAbierta = ahora;
}, 30000);

cargar();
