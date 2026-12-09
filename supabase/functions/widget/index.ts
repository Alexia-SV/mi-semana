// Resumen del día para el widget del iPhone (app Scriptable). Solo lee; nunca cambia nada.
// Se llama con GET y el encabezado x-widget-token. La clave se compara contra su huella
// (sha-256) guardada en public.widget_tokens, así que la clave misma no queda en la base.
//
// Al desplegarla en Supabase: Edge Functions → nombre "widget" → apaga "Verify JWT".
// No necesita secretos nuevos (usa SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY, que ya vienen).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// ---------- lógica (pura, se prueba sin Supabase) ----------

// Igual que la app: el día cambia a las 4 a. m., hora del centro de México.
export function hoyLocal(ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(ahora.getTime() - 4 * 3600_000));
}
const weekday = (k: string) => (new Date(`${k}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunes
const addDays = (k: string, n: number) => {
  const d = new Date(`${k}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export type Tarea = {
  titulo: string; area: string | null; sub: string | null; dia: string | null; hecho: boolean;
  obligatorio: boolean | null; foco: string | null; orden: number | null;
};
export type FilaHabito = { sub: string; dia: string | null; hecho: boolean; nota: string | null; repite: number[] | null; creada: string | null };
export type Sesion = { routine_id: string; fecha: string; status: string; completed_sets?: unknown[] | null };
// Como en Band&Bloom: cuenta si se completó o si se terminó antes con al menos una serie.
const cuentaComoEjercicio = (s: Sesion) => s.status === "completed" || (s.completed_sets?.length ?? 0) > 0;

// Los mismos hábitos que la app (Casa · sub). `descansos` son las notas que cuentan como día libre.
const NOTA_CANSADA = "Día pesado, descansé 🫶";
// (El de desmaquillarse se quitó el 8 dic 2026.)
const HABITOS = [
  { key: "ejercicio", sub: "Ejercicio", nombre: "Ejercicio", dias: [0, 1, 2, 3, 4, 5, 6], descansos: ["Hoy fue descanso 🌙", NOTA_CANSADA], unidad: ["día", "días"] },
];
// Días con ejercicio o descanso marcados en Band&Bloom: cuentan aunque Mi Semana no se haya palomeado.
export type Extra = { hechos: Set<string>; descansos: Set<string> };
const esHabito = (t: { area: string | null; sub: string | null }) => t.area === "casa" && HABITOS.some((h) => h.sub === t.sub);

// Estado y racha como en la tarjeta de hábitos de la app (habitData en index.html):
// hoy cuenta si ya está hecho; un descanso no rompe la racha; un día programado sin marcar sí.
export function habito(h: (typeof HABITOS)[number], filas: FilaHabito[], hoy: string, extra?: Extra) {
  const recs = filas.filter((t) => t.sub === h.sub);
  const abierta = recs.find((t) => !t.hecho);
  const sched = abierta?.repite?.length ? abierta.repite : h.dias;
  const inicio = recs.map((t) => (t.creada ? hoyLocal(new Date(t.creada)) : t.dia)).filter(Boolean).sort()[0] ?? hoy;
  const porDia = new Map<string, "hecho" | "descanso">();
  for (const t of recs) if (t.hecho && t.dia) porDia.set(t.dia, h.descansos.includes(t.nota ?? "") ? "descanso" : "hecho");
  for (const dk of extra?.descansos ?? []) if (!porDia.has(dk)) porDia.set(dk, "descanso");
  for (const dk of extra?.hechos ?? []) porDia.set(dk, "hecho");
  const estado = (dk: string) => {
    if (porDia.has(dk)) return porDia.get(dk)!;
    if (!sched.includes(weekday(dk)) || dk < inicio) return "libre";
    return dk < hoy ? "falto" : "pendiente";
  };
  let racha = 0;
  for (let dk = ["hecho", "descanso"].includes(estado(hoy)) ? hoy : addDays(hoy, -1), i = 0; i < 400 && dk >= inicio; i++, dk = addDays(dk, -1)) {
    const s = estado(dk);
    if (s === "hecho") racha++;
    else if (s === "falto") break;
  }
  // Los últimos 120 días (posición 0 = hoy), para que el widget calcule retos sin cambiar esta función.
  const historial = Array.from({ length: 120 }, (_, i) => estado(addDays(hoy, -i)));
  return { key: h.key, nombre: h.nombre, hoy: estado(hoy), racha, unidad: h.unidad[racha === 1 ? 0 : 1], historial };
}

// Pendientes de hoy igual que la sección Hoy: lo de hoy, lo atrasado que se arrastra y lo ya hecho hoy.
export function pendientes(tareas: Tarea[], hoy: string) {
  const deHoy = tareas.filter((t) => t.dia && (t.hecho ? t.dia === hoy : t.dia <= hoy));
  const abiertas = deHoy.filter((t) => !t.hecho && !esHabito(t)).sort((a, b) =>
    Number(b.foco === hoy) - Number(a.foco === hoy) ||
    Number(!!b.obligatorio) - Number(!!a.obligatorio) ||
    (a.orden ?? Infinity) - (b.orden ?? Infinity) ||
    (a.dia ?? "").localeCompare(b.dia ?? ""));
  return {
    hechas: deHoy.filter((t) => t.hecho).length,
    total: deHoy.length,
    siguientes: abiertas.slice(0, 6).map((t) => ({
      titulo: t.titulo, obligatorio: !!t.obligatorio, atrasado: (t.dia ?? hoy) < hoy, area: t.area,
    })),
  };
}

// Band&Bloom: lo que toca hoy según tu plan y cuántos entrenamientos llevas en la semana (lunes a domingo).
const RUTINAS: Record<string, string> = {
  a: "A · Piernas", b: "B · Tren superior", c: "C · Cuerpo completo", d: "D · Cardio sin saltos",
  e: "E · Glúteos", f: "F · Core y cardio corto", short: "Rutina corta", mobility: "Movilidad diaria",
};
const DIAS_BB = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const cuentaParaMeta = (id: string) => id !== "mobility" && id in RUTINAS;

// deno-lint-ignore no-explicit-any
export function extraBandBloom(datos: any, sesiones: Sesion[]): Extra {
  return {
    hechos: new Set(sesiones.filter(cuentaComoEjercicio).map((s) => s.fecha)),
    descansos: new Set(Array.isArray(datos?.restDays) ? datos.restDays : []),
  };
}

// deno-lint-ignore no-explicit-any
export function rutina(datos: any, sesiones: Sesion[], hoy: string) {
  const prefs = datos?.preferences;
  if (!prefs?.plan) return null;
  const lunes = addDays(hoy, -weekday(hoy));
  const completas = sesiones.filter(cuentaComoEjercicio);
  const semana = completas.filter((s) => s.fecha >= lunes && s.fecha <= hoy && cuentaParaMeta(s.routine_id)).length;
  const meta = Number(prefs.weeklyStrengthGoal) || 3;
  const deHoy = completas.filter((s) => s.fecha === hoy && cuentaParaMeta(s.routine_id));
  if (deHoy.length) return { titulo: RUTINAS[deHoy[deHoy.length - 1].routine_id], estado: "hecha", semana, meta };
  if (Array.isArray(datos.restDays) && datos.restDays.includes(hoy)) return { titulo: "Descanso", estado: "descanso", semana, meta };
  const slot = prefs.plan[DIAS_BB[weekday(hoy)]];
  if (slot?.type === "strength" && RUTINAS[slot.routineId]) return { titulo: RUTINAS[slot.routineId], estado: "pendiente", semana, meta };
  if (slot?.type === "mobility-optional") return { titulo: "Movilidad opcional", estado: "libre", semana, meta };
  return { titulo: "Descanso", estado: "libre", semana, meta };
}

// ---------- servidor ----------

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function huella(texto: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const token = req.headers.get("x-widget-token") ?? "";
  if (token.length < 20) return json({ error: "Falta la clave del widget" }, 401);
  const { data: fila } = await db.from("widget_tokens").select("user_id").eq("token_hash", await huella(token)).maybeSingle();
  if (!fila) return json({ error: "Clave del widget incorrecta" }, 401);
  const uid = fila.user_id as string;

  const hoy = hoyLocal();
  const [tareas, habitos, datos, sesiones] = await Promise.all([
    db.from("tareas").select("titulo, area, sub, dia, hecho, obligatorio, foco, orden")
      .eq("user_id", uid).lte("dia", hoy).or(`hecho.eq.false,dia.eq.${hoy}`),
    db.from("tareas").select("sub, dia, hecho, nota, repite, creada")
      .eq("user_id", uid).eq("area", "casa").in("sub", HABITOS.map((h) => h.sub)),
    db.from("bb_datos").select("datos").eq("user_id", uid).maybeSingle(),
    db.from("bb_sesiones").select("routine_id, fecha, status, completed_sets").eq("user_id", uid).gte("fecha", addDays(hoy, -120)).lte("fecha", hoy),
  ]);
  const error = tareas.error || habitos.error;
  if (error) {
    console.error("widget", error.message);
    return json({ error: "No se pudo leer Mi Semana" }, 500);
  }
  const ses = (sesiones.data ?? []) as Sesion[];
  const extra = extraBandBloom(datos.data?.datos, ses);
  return json({
    hoy,
    actualizado: new Date().toISOString(),
    pendientes: pendientes((tareas.data ?? []) as Tarea[], hoy),
    habitos: HABITOS.map((h) => habito(h, (habitos.data ?? []) as FilaHabito[], hoy, h.key === "ejercicio" ? extra : undefined)),
    rutina: rutina(datos.data?.datos, ses, hoy),
  });
});
