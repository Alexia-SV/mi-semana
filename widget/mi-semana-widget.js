// Mi Semana · widget para iPhone (app Scriptable).
// Muestra tus pendientes de hoy, la racha de ejercicio y de desmaquillado, y la rutina de Band&Bloom.
// Solo lee tus datos; para palomear algo abre Mi Semana.
//
// Instalación: Scriptable → + → pega este archivo completo → nómbralo "Mi Semana".
// La primera vez que lo corras dentro de Scriptable te pide la clave del widget (se guarda en el llavero del iPhone).
// Luego: mantén presionada la pantalla de inicio → + → Scriptable → elige tamaño → toca el widget → Script: Mi Semana.
// Tamaños: chico, mediano y grande en inicio; círculo, rectángulo y línea en la pantalla bloqueada.

const URL_FUNCION = "https://yuusedshkqztfzofcasq.supabase.co/functions/v1/widget";
const URL_APP = "https://alexia-sv.github.io/mi-semana/";
const URL_ICONO = "https://alexia-sv.github.io/mi-semana/icon-192.png";
const LLAVE = "mi-semana-widget-clave";

// Colores de Mi Semana (claro) y su versión de noche (oscuro).
const C = {
  fondo: Color.dynamic(new Color("#efe6d4"), new Color("#1c2621")),
  tarjeta: Color.dynamic(new Color("#faf5ea"), new Color("#26332c")),
  tinta: Color.dynamic(new Color("#2b221d"), new Color("#f3ead8")),
  suave: Color.dynamic(new Color("#7a6c5d"), new Color("#b5a993")),
  menta: Color.dynamic(new Color("#23806c"), new Color("#7fe0c8")),
  olivo: Color.dynamic(new Color("#5d6b28"), new Color("#b7c46a")),
  ambar: Color.dynamic(new Color("#d9a23a"), new Color("#e8b85a")),
  riel: Color.dynamic(new Color("#e6dbc5"), new Color("#33423a")),
  rojo: Color.dynamic(new Color("#a8322d"), new Color("#f08a7e")),
};
const AREA = { casa: "#5d6b28", uni: "#2f4a85", trabajo: "#b4532a" };

const fm = FileManager.local();
const CACHE = fm.joinPath(fm.cacheDirectory(), "mi-semana-widget.json");
const ICONO = fm.joinPath(fm.cacheDirectory(), "mi-semana-icono.png");

// ---------- datos ----------

async function pedirClave() {
  const a = new Alert();
  a.title = "Clave del widget";
  a.message = "Pega la clave que está en tu archivo mi-semana-secretos.txt (sección 4).";
  a.addSecureTextField("clave", "");
  a.addAction("Guardar");
  a.addCancelAction("Cancelar");
  if ((await a.presentAlert()) === -1) return null;
  const clave = a.textFieldValue(0).trim();
  if (clave) Keychain.set(LLAVE, clave);
  return clave || null;
}

async function cargar() {
  const clave = Keychain.contains(LLAVE) ? Keychain.get(LLAVE) : null;
  if (!clave) return { error: "Abre Scriptable y corre “Mi Semana” para poner tu clave." };
  try {
    const req = new Request(URL_FUNCION);
    req.headers = { "x-widget-token": clave };
    req.timeoutInterval = 15;
    const datos = await req.loadJSON();
    if (req.response.statusCode === 401) return { error: "La clave no funciona. Córrelo en Scriptable para cambiarla." };
    if (req.response.statusCode !== 200) throw new Error(datos.error || "Error " + req.response.statusCode);
    fm.writeString(CACHE, JSON.stringify(datos));
    return datos;
  } catch (e) {
    // Sin internet: lo último que se vio, con la hora.
    if (fm.fileExists(CACHE)) return { ...JSON.parse(fm.readString(CACHE)), sinConexion: true };
    return { error: "Sin conexión. Se intenta de nuevo en un rato." };
  }
}

async function icono() {
  try {
    if (fm.fileExists(ICONO)) return fm.readImage(ICONO);
    const img = await new Request(URL_ICONO).loadImage();
    fm.writeImage(ICONO, img);
    return img;
  } catch (e) {
    return null;
  }
}

