// =============================================================
// Panel de administración.
//
// OJO sobre la "seguridad": esta página no tiene servidor, así que no hay un
// login real. Lo que protege los datos es el TOKEN de GitHub: sin él, nadie puede
// escribir en el repositorio, aunque abra esta página. Ver LEEME.md.
// =============================================================

import { iniciarI18n, t } from './i18n.js';
import {
  ajustesEfectivos, guardarAjustes, olvidarToken, tokenEnmascarado, datosFaltantes,
  probarConexion, ErrorGithub
} from './github.js';
import {
  estado, bus, vista, cargarBorrador, aplicarBorrador, descartarBorrador, hayCambiosSinSubir,
  cargarServidor, subirCambios, esCambioLocal, fotoDe, participanteDe,
  guardarParticipanteLocal, guardarParticipantesLocal, borrarParticipanteLocal,
  fijarFotosLocal, fijarCatalogosLocal, fijarConfigLocal
} from './almacen.js';
import { renderizarPase } from './tarjeta.js';
import { CONFIG } from './config.js';
import {
  normalizarDni, dniValido, sinTildes, analizarLinkedin, iniciales, h, horaHHMM, descargarBlob
} from './util.js';

iniciarI18n({ fijo: 'es' });
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------
// Avisos, diálogos y estado
// ---------------------------------------------------------------

function aviso(texto, ms = 4000) {
  const n = h('div', { class: 'toast', role: 'status' }, texto);
  document.body.append(n);
  setTimeout(() => n.remove(), ms);
}

