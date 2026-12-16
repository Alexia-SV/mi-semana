// Mi Semana · widget para iPhone (app Scriptable), en vino y crema con Monis, la gatita cálica.
// Muestra tus pendientes de hoy, tus 3, el reto de ejercicio y tu ciclo. Solo lee tus datos; para palomear algo abre Mi Semana.
//
// Instalación: Scriptable → + → pega este archivo completo → nómbralo "Mi Semana".
// La primera vez que lo corras dentro de Scriptable te pide la clave del widget (se guarda en el llavero del iPhone).
// Luego: mantén presionada la pantalla de inicio → + → Scriptable → elige tamaño → toca el widget → Script: Mi Semana.
// El campo "Parameter" del widget elige qué muestra:
//   (vacío) pendientes de hoy · "ejercicio" reto de 60 días · "ciclo" tu ciclo · "tres" tus 3 de hoy
// Tamaños: chico, mediano y grande en inicio; círculo, rectángulo y línea en la pantalla bloqueada.

const URL_FUNCION = "https://yuusedshkqztfzofcasq.supabase.co/functions/v1/widget";
const URL_APP = "https://alexia-sv.github.io/mi-semana/";
// true: intenta abrir con webapp:// (función de iOS sin documentar). Probado el 7 dic 2026: desde Scriptable no sirve (abre la lista de scripts).
// false: enlace normal, que en tu iPhone sí abre la app de la pantalla de inicio.
const ABRIR_COMO_APP = false;
const enlace = (url) => (ABRIR_COMO_APP ? url.replace(/^https:\/\//, "webapp://") : url);
const LLAVE = "mi-semana-widget-clave";

// Colores de Mi Semana: de día crema y vino; de noche café oscuro con naranja.
const dyn = (claro, oscuro) => Color.dynamic(new Color(claro), new Color(oscuro));
const C = {
  fondo: dyn("#FFFCF9", "#2A1A1C"),
  tinta: dyn("#4A0B16", "#F6E7E1"), // títulos y números
  texto: dyn("#2A1A1C", "#F3E6E0"),
  suave: dyn("#7A5F5A", "#BFA7A2"),
  acento: dyn("#6E1423", "#E8893A"),
  riel: dyn("#F0E2DD", "#3D2A2D"),
  blush: dyn("#F5E1DC", "#3A2226"),
  vino: dyn("#6E1423", "#4A0B16"),
  crema: new Color("#FBF4EE"),
  rosa: new Color("#F1C9C0"),
  naranja: new Color("#E8893A"),
  sinArea: new Color("#9A8A86"),
};
// Letras: números y títulos en serif (como Playfair), lo demás redondeado (como Nunito).
const serif = (n) => new Font("Didot-Bold", n);
const mano = (n) => new Font("Noteworthy-Bold", n);

const fm = FileManager.local();
const CACHE = fm.joinPath(fm.cacheDirectory(), "mi-semana-widget.json");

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

// ---------- dibujos ----------

function lienzo(ancho, alto) {
  const dc = new DrawContext();
  dc.size = new Size(ancho, alto);
  dc.opaque = false;
  dc.respectScreenScale = true;
  return dc;
}
function rect(dc, x, y, w, h, r, color) {
  const p = new Path();
  p.addRoundedRect(new Rect(x, y, w, h), r, r);
  dc.addPath(p);
  dc.setFillColor(color);
  dc.fillPath();
}

function barra(valor, total, ancho, alto, color) {
  const dc = lienzo(ancho, alto);
  rect(dc, 0, 0, ancho, alto, alto / 2, C.riel);
  if (valor > 0 && total) rect(dc, 0, 0, Math.max(alto, (ancho * Math.min(valor, total)) / total), alto, alto / 2, color);
  return dc.getImage();
}

// Anillo de avance (círculos de la pantalla bloqueada).
function anillo(valor, total, lado, grosor, color, riel) {
  const dc = lienzo(lado, lado);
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

// Monis, la gatita cálica (la misma cara que asoma en la app). dormida = ojitos cerrados.
function gata(ancho, dormida = false) {
  const s = ancho / 120;
  const dc = lienzo(ancho, 85 * s);
  const P = (x, y) => new Point(x * s, y * s);
  const camino = (pasos) => {
    const p = new Path();
    for (const [op, ...v] of pasos) {
      if (op === "M") p.move(P(v[0], v[1]));
      else if (op === "L") p.addLine(P(v[0], v[1]));
      else if (op === "C") p.addCurve(P(v[4], v[5]), P(v[0], v[1]), P(v[2], v[3]));
      else if (op === "Q") p.addQuadCurve(P(v[2], v[3]), P(v[0], v[1]));
      else if (op === "Z") p.closeSubpath();
    }
    return p;
  };
  const llenar = (p, color) => { dc.addPath(p); dc.setFillColor(new Color(color)); dc.fillPath(); };
  const trazar = (p, color, grosor) => { dc.addPath(p); dc.setStrokeColor(new Color(color)); dc.setLineWidth(grosor * s); dc.strokePath(); };
  const elipse = (cx, cy, rx, ry, color) => { dc.setFillColor(new Color(color)); dc.fillEllipse(new Rect((cx - rx) * s, (cy - ry) * s, 2 * rx * s, 2 * ry * s)); };
  const cabeza = () => camino([["M", 14, 60], ["C", 14, 36, 24, 22, 28, 20], ["L", 24, 3], ["L", 44, 14], ["C", 52, 12, 68, 12, 76, 14],
    ["L", 96, 3], ["L", 92, 20], ["C", 96, 22, 106, 36, 106, 60], ["C", 106, 76, 86, 84, 60, 84], ["C", 34, 84, 14, 76, 14, 60], ["Z"]]);
  llenar(cabeza(), "#FFFDF9");
  // Manchas: naranja a la izquierda y negra a la derecha (ya recortadas a la cabeza).
  llenar(camino([["M", 28, 20], ["L", 24, 3], ["L", 44, 14], ["C", 48.5, 13, 52, 12.5, 55, 12.3], ["C", 55, 21, 50, 32, 38, 37],
    ["C", 29, 40.5, 21, 45, 15.2, 49], ["C", 17, 37, 24, 22.5, 28, 20], ["Z"]]), "#E8893A");
  llenar(camino([["M", 92, 20], ["L", 96, 3], ["L", 76, 14], ["C", 73.5, 13.4, 71.5, 13, 70, 12.8], ["C", 70.5, 17, 76, 28, 90, 33],
    ["C", 97, 35.5, 102, 38, 104.6, 44], ["C", 102, 34, 96, 22.5, 92, 20], ["Z"]]), "#2A1A1C");
  trazar(cabeza(), "#2A1A1C", 2.8);
  llenar(camino([["M", 29, 9], ["L", 32, 21], ["L", 40, 15], ["Z"]]), "#F6B3AE");
  if (dormida) {
    trazar(camino([["M", 36, 53], ["Q", 43, 59, 50, 53]]), "#2A1A1C", 3);
    trazar(camino([["M", 70, 53], ["Q", 77, 59, 84, 53]]), "#2A1A1C", 3);
  } else {
    elipse(43, 52, 6.5, 7.5, "#2A1A1C"); elipse(45.5, 49, 2.6, 2.6, "#FFFFFF");
    elipse(77, 52, 6.5, 7.5, "#2A1A1C"); elipse(79.5, 49, 2.6, 2.6, "#FFFFFF");
  }
  elipse(32, 64, 6, 3.5, "#F6B3AE"); elipse(88, 64, 6, 3.5, "#F6B3AE");
  llenar(camino([["M", 57.5, 60.5], ["L", 62.5, 60.5], ["L", 60, 63.1], ["Z"]]), "#E8838A");
  trazar(camino([["M", 54, 65], ["Q", 57, 68.5, 60, 65], ["Q", 63, 68.5, 66, 65]]), "#2A1A1C", 1.8);
  return dc.getImage();
}
function ponerGata(stack, ancho, dormida) {
  const i = stack.addImage(gata(ancho, dormida));
  i.imageSize = new Size(ancho, Math.round((ancho * 85) / 120));
  return i;
}

// Barritas de la semana (lunes a domingo): lo hecho sobre lo que había; hoy en naranja.
function barrasSemana(semana, hoy, ancho, alto) {
  const dc = lienzo(ancho, alto);
  const col = ancho / 7;
  const bw = Math.min(14, col - 6);
  const alturaMax = alto - 14;
  const max = Math.max(4, ...semana.map((x) => x.total));
  dc.setFont(Font.boldRoundedSystemFont(9));
  dc.setTextAlignedCenter();
  semana.forEach((x, i) => {
    const esHoy = x.dia === hoy;
    const x0 = i * col + (col - bw) / 2;
    const hT = x.total ? 6 + ((alturaMax - 6) * x.total) / max : 6;
    rect(dc, x0, alturaMax - hT, bw, hT, 4, esHoy ? new Color("#F7D9C2") : C.riel);
    if (x.hechas) {
      const hD = Math.max(5, (hT * x.hechas) / Math.max(1, x.total));
      rect(dc, x0, alturaMax - hD, bw, hD, 4, esHoy ? C.naranja : C.acento);
    }
    dc.setTextColor(esHoy ? C.acento : C.suave);
    dc.drawTextInRect("LMMJVSD"[i], new Rect(i * col, alturaMax + 2, col, 12));
  });
  return dc.getImage();
}

// Puntitos del reto en la semana (lunes a domingo), según el historial del ejercicio.
function puntosSemana(historial, hoy, ancho) {
  const alto = 26;
  const dc = lienzo(ancho, alto);
  const col = ancho / 7;
  const dHoy = (new Date(hoy + "T12:00:00Z").getUTCDay() + 6) % 7;
  dc.setFont(Font.heavyRoundedSystemFont(8.5));
  dc.setTextAlignedCenter();
  for (let i = 0; i < 7; i++) {
    dc.setTextColor(new Color("#FBF4EE", 0.75));
    dc.drawTextInRect("LMMJVSD"[i], new Rect(i * col, 0, col, 11));
    const atras = dHoy - i; // días antes de hoy
    const estado = atras < 0 ? "futuro" : historial[atras] || "libre";
    const r = new Rect(i * col + col / 2 - 6, 13, 12, 12);
    if (estado === "hecho") { dc.setFillColor(C.crema); dc.fillEllipse(r); }
    else if (estado === "descanso") { dc.setFillColor(new Color("#FBF4EE", 0.35)); dc.fillEllipse(r); }
    else {
      dc.setStrokeColor(new Color("#FBF4EE", atras === 0 ? 0.95 : 0.35));
      dc.setLineWidth(1.5);
      dc.strokeEllipse(new Rect(r.x + 0.75, r.y + 0.75, 10.5, 10.5));
    }
  }
  return dc.getImage();
}

// Línea del ciclo: un segmento por día desde tu día 1 hasta la fecha estimada.
function lineaCiclo(c, hoy, ancho) {
  const alto = 12;
  const dc = lienzo(ancho, alto);
  const total = Math.max(c.prom, c.diaCiclo);
  const seg = ancho / total;
  const finRegla = diaNum(c.fin) - diaNum(c.inicio) + 1;
  const ov = diaNum(c.ovulacion) - diaNum(c.inicio) + 1;
  const fIni = diaNum(c.fertilIni) - diaNum(c.inicio) + 1;
  const fFin = diaNum(c.fertilFin) - diaNum(c.inicio) + 1;
  for (let d = 1; d <= total; d++) {
    let color = d <= finRegla ? C.acento : d === ov ? C.naranja : d >= fIni && d <= fFin ? new Color("#F2B48A") : new Color("#E5CFC8");
    const esHoy = d === c.diaCiclo;
    if (esHoy) color = C.texto;
    const h = esHoy ? alto : 6;
    rect(dc, (d - 1) * seg + 0.75, (alto - h) / 2, Math.max(1, seg - 1.5), h, 1.5, color);
  }
  return dc.getImage();
}

// ---------- piezas ----------

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const DIAS_L = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const partes = (k) => { const [y, m, d] = k.split("-").map(Number); return { y, m, d, f: new Date(y, m - 1, d) }; };
const fechaCorta = (k) => { const { m, d, f } = partes(k); return `${DIAS[f.getDay()]} ${d} ${MESES[m - 1]}`; };
const diaMes = (k) => { const { m, d } = partes(k); return `${d} ${MESES[m - 1]}`; };
const diaNum = (k) => Math.floor(Date.parse(k + "T12:00:00Z") / 86400000);
const sumarDias = (k, n) => new Date((diaNum(k) + n) * 86400000).toISOString().slice(0, 10);
function semanaISO(k) {
  const d = new Date(k + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const enero = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d - enero) / 86400000 - 3 + ((enero.getUTCDay() + 6) % 7)) / 7);
}
const hora = (iso) => {
  const df = new DateFormatter();
  df.dateFormat = "h:mm a";
  return df.string(new Date(iso));
};

function texto(stack, t, tam, color, peso = "regular") {
  const w = stack.addText(t);
  w.font = peso === "heavy" ? Font.heavyRoundedSystemFont(tam) : peso === "bold" ? Font.boldRoundedSystemFont(tam) : peso === "semibold" ? Font.semiboldRoundedSystemFont(tam) : Font.regularRoundedSystemFont(tam);
  w.textColor = color;
  w.lineLimit = 1;
  return w;
}
// Etiqueta en mayúsculas, como las de la app ("HOY · MAR 15").
const caps = (stack, t, color = C.suave, tam = 10) => texto(stack, t.toUpperCase(), tam, color, "heavy");
function grande(stack, t, tam, color = C.tinta) {
  const w = stack.addText(t);
  w.font = serif(tam);
  w.textColor = color;
  w.lineLimit = 1;
  w.minimumScaleFactor = 0.6;
  return w;
}
function fila(stack) {
  const f = stack.addStack();
  f.layoutHorizontally();
  f.centerAlignContent();
  return f;
}
function punto(stack, color, tam = 7) {
  const p = stack.addText("●");
  p.font = Font.systemFont(tam);
  p.textColor = color;
  return p;
}
function circulito(stack, hecho) {
  const s = SFSymbol.named(hecho ? "checkmark.circle.fill" : "circle");
  s.applyFont(Font.systemFont(13));
  const i = stack.addImage(s.image);
  i.imageSize = new Size(13, 13);
  i.tintColor = hecho ? C.acento : C.suave;
  return i;
}

// Un pendiente: circulito, puntito de su color (el del proyecto si tiene) y el título.
function renglon(stack, t, conSub) {
  const f = fila(stack);
  circulito(f, false);
  f.addSpacer(6);
  punto(f, t.color ? new Color(t.color) : C.sinArea);
  f.addSpacer(5);
  const tt = texto(f, t.titulo, 12.5, C.texto, t.obligatorio ? "bold" : "semibold");
  tt.minimumScaleFactor = 0.85;
  if (conSub) {
    f.addSpacer(6);
    if (t.atrasado) texto(f, "de antes", 9.5, C.naranja, "bold");
    else if (t.sub || t.grupo) texto(f, t.sub || t.grupo, 9.5, C.suave, "bold");
  } else f.addSpacer();
  return f;
}

function aviso(w, d) {
  if (!d.sinConexion) return;
  w.addSpacer(4);
  const s = w.addStack();
  s.backgroundColor = C.riel;
  s.cornerRadius = 8;
  s.setPadding(3, 6, 3, 6);
  texto(s, `☁︎ sin señal · ${hora(d.actualizado)}`, 9, C.suave, "bold");
}

function error(w, msg) {
  ponerGata(w, 44);
  w.addSpacer(6);
  const t = w.addText(msg);
  t.font = Font.semiboldRoundedSystemFont(12);
  t.textColor = C.texto;
}

// ---------- pendientes de hoy ----------

function todoListo(w, d) {
  w.addSpacer();
  const a = fila(w); a.addSpacer(); ponerGata(a, 70, true); a.addSpacer();
  w.addSpacer(6);
  const b = fila(w); b.addSpacer(); grande(b, "Todo listo", 18); b.addSpacer();
  const c = fila(w); c.addSpacer();
  const t = c.addText("Monis ya se durmió.\nDescansa tú también ♡");
  t.font = Font.semiboldRoundedSystemFont(11); t.textColor = C.suave; t.centerAlignText();
  c.addSpacer();
  w.addSpacer();
  aviso(w, d);
}

function chico(w, d) {
  const p = d.pendientes;
  if (p.total && p.hechas === p.total) return todoListo(w, d);
  const top = fila(w);
  top.topAlignContent();
  caps(top, `Hoy · ${fechaCorta(d.hoy).split(" ").slice(0, 2).join(" ")}`);
  top.addSpacer();
  ponerGata(top, 40);
  if (!p.total) {
    w.addSpacer(4);
    grande(w, "Día libre", 24);
    texto(w, "Nada para hoy 🐾", 11.5, C.suave, "semibold");
    w.addSpacer();
    return aviso(w, d);
  }
  const n = fila(w);
  n.bottomAlignContent();
  grande(n, `${p.hechas}`, 38);
  grande(n, `/${p.total}`, 19, C.suave);
  w.addSpacer(6);
  w.addImage(barra(p.hechas, p.total, 130, 5, C.acento)).imageSize = new Size(130, 5);
  w.addSpacer();
  const sig = p.siguientes[0];
  if (sig) {
    caps(w, "Sigue", C.suave, 9);
    w.addSpacer(2);
    const f = fila(w);
    punto(f, sig.color ? new Color(sig.color) : C.sinArea);
    f.addSpacer(5);
    texto(f, sig.titulo, 12, C.texto, "bold");
  }
  aviso(w, d);
}

function mediano(w, d) {
  const p = d.pendientes;
  if (p.total && p.hechas === p.total) return todoListo(w, d);
  const cuerpo = w.addStack();
  cuerpo.layoutHorizontally();
  const izq = cuerpo.addStack();
  izq.layoutVertically();
  izq.size = new Size(88, 0);
  const { d: dia, m, f } = partes(d.hoy);
  caps(izq, DIAS_L[f.getDay()], C.suave, 9.5);
  grande(izq, `${dia}`, 42);
  texto(izq, `${MESES[m - 1]} · sem ${semanaISO(d.hoy)}`, 10.5, C.suave, "bold");
  izq.addSpacer();
  ponerGata(izq, 40);
  izq.addSpacer(3);
  texto(izq, p.total ? `${p.hechas} de ${p.total} ✓` : "día libre", 10.5, C.acento, "heavy");
  cuerpo.addSpacer(12);
  const der = cuerpo.addStack();
  der.layoutVertically();
  const items = p.siguientes.slice(0, 5);
  if (!items.length) texto(der, "Nada pendiente 🐾", 12.5, C.suave, "semibold");
  items.forEach((t, i) => { if (i) der.addSpacer(6); renglon(der, t, true); });
  der.addSpacer();
  aviso(der, d);
}

function grandeW(w, d) {
  const p = d.pendientes;
  const top = fila(w);
  top.topAlignContent();
  const t = top.addStack();
  t.layoutVertically();
  const { d: dia, f } = partes(d.hoy);
  grande(t, `${DIAS_L[f.getDay()]} ${dia}`, 22);
  const sub = p.total ? `${p.hechas} de ${p.total} hechas${p.atrasadas ? ` · ${p.atrasadas} ${p.atrasadas === 1 ? "viene" : "vienen"} de antes` : ""}` : "Hoy no hay nada en tu lista";
  texto(t, sub, 11, C.suave, "bold");
  top.addSpacer();
  ponerGata(top, 52, p.total > 0 && p.hechas === p.total);
  w.addSpacer(8);
  if (p.tres?.length) {
    const b = w.addStack();
    b.layoutHorizontally();
    b.centerAlignContent();
    b.backgroundColor = C.blush;
    b.cornerRadius = 11;
    b.setPadding(6, 10, 6, 10);
    const listas = p.tres.filter((x) => x.hecho).length;
    texto(b, `★ Tus 3 · ${listas}/${p.tres.length}`, 11.5, C.acento, "heavy");
    b.addSpacer(10);
    const sig = p.tres.find((x) => !x.hecho);
    texto(b, sig ? sig.titulo : "¡listas! 🌟", 11.5, C.texto, "bold").minimumScaleFactor = 0.85;
    b.addSpacer();
    w.addSpacer(6);
  }
  // Lo que sigue, por categoría y en el orden de tus categorías.
  let lugar = p.tres?.length ? 7 : 9;
  const grupos = (p.grupos || []).filter((g) => p.siguientes.some((t) => t.grupo === g.grupo));
  for (const g of grupos) {
    if (lugar < 2) break;
    const h = fila(w);
    punto(h, new Color(g.color), 7);
    h.addSpacer(5);
    caps(h, g.grupo, C.suave, 9.5);
    h.addSpacer();
    texto(h, `${g.hechas}/${g.total}`, 9.5, C.suave, "heavy");
    w.addSpacer(3);
    lugar--;
    for (const x of p.siguientes.filter((t) => t.grupo === g.grupo)) {
      if (lugar < 1) break;
      renglon(w, x, true);
      w.addSpacer(4);
      lugar--;
    }
  }
  if (!p.siguientes.length) texto(w, p.total ? "Ya no queda nada 🐾" : "Nada pendiente 🐾", 12.5, C.suave, "semibold");
  w.addSpacer();
  // Abajo: la semana y el reto de ejercicio.
  const pie = fila(w);
  pie.bottomAlignContent();
  if (d.semana?.length) pie.addImage(barrasSemana(d.semana, d.hoy, 196, 48)).imageSize = new Size(196, 48);
  pie.addSpacer();
  const r = calcularReto(d);
  const ej = pie.addStack();
  ej.layoutVertically();
  ej.backgroundColor = C.vino;
  ej.cornerRadius = 12;
  ej.setPadding(6, 9, 6, 9);
  ej.size = new Size(96, 54);
  texto(ej, "EJERCICIO", 8.5, C.rosa, "heavy");
  const n = fila(ej);
  n.bottomAlignContent();
  grande(n, r.logrado ? "🎉" : `${r.llevas}`, 20, C.crema);
  grande(n, `/${RETO.meta}`, 11, C.rosa);
  texto(ej, r.hoy === "hecho" ? "✓ hoy cuenta" : r.racha ? `🔥 ${r.racha} seguidos` : "hoy toca", 9.5, C.naranja, "heavy");
  aviso(w, d);
}

// ---------- tus 3 de hoy (parámetro: tres) ----------

function tresChico(w, d) {
  const tres = d.pendientes.tres || [];
  caps(w, "★ Tus 3 de hoy", C.acento);
  w.addSpacer(8);
  if (!tres.length) {
    const t = w.addText("Elige tus 3 en Mi Semana y aquí te acompañan.");
    t.font = Font.semiboldRoundedSystemFont(12); t.textColor = C.suave;
  }
  for (const x of tres) {
    const f = fila(w);
    texto(f, "★", 13, x.hecho ? C.naranja : C.riel, "bold");
    f.addSpacer(6);
    texto(f, x.titulo, 12.5, x.hecho ? C.suave : C.texto, "bold").minimumScaleFactor = 0.8;
    w.addSpacer(5);
  }
  w.addSpacer();
  const pie = w.addText(tres.length && tres.every((x) => x.hecho) ? "¡las 3, listas! 🌟" : "pasito a pasito ♡");
  pie.font = mano(15);
  pie.textColor = C.acento;
  aviso(w, d);
}
function tresBloqueo(w, d) {
  const tres = d.pendientes.tres || [];
  const hechas = tres.filter((x) => x.hecho).length;
  texto(w, `★ TUS 3 · ${hechas}/${tres.length || 3}`, 11, Color.white(), "heavy");
  const sig = tres.find((x) => !x.hecho);
  texto(w, sig ? sig.titulo : tres.length ? "Listas 🌟" : "Elígelas en Mi Semana", 13, Color.white(), "bold");
}
function tresCirculo(w, d) {
  const tres = d.pendientes.tres || [];
  const hechas = tres.filter((x) => x.hecho).length;
  circuloCon(w, hechas, tres.length || 3, "TUS 3", `${hechas}/${tres.length || 3}`);
}

// ---------- tu ciclo (parámetro: ciclo) ----------
// En la pantalla bloqueada va en modo discreto: la gotita, el día y la fecha, sin la palabra «regla».

function fraseCiclo(c) {
  if (c.enRegla) return "date chance de ir más lento ♡";
  const f = c.falta;
  if (f < 0) return `${-f} ${f === -1 ? "día" : "días"} de retraso`;
  if (f === 0) return "hoy es tu día estimado";
  if (f === 1) return "podría ser mañana";
  if (f <= 3) return `podría ser en ${f} días`;
  if (f >= 6 && f <= 8) return "te falta ~1 semana";
  return `faltan ${f} días`;
}
function cicloChico(w, d) {
  const c = d.ciclo;
  const top = fila(w);
  caps(top, "Tu ciclo ♡", C.acento);
  top.addSpacer();
  texto(top, "💧", 12, C.acento);
  w.addSpacer(8);
  if (!c) {
    grande(w, "Mi ciclo", 24);
    const t = w.addText("Toca para registrar el día que te baja.");
    t.font = Font.semiboldRoundedSystemFont(11.5); t.textColor = C.suave;
    w.addSpacer();
    return aviso(w, d);
  }
  grande(w, c.enRegla ? `Día ${c.diaCiclo} 💧` : `Día ${c.diaCiclo}`, 30);
  texto(w, fraseCiclo(c), 11.5, C.suave, "bold");
  w.addSpacer();
  if (c.pastilla) { texto(w, `💊 pastilla del ${diaMes(c.pastilla)}`, 9.5, C.suave, "bold"); w.addSpacer(3); }
  w.addImage(lineaCiclo(c, d.hoy, 130)).imageSize = new Size(130, 12);
  w.addSpacer(4);
  const f = fila(w);
  texto(f, diaMes(c.inicio), 9.5, C.suave, "heavy");
  f.addSpacer();
  texto(f, c.rango ? `${diaMes(c.rango[0])}–${diaMes(c.rango[1])}` : `≈ ${diaMes(c.siguiente)}`, 9.5, C.acento, "heavy");
  aviso(w, d);
}
function cicloBloqueo(w, d) {
  const c = d.ciclo;
  texto(w, "💧 CICLO", 11, Color.white(), "heavy");
  if (!c) return texto(w, "Regístralo en Mi Semana", 12, Color.white(), "bold");
  texto(w, `Día ${c.diaCiclo}`, 15, Color.white(), "bold");
  texto(w, c.falta < 0 ? `${-c.falta} días tarde` : `≈ ${diaMes(c.siguiente)}`, 12, Color.white(), "semibold");
}
function cicloCirculo(w, d) {
  const c = d.ciclo;
  circuloCon(w, c ? c.diaCiclo : 0, c ? Math.max(c.prom, c.diaCiclo) : 28, "💧", c ? `${c.diaCiclo}` : "–");
}
function cicloLinea(w, d) {
  const c = d.ciclo;
  texto(w, c ? `💧 día ${c.diaCiclo} · ≈ ${diaMes(c.siguiente)}` : "💧 Mi ciclo", 12, Color.white());
}

// ---------- pantalla bloqueada (iOS la pinta en un solo tono) ----------

function circuloCon(w, valor, total, arriba, numero) {
  w.addAccessoryWidgetBackground = true;
  const capa = w.addStack();
  capa.size = new Size(60, 60);
  capa.backgroundImage = anillo(valor, total, 60, 5, Color.white(), new Color("#ffffff", 0.25));
  capa.layoutVertically();
  capa.addSpacer();
  const a = capa.addStack(); a.addSpacer(); texto(a, arriba, 8.5, Color.white(), "heavy"); a.addSpacer();
  const n = capa.addStack(); n.addSpacer(); texto(n, numero, 17, Color.white(), "bold"); n.addSpacer();
  capa.addSpacer();
}
function circulo(w, d) {
  const p = d.pendientes;
  circuloCon(w, p.hechas, p.total, p.total && p.hechas < p.total ? "faltan" : "listo", p.total ? `${p.total - p.hechas}` : "🐾");
}
function rectangulo(w, d) {
  const p = d.pendientes;
  const sig = p.siguientes[0];
  texto(w, `HOY · ${p.hechas} DE ${p.total}`, 11, Color.white(), "heavy");
  texto(w, sig ? sig.titulo : p.total ? "Todo listo 🐾" : "Día libre", 14, Color.white(), "bold");
  if (p.siguientes.length > 1) texto(w, `+ ${p.siguientes.length - 1} más hoy`, 11, Color.white(), "semibold");
}
function linea(w, d) {
  const p = d.pendientes;
  const r = calcularReto(d);
  texto(w, `${p.hechas} de ${p.total} · ejercicio ${r.llevas}${r.hoy === "hecho" ? " ✓" : ""}`, 12, Color.white());
}

// ---------- reto de ejercicio (parámetro del widget: ejercicio) ----------
// Para cambiar el reto o las frases, edita aquí y vuelve a pegar el script en Scriptable.
const URL_BAND_BLOOM = "https://alexia-sv.github.io/Band-Bloom/";
const RETO = { inicio: "2026-12-07", meta: 60, siguiente: "tu esposo" };
const FRASES = [
  "No tienes que tener ganas, solo empezar 10 minutos.",
  "Tu yo de febrero te va a agradecer esta noche.",
  "Un día más en el reto vale más que un día perfecto.",
  "Ponte los tenis. El resto sale solo.",
  "No es motivación, es costumbre. Y la estás construyendo.",
  "Diez minutos cuentan. Cero no.",
  "Lo difícil es arrancar. Después ya vas.",
  "Hoy no tiene que ser el mejor entrenamiento, solo tiene que existir.",
  "Monis te mira desde el tapete. No la decepciones 🐾",
  "Cada cuadrito del reto lo pones tú.",
  "Te prometiste dos meses. Hoy es uno de esos días.",
  "Moverte es la forma más rápida de cambiar cómo te sientes.",
  "La liga morada no se va a estirar sola.",
  "Pequeño y diario le gana a grande y de vez en cuando.",
  "Hazlo por la chica que empezó este reto el 7 de diciembre.",
  "Sudar un poquito, dormir mucho mejor.",
  "Tu cuerpo se acuerda de cada día que no te rendiste.",
  "Empieza con el calentamiento. Ya casi es como haberlo hecho.",
  "Hoy toca demostrarte que sí cumples lo que te dices.",
  "No pienses en los 60 días. Piensa en el de hoy.",
  "Más fuerte que ayer, aunque sea un poquito.",
  "Se vale ir despacio. No se vale no ir.",
  "Pon tu canción favorita y que empiece el bloque.",
  "Ser constante es lo que te hace imparable.",
  "Las ganas llegan a la mitad de la rutina, no antes.",
  "El cansancio de entrenar se va. El orgullo se queda.",
  "Una rutina corta hoy sostiene todo el reto.",
  "Estás construyendo algo que nadie te puede quitar.",
  "Respira, estírate y arranca. Tú puedes con 10 minutos.",
  "Cuando termines este reto, le toca a tu esposo. Ponle el ejemplo.",
];
const FRASES_HECHO = [
  "Hoy ya cuenta. Orgullosa de ti ✨",
  "Listo por hoy. Un cuadrito más para el reto.",
  "Lo hiciste. Ahora a descansar como campeona.",
  "Otro día cumplido. Así se construye.",
  "Hecho. Monis aprueba 🐾",
  "Hoy ganaste tú, no la flojera.",
];
const FRASES_REINICIO = [
  "Volver a empezar también es parte del reto.",
  "Un tropiezo no borra lo que ya aprendiste. Hoy arrancas de nuevo.",
  "Día 1 otra vez, pero ahora ya sabes que puedes.",
];

const elegirFrase = (lista, hoy) => lista[diaNum(hoy) % lista.length];

// Días con ejercicio desde el inicio del reto, en la racha actual: un descanso no suma ni rompe; un día sin marcar reinicia.
function calcularReto(d) {
  const ej = d.habitos.find((h) => h.key === "ejercicio");
  const hist = ej?.historial || [];
  const dias = diaNum(d.hoy) - diaNum(RETO.inicio);
  let llevas = 0;
  let reinicio = false;
  for (let i = ["hecho", "descanso"].includes(hist[0]) ? 0 : 1; i <= dias && i < hist.length; i++) {
    if (hist[i] === "hecho") llevas++;
    else if (hist[i] === "falto") { reinicio = true; break; }
  }
  const llave = fm.joinPath(fm.documentsDirectory(), "mi-semana-reto-logrado.txt");
  if (llevas >= RETO.meta && !fm.fileExists(llave)) fm.writeString(llave, d.hoy);
  const logrado = fm.fileExists(llave) ? fm.readString(llave) : null;
  const hoy = ej?.hoy || "pendiente";
  const faltan = Math.max(0, RETO.meta - llevas);
  // Si hoy falta, hoy puede ser uno de los días que quedan.
  const termina = sumarDias(d.hoy, faltan - (hoy === "hecho" ? 0 : 1));
  const empezo = dias >= 0;
  let frase;
  if (!empezo) frase = `El reto empieza el ${fechaCorta(RETO.inicio)}.`;
  else if (logrado) frase = `¡Lo lograste! ${RETO.meta} días. Ahora le toca a ${RETO.siguiente} 💪`;
  else if (hoy === "hecho") frase = elegirFrase(FRASES_HECHO, d.hoy);
  else if (reinicio && llevas === 0) frase = elegirFrase(FRASES_REINICIO, d.hoy);
  else frase = elegirFrase(FRASES, d.hoy);
  return { llevas, faltan, termina, hoy, frase, logrado, racha: ej?.racha || 0 };
}


// ---------- tamaños del reto (tarjeta vino, como en la app) ----------

function encabezadoReto(w) {
  const s = fila(w);
  caps(s, "Ejercicio", C.rosa);
  s.addSpacer();
  const pill = s.addStack();
  pill.backgroundColor = new Color("#FBF4EE", 0.14);
  pill.cornerRadius = 8;
  pill.setPadding(2, 7, 2, 7);
  texto(pill, `${RETO.meta} días`, 9, C.crema, "heavy");
}
function numeroReto(w, r, tam) {
  const n = fila(w);
  n.bottomAlignContent();
  grande(n, r.logrado ? "🎉" : `${r.llevas}`, tam, C.crema);
  if (!r.logrado) grande(n, ` /${RETO.meta}`, Math.round(tam * 0.45), C.rosa);
}
function pieReto(w, r) {
  const t = r.hoy === "hecho" ? "✓ hoy cuenta" : r.hoy === "descanso" ? "🌙 hoy descanso" : r.racha ? `🔥 ${r.racha} ${r.racha === 1 ? "día" : "días"} seguidos` : "○ hoy toca";
  texto(w, t, 10.5, C.naranja, "heavy");
}
function historialEj(d) {
  return d.habitos.find((h) => h.key === "ejercicio")?.historial || [];
}

function retoChico(w, d) {
  const r = calcularReto(d);
  encabezadoReto(w);
  w.addSpacer(6);
  numeroReto(w, r, 38);
  w.addSpacer();
  w.addImage(puntosSemana(historialEj(d), d.hoy, 130)).imageSize = new Size(130, 26);
  w.addSpacer(6);
  pieReto(w, r);
}

function retoMediano(w, d) {
  const r = calcularReto(d);
  const cuerpo = w.addStack();
  cuerpo.layoutHorizontally();
  const izq = cuerpo.addStack();
  izq.layoutVertically();
  izq.size = new Size(132, 0);
  encabezadoReto(izq);
  izq.addSpacer(6);
  numeroReto(izq, r, 38);
  izq.addSpacer();
  izq.addImage(puntosSemana(historialEj(d), d.hoy, 132)).imageSize = new Size(132, 26);
  cuerpo.addSpacer(16);
  const der = cuerpo.addStack();
  der.layoutVertically();
  const t = der.addText(r.frase);
  t.font = new Font("Didot-Italic", 17);
  t.textColor = C.crema;
  t.lineLimit = 4;
  t.minimumScaleFactor = 0.7;
  der.addSpacer();
  pieReto(der, r);
  const extra = r.logrado ? "" : d.rutina && r.hoy !== "hecho" ? d.rutina.titulo : `termina ~${fechaCorta(r.termina).slice(4)}`;
  if (extra) texto(der, extra, 10.5, C.rosa, "bold");
}

function retoBloqueo(w, d) {
  const r = calcularReto(d);
  texto(w, r.logrado ? "RETO LOGRADO 🎉" : `EJERCICIO · ${r.llevas}/${RETO.meta} ${r.hoy === "hecho" ? "✓" : "○"}`, 11, Color.white(), "heavy");
  const t = w.addText(r.frase);
  t.font = Font.semiboldRoundedSystemFont(12);
  t.textColor = Color.white();
  t.lineLimit = 2;
  t.minimumScaleFactor = 0.8;
}
function retoCirculo(w, d) {
  const r = calcularReto(d);
  circuloCon(w, r.logrado ? RETO.meta : r.llevas, RETO.meta, r.hoy === "hecho" ? "✓ hoy" : "reto", r.logrado ? "🎉" : `${r.llevas}`);
}
function retoLinea(w, d) {
  const r = calcularReto(d);
  texto(w, `Ejercicio ${r.llevas}/${RETO.meta} ${r.hoy === "hecho" ? "✓" : "· hoy toca"}`, 12, Color.white());
}

// ---------- armar ----------

const MODOS = {
  pendientes: { fondo: C.fondo, url: URL_APP,
    dibujos: { small: chico, medium: mediano, large: grandeW, extraLarge: grandeW, accessoryCircular: circulo, accessoryRectangular: rectangulo, accessoryInline: linea } },
  ejercicio: { fondo: C.vino, url: URL_BAND_BLOOM,
    dibujos: { small: retoChico, medium: retoMediano, large: retoMediano, accessoryCircular: retoCirculo, accessoryRectangular: retoBloqueo, accessoryInline: retoLinea } },
  ciclo: { fondo: C.blush, url: URL_APP + "#ciclo",
    dibujos: { small: cicloChico, medium: cicloChico, large: cicloChico, accessoryCircular: cicloCirculo, accessoryRectangular: cicloBloqueo, accessoryInline: cicloLinea } },
  tres: { fondo: C.fondo, url: URL_APP,
    dibujos: { small: tresChico, medium: tresChico, large: tresChico, accessoryCircular: tresCirculo, accessoryRectangular: tresBloqueo, accessoryInline: tresBloqueo } },
};

async function armar(familia, modo = "pendientes") {
  const d = await cargar();
  const m = MODOS[modo] || MODOS.pendientes;
  const w = new ListWidget();
  w.url = enlace(m.url);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const pantallaBloqueo = familia.startsWith("accessory");
  if (!pantallaBloqueo) {
    w.backgroundColor = d.error ? C.fondo : m.fondo;
    w.setPadding(14, 15, 13, 15);
  }
  if (d.error) {
    if (pantallaBloqueo) texto(w, "Mi Semana: abre Scriptable", 11, Color.white());
    else error(w, d.error);
    return w;
  }
  (m.dibujos[familia] || m.dibujos.medium)(w, d);
  if (modo === "ejercicio" && !pantallaBloqueo) aviso(w, d);
  return w;
}

// ---------- arranque ----------

if (config.runsInWidget) {
  const param = String(args.widgetParameter || "").trim().toLowerCase();
  Script.setWidget(await armar(config.widgetFamily || "medium", MODOS[param] ? param : "pendientes"));
} else {
  // Dentro de Scriptable: poner la clave la primera vez y ver cómo se ve.
  if (!Keychain.contains(LLAVE)) await pedirClave();
  const opciones = [
    ["Pendientes · mediano", "medium", "pendientes"],
    ["Pendientes · chico", "small", "pendientes"],
    ["Pendientes · grande", "large", "pendientes"],
    ["Ejercicio · chico", "small", "ejercicio"],
    ["Ejercicio · mediano", "medium", "ejercicio"],
    ["Tu ciclo · chico", "small", "ciclo"],
    ["Tus 3 de hoy · chico", "small", "tres"],
  ];
  const menu = new Alert();
  menu.title = "Mi Semana 🐾";
  menu.message = "¿Qué quieres ver?";
  opciones.forEach(([o]) => menu.addAction(o));
  menu.addAction("Cambiar la clave");
  menu.addCancelAction("Cerrar");
  const op = await menu.presentSheet();
  if (op === opciones.length) {
    await pedirClave();
  } else if (op >= 0) {
    const [, familia, modo] = opciones[op];
    const w = await armar(familia, modo);
    await (familia === "small" ? w.presentSmall() : familia === "large" ? w.presentLarge() : w.presentMedium());
  }
}
Script.complete();
