// =============================================================
// Tarjeta digital + código QR, dibujadas en un <canvas>.
//
// Por qué un canvas: se ve idéntica en cualquier celular y la MISMA imagen se
// usa para mostrarla, descargarla como PNG y armar el PDF (sin librerías ni
// servicios externos). Los colores se leen de las variables CSS (estilos.css).
// El QR lo genera la librería local vendor/qrcode.js (qrcode-generator, MIT).
// =============================================================

import { analizarLinkedin, iniciales, hashTexto } from './util.js';

// Medidas lógicas (px). Se dibuja con una escala mayor para que sea nítida.
export const ANCHO = 400;
export const ALTO_TARJETA = 700;           // la tarjeta (proporción ~4:7)
export const ALTO_CON_QR = 1020;           // tarjeta + QR debajo
const ANCHO_FRANJA = 88;                   // ~22% del ancho
const FOTO = { cx: ANCHO_FRANJA + (ANCHO - ANCHO_FRANJA) / 2, cy: 168, r: 98 };
const BOTON = { x: ANCHO_FRANJA + 20, y: 560, w: ANCHO - ANCHO_FRANJA - 40, h: 64 };

// ---------------------------------------------------------------
// Ayudas de dibujo
// ---------------------------------------------------------------

function paleta() {
  const css = getComputedStyle(document.documentElement);
  const v = (n, def) => css.getPropertyValue(n).trim() || def;
  return {
    fondo: v('--c-fondo', '#0B1026'), superficie: v('--c-superficie', '#121A3A'),
    franja1: v('--c-franja-1', '#2A3A8F'), franja2: v('--c-franja-2', '#4C5FD5'),
    cian: v('--c-cian', '#22D3EE'), violeta: v('--c-violeta', '#8B5CF6'),
    texto: v('--c-texto', '#FFFFFF'), texto2: v('--c-texto-2', '#A9B4D6'),
    fTitulo: v('--f-titulo', 'Montserrat, sans-serif'), fTexto: v('--f-texto', 'Inter, sans-serif')
  };
}

async function fuentesListas() {
  try {
    await Promise.all(['500', '700', '800'].map(w => document.fonts.load(`${w} 20px Montserrat`))
      .concat(['400', '600'].map(w => document.fonts.load(`${w} 16px Inter`))));
  } catch { /* si no cargan, se usan las del sistema */ }
}