/** Pregunta Sí/No con un diálogo propio. Devuelve una promesa con true/false. */
function confirmar({ titulo, texto, si = 'Confirmar', no = 'Cancelar', peligro = false, extra = null }) {
  return new Promise(resolve => {
    const dlg = h('dialog', { 'aria-label': titulo });
    const cerrar = valor => { dlg.close(); dlg.remove(); resolve(valor); };
    dlg.append(
      h('h2', {}, titulo), h('p', {}, texto), extra,
      h('div', { class: 'botonera' },
        h('button', { type: 'button', class: 'btn btn-secundario', onclick: () => cerrar(false) }, no),
        h('button', { type: 'button', class: 'btn ' + (peligro ? 'btn-peligro' : 'btn-primario'), onclick: () => cerrar(true) }, si)));
    dlg.addEventListener('cancel', e => { e.preventDefault(); cerrar(false); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

let estadoTransitorio = null; // { tipo: 'subiendo'|'ok'|'error', texto }
let subiendo = false;
let cargaOk = false;          // ¿se pudo leer el servidor? (si no, no se permite guardar)

function renderEstado() {
  const a = ajustesEfectivos();
  let tipo, texto;
  if (estadoTransitorio) ({ tipo, texto } = estadoTransitorio);
  else if (hayCambiosSinSubir()) { tipo = 'local'; texto = 'Cambios guardados en este equipo'; }
  else if (!a.token) { tipo = 'lectura'; texto = 'Modo lectura'; }
  else { tipo = 'lectura'; texto = 'Sin cambios pendientes'; }
  $('estado').className = 'estado ' + tipo;
  $('estado').textContent = texto;

  $('aviso-lectura').hidden = !!a.token;
  const hay = hayCambiosSinSubir();
  $('btn-guardar').classList.toggle('destacado', hay && !subiendo);
  $('btn-guardar').disabled = subiendo;
  $('btn-guardar').textContent = subiendo ? 'Subiendo…' : 'Guardar (git)';
}

function mostrarError(e, extra = null) {
  const caja = $('aviso-error');
  const texto = e.codigo === 'cuota'
    ? 'El borrador de este equipo está lleno (las fotos ocupan mucho). Usá «Guardar (git)» para subir lo que ya cargaste y seguí con el resto.'
    : t('err.' + (e instanceof ErrorGithub ? e.codigo : 'otro'));
  caja.replaceChildren(texto);
  if (e.codigo === 'conflicto') {
    caja.append(h('br'), h('button', { type: 'button', class: 'btn btn-secundario btn-chico', onclick: recargar }, 'Recargar datos del servidor'));
  }
  if (extra) caja.append(extra);
  caja.hidden = false;
}
const ocultarError = () => { $('aviso-error').hidden = true; };

// ---------------------------------------------------------------
// Ajustes de GitHub (panel de configuración + token)
// ---------------------------------------------------------------

function abrirAjustes(motivo = '') {
  const a = ajustesEfectivos();
  $('aj-usuario').value = a.usuario;
  $('aj-repo').value = a.repo;
  $('aj-rama').value = a.rama;
  $('aj-ruta').value = a.ruta;
  $('aj-token').value = ''; // el token guardado NUNCA se vuelve a mostrar en el campo
  $('aj-mensaje').textContent = '';
  $('ajustes-motivo').textContent = motivo;
  $('ajustes-motivo').hidden = !motivo;
  pintarEstadoToken();
  $('dlg-ajustes').showModal();
}

function pintarEstadoToken() {
  const a = ajustesEfectivos();
  $('aj-token-estado').textContent = a.token
    ? `Hay un token guardado en este navegador (${tokenEnmascarado(a.token)}). Dejá el campo vacío para conservarlo.`
    : 'Todavía no hay un token guardado. Se guarda solo en este navegador.';
}

/** Ajustes tal como están en el formulario (sin guardarlos todavía). */
function ajustesDelFormulario() {
  const g = ajustesEfectivos();
  return {
    usuario: $('aj-usuario').value.trim(),
    repo: $('aj-repo').value.trim(),
    rama: $('aj-rama').value.trim() || 'data',
    ruta: $('aj-ruta').value.trim() || 'data/datos.json',
    token: $('aj-token').value.trim() || g.token
  };
}

$('aj-probar').addEventListener('click', async () => {
  const a = ajustesDelFormulario();
  if (!a.usuario || !a.repo) { $('aj-mensaje').textContent = 'Completá usuario y repositorio.'; return; }
  $('aj-mensaje').textContent = 'Probando…';
  try {
    const r = await probarConexion(a);
    $('aj-mensaje').textContent = r.escritura === false
      ? 'El repositorio existe, pero el token NO tiene permiso de escritura.'
      : a.token ? 'Conexión correcta.' : 'El repositorio existe. Falta cargar el token para poder guardar.';
  } catch (e) {
    $('aj-mensaje').textContent = t('err.' + (e.codigo || 'otro'));
  }
});

$('aj-olvidar').addEventListener('click', () => {
  olvidarToken(); // borra solo el token; ni los otros ajustes ni los datos
  $('aj-token').value = '';
  pintarEstadoToken();
  $('aj-mensaje').textContent = 'Token olvidado. Los datos y el borrador no se tocaron.';
  renderEstado();
});

$('aj-cerrar').addEventListener('click', () => $('dlg-ajustes').close());

$('form-ajustes').addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ajustesDelFormulario();
  guardarAjustes({ usuario: f.usuario, repo: f.repo, rama: f.rama, ruta: f.ruta, token: f.token });
  $('aj-token').value = ''; // el token no se queda en el campo
  $('dlg-ajustes').close();
  renderEstado();
  ocultarError();
  await recargar();
});

// ---------------------------------------------------------------
// Cargar del servidor y borrador
// ---------------------------------------------------------------

async function recargar() {
  ocultarError();
  try {
    const a = ajustesEfectivos();
    if (!a.usuario || !a.repo) throw new ErrorGithub('sin_repo'); // no se pudo deducir de la URL (por ejemplo, probando en local)
    await cargarServidor();
    cargaOk = true;
    if (!estado.existe) aviso('Todavía no existe el archivo de datos: se creará con el primer «Guardar (git)».', 6000);
  } catch (e) {
    cargaOk = false;
    mostrarError(e);
  }
  renderTodo();
}

function resumenBorrador(b) {
  const np = Object.keys(b.participantes).length;
  const nf = Object.values(b.fotos).filter(Boolean).length;
  const partes = [];
  if (np) partes.push(`${np} participante${np === 1 ? '' : 's'}`);
  if (nf) partes.push(`${nf} foto${nf === 1 ? '' : 's'}`);
  if (b.catalogos) partes.push('catálogos');
  if (b.config) partes.push('configuración');
  return `Guardados en este equipo el ${new Date(b.ts).toLocaleString('es-AR')}: ${partes.join(', ')}.`;
}

/** Al abrir: si hay un borrador, la persona decide si lo recupera o lo descarta. Sin borrador, no se pregunta nada. */
function preguntarBorrador() {
  return new Promise(resolve => {
    const dlg = $('dlg-borrador');
    $('borrador-detalle').textContent = resumenBorrador(estado.borrador);
    const fin = accion => { dlg.close(); accion(); renderTodo(); resolve(); };
    $('borrador-recuperar').onclick = () => fin(aplicarBorrador);
    $('borrador-descartar').onclick = () => fin(descartarBorrador);
    dlg.addEventListener('cancel', e => e.preventDefault(), { once: true }); // no se puede cerrar sin elegir
    dlg.showModal();
  });
}

// ---------------------------------------------------------------
// Guardar (git): LO ÚNICO que sube datos y genera un commit
// ---------------------------------------------------------------

async function guardarGit() {
  ocultarError();
  const a = ajustesEfectivos();
  const falta = datosFaltantes(a);
  // El panel de ajustes se abre solo cuando falta algún dato (o si el commit falla por la configuración).
  if (falta.length) {
    abrirAjustes(`Para guardar falta: ${falta.join(', ')}.`);
    return;
  }
  if (!cargaOk) { mostrarError(new ErrorGithub('no_encontrado')); abrirAjustes('No se pudieron leer los datos del servidor. Revisá la configuración.'); return; }
  if (!hayCambiosSinSubir() && estado.existe) { aviso('No hay cambios para subir.'); return; }

  subiendo = true;
  estadoTransitorio = { tipo: 'subiendo', texto: 'Subiendo…' };
  renderEstado();
  try {
    await subirCambios(); // si sale bien, se borra el borrador
    estadoTransitorio = { tipo: 'ok', texto: `Subido a las ${horaHHMM()}` };
  } catch (e) {
    // Ante cualquier error el borrador se conserva intacto en el localStorage.
    const msg = t('err.' + (e instanceof ErrorGithub ? e.codigo : 'otro'));
    estadoTransitorio = { tipo: 'error', texto: 'Error: ' + msg.split('.')[0] };
    mostrarError(e);
    if (['auth', 'permiso', 'no_encontrado'].includes(e.codigo)) abrirAjustes(msg);
  } finally {
    subiendo = false;
    renderEstado();
    renderTodo(false);
  }
}

// Al cerrar la pestaña con un borrador sin subir, el navegador avisa.
window.addEventListener('beforeunload', ev => {
  if (hayCambiosSinSubir()) { ev.preventDefault(); ev.returnValue = ''; }
});

// ---------------------------------------------------------------
// Pestañas
// ---------------------------------------------------------------
let pestana = 'participantes';

function irAPestana(nombre) {
  pestana = nombre;
  for (const b of document.querySelectorAll('.pestanas button')) b.setAttribute('aria-selected', String(b.dataset.tab === nombre));
  for (const s of document.querySelectorAll('[role=tabpanel]')) s.hidden = s.id !== 'tab-' + nombre;
  renderTodo();
}
for (const b of document.querySelectorAll('.pestanas button')) b.addEventListener('click', () => irAPestana(b.dataset.tab));

function renderTodo(completo = true) {
  renderEstado();
  if (pestana === 'participantes') renderParticipantes();
  if (pestana === 'fotos') renderSinFoto();
  if (completo && pestana === 'catalogos') renderCatalogos();
  if (completo && pestana === 'config') renderConfig();
}

bus.addEventListener('cambio', () => {
  // Un estado "Subido…" o de error se reemplaza apenas hay un cambio nuevo.
  if (estadoTransitorio && estadoTransitorio.tipo !== 'subiendo' && hayCambiosSinSubir()) estadoTransitorio = null;
  renderTodo(false);
});

// ---------------------------------------------------------------
// Participantes
// ---------------------------------------------------------------
const nombreCat = (lista, id) => (lista.find(x => x.id === id)?.es) || id || '';

function miniatura(p) {
  const url = fotoDe(p);
  return url
    ? h('img', { class: 'foto-redonda chico', src: url, alt: '', loading: 'lazy', width: 40, height: 40 })
    : h('div', { class: 'avatar chico', 'aria-hidden': 'true', style: 'background:linear-gradient(135deg,var(--c-franja-1),var(--c-violeta))' }, iniciales(p.nombre, p.apellido));
}

function renderParticipantes() {
  const datos = vista();
  const q = sinTildes($('p-buscar').value);
  const lista = datos.participantes
    .filter(p => !q || sinTildes(`${p.nombre} ${p.apellido} ${p.dni} ${p.empresa} ${p.cargo}`).includes(q))
    .sort((a, b) => a.apellido.localeCompare(b.apellido, 'es', { sensitivity: 'base' }) || a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
  $('p-contador').textContent = `${lista.length} de ${datos.participantes.length} participantes`;
  $('p-tabla').replaceChildren(...lista.map(p => h('tr', {},
    h('td', {}, miniatura(p)),
    h('td', {}, `${p.apellido}, ${p.nombre}`, esCambioLocal(p.dni) && h('span', { class: 'insignia' }, 'sin subir')),
    h('td', {}, p.dni),
    h('td', {}, p.cargo),
    h('td', {}, p.empresa),
    h('td', {}, nombreCat(datos.catalogos.perfiles, p.perfil)),
    h('td', {}, nombreCat(datos.catalogos.industrias, p.industria)),
    h('td', {}, analizarLinkedin(p.linkedin).ok ? '✓' : '—'),
    h('td', { class: 'acciones' },
      h('button', { type: 'button', class: 'btn btn-secundario btn-chico', onclick: () => abrirFormulario(p) }, 'Editar'), ' ',
      h('button', { type: 'button', class: 'btn btn-secundario btn-chico', onclick: () => vistaPrevia(p) }, 'Vista previa'), ' ',
      h('button', { type: 'button', class: 'btn btn-peligro btn-chico', onclick: () => borrarParticipante(p) }, 'Borrar')))));
}
$('p-buscar').addEventListener('input', renderParticipantes);
$('p-nuevo').addEventListener('click', () => abrirFormulario(null));

async function borrarParticipante(p) {
  const si = await confirmar({ titulo: 'Borrar participante', texto: `¿Borrar a ${p.nombre} ${p.apellido} (DNI ${p.dni})? Se quita en el borrador; se elimina de GitHub recién cuando uses «Guardar (git)».`, si: 'Borrar', peligro: true });
  if (si) alGuardar(() => borrarParticipanteLocal(p.dni));
}

/** Ejecuta un cambio local y avisa si el borrador no entra en el localStorage. */
function alGuardar(fn) {
  try { fn(); return true; } catch (e) { mostrarError(e); return false; }
}

// ----- Vista previa -----
async function vistaPrevia(p) {
  const r = await renderizarPase({ participante: p, fotoUrl: fotoDe(p), etiquetaId: t('pase.id'), textoQr: t('pase.qr_texto'), escala: 2 });
  r.canvas.style.cssText = 'width:min(100%,340px);height:auto;border-radius:18px';
  $('previa-lienzo').replaceChildren(r.canvas);
  $('dlg-previa').showModal();
}
$('previa-cerrar').addEventListener('click', () => $('dlg-previa').close());

// ----- Formulario de alta / edición -----
let editando = null;      // participante que se edita (null = nuevo)
let fotoNueva = null;     // dataURL elegida en el formulario
let quitarFoto = false;

function llenarSelect(sel, lista, valor) {
  sel.replaceChildren(h('option', { value: '' }, '— elegí —'), ...lista.map(i => h('option', { value: i.id }, i.es)));
  sel.value = valor || '';
}

function pintarFotoForm() {
  const p = editando ? participanteDe(editando.dni) : null;
  const nombre = $('pf-nombre').value, apellido = $('pf-apellido').value;
  let url = fotoNueva || (!quitarFoto && p ? fotoDe(p) : null);
  $('pf-foto-vista').replaceChildren(url
    ? h('img', { class: 'foto-redonda', src: url, alt: 'Foto actual' })
    : h('div', { class: 'avatar', 'aria-hidden': 'true', style: 'background:linear-gradient(135deg,var(--c-franja-1),var(--c-violeta))' }, iniciales(nombre, apellido) || '?'));
  $('pf-foto-quitar').hidden = !url;
}

function abrirFormulario(p) {
  editando = p;
  fotoNueva = null;
  quitarFoto = false;
  const cat = vista().catalogos;
  $('dlg-p-titulo').textContent = p ? `Editar a ${p.nombre} ${p.apellido}` : 'Nuevo participante';
  $('pf-nombre').value = p?.nombre || '';
  $('pf-apellido').value = p?.apellido || '';
  $('pf-dni').value = p?.dni || '';
  $('pf-dni').readOnly = !!p;
  $('pf-dni-ayuda').textContent = p ? 'El DNI no se puede cambiar: para eso, borrá el participante y creá uno nuevo.' : '7 u 8 números, con o sin puntos.';
  $('pf-cargo').value = p?.cargo || '';
  $('pf-empresa').value = p?.empresa || '';
  $('pf-linkedin').value = p?.linkedin || '';
  llenarSelect($('pf-perfil'), cat.perfiles, p?.perfil);
  llenarSelect($('pf-industria'), cat.industrias, p?.industria);
  $('pf-foto').value = '';
  $('pf-error').hidden = true;
  pintarFotoForm();
  $('dlg-participante').showModal();
}

$('pf-cancelar').addEventListener('click', () => $('dlg-participante').close());
$('pf-foto').addEventListener('change', async ev => {
  const f = ev.target.files[0];
  if (!f) return;
  try { fotoNueva = await procesarImagen(f); quitarFoto = false; } catch { fotoNueva = null; errorForm('No se pudo leer esa imagen.'); }
  pintarFotoForm();
});
$('pf-foto-quitar').addEventListener('click', () => { fotoNueva = null; quitarFoto = true; $('pf-foto').value = ''; pintarFotoForm(); });

function errorForm(texto) {
  $('pf-error').textContent = texto;
  $('pf-error').hidden = !texto;
}

$('form-participante').addEventListener('submit', ev => {
  ev.preventDefault();
  const v = id => $(id).value.trim();
  const dni = normalizarDni(v('pf-dni'));
  const ln = analizarLinkedin(v('pf-linkedin'));
  if (!v('pf-nombre') || !v('pf-apellido') || !v('pf-cargo') || !v('pf-empresa')) return errorForm('Completá nombre, apellido, cargo y empresa.');
  if (!dniValido(dni)) return errorForm('El DNI debe tener 7 u 8 números.');
  if (!editando && participanteDe(dni)) return errorForm('Ya existe un participante con ese DNI.');
  if (!v('pf-perfil') || !v('pf-industria')) return errorForm('Elegí el perfil y la industria.');
  if (v('pf-linkedin') && !ln.ok) return errorForm('El LinkedIn tiene que ser una URL de linkedin.com.');

  const previo = participanteDe(dni);
  const p = {
    dni, nombre: v('pf-nombre'), apellido: v('pf-apellido'), cargo: v('pf-cargo'), empresa: v('pf-empresa'),
    perfil: v('pf-perfil'), industria: v('pf-industria'), linkedin: ln.ok ? ln.url : ''
  };
  if (previo?.foto) { p.foto = previo.foto; p.fotoV = previo.fotoV; }
  const ok = alGuardar(() => {
    guardarParticipanteLocal(p);
    if (fotoNueva) fijarFotosLocal([[dni, fotoNueva]]);
    else if (quitarFoto && previo?.foto) fijarFotosLocal([[dni, null]]);
  });
  if (ok) $('dlg-participante').close();
});

// ----- Exportar CSV -----
const COLUMNAS = ['nombre', 'apellido', 'dni', 'cargo', 'empresa', 'perfil', 'industria', 'linkedin'];
const ENCABEZADOS = ['Nombre', 'Apellido', 'DNI', 'Rol / cargo', 'Empresa', 'Perfil', 'Industria', 'LinkedIn', 'Email'];

function aCsv(filas) {
  const celda = x => { const s = String(x ?? ''); return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  // BOM + ";" para que Excel en español lo abra bien (con tildes y columnas separadas).
  return '﻿' + filas.map(f => f.map(celda).join(';')).join('\r\n');
}

$('p-exportar').addEventListener('click', () => {
  const d = vista();
  const filas = [ENCABEZADOS, ...d.participantes.map(p => [
    p.nombre, p.apellido, p.dni, p.cargo, p.empresa,
    nombreCat(d.catalogos.perfiles, p.perfil), nombreCat(d.catalogos.industrias, p.industria), p.linkedin, ''])];
  descargarBlob(new Blob([aCsv(filas)], { type: 'text/csv;charset=utf-8' }), 'participantes.csv');
});

$('i-plantilla').addEventListener('click', () => {
  const d = vista();
  const filas = [ENCABEZADOS, ['Ana', 'Pérez', '30123456', 'Gerenta de Producto', 'Ejemplo S.A.', d.catalogos.perfiles[0].es, d.catalogos.industrias[0].es, 'https://www.linkedin.com/in/ana-perez', 'ana@ejemplo.com']];
  descargarBlob(new Blob([aCsv(filas)], { type: 'text/csv;charset=utf-8' }), 'plantilla-participantes.csv');
});

// ---------------------------------------------------------------
// Importar CSV / Excel
// ---------------------------------------------------------------
const ALIAS = {
  nombre: ['nombre', 'nombres', 'name', 'first name'],
  apellido: ['apellido', 'apellidos', 'last name', 'surname'],
  dni: ['dni', 'documento', 'numero id', 'numero de documento'],
  cargo: ['rol / cargo', 'rol/cargo', 'rol', 'cargo', 'puesto', 'role'],
  empresa: ['empresa', 'organizacion', 'company'],
  perfil: ['perfil', 'profile'],
  industria: ['industria', 'sector', 'industry'],
  linkedin: ['linkedin', 'linkedin url', 'url linkedin', 'url de linkedin'],
  email: ['email', 'e-mail', 'correo', 'mail', 'correo electronico']
};
const normEnc = s => sinTildes(s).replace(/[^a-z0-9/ ]/g, '').replace(/\s+/g, ' ').trim();

/** Lector de CSV simple: comillas, saltos de línea dentro de comillas y separador ; , o tabulación. */
function parsearCsv(texto) {
  texto = texto.replace(/^﻿/, '');
  const primera = texto.split(/\r?\n/)[0] || '';
  const sep = [';', '\t', ','].map(s => [s, primera.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const filas = [];
  let fila = [], campo = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      filas.push(fila); fila = [];
    } else campo += c;
  }
  if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}

function decodificar(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch { return new TextDecoder('windows-1252').decode(buffer); } // CSV viejos de Excel
}

/** La librería de Excel (SheetJS) pesa ~400 KB: se carga solo si se sube un .xlsx. */
function cargarXlsx() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((ok, mal) => {
    const s = h('script', { src: 'vendor/xlsx.core.min.js' });
    s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar el lector de Excel.'));
    document.head.append(s);
  });
}

async function leerArchivo(archivo) {
  const buffer = await archivo.arrayBuffer();
  if (/\.xlsx?$/i.test(archivo.name)) {
    await cargarXlsx();
    const libro = window.XLSX.read(buffer, { type: 'array' });
    const hoja = libro.Sheets[libro.SheetNames[0]];
    return window.XLSX.utils.sheet_to_json(hoja, { header: 1, raw: false, defval: '' });
  }
  return parsearCsv(decodificar(buffer));
}

const buscarEnCatalogo = (lista, valor) => {
  const v = sinTildes(valor);
  return lista.find(i => sinTildes(i.id) === v || sinTildes(i.es) === v || sinTildes(i.en) === v);
};

/** Revisa cada fila y devuelve el informe (nada se guarda todavía). */
function validarFilas(filas) {
  const enc = (filas[0] || []).map(normEnc);
  const col = {};
  for (const [campo, alias] of Object.entries(ALIAS)) col[campo] = enc.findIndex(e => alias.map(normEnc).includes(e));
  const faltan = ['nombre', 'apellido', 'dni', 'cargo', 'empresa', 'perfil', 'industria'].filter(c => col[c] < 0);
  if (faltan.length) return { error: `Faltan columnas: ${faltan.join(', ')}.` };

  const cat = vista().catalogos;
  const vistos = new Set();
  const resultado = [];
  filas.slice(1).forEach((f, i) => {
    if (f.every(c => String(c).trim() === '')) return; // fila vacía
    const dato = campo => (col[campo] >= 0 ? String(f[col[campo]] ?? '').trim() : '');
    const errores = [], avisos = [];
    const dni = normalizarDni(dato('dni'));
    for (const [c, nombre] of [['nombre', 'Nombre'], ['apellido', 'Apellido'], ['cargo', 'Rol / cargo'], ['empresa', 'Empresa']]) if (!dato(c)) errores.push(`Falta ${nombre}`);
    if (!dniValido(dni)) errores.push('DNI inválido (7 u 8 números)');
    else if (vistos.has(dni)) errores.push('DNI duplicado en el archivo');
    const perfil = buscarEnCatalogo(cat.perfiles, dato('perfil'));
    const industria = buscarEnCatalogo(cat.industrias, dato('industria'));
    if (!perfil) errores.push(`Perfil «${dato('perfil')}» no está en el catálogo`);
    if (!industria) errores.push(`Industria «${dato('industria')}» no está en el catálogo`);
    const ln = analizarLinkedin(dato('linkedin'));
    if (!ln.ok) { if (dato('linkedin')) errores.push('LinkedIn inválido (debe ser linkedin.com)'); else avisos.push('Sin LinkedIn (la tarjeta saldrá sin QR)'); }
    if (dniValido(dni)) vistos.add(dni);

    const p = errores.length ? null : { dni, nombre: dato('nombre'), apellido: dato('apellido'), cargo: dato('cargo'), empresa: dato('empresa'), perfil: perfil.id, industria: industria.id, linkedin: ln.ok ? ln.url : '' };
    if (p && CONFIG.GUARDAR_EMAIL && col.email >= 0) p.email = dato('email');
    resultado.push({ fila: i + 2, dni, nombre: `${dato('nombre')} ${dato('apellido')}`.trim(), errores, avisos, p, existe: !!participanteDe(dni) });
  });
  return { filas: resultado };
}

$('i-archivo').addEventListener('change', async ev => {
  const archivo = ev.target.files[0];
  const caja = $('i-informe');
  if (!archivo) return;
  caja.textContent = 'Leyendo archivo…';
  try {
    const informe = validarFilas(await leerArchivo(archivo));
    if (informe.error) { caja.replaceChildren(h('div', { class: 'aviso error' }, informe.error)); return; }
    pintarInforme(informe.filas);
  } catch (e) {
    caja.replaceChildren(h('div', { class: 'aviso error' }, 'No se pudo leer el archivo: ' + e.message));
  }
});

function pintarInforme(filas) {
  const buenas = filas.filter(f => f.p);
  const nuevas = buenas.filter(f => !f.existe), existentes = buenas.filter(f => f.existe);
  const malas = filas.filter(f => !f.p);
  const duplicados = malas.filter(f => f.errores.some(e => e.includes('duplicado'))).length;
  const dato = (n, texto) => h('div', { class: 'dato' }, h('strong', {}, n), texto);

  const chkNuevos = h('input', { type: 'checkbox', checked: true });
  const chkExist = h('input', { type: 'checkbox', checked: true });
  const btn = h('button', { type: 'button', class: 'btn btn-primario' }, 'Aplicar al borrador');
  btn.addEventListener('click', () => {
    const lista = [
      ...(chkNuevos.checked ? nuevas : []), ...(chkExist.checked ? existentes : [])
    ].map(f => {
      const previo = participanteDe(f.p.dni);
      return previo?.foto ? { ...f.p, foto: previo.foto, fotoV: previo.fotoV } : f.p; // se conserva la foto
    });
    if (!lista.length) return aviso('No hay nada para aplicar con esas opciones.');
    if (alGuardar(() => guardarParticipantesLocal(lista))) {
      aviso(`${lista.length} participantes quedaron en el borrador. Subilos con «Guardar (git)».`, 6000);
      $('i-informe').replaceChildren(h('div', { class: 'aviso ok' }, `Listo: ${lista.length} participantes en el borrador. Revisalos en «Participantes» y usá «Guardar (git)».`));
      $('i-archivo').value = '';
    }
  });

  const problemas = filas.filter(f => f.errores.length || f.avisos.length);
  $('i-informe').replaceChildren(
    h('div', { class: 'resumen-import' },
      dato(filas.length, 'filas leídas'), dato(nuevas.length, 'nuevas'), dato(existentes.length, 'ya existentes'),
      dato(malas.length, 'con errores'), dato(duplicados, 'DNI duplicados')),
    problemas.length > 0 && h('div', { class: 'tabla-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Fila'), h('th', {}, 'DNI'), h('th', {}, 'Nombre'), h('th', {}, 'Detalle'))),
      h('tbody', {}, ...problemas.map(f => h('tr', {}, h('td', {}, f.fila), h('td', {}, f.dni), h('td', {}, f.nombre),
        h('td', { style: f.errores.length ? 'color:var(--c-error)' : '' }, [...f.errores, ...f.avisos].join(' · ')))))))
    ,
    h('div', { style: 'margin-top:1rem' },
      h('label', { class: 'checkbox-fila' }, chkNuevos, `Agregar los nuevos (${nuevas.length})`),
      h('label', { class: 'checkbox-fila' }, chkExist, `Actualizar los que ya existen por DNI (${existentes.length})`),
      h('p', { style: 'color:var(--c-texto-2);margin:.4rem 0 1rem' }, 'Las filas con errores se saltean. Nadie se borra con una importación.'),
      btn));
}

// ---------------------------------------------------------------
// Fotos
// ---------------------------------------------------------------

/**
 * Recorta la imagen a cuadrado y la achica (JPEG). Si el navegador sabe detectar
 * rostros (FaceDetector), centra el recorte en la cara; si no, usa el centro
 * (un poco hacia arriba en fotos verticales, donde suele estar la cabeza).
 */
async function procesarImagen(archivo) {
  const bmp = await createImageBitmap(archivo);
  const min = Math.min(bmp.width, bmp.height);
  let lado = min;
  let sx = (bmp.width - lado) / 2;
  let sy = bmp.height > bmp.width ? (bmp.height - lado) * 0.25 : (bmp.height - lado) / 2;
  if ('FaceDetector' in window) {
    try {
      const [cara] = await new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }).detect(bmp);
      if (cara) {
        const b = cara.boundingBox;
        lado = Math.min(Math.max(b.width, b.height) * 2.6, min);
        sx = Math.min(Math.max(b.x + b.width / 2 - lado / 2, 0), bmp.width - lado);
        sy = Math.min(Math.max(b.y + b.height / 2 - lado / 2, 0), bmp.height - lado);
      }
    } catch { /* sin detector: recorte centrado */ }
  }
  const L = CONFIG.FOTO_LADO_PX;
  const c = document.createElement('canvas');
  c.width = c.height = L;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; // los PNG con transparencia quedan sobre blanco
  ctx.fillRect(0, 0, L, L);
  ctx.drawImage(bmp, sx, sy, lado, lado, 0, 0, L, L);
  bmp.close?.();
  return c.toDataURL('image/jpeg', CONFIG.FOTO_CALIDAD_JPEG);
}

