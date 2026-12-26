// Wochenansicht
const PX = 1.15;            // Höhe einer Minute
let plan = null, monday = null;
const pad = (n) => String(n).padStart(2, "0");
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const clock = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const shortDay = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}.`;
const mondayOf = (iso) => dayPlus(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));
const weekdayOf = (iso) => (new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7;

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

// Am Wochenende geht es mit der nächsten Woche los, außer am Wochenende ist selbst Unterricht
function startWeek() {
  const today = isoDay(new Date());
  const lessonsLeft = plan && plan.lessons.some((l) => l.date >= today && mondayOf(l.date) === mondayOf(today));
  return weekdayOf(today) > 4 && !lessonsLeft ? dayPlus(mondayOf(today), 7) : mondayOf(today);
}

// Gleichzeitige Stunden stehen nebeneinander
function lanes(lessons) {
  const placed = [];
  let group = [], end = -1;
  const close = () => { const n = Math.max(0, ...group.map((g) => g.lane + 1)); group.forEach((g) => { g.of = n; }); group = []; };
  for (const lesson of [...lessons].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (lesson.start >= end) { close(); end = -1; }
    let lane = 0;
    while (group.some((g) => g.lane === lane && g.lesson.end > lesson.start)) lane++;
    const item = { lesson, lane, of: 1 };
    group.push(item); placed.push(item);
    end = Math.max(end, lesson.end);
  }
  close();
  return placed;
}

function hue(subject) {
  let h = 0;
  for (const c of subject.split(" ")[0]) h = (h * 31 + c.codePointAt(0)) % 9973;
  return [205, 265, 165, 230, 295, 185, 245, 145][h % 8];
}

function marks(l) {
  if (l.cancelled) return "Ausfall";
  if (l.exam) return "Klausur";
  return l.oldTeacher ? "Vertretung" : l.oldRoom ? "Raum" : "";
}

function card({ lesson: l, lane, of }, top) {
  const b = el("button", "lesson"), mark = marks(l);
  b.type = "button";
  b.classList.toggle("cancelled", l.cancelled);
  b.classList.toggle("exam", !l.cancelled && !!l.exam);
  b.classList.toggle("changed", !l.cancelled && !l.exam && !!mark);
  b.style.setProperty("--hue", hue(l.subject));
  b.style.top = (l.start - top) * PX + "px";
  b.style.height = Math.max(24, (l.end - l.start) * PX - 2) + "px";
  b.style.left = 100 * lane / of + "%";
  b.style.width = `calc(${100 / of}% - 2px)`;
  if (mark) b.append(el("span", "mark", mark));
  b.append(el("strong", "", l.subject));
  if (l.room) b.append(el("span", "", l.room));
  if (l.homework.length) b.append(el("span", "", "Aufgabe"));
  b.setAttribute("aria-label", [l.subject, `${clock(l.start)} bis ${clock(l.end)}`, l.room, mark].filter(Boolean).join(", "));
  b.onclick = () => openLesson(l);
  return b;
}

function openLesson(l) {
  const list = $("details");
  $("lessonTitle").textContent = l.subject;
  const rows = [
    ["Zeit", `${WEEKDAYS[weekdayOf(l.date)]} ${shortDay(l.date)}, ${clock(l.start)} bis ${clock(l.end)}`],
    ["Hinweis", marks(l)],
    ["Raum", l.room + (l.oldRoom ? ` (statt ${l.oldRoom})` : "")],
    ["Lehrkraft", l.teacher + (l.oldTeacher ? ` (statt ${l.oldTeacher})` : "")],
    ["Klausur", l.exam], ["Hausaufgaben", l.homework.join("\n")], ["Unterricht", l.content], ["Infos", l.notes.join("\n")],
  ];
  list.replaceChildren(...rows.filter(([, v]) => v && v.trim()).flatMap(([k, v]) => [el("dt", "", k), el("dd", "", v)]));
  $("lesson").showModal();
}

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
function drawWeek() {
  const today = isoDay(new Date());
  monday = monday || startWeek();
  $("week").textContent = `${shortDay(monday)} bis ${shortDay(dayPlus(monday, 4))}`;
  $("today").hidden = monday === startWeek();
  $("noPlan").hidden = !!plan;
  $("grid").hidden = $("stand").hidden = !plan;
  if (!plan) return;

  const inWeek = plan.lessons.filter((l) => l.date >= monday && l.date <= dayPlus(monday, 6));
  const days = [0, 1, 2, 3, 4, 5, 6].filter((i) => i < 5 || inWeek.some((l) => weekdayOf(l.date) >= i)).map((i) => dayPlus(monday, i));
  const first = Math.floor(Math.min(480, ...inWeek.map((l) => l.start)) / 60) * 60;
  const last = Math.max(first + 360, ...inWeek.map((l) => l.end)) + 10;

  const axis = el("div", "axis");
  for (let m = first; m < last; m += 60) {
    const label = el("span", "", clock(m));
    label.style.top = (m - first) * PX + "px";
    axis.append(label);
  }
  const heads = [el("div", "corner")], columns = [axis];
  for (const day of days) {
    const head = el("div", day === today ? "head now" : "head");
    head.append(el("span", "", WEEKDAYS[weekdayOf(day)]), el("strong", "", String(Number(day.slice(8)))));
    heads.push(head);
    const column = el("div", day === today ? "day now" : "day");
    if (day > plan.until || day < plan.since) column.append(el("p", "unknown", day > plan.until ? "noch nicht bekannt" : "keine Daten"));
    column.append(...lanes(inWeek.filter((l) => l.date === day)).map((item) => card(item, first)));
    if (day === today) {
      const now = new Date(), minute = now.getHours() * 60 + now.getMinutes();
      if (minute >= first && minute <= last) {
        const line = el("div", "line");
        line.style.top = (minute - first) * PX + "px";
        column.append(line);
      }
    }
    columns.push(column);
  }
  const grid = $("grid");
  grid.style.setProperty("--days", days.length);
  grid.style.setProperty("--height", (last - first) * PX + "px");
  grid.style.setProperty("--hour", 60 * PX + "px");
  grid.replaceChildren(...heads, ...columns);

  const age = (Date.now() - plan.time) / 86400000;
  $("stand").textContent = "Stand: " + new Date(plan.time).toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    + (age > 3 ? ". Das ist schon älter, schau zur Sicherheit in WebUntis." : "");
  $("stand").classList.toggle("old", age > 3);
}

async function showPlan() { plan = await loadPlan(); drawWeek(); }
function moveWeek(n) { monday = dayPlus(monday, 7 * n); drawWeek(); }
