// Nachrichten liegen nur auf diesem Gerät (IndexedDB), die letzten 50.
const KEEP = 50;
function openStore() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("nachrichten", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("n", { keyPath: "id", autoIncrement: true });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function addMessage(message) {
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("n", "readwrite"), store = tx.objectStore("n");
    store.add(message);
    store.getAllKeys().onsuccess = (e) => e.target.result.slice(0, -KEEP).forEach((k) => store.delete(k));
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
async function allMessages() {
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const r = db.transaction("n").objectStore("n").getAll();
    r.onsuccess = () => { db.close(); resolve(r.result.reverse()); };
    r.onerror = () => { db.close(); reject(r.error); };
  });
}