$('f-archivos').addEventListener('change', async ev => {
  const archivos = [...ev.target.files];
  const informe = $('f-informe');
  const asociadas = [], sinParticipante = [], conError = [];
  let lote = [];
  let detenido = false;
  const volcar = () => {
    if (!lote.length) return true;
    const ok = alGuardar(() => fijarFotosLocal(lote)); // se escribe el borrador de a tandas, no foto por foto
    lote = [];
    return ok;
  };
  for (const [i, f] of archivos.entries()) {
    informe.textContent = `Procesando ${i + 1} de ${archivos.length}…`;
    const dni = normalizarDni(f.name.replace(/\.[^.]+$/, ''));
    if (!participanteDe(dni)) { sinParticipante.push(f.name); continue; }
    try {
      lote.push([dni, await procesarImagen(f)]);
      asociadas.push(`${participanteDe(dni).apellido}, ${participanteDe(dni).nombre}`);
    } catch { conError.push(f.name); }
    if (lote.length >= 20 && !volcar()) { detenido = true; break; }
  }
  if (!detenido) volcar();
  ev.target.value = '';
  const lista = (titulo, items, color) => items.length ? h('details', { style: 'margin:.4rem 0' }, h('summary', { style: color ? `color:${color}` : '' }, `${titulo}: ${items.length}`), h('p', { style: 'color:var(--c-texto-2)' }, items.join(', '))) : null;
  informe.replaceChildren(
    h('div', { class: 'aviso ' + (detenido ? 'error' : 'ok') }, detenido ? 'Se detuvo porque el borrador de este equipo se llenó. Subí con «Guardar (git)» y seguí con el resto.' : 'Listo. Las fotos quedaron en el borrador.'),
    lista('Fotos asociadas', asociadas), lista('Fotos sin participante (el nombre del archivo no coincide con ningún DNI)', sinParticipante, 'var(--c-error)'), lista('No se pudieron leer', conError, 'var(--c-error)'));
  renderSinFoto();
});

