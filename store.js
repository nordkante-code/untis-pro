// Alles liegt nur auf diesem Gerät (IndexedDB): die letzten 50 Nachrichten und der Stundenplan.
const KEEP = 50, KEEP_DAYS = 14;
function openStore() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("nachrichten", 2);
    r.onupgradeneeded = () => {
      const names = r.result.objectStoreNames;
      if (!names.contains("n")) r.result.createObjectStore("n", { keyPath: "id", autoIncrement: true });
      if (!names.contains("plan")) r.result.createObjectStore("plan");
    };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); resolve(r.result); };
    r.onerror = () => reject(r.error);
  });
}
async function run(name, mode, work) {
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode), request = work(tx.objectStore(name));
    tx.oncomplete = () => { db.close(); resolve(request && request.result); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
  });
}
const addMessage = (message) => run("n", "readwrite", (store) => {
  store.add(message);
  store.getAllKeys().onsuccess = (e) => e.target.result.slice(0, -KEEP).forEach((k) => store.delete(k));
});
const allMessages = async () => (await run("n", "readonly", (store) => store.getAll())).reverse();
const loadPlan = () => run("plan", "readonly", (store) => store.get("aktuell"));

function dayPlus(day, n) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

async function unpackPlan(packed) {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const p = JSON.parse(await new Response(stream).text());
  return {
    time: p.t, from: p.von, until: p.bis, since: p.von,
    lessons: p.l.map(([day, start, end, subject, room, teacher, cancelled, oldRoom, oldTeacher, details]) => ({
      date: dayPlus(p.von, day), start, end, subject: p.f[subject], room, teacher, cancelled: !!cancelled, oldRoom, oldTeacher,
      homework: details[0] || [], exam: details[1] || "", content: details[2] || "", notes: [3, 4, 5, 6].map((i) => details[i]).filter(Boolean),
    })),
  };
}

// Der neue Plan ersetzt nur seinen Zeitraum. Vergangene Tage bleiben zwei Wochen stehen.
function mergePlan(old, plan) {
  if (old && old.time > plan.time) return old;
  if (!old || dayPlus(old.until, 1) < plan.from) return plan;     // dazwischen fehlen Tage
  const oldest = dayPlus(plan.from, -KEEP_DAYS);
  const kept = old.lessons.filter((l) => l.date >= oldest && (l.date < plan.from || l.date > plan.until));
  return { ...plan, since: old.since < oldest ? oldest : old.since, until: old.until > plan.until ? old.until : plan.until, lessons: [...kept, ...plan.lessons] };
}
async function savePlan(packed) {
  const plan = mergePlan(await loadPlan(), await unpackPlan(packed));
  await run("plan", "readwrite", (store) => store.put(plan, "aktuell"));
}
