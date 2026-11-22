// Recordatorios de Mi Semana por notificación push, aunque la app esté cerrada.
// La llaman los horarios de pg_cron (con el encabezado x-cron-secret) y la app,
// al activar las notificaciones, para mandar una de prueba (con tu sesión).
//
// Secretos necesarios en Supabase (Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:tu-correo), CRON_SECRET
//
// Noche, en tres niveles (cuerpo {"tipo":"noche","nivel":N}):
//   1 · 10:00 p. m.  arranque del bloque: solo ejercicio
//   2 · 11:15 p. m.  un aviso por cada hábito que falte, con tu racha
//   3 · 12:30 a. m.  última llamada con la versión mínima
// {"segundo": true} se sigue entendiendo como nivel 3.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT")!,
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);
const CRON_SECRET = Deno.env.get("CRON_SECRET")!;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Igual que la app: el día cambia a las 4 a. m., hora del centro de México.
function hoyLocal(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(Date.now() - 4 * 3600_000));
}
const weekday = (k: string) => (new Date(`${k}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunes
const addDays = (k: string, n: number) => {
  const d = new Date(`${k}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
// Para rotar frases: cambia cada día, así no ves siempre el mismo texto.
const diaDelAnio = (k: string) => Math.floor((Date.parse(`${k}T12:00:00Z`) - Date.parse(`${k.slice(0, 4)}-01-01T12:00:00Z`)) / 86_400_000);
const elegir = <T>(lista: T[], hoy: string, salto = 0) => lista[(diaDelAnio(hoy) + salto) % lista.length];

type Msg = { title: string; body: string; tag: string; badge?: number };
type Fila = { dia: string | null; hecho: boolean; nota: string | null; repite: number[] | null; creada: string | null };

// Los mismos hábitos que la app (Casa · sub). `descansos` son las notas que cuentan como día libre.
const NOTA_CANSADA = "Día pesado, descansé 🫶";
const HABITOS = {
  Ejercicio: { dias: [0, 1, 2, 3, 4, 5, 6], descansos: ["Hoy fue descanso 🌙", NOTA_CANSADA], unidad: ["día", "días"] },
  Cuidado: { dias: [0, 1, 2, 3, 4, 6], descansos: ["Hoy no me maquillé", NOTA_CANSADA], unidad: ["noche", "noches"] },
} as const;
type Sub = keyof typeof HABITOS;

// Igual que la racha de la app: días programados hechos seguidos; un descanso no la rompe, un día sin marcar sí.
// Aquí el día de hoy todavía falta, así que cuenta desde ayer.
function racha(sub: Sub, filas: Fila[], hoy: string): number {
  const h = HABITOS[sub];
  const abierta = filas.find((t) => !t.hecho);
  const sched: readonly number[] = abierta?.repite?.length ? abierta.repite : h.dias;
  const inicio = filas.map((t) => (t.creada ? t.creada.slice(0, 10) : t.dia)).filter(Boolean).sort()[0] as string | undefined;
  if (!inicio) return 0;
  const porDia = new Map<string, "done" | "skip">();
  for (const t of filas) if (t.hecho && t.dia) porDia.set(t.dia, (h.descansos as readonly string[]).includes(t.nota ?? "") ? "skip" : "done");
  let n = 0;
  for (let dk = addDays(hoy, -1), i = 0; i < 400 && dk >= inicio; i++, dk = addDays(dk, -1)) {
    const s = porDia.get(dk);
    if (s === "done") n++;
    else if (!s && sched.includes(weekday(dk))) break;
  }
  return n;
}

const cuantos = (sub: Sub, n: number) => `${n} ${HABITOS[sub].unidad[n === 1 ? 0 : 1]}`;

function textoEjercicio(nivel: number, r: number, hoy: string): Msg {
  if (nivel === 1) {
    const opciones = r >= 2
      ? [
          { title: `🔥 Llevas ${cuantos("Ejercicio", r)}`, body: "Tu bloque de la noche ya empezó. Abre Band&Bloom y súmale uno más." },
          { title: "🌙 Hora de tu bloque", body: `Vas en ${cuantos("Ejercicio", r)} seguidos. Hoy toca seguirle, aunque sea la rutina corta.` },
        ]
      : [
          { title: "🌙 Hora de tu bloque", body: "10 minutos con Band&Bloom y hoy ya cuenta. Monis te espera en el tapete 🐾" },
          { title: "💪 ¿Arrancamos?", body: "Ponte los tenis y abre la rutina de hoy. Lo difícil es empezar." },
        ];
    return { ...elegir(opciones, hoy), tag: "ejercicio" };
  }
  if (nivel === 2) {
    return r >= 2
      ? { title: `🔥 Tu racha de ${cuantos("Ejercicio", r)} sigue viva`, body: "Solo falta el ejercicio de hoy. 10 minutos y la salvas.", tag: "ejercicio" }
      : elegir([
          { title: "💪 Todavía no haces ejercicio", body: "La rutina corta de Band&Bloom dura 10 minutos. Ahorita es buen momento.", tag: "ejercicio" },
          { title: "⏳ Se va la noche", body: "Un poco de ejercicio hoy y mañana te lo agradeces. Abre Band&Bloom.", tag: "ejercicio" },
        ], hoy);
  }
  return r >= 2
    ? { title: `⚠️ Tu racha de ${cuantos("Ejercicio", r)} se rompe hoy`, body: "Versión mínima: 5 minutos de movilidad. Si fue un día pesado, márcalo y no se rompe.", tag: "ejercicio" }
    : { title: "⏰ Última llamada para moverte", body: "5 minutos de estiramientos y cuenta. Si fue un día pesado, márcalo como descanso.", tag: "ejercicio" };
}

function textoCuidado(nivel: number, r: number, hoy: string): Msg {
  if (nivel <= 2) {
    return r >= 2
      ? { title: `✨ ${cuantos("Cuidado", r)} cuidando tu piel`, body: "Desmaquíllate antes de que te gane el sueño y súmale una más.", tag: "cuidado" }
      : elegir([
          { title: "🧴 Desmaquíllate ya", body: "Ahorita que sigues despierta: agua micelar y listo. Tu piel lo nota." },
          { title: "🌙 Antes de que se te pase", body: "Deja el desmaquillado hecho y ya puedes acostarte tranquila." },
        ].map((m) => ({ ...m, tag: "cuidado" })), hoy, 1);
  }
  return r >= 2
    ? { title: `⚠️ Tu racha de ${cuantos("Cuidado", r)} se rompe hoy`, body: "1 minuto: agua micelar y un algodón. Si no te maquillaste, márcalo y listo.", tag: "cuidado" }
    : { title: "😴 Antes de dormir", body: "1 minuto: agua micelar y un algodón. Si hoy no te maquillaste, márcalo y listo.", tag: "cuidado" };
}

// Pendientes de hoy (y atrasados) para el globito del ícono.
async function pendientesHoy(userId: string, hoy: string): Promise<number> {
  const { count } = await db.from("tareas").select("id", { count: "exact", head: true })
    .eq("user_id", userId).eq("hecho", false).not("dia", "is", null).lte("dia", hoy);
  return count ?? 0;
}

// Un aviso por cada hábito de hoy sin marcar (incluye el que se arrastra de ayer si hoy también toca).
async function mensajesNoche(userId: string, hoy: string, nivel: number): Promise<Msg[]> {
  const subs: Sub[] = nivel === 1 ? ["Ejercicio"] : ["Ejercicio", "Cuidado"];
  const { data } = await db.from("tareas").select("sub, dia, hecho, nota, repite, creada")
    .eq("user_id", userId).eq("area", "casa").in("sub", subs);
  const filas = (data ?? []) as (Fila & { sub: Sub })[];
  const msgs: Msg[] = [];
  for (const sub of subs) {
    const mias = filas.filter((t) => t.sub === sub);
    const falta = mias.some((t) => !t.hecho && t.dia && t.dia <= hoy && (t.dia === hoy || (t.repite ?? []).includes(weekday(hoy))));
    if (!falta) continue;
    const r = racha(sub, mias, hoy);
    msgs.push(sub === "Ejercicio" ? textoEjercicio(nivel, r, hoy) : textoCuidado(nivel, r, hoy));
  }
  return msgs;
}

// Obligatorios de hoy (y atrasados) y de mañana.
async function mensajeManana(userId: string, hoy: string): Promise<Msg | null> {
  const manana = addDays(hoy, 1);
  const { data } = await db.from("tareas").select("titulo, dia")
    .eq("user_id", userId).eq("obligatorio", true).eq("hecho", false).lte("dia", manana);
  const items = data ?? [];
  if (!items.length) return null;
  const partes = [];
  const deHoy = items.filter((t) => t.dia <= hoy).map((t) => t.titulo);
  const deManana = items.filter((t) => t.dia === manana).map((t) => t.titulo);
  if (deHoy.length) partes.push(`Hoy: ${deHoy.join(", ")}`);
  if (deManana.length) partes.push(`Mañana: ${deManana.join(", ")}`);
  return { title: "⚑ Obligatorios", body: partes.join(" · "), tag: "manana" };
}

async function enviar(userId: string, msg: Msg): Promise<number> {
  const { data: subs } = await db.from("push_subs").select("endpoint, p256dh, auth").eq("user_id", userId);
  let enviados = 0;
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { urgency: "high" });
      enviados++;
    } catch (e) {
      // 404/410: ese dispositivo ya no tiene la suscripción; se borra.
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subs").delete().eq("endpoint", s.endpoint);
      else console.error("push", code, (e as Error).message);
    }
  }
  return enviados;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const { tipo = "noche", segundo = false, nivel: nivelPedido } = await req.json().catch(() => ({}));
  const nivel = [1, 2, 3].includes(Number(nivelPedido)) ? Number(nivelPedido) : segundo ? 3 : 2;

  if (tipo === "prueba") {
    const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
    const { data } = await db.auth.getUser(jwt);
    if (!data.user) return json({ error: "Inicia sesión" }, 401);
    const badge = await pendientesHoy(data.user.id, hoyLocal());
    const enviados = await enviar(data.user.id, { title: "¡Listo! 🐾", body: "Así se verán tus recordatorios de Mi Semana.", tag: "prueba", badge });
    return json({ enviados });
  }

  if (req.headers.get("x-cron-secret") !== CRON_SECRET) return json({ error: "No autorizado" }, 401);
  const hoy = hoyLocal();
  const { data: subs } = await db.from("push_subs").select("user_id");
  let enviados = 0;
  for (const userId of new Set((subs ?? []).map((s) => s.user_id as string))) {
    const msgs = tipo === "manana"
      ? [await mensajeManana(userId, hoy)].filter((m): m is Msg => !!m)
      : await mensajesNoche(userId, hoy, nivel);
    if (!msgs.length) continue;
    const badge = await pendientesHoy(userId, hoy);
    for (const m of msgs) enviados += await enviar(userId, { ...m, badge });
  }
  return json({ tipo, nivel, hoy, enviados });
});
