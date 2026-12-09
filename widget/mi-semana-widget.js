// Mi Semana · widget para iPhone (app Scriptable).
// Muestra tus pendientes de hoy, la racha de ejercicio y de desmaquillado, y la rutina de Band&Bloom.
// Solo lee tus datos; para palomear algo abre Mi Semana.
//
// Instalación: Scriptable → + → pega este archivo completo → nómbralo "Mi Semana".
// La primera vez que lo corras dentro de Scriptable te pide la clave del widget (se guarda en el llavero del iPhone).
// Luego: mantén presionada la pantalla de inicio → + → Scriptable → elige tamaño → toca el widget → Script: Mi Semana.
// Tamaños: chico, mediano y grande en inicio; círculo, rectángulo y línea en la pantalla bloqueada.
// Widget del reto de ejercicio: el mismo script con "ejercicio" en el campo Parameter del widget.

const URL_FUNCION = "https://yuusedshkqztfzofcasq.supabase.co/functions/v1/widget";
const URL_APP = "https://alexia-sv.github.io/mi-semana/";
// true: intenta abrir con webapp:// (función de iOS sin documentar). Probado el 7 dic 2026: desde Scriptable no sirve (abre la lista de scripts).
// false: enlace normal, que en tu iPhone sí abre la app de la pantalla de inicio.
const ABRIR_COMO_APP = false;
const enlace = (url) => (ABRIR_COMO_APP ? url.replace(/^https:\/\//, "webapp://") : url);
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
  lineaReto(der, d);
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
  lineaReto(t, d);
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

// "🔥3 ✨5" con los hábitos que haya (desde el 8 dic solo queda ejercicio).
function rachasCortas(d, sufijo) {
  return d.habitos.map((h) => `${h.key === "ejercicio" ? "🔥" : "✨"}${h.racha}${sufijo(h)}`).join("  ");
}

// Línea del reto dentro de la tarjeta de hábitos.
function lineaReto(stack, d) {
  const r = calcularReto(d);
  const f = stack.addStack();
  f.layoutHorizontally();
  texto(f, r.logrado ? "Reto logrado 🎉" : `Reto ${r.llevas} de ${RETO.meta}`, 11, C.menta, "bold");
}

function rectangulo(w, d) {
  const p = d.pendientes;
  texto(w, `Hoy ${p.hechas} de ${p.total}`, 14, Color.white(), "bold");
  const m = (h) => (h.hoy === "hecho" ? "✓" : h.hoy === "descanso" ? "🌙" : "○");
  const r = calcularReto(d);
  texto(w, `${rachasCortas(d, (h) => " " + m(h))}   Reto ${r.llevas}/${RETO.meta}`, 12, Color.white(), "semibold");
  if (d.rutina) texto(w, d.rutina.titulo, 11, Color.white());
}

function linea(w, d) {
  const p = d.pendientes;
  texto(w, `${p.hechas}/${p.total} hoy · ${rachasCortas(d, () => "")}`, 12, Color.white());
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

// ---------- reto de ejercicio (parámetro del widget: ejercicio) ----------
// Para cambiar el reto o las frases, edita aquí y vuelve a pegar el script en Scriptable.
const URL_BAND_BLOOM = "https://alexia-sv.github.io/Band-Bloom/";
const RETO = { inicio: "2026-12-07", meta: 60, siguiente: "tu esposo" };
const VERDE = {
  fondo: Color.dynamic(new Color("#dff0e8"), new Color("#15271f")),
  tinta: Color.dynamic(new Color("#11372b"), new Color("#e6f5ee")),
  suave: Color.dynamic(new Color("#3f6f5e"), new Color("#9fcfbd")),
  fuerte: Color.dynamic(new Color("#0f6e56"), new Color("#7fe0c8")),
};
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

const diaNum = (k) => Math.floor(Date.parse(k + "T12:00:00Z") / 86400000);
const sumarDias = (k, n) => new Date((diaNum(k) + n) * 86400000).toISOString().slice(0, 10);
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

function fraseGrande(stack, frase, tam, lineas) {
  const t = stack.addText(frase);
  t.font = new Font("Georgia", tam);
  t.textColor = VERDE.tinta;
  t.lineLimit = lineas;
  t.minimumScaleFactor = 0.7;
}

function encabezadoReto(w, r, corto) {
  const s = w.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  texto(s, corto ? "Reto" : "Reto 60 días", 12, VERDE.suave, "semibold");
  s.addSpacer();
  texto(s, r.logrado ? "🎉" : `${r.llevas}`, 15, VERDE.fuerte, "bold");
  if (!r.logrado) texto(s, ` de ${RETO.meta}`, 11, VERDE.suave, "semibold");
}

function pieReto(w, r, d, compacto) {
  const s = w.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  const marca = r.hoy === "hecho" ? "✓ hoy cuenta" : r.hoy === "descanso" ? "🌙 descanso" : "○ hoy falta";
  texto(s, marca, 11, r.hoy === "hecho" ? VERDE.fuerte : VERDE.suave, "bold");
  if (!compacto) {
    s.addSpacer();
    const extra = r.logrado ? `🔥 ${r.racha} días` : d.rutina && r.hoy !== "hecho" ? d.rutina.titulo : `termina ~${fechaCorta(r.termina).slice(4)}`;
    texto(s, extra, 11, VERDE.suave, "semibold");
  }
}

function retoChico(w, d) {
  const r = calcularReto(d);
  encabezadoReto(w, r, true);
  w.addSpacer(6);
  fraseGrande(w, r.frase, 15, 5);
  w.addSpacer();
  pieReto(w, r, d, true);
}

function retoMediano(w, d) {
  const r = calcularReto(d);
  encabezadoReto(w, r, false);
  w.addSpacer(6);
  fraseGrande(w, r.frase, 19, 3);
  w.addSpacer();
  pieReto(w, r, d, false);
}

function retoBloqueo(w, d) {
  const r = calcularReto(d);
  texto(w, r.logrado ? "Reto logrado 🎉" : `Reto ${r.llevas}/${RETO.meta} ${r.hoy === "hecho" ? "✓" : "○"}`, 13, Color.white(), "bold");
  const t = w.addText(r.frase);
  t.font = Font.regularRoundedSystemFont(11);
  t.textColor = Color.white();
  t.lineLimit = 2;
  t.minimumScaleFactor = 0.8;
}

// Círculo: anillo que se llena hacia los 60 días, con los días que llevas en medio.
function retoCirculo(w, d) {
  const r = calcularReto(d);
  w.addAccessoryWidgetBackground = true;
  const capa = w.addStack();
  capa.size = new Size(60, 60);
  capa.backgroundImage = anillo(r.logrado ? RETO.meta : r.llevas, RETO.meta, 60, 5, Color.white(), new Color("#ffffff", 0.25));
  capa.layoutVertically();
  capa.addSpacer();
  const n = capa.addStack();
  n.addSpacer();
  texto(n, r.logrado ? "🎉" : `${r.llevas}`, 19, Color.white(), "bold");
  n.addSpacer();
  const l = capa.addStack();
  l.addSpacer();
  texto(l, r.logrado ? "logrado" : r.hoy === "hecho" ? "✓ hoy" : "de 60", 8, Color.white(), "semibold");
  l.addSpacer();
  capa.addSpacer();
}

function retoLinea(w, d) {
  const r = calcularReto(d);
  texto(w, `Reto ${r.llevas}/${RETO.meta} ${r.hoy === "hecho" ? "✓" : "· hoy falta"}`, 12, Color.white());
}

async function armar(familia, modo = "pendientes") {
  const d = await cargar();
  const w = new ListWidget();
  const reto = modo === "ejercicio";
  w.url = enlace(reto ? URL_BAND_BLOOM : URL_APP);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const pantallaBloqueo = familia.startsWith("accessory");
  const img = pantallaBloqueo || reto ? null : await icono();
  if (!pantallaBloqueo) {
    w.backgroundColor = reto ? VERDE.fondo : C.fondo;
    w.setPadding(14, 14, 12, 14);
  }
  if (d.error) {
    if (pantallaBloqueo) texto(w, "Mi Semana: abre Scriptable", 11, Color.white());
    else error(w, d.error, img);
    return w;
  }
  const dibujos = reto
    ? { small: retoChico, accessoryCircular: retoCirculo, accessoryRectangular: retoBloqueo, accessoryInline: retoLinea }
    : { small: chico, medium: mediano, large: grande, extraLarge: grande, accessoryCircular: circulo, accessoryRectangular: rectangulo, accessoryInline: linea };
  (dibujos[familia] || (reto ? retoMediano : mediano))(w, d, img);
  if (reto && !pantallaBloqueo) aviso(w, d);
  return w;
}

// ---------- arranque ----------
// En el widget, el campo "Parameter" elige cuál: vacío = pendientes del día; "ejercicio" = reto con frase del día.

if (config.runsInWidget) {
  const modo = String(args.widgetParameter || "").trim().toLowerCase() === "ejercicio" ? "ejercicio" : "pendientes";
  Script.setWidget(await armar(config.widgetFamily || "medium", modo));
} else {
  // Dentro de Scriptable: poner la clave la primera vez y ver cómo se ve.
  if (!Keychain.contains(LLAVE)) await pedirClave();
  const opciones = [
    ["Pendientes · mediano", "medium", "pendientes"],
    ["Pendientes · chico", "small", "pendientes"],
    ["Pendientes · grande", "large", "pendientes"],
    ["Reto de ejercicio · mediano", "medium", "ejercicio"],
    ["Reto de ejercicio · chico", "small", "ejercicio"],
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