// ---------- dibujos ----------

function barra(valor, total, ancho, alto, color) {
  const dc = new DrawContext();
  dc.size = new Size(ancho, alto);
  dc.opaque = false;
  dc.respectScreenScale = true;
  const r = alto / 2;
  const fondo = new Path();
  fondo.addRoundedRect(new Rect(0, 0, ancho, alto), r, r);
  dc.addPath(fondo);
  dc.setFillColor(C.riel);
  dc.fillPath();
  const w = total ? Math.max(alto, (ancho * valor) / total) : 0;
  if (valor > 0) {
    const lleno = new Path();
    lleno.addRoundedRect(new Rect(0, 0, w, alto), r, r);
    dc.addPath(lleno);
    dc.setFillColor(color);
    dc.fillPath();
  }
  return dc.getImage();
}

// Anillo de avance (para el círculo de la pantalla bloqueada y el widget chico).
function anillo(valor, total, lado, grosor, color, riel) {
  const dc = new DrawContext();
  dc.size = new Size(lado, lado);
  dc.opaque = false;
  dc.respectScreenScale = true;
  const c = lado / 2;
  const r = c - grosor / 2;
  const arco = (desde, hasta) => {
    const p = new Path();
    const pasos = Math.max(2, Math.round((hasta - desde) * 40));
    const puntos = [];
    for (let i = 0; i <= pasos; i++) {
      const a = -Math.PI / 2 + 2 * Math.PI * (desde + ((hasta - desde) * i) / pasos);
      puntos.push(new Point(c + r * Math.cos(a), c + r * Math.sin(a)));
    }
    p.addLines(puntos);
    return p;
  };
  dc.setLineWidth(grosor);
  dc.addPath(arco(0, 1));
  dc.setStrokeColor(riel);
  dc.strokePath();
  const f = total ? Math.min(1, valor / total) : 0;
  if (f > 0) {
    dc.addPath(arco(0, f));
    dc.setStrokeColor(color);
    dc.strokePath();
  }
  return dc.getImage();
}

// ---------- piezas ----------

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
function fechaCorta(k) {
  const [y, m, d] = k.split("-").map(Number);
  const f = new Date(y, m - 1, d);
  return `${DIAS[f.getDay()]} ${d} ${MESES[m - 1]}`;
}
const hora = (iso) => {
  const df = new DateFormatter();
  df.dateFormat = "h:mm a";
  return df.string(new Date(iso));
};

const EMOJI = { ejercicio: "💪", cuidado: "🧴" };
const MARCA = { hecho: "✓", descanso: "🌙", pendiente: "○", libre: "–", falto: "○" };

function texto(stack, t, tam, color, peso = "regular") {
  const w = stack.addText(t);
  w.font = peso === "bold" ? Font.boldRoundedSystemFont(tam) : peso === "semibold" ? Font.semiboldRoundedSystemFont(tam) : Font.regularRoundedSystemFont(tam);
  w.textColor = color;
  w.lineLimit = 1;
  return w;
}

function encabezado(w, d, img, fecha = true) {
  const s = w.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  if (img) {
    const i = s.addImage(img);
    i.imageSize = new Size(18, 18);
    i.cornerRadius = 5;
    s.addSpacer(5);
  }
  texto(s, "Hoy", 14, C.tinta, "bold");
  s.addSpacer();
  if (fecha) texto(s, fechaCorta(d.hoy), 11, C.suave, "semibold");
}

function avance(stack, d, ancho) {
  const p = d.pendientes;
  const fila = stack.addStack();
  fila.layoutHorizontally();
  fila.bottomAlignContent();
  if (p.total) {
    texto(fila, `${p.hechas}`, 26, C.tinta, "bold");
    texto(fila, ` de ${p.total}`, 14, C.suave, "semibold");
  } else texto(fila, "Día libre 🍂", 18, C.tinta, "bold");
  fila.addSpacer();
  if (p.total && p.hechas === p.total) texto(fila, "¡todo! 🌟", 11, C.menta, "bold");
  stack.addSpacer(4);
  stack.addImage(barra(p.hechas, p.total, ancho, 7, C.menta)).imageSize = new Size(ancho, 7);
}

