const $ = (id) => document.getElementById(id);
const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const say = (text) => { $("status").textContent = text; };
let subscription = null;

function toBytes(key) {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - key.length % 4) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function showMessages() {
  const messages = await allMessages();
  $("empty").hidden = messages.length > 0;
  $("list").replaceChildren(...messages.map((m) => {
    const li = document.createElement("li"), title = document.createElement("strong"),
      time = document.createElement("time"), body = document.createElement("p");
    li.className = "message";
    title.textContent = m.title;
    time.textContent = " · " + new Date(m.time).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
    body.textContent = m.body;
    li.append(title, time, body);
    return li;
  }));
}

function render() {
  const connected = subscription && localStorage.getItem("connected") === subscription.endpoint;
  $("install").hidden = standalone;
  $("enable").hidden = !standalone || !!subscription;
  $("connect").hidden = !standalone || !subscription || connected;
  $("history").hidden = !standalone || !connected;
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

(async () => {
  if ("serviceWorker" in navigator) {
    await navigator.serviceWorker.register("sw.js");
    navigator.serviceWorker.addEventListener("message", showMessages);
    const registration = await navigator.serviceWorker.ready;
    if (registration.pushManager) subscription = await registration.pushManager.getSubscription();
    else if (standalone) say("Dieses iPhone braucht mindestens iOS 16.4.");
  }
  render();
  await showMessages();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) showMessages(); });
})().catch((e) => { render(); say("Fehler: " + e.message); });