function renderSinFoto() {
  const sin = vista().participantes.filter(p => !fotoDe(p)).sort((a, b) => a.apellido.localeCompare(b.apellido, 'es'));
  $('f-sin-foto').replaceChildren(sin.length
    ? h('p', { style: 'color:var(--c-texto-2)' }, `${sin.length} sin foto (se les muestra un avatar con sus iniciales): `, sin.map(p => `${p.apellido}, ${p.nombre} (${p.dni})`).join(' · '))
    : h('p', {}, 'Todos los participantes tienen foto.'));
}

// ---------------------------------------------------------------
// Catálogos
// ---------------------------------------------------------------
let catEdit = null;

const slug = s => sinTildes(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'valor';

function renderCatalogos() {
  catEdit = structuredClone(vista().catalogos);
  pintarCatalogo('perfiles', 'c-perfiles', 'perfil');
  pintarCatalogo('industrias', 'c-industrias', 'industria');
}

function pintarCatalogo(clave, contenedor, campoParticipante) {
  $(contenedor).replaceChildren(...catEdit[clave].map(item => {
    const entrada = (idioma, etiqueta) => {
      const i = h('input', { type: 'text', value: item[idioma], 'aria-label': `${etiqueta} (${idioma.toUpperCase()})` });
      i.addEventListener('change', () => {
        item[idioma] = i.value.trim() || item[idioma];
        i.value = item[idioma];
        alGuardar(() => fijarCatalogosLocal(catEdit));
      });
      return i;
    };
    return h('div', { class: 'catalogo-fila' },
      entrada('es', 'Español'), entrada('en', 'Inglés'),
      h('button', { type: 'button', class: 'btn btn-peligro btn-chico', onclick: () => borrarDeCatalogo(clave, contenedor, campoParticipante, item) }, 'Borrar'),
      h('small', {}, `id: ${item.id} · en uso: ${vista().participantes.filter(p => p[campoParticipante] === item.id).length}`));
  }));
}

async function borrarDeCatalogo(clave, contenedor, campo, item) {
  if (catEdit[clave].length <= 1) return aviso('Tiene que quedar al menos un valor.');
  const enUso = vista().participantes.filter(p => p[campo] === item.id);
  let reemplazo = null;
  if (enUso.length) {
    const sel = h('select', { 'aria-label': 'Reasignar a' }, ...catEdit[clave].filter(i => i.id !== item.id).map(i => h('option', { value: i.id }, i.es)));
    const si = await confirmar({
      titulo: 'Valor en uso', texto: `«${item.es}» lo usan ${enUso.length} participante(s). Elegí a qué valor reasignarlos:`, si: 'Reasignar y borrar', peligro: true, extra: sel
    });
    if (!si) return;
    reemplazo = sel.value;
  } else if (!(await confirmar({ titulo: 'Borrar valor', texto: `¿Borrar «${item.es}»?`, si: 'Borrar', peligro: true }))) return;

  catEdit[clave] = catEdit[clave].filter(i => i.id !== item.id);
  alGuardar(() => {
    if (reemplazo) guardarParticipantesLocal(enUso.map(p => ({ ...p, [campo]: reemplazo })));
    fijarCatalogosLocal(catEdit);
  });
  renderCatalogos();
}

function agregarACatalogo(clave, contenedor, campo, textoEs, textoEn) {
  let id = slug(textoEs), n = 2;
  while (catEdit[clave].some(i => i.id === id)) id = `${slug(textoEs)}-${n++}`;
  catEdit[clave].push({ id, es: textoEs, en: textoEn });
  alGuardar(() => fijarCatalogosLocal(catEdit));
  pintarCatalogo(clave, contenedor, campo);
}
$('c-add-perfil').addEventListener('click', () => agregarACatalogo('perfiles', 'c-perfiles', 'perfil', 'Nuevo perfil', 'New profile'));
$('c-add-industria').addEventListener('click', () => agregarACatalogo('industrias', 'c-industrias', 'industria', 'Nueva industria', 'New industry'));

// ---------------------------------------------------------------
// Configuración de la agenda y textos
// ---------------------------------------------------------------
const aLocalInput = iso => {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return '';
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

function renderConfig() {
  const c = vista().config;
  $('cfg-activa').checked = !!c.agendaActiva;
  $('cfg-apertura').value = aLocalInput(c.agendaApertura);
  $('cfg-cerrada-es').value = c.mensajeAgendaCerrada?.es || '';
  $('cfg-cerrada-en').value = c.mensajeAgendaCerrada?.en || '';
  $('cfg-contacto-es').value = c.mensajeContacto?.es || '';
  $('cfg-contacto-en').value = c.mensajeContacto?.en || '';
}

function guardarConfigDelFormulario() {
  const apertura = $('cfg-apertura').value;
  alGuardar(() => fijarConfigLocal({
    agendaActiva: $('cfg-activa').checked,
    agendaApertura: apertura ? new Date(apertura).toISOString() : '',
    mensajeAgendaCerrada: { es: $('cfg-cerrada-es').value.trim(), en: $('cfg-cerrada-en').value.trim() },
    mensajeContacto: { es: $('cfg-contacto-es').value.trim(), en: $('cfg-contacto-en').value.trim() }
  }));
}
for (const id of ['cfg-activa', 'cfg-apertura', 'cfg-cerrada-es', 'cfg-cerrada-en', 'cfg-contacto-es', 'cfg-contacto-en']) $(id).addEventListener('change', guardarConfigDelFormulario);

// ---------------------------------------------------------------
// Cierre de sesión por inactividad (se olvida el token; el borrador queda)
// ---------------------------------------------------------------
let relojInactividad;
function reiniciarInactividad() {
  if (!CONFIG.ADMIN_INACTIVIDAD_MIN) return;
  clearTimeout(relojInactividad);
  relojInactividad = setTimeout(() => {
    if (ajustesEfectivos().token) {
      olvidarToken();
      renderEstado();
      aviso('Se cerró la sesión por inactividad: se olvidó el token. Tus cambios sin subir siguen guardados en este equipo.', 8000);
    }
  }, CONFIG.ADMIN_INACTIVIDAD_MIN * 60000);
}
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, reiniciarInactividad, { passive: true });

// ---------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------
$('btn-guardar').addEventListener('click', guardarGit);
$('btn-ajustes').addEventListener('click', () => abrirAjustes());
$('btn-recargar').addEventListener('click', recargar);

(async function iniciar() {
  cargarBorrador();           // ¿hay cambios sin subir de una sesión anterior?
  renderEstado();
  await recargar();           // lee SIEMPRE el servidor (sin token si no hay)
  if (estado.borrador && !estado.aplicado) await preguntarBorrador();
  reiniciarInactividad();
})();