function lista(stack, d, max) {
  const items = d.pendientes.siguientes.slice(0, max);
  if (!items.length) {
    texto(stack, d.pendientes.total ? "Ya no queda nada 🐾" : "Nada pendiente 🐾", 12, C.suave, "semibold");
    return;
  }
  items.forEach((t, i) => {
    if (i) stack.addSpacer(3);
    const f = stack.addStack();
    f.layoutHorizontally();
    f.centerAlignContent();
    const punto = f.addText("●");
    punto.font = Font.systemFont(7);
    punto.textColor = new Color(AREA[t.area] || "#8a7b6b");
    f.addSpacer(5);
    texto(f, t.titulo, 12, t.atrasado ? C.rojo : C.tinta, t.obligatorio ? "bold" : "regular");
    if (t.obligatorio) texto(f, " ⚑", 10, C.ambar, "bold");
  });
}

function habito(stack, h, compacto) {
  const f = stack.addStack();
  f.layoutHorizontally();
  f.centerAlignContent();
  texto(f, EMOJI[h.key] || "•", compacto ? 12 : 13, C.tinta);
  f.addSpacer(4);
  const sinRacha = compacto ? "—" : h.hoy === "pendiente" ? "empieza hoy" : "sin racha";
  texto(f, h.racha ? `${h.racha}${compacto ? "" : " " + h.unidad}` : sinRacha, 12, C.tinta, "semibold");
  f.addSpacer();
  const m = texto(f, MARCA[h.hoy] || "", 13, h.hoy === "hecho" ? C.menta : h.hoy === "descanso" ? C.olivo : C.suave, "bold");
  m.rightAlignText();
}

function tarjeta(stack) {
  const t = stack.addStack();
  t.layoutVertically();
  t.backgroundColor = C.tarjeta;
  t.cornerRadius = 12;
  t.setPadding(8, 9, 8, 9);
  return t;
}

function rutina(stack, r) {
  if (!r) return;
  const f = stack.addStack();
  f.layoutVertically();
  const titulo = r.estado === "hecha" ? `✓ ${r.titulo}` : r.titulo;
  texto(f, titulo, 11, r.estado === "hecha" ? C.menta : C.tinta, "semibold");
  texto(f, `Band&Bloom · ${r.semana}/${r.meta} semana`, 10, C.suave);
}

function aviso(w, d) {
  if (!d.sinConexion) return;
  w.addSpacer(2);
  texto(w, `sin conexión · ${hora(d.actualizado)}`, 9, C.suave);
}

// ---------- tamaños ----------

function chico(w, d, img) {
  encabezado(w, d, img, false);
  w.addSpacer(6);
  avance(w, d, 126);
  w.addSpacer();
  for (const h of d.habitos) {
    habito(w, h, true);
    w.addSpacer(3);
  }
  aviso(w, d);
}

function mediano(w, d, img) {
  const fila = w.addStack();
  fila.layoutHorizontally();
  const izq = fila.addStack();
  izq.layoutVertically();
  izq.size = new Size(160, 0);
  encabezado(izq, d, img);
  izq.addSpacer(4);
  avance(izq, d, 160);
  izq.addSpacer(8);
  lista(izq, d, 2);
  izq.addSpacer();
  fila.addSpacer(12);
  const der = tarjeta(fila);
  for (const h of d.habitos) {
    habito(der, h, false);
    der.addSpacer(5);
  }
  der.addSpacer();
  rutina(der, d.rutina);
  aviso(w, d);
}

function grande(w, d, img) {
  encabezado(w, d, img);
  w.addSpacer(6);
  avance(w, d, 290);
  w.addSpacer(12);
  const t = tarjeta(w);
  for (const h of d.habitos) {
    habito(t, h, false);
    t.addSpacer(5);
  }
  if (d.rutina) {
    t.addSpacer(3);
    rutina(t, d.rutina);
  }
  w.addSpacer(12);
  texto(w, "Lo que sigue", 12, C.suave, "bold");
  w.addSpacer(5);
  lista(w, d, 6);
  w.addSpacer();
  aviso(w, d);
}

