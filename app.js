const $ = (id) => document.getElementById(id);
const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const say = (text) => { $("status").textContent = text; };
let subscription = null, tab = "plan";

function toBytes(key) {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - key.length % 4) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function showMessages() {
  const messages = await allMessages();
  $("empty").hidden = messages.length > 0;
  $("list").replaceChildren(...messages.map((m) => {
    const li = el("li", "message");
    li.append(el("strong", "", m.title),
      el("time", "", " · " + new Date(m.time).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })), el("p", "", m.body));
    return li;
  }));
}
const refresh = () => Promise.all([showPlan(), showMessages()]);

function render() {
  const connected = subscription && localStorage.getItem("connected") === subscription.endpoint;
  $("install").hidden = standalone;
  $("enable").hidden = !standalone || !!subscription;
  $("connect").hidden = !standalone || !subscription || connected;
  $("tabs").hidden = !standalone || !connected;
  $("plan").hidden = !standalone || !connected || tab !== "plan";
  $("history").hidden = !standalone || !connected || tab !== "history";
  document.body.classList.toggle("connected", !$("tabs").hidden);
  for (const b of $("tabs").children) b.setAttribute("aria-current", b.dataset.tab === tab ? "page" : "false");
}

$("enableButton").onclick = async () => {
  try {
    if (await Notification.requestPermission() !== "granted") {
      say("Mitteilungen sind nicht erlaubt. Schalte sie in den Einstellungen unter Mitteilungen → Untis Pro ein.");
      return;
    }
    const registration = await navigator.serviceWorker.ready;
    subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(PUBLIC_KEY) });
    say("");
    render();
  } catch (e) { say("Das hat nicht geklappt: " + e.message); }
};

$("copyButton").onclick = async () => {
  try {
    await navigator.clipboard.writeText("untispro:" + btoa(JSON.stringify(subscription)));
    say("Kopiert. Füge den Code jetzt auf dem Mac ein.");
  } catch (e) { say("Kopieren hat nicht geklappt: " + e.message); }
};

$("doneButton").onclick = () => { localStorage.setItem("connected", subscription.endpoint); say(""); render(); };
$("reconnectButton").onclick = () => { localStorage.removeItem("connected"); render(); };
for (const b of $("tabs").children) b.onclick = () => { tab = b.dataset.tab; render(); scrollTo(0, 0); };
$("before").onclick = () => moveWeek(-1);
$("after").onclick = () => moveWeek(1);
$("today").onclick = () => { monday = null; drawWeek(); };
$("close").onclick = () => $("lesson").close();
$("lesson").onclick = (e) => { if (e.target === $("lesson")) $("lesson").close(); };

let touch = null;
$("grid").addEventListener("touchstart", (e) => { touch = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
$("grid").addEventListener("touchend", (e) => {
  if (!touch) return;
  const x = e.changedTouches[0].clientX - touch.clientX, y = e.changedTouches[0].clientY - touch.clientY;
  if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) moveWeek(x < 0 ? 1 : -1);
}, { passive: true });

(async () => {
  let opened = isoDay(new Date());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (opened !== isoDay(new Date())) { opened = isoDay(new Date()); monday = null; }
    refresh();
  });
  await refresh();
  if ("serviceWorker" in navigator) {
    await navigator.serviceWorker.register("sw.js");
    navigator.serviceWorker.addEventListener("message", refresh);
    const registration = await navigator.serviceWorker.ready;
    if (registration.pushManager) subscription = await registration.pushManager.getSubscription();
    else if (standalone) say("Dieses iPhone braucht mindestens iOS 16.4.");
  }
  render();
})().catch((e) => { render(); say("Fehler: " + e.message); });