function rectRedondeado(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// El interletrado se hace letra por letra para que funcione en todos los navegadores.
function medir(ctx, texto, espaciado) {
  let ancho = 0;
  const letras = [...texto];
  for (const l of letras) ancho += ctx.measureText(l).width;
  return ancho + espaciado * Math.max(0, letras.length - 1);
}

function escribir(ctx, texto, x, y, espaciado, alinear = 'center') {
  const total = medir(ctx, texto, espaciado);
  let cursor = alinear === 'center' ? x - total / 2 : alinear === 'right' ? x - total : x;
  ctx.textAlign = 'left';
  for (const l of [...texto]) {
    ctx.fillText(l, cursor, y);
    cursor += ctx.measureText(l).width + espaciado;
  }
}

/** Parte un texto en líneas que entren en maxAncho (corta palabras larguísimas por letras). */
function partirEnLineas(ctx, texto, maxAncho, espaciado) {
  const lineas = [];
  let actual = '';
  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    const prueba = actual ? actual + ' ' + palabra : palabra;
    if (medir(ctx, prueba, espaciado) <= maxAncho) { actual = prueba; continue; }
    if (actual) { lineas.push(actual); actual = ''; }
    if (medir(ctx, palabra, espaciado) <= maxAncho) { actual = palabra; continue; }
    for (const letra of [...palabra]) { // palabra más ancha que el espacio: se corta por letras
      if (medir(ctx, actual + letra, espaciado) > maxAncho && actual) { lineas.push(actual); actual = ''; }
      actual += letra;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/**
 * Ajusta un texto al ancho disponible: primero intenta una línea con el tamaño
 * máximo; si no entra, usa dos líneas, y después va achicando el tamaño de a poco.
 * Nunca corta ni superpone el texto.
 */
function ajustarTexto(ctx, texto, fuente, maxAncho, espaciado, tamMax, tamMin) {
  for (let tam = tamMax; tam >= 8; tam--) {
    ctx.font = fuente(tam);
    const lineas = partirEnLineas(ctx, texto, maxAncho, espaciado);
    if (lineas.length <= (tam >= tamMin ? 2 : 4)) return { lineas, tam };
  }
  ctx.font = fuente(8);
  return { lineas: partirEnLineas(ctx, texto, maxAncho, espaciado), tam: 8 };
}

function cargarImagen(url) {
  return new Promise(resolve => {
    const img = new Image();
    if (!url.startsWith('data:')) img.crossOrigin = 'anonymous'; // necesario para poder dibujarla en el canvas
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// ---------------------------------------------------------------
// QR (generado en el propio navegador; fondo claro, módulos oscuros, margen blanco)
// ---------------------------------------------------------------

function crearQr(texto) {
  const lib = window.qrcode;
  lib.stringToBytes = lib.stringToBytesFuncs['UTF-8'];
  const qr = lib(0, 'M'); // tamaño automático, corrección de errores media
  qr.addData(texto);
  qr.make();
  return qr;
}

function dibujarQr(ctx, escala, texto, x, y, lado, C) {
  const qr = crearQr(texto);
  const n = qr.getModuleCount();
  const margen = 24;                                   // "quiet zone": >= 4 módulos
  ctx.fillStyle = '#FFFFFF';
  rectRedondeado(ctx, x, y, lado, lado, 16);
  ctx.fill();
  // El tamaño del módulo se redondea a píxeles enteros del canvas para que el QR quede nítido.
  const modulo = Math.floor(((lado - margen * 2) * escala) / n) / escala;
  const total = modulo * n;
  const ox = x + (lado - total) / 2;
  const oy = y + (lado - total) / 2;
  ctx.fillStyle = '#0B1026';
  for (let f = 0; f < n; f++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(f, c)) ctx.fillRect(ox + c * modulo, oy + f * modulo, modulo + 0.01, modulo + 0.01);
    }
  }
}

// ---------------------------------------------------------------
// La tarjeta
// ---------------------------------------------------------------

const PARES_AVATAR = [['franja1', 'violeta'], ['franja2', 'violeta'], ['franja1', 'cian'], ['violeta', 'franja1']];

/**
 * Dibuja la tarjeta (con el QR debajo si hay LinkedIn) y devuelve
 * { canvas, ancho, alto, zonaLinkedin }. zonaLinkedin son fracciones (0-1) para
 * ubicar un enlace invisible sobre el botón de LinkedIn.
 *
 * opciones: { participante, fotoUrl, etiquetaId, textoQr, escala }
 */
export async function renderizarPase({ participante: p, fotoUrl, etiquetaId, textoQr, escala = 3 }) {
  await fuentesListas();
  const C = paleta();
  const ln = analizarLinkedin(p.linkedin);
  const alto = ln.ok ? ALTO_CON_QR : ALTO_TARJETA;
  const foto = fotoUrl ? await cargarImagen(fotoUrl) : null;

  const canvas = document.createElement('canvas');
  canvas.width = ANCHO * escala;
  canvas.height = alto * escala;
  const ctx = canvas.getContext('2d');
  ctx.scale(escala, escala);
  ctx.textBaseline = 'alphabetic';

  // --- Fondo general ---
  ctx.fillStyle = C.fondo;
  ctx.fillRect(0, 0, ANCHO, alto);

  // --- Panel principal (fondo oscuro con un brillo suave detrás de la foto) ---
  const gPanel = ctx.createLinearGradient(0, 0, 0, ALTO_TARJETA);
  gPanel.addColorStop(0, C.superficie);
  gPanel.addColorStop(1, C.fondo);
  ctx.fillStyle = gPanel;
  ctx.fillRect(ANCHO_FRANJA, 0, ANCHO - ANCHO_FRANJA, ALTO_TARJETA);
  const brillo = ctx.createRadialGradient(FOTO.cx, FOTO.cy, 20, FOTO.cx, FOTO.cy, 230);
  brillo.addColorStop(0, 'rgba(139, 92, 246, .28)');
  brillo.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = brillo;
  ctx.fillRect(ANCHO_FRANJA, 0, ANCHO - ANCHO_FRANJA, ALTO_TARJETA);

  // --- Franja lateral: color más claro, textura de puntos y textos verticales ---
  const gFranja = ctx.createLinearGradient(0, 0, 0, ALTO_TARJETA);
  gFranja.addColorStop(0, C.franja1);
  gFranja.addColorStop(1, C.franja2);
  ctx.fillStyle = gFranja;
  ctx.fillRect(0, 0, ANCHO_FRANJA, ALTO_TARJETA);
  ctx.fillStyle = 'rgba(255,255,255,.16)';
  for (let y = 5; y < ALTO_TARJETA; y += 8) {
    for (let x = 5; x < ANCHO_FRANJA; x += 8) { ctx.beginPath(); ctx.arc(x, y, 1.1, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.fillStyle = C.texto;
  const cxFranja = ANCHO_FRANJA / 2;
  // "AI NEXT STEP" grande, abajo, leído de abajo hacia arriba.
  ctx.save();
  ctx.translate(cxFranja + 15, ALTO_TARJETA - 28);
  ctx.rotate(-Math.PI / 2);
  let tamVert = 42;
  ctx.font = `800 ${tamVert}px ${C.fTitulo}`;
  while (medir(ctx, 'AI NEXT STEP', tamVert * 0.22) > 520 && tamVert > 20) { tamVert--; ctx.font = `800 ${tamVert}px ${C.fTitulo}`; }
  escribir(ctx, 'AI NEXT STEP', 0, 0, tamVert * 0.22, 'left');
  ctx.restore();
  // "2026" chico, arriba.
  ctx.save();
  ctx.font = `800 17px ${C.fTitulo}`;
  const ancho2026 = medir(ctx, '2026', 5);
  ctx.translate(cxFranja + 6, 30 + ancho2026);
  ctx.rotate(-Math.PI / 2);
  escribir(ctx, '2026', 0, 0, 5, 'left');
  ctx.restore();

  // --- Puntos decorativos que se desvanecen alrededor de la foto ---
  for (let i = 0, r = FOTO.r + 14; r <= FOTO.r + 70; i++, r += 9) {
    const cantidad = Math.round((2 * Math.PI * r) / 9);
    ctx.fillStyle = i < 3 ? C.cian : C.violeta;
    ctx.globalAlpha = Math.max(0.06, 0.6 - i * 0.085);
    for (let k = 0; k < cantidad; k++) {
      const ang = (k / cantidad) * Math.PI * 2 + (i % 2) * 0.1;
      ctx.beginPath();
      ctx.arc(FOTO.cx + Math.cos(ang) * r, FOTO.cy + Math.sin(ang) * r, Math.max(0.7, 2.4 - i * 0.28), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // --- Foto circular con borde de acento (o avatar con iniciales) ---
  ctx.save();
  ctx.beginPath();
  ctx.arc(FOTO.cx, FOTO.cy, FOTO.r, 0, Math.PI * 2);
  ctx.clip();
  if (foto) {
    const lado = Math.min(foto.width, foto.height);
    ctx.drawImage(foto, (foto.width - lado) / 2, (foto.height - lado) / 2, lado, lado, FOTO.cx - FOTO.r, FOTO.cy - FOTO.r, FOTO.r * 2, FOTO.r * 2);
  } else {
    const [a, b] = PARES_AVATAR[hashTexto(p.dni || p.nombre) % PARES_AVATAR.length];
    const g = ctx.createLinearGradient(FOTO.cx - FOTO.r, FOTO.cy - FOTO.r, FOTO.cx + FOTO.r, FOTO.cy + FOTO.r);
    g.addColorStop(0, C[a]);
    g.addColorStop(1, C[b]);
    ctx.fillStyle = g;
    ctx.fillRect(FOTO.cx - FOTO.r, FOTO.cy - FOTO.r, FOTO.r * 2, FOTO.r * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 74px ${C.fTitulo}`;
    escribir(ctx, iniciales(p.nombre, p.apellido), FOTO.cx, FOTO.cy + 26, 3);
  }
  ctx.restore();
  const gBorde = ctx.createLinearGradient(FOTO.cx - FOTO.r, FOTO.cy - FOTO.r, FOTO.cx + FOTO.r, FOTO.cy + FOTO.r);
  gBorde.addColorStop(0, C.cian);
  gBorde.addColorStop(1, C.violeta);
  ctx.strokeStyle = gBorde;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(FOTO.cx, FOTO.cy, FOTO.r + 3, 0, Math.PI * 2);
  ctx.stroke();

  // --- Nombre, cargo y número de ID (centrados; los textos largos bajan de línea y se achican) ---
  const cx = FOTO.cx;
  const maxAncho = ANCHO - ANCHO_FRANJA - 40;
  let y = 372;

  const nombre = ajustarTexto(ctx, `${p.nombre} ${p.apellido}`.toUpperCase(), t => `800 ${t}px ${C.fTitulo}`, maxAncho, 0.6, 30, 20);
  ctx.font = `800 ${nombre.tam}px ${C.fTitulo}`;
  ctx.fillStyle = C.texto;
  for (const linea of nombre.lineas) { escribir(ctx, linea, cx, y, 0.6); y += nombre.tam * 1.15; }

  y += 6;
  const cargo = ajustarTexto(ctx, String(p.cargo || '').toUpperCase(), t => `500 ${t}px ${C.fTitulo}`, maxAncho, 3, 14, 10);
  ctx.font = `500 ${cargo.tam}px ${C.fTitulo}`;
  ctx.fillStyle = C.cian;
  for (const linea of cargo.lineas) { escribir(ctx, linea, cx, y, 3); y += cargo.tam * 1.5; }

  y += 14;
  ctx.font = `600 16px ${C.fTexto}`;
  ctx.fillStyle = C.texto2;
  escribir(ctx, `${etiquetaId}: ${p.dni}`, cx, y, 0);

  // --- Botón de LinkedIn ---
  let zonaLinkedin = null;
  if (ln.ok) {
    const { x, y: by, w, h } = BOTON;
    ctx.fillStyle = 'rgba(34, 211, 238, .07)';
    rectRedondeado(ctx, x, by, w, h, 18);
    ctx.fill();
    const gB = ctx.createLinearGradient(x, by, x + w, by + h);
    gB.addColorStop(0, C.cian);
    gB.addColorStop(1, C.violeta);
    ctx.strokeStyle = gB;
    ctx.lineWidth = 2.5;
    rectRedondeado(ctx, x, by, w, h, 18);
    ctx.stroke();
    // ícono "in"
    ctx.strokeStyle = C.cian;
    ctx.lineWidth = 2;
    rectRedondeado(ctx, x + 14, by + (h - 38) / 2, 38, 38, 8);
    ctx.stroke();
    ctx.fillStyle = C.cian;
    ctx.font = `800 20px ${C.fTitulo}`;
    escribir(ctx, 'in', x + 14 + 19, by + h / 2 + 7, 0);
    // handle: "in/usuario"
    const handle = ln.handle || new URL(ln.url).hostname;
    let tam = 18;
    ctx.font = `700 ${tam}px ${C.fTitulo}`;
    while (medir(ctx, handle, 0) > w - 14 - 38 - 14 - 18 && tam > 10) { tam--; ctx.font = `700 ${tam}px ${C.fTitulo}`; }
    ctx.fillStyle = C.texto;
    escribir(ctx, handle, x + 14 + 38 + 14, by + h / 2 + tam * 0.35, 0, 'left');
    zonaLinkedin = { x: x / ANCHO, y: by / alto, w: w / ANCHO, h: h / alto };
  }

  // --- QR debajo de la tarjeta ---
  if (ln.ok) {
    const g = ctx.createLinearGradient(0, 0, ANCHO, 0);
    g.addColorStop(0, C.cian);
    g.addColorStop(1, C.violeta);
    ctx.fillStyle = g;
    ctx.fillRect(0, ALTO_TARJETA, ANCHO, 3);
    const lado = 232;
    dibujarQr(ctx, escala, ln.url, (ANCHO - lado) / 2, ALTO_TARJETA + 28, lado, C);
    ctx.fillStyle = C.texto;
    ctx.font = `600 16px ${C.fTexto}`;
    escribir(ctx, textoQr, ANCHO / 2, ALTO_TARJETA + 28 + lado + 38, 0);
  }

  return { canvas, ancho: ANCHO, alto, zonaLinkedin };
}

// ---------------------------------------------------------------
// Exportar: PNG y PDF
// ---------------------------------------------------------------

export function canvasAPng(canvas) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

/**
 * PDF de una sola página con la imagen de la tarjeta (JPEG de alta calidad dentro
 * de un PDF mínimo armado a mano: no hace falta ninguna librería).
 */
export function canvasAPdf(canvas, anchoPt, altoPt) {
  const jpeg = Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.93).split(',')[1]), c => c.charCodeAt(0));
  const enc = new TextEncoder();
  const partes = [];
  const pos = [];
  let largo = 0;
  const agregar = x => { const b = typeof x === 'string' ? enc.encode(x) : x; partes.push(b); largo += b.length; };

  agregar('%PDF-1.4\n');
  pos[1] = largo; agregar('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  pos[2] = largo; agregar('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  pos[3] = largo; agregar(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${anchoPt} ${altoPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
  pos[4] = largo;
  agregar(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  agregar(jpeg);
  agregar('\nendstream\nendobj\n');
  const contenido = `q ${anchoPt} 0 0 ${altoPt} 0 0 cm /Im0 Do Q`;
  pos[5] = largo; agregar(`5 0 obj\n<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream\nendobj\n`);
  const inicioXref = largo;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) xref += String(pos[i]).padStart(10, '0') + ' 00000 n \n';
  agregar(xref);
  agregar(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF`);
  return new Blob(partes, { type: 'application/pdf' });
}