// Pantalla bloqueada: iOS la pinta en un solo tono, así que solo cuentan las formas.
function circulo(w, d) {
  const p = d.pendientes;
  w.addAccessoryWidgetBackground = true;
  const s = w.addStack();
  s.layoutVertically();
  s.centerAlignContent();
  const capa = s.addStack();
  capa.size = new Size(60, 60);
  capa.backgroundImage = anillo(p.hechas, p.total, 60, 5, Color.white(), new Color("#ffffff", 0.25));
  capa.layoutVertically();
  capa.addSpacer();
  const n = capa.addStack();
  n.addSpacer();
  texto(n, p.total ? `${p.total - p.hechas}` : "🐾", 20, Color.white(), "bold");
  n.addSpacer();
  const l = capa.addStack();
  l.addSpacer();
  texto(l, p.total && p.hechas < p.total ? "faltan" : "listo", 8, Color.white(), "semibold");
  l.addSpacer();
  capa.addSpacer();
}

function rectangulo(w, d) {
  const p = d.pendientes;
  texto(w, `Hoy ${p.hechas} de ${p.total}`, 14, Color.white(), "bold");
  const [ej, cu] = d.habitos;
  const m = (h) => (h.hoy === "hecho" ? "✓" : h.hoy === "descanso" ? "🌙" : "○");
  texto(w, `🔥 ${ej.racha} ${m(ej)}   ✨ ${cu.racha} ${m(cu)}`, 12, Color.white(), "semibold");
  if (d.rutina) texto(w, d.rutina.titulo, 11, Color.white());
}

function linea(w, d) {
  const p = d.pendientes;
  const [ej, cu] = d.habitos;
  texto(w, `${p.hechas}/${p.total} hoy · 🔥${ej.racha} ✨${cu.racha}`, 12, Color.white());
}

function error(w, msg, img) {
  if (img) {
    w.addImage(img).imageSize = new Size(26, 26);
    w.addSpacer(6);
  }
  const t = w.addText(msg);
  t.font = Font.semiboldRoundedSystemFont(12);
  t.textColor = C.tinta;
}

async function armar(familia) {
  const d = await cargar();
  const w = new ListWidget();
  w.url = URL_APP;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const pantallaBloqueo = familia.startsWith("accessory");
  const img = pantallaBloqueo ? null : await icono();
  if (!pantallaBloqueo) {
    w.backgroundColor = C.fondo;
    w.setPadding(14, 14, 12, 14);
  }
  if (d.error) {
    if (pantallaBloqueo) texto(w, "Mi Semana: abre Scriptable", 11, Color.white());
    else error(w, d.error, img);
    return w;
  }
  const dibujar = { small: chico, medium: mediano, large: grande, extraLarge: grande, accessoryCircular: circulo, accessoryRectangular: rectangulo, accessoryInline: linea }[familia] || mediano;
  dibujar(w, d, img);
  return w;
}

// ---------- arranque ----------

if (config.runsInWidget) {
  Script.setWidget(await armar(config.widgetFamily || "medium"));
} else {
  // Dentro de Scriptable: poner la clave la primera vez y ver cómo se ve.
  if (!Keychain.contains(LLAVE)) await pedirClave();
  const menu = new Alert();
  menu.title = "Mi Semana 🐾";
  menu.message = "¿Qué quieres ver?";
  ["Widget mediano", "Widget chico", "Widget grande", "Cambiar la clave"].forEach((o) => menu.addAction(o));
  menu.addCancelAction("Cerrar");
  const op = await menu.presentSheet();
  if (op === 3) {
    await pedirClave();
  } else if (op >= 0) {
    const familia = ["medium", "small", "large"][op];
    const w = await armar(familia);
    await (familia === "small" ? w.presentSmall() : familia === "large" ? w.presentLarge() : w.presentMedium());
  }
}
Script.complete();
