import React, { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  BookOpen,
  Clock3,
  Printer,
  Download,
  Plus,
  Pencil,
  Trash2,
  FileDown,
  Image,
  BarChart3,
  RefreshCw,
} from "lucide-react";
import { api } from "./api";
import { Calendar } from "./calendar";
import { Modal } from "./forms";
import { fullname } from "./config";
import { exportGrid, exportRows } from "./timetableExport";

const days = [
  "Dushanba",
  "Seshanba",
  "Chorshanba",
  "Payshanba",
  "Juma",
  "Shanba",
  "Yakshanba",
];
const months = [
  "yan",
  "fev",
  "mar",
  "apr",
  "may",
  "iyn",
  "iyl",
  "avg",
  "sen",
  "okt",
  "noy",
  "dek",
];
const pad = (n) => String(n).padStart(2, "0");
const stamp = (d) => d.toISOString().slice(0, 10);
const today = () => stamp(new Date(Date.now() + 5 * 3600000));
const shift = (d, n) => stamp(new Date(Date.parse(d) + 86400000 * n));
const dayIndex = (d) => (new Date(d).getUTCDay() + 6) % 7;
const monday = (d) => shift(d, -dayIndex(d));
const label = (d) =>
  Number(d.slice(8)) + " " + months[Number(d.slice(5, 7)) - 1];
const hhmm = (n) => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const slots = Array.from(
  { length: 10 },
  (_, i) => hhmm(540 + 45 * i) + "–" + hhmm(580 + 45 * i),
);
const slot = (x) => x.start_time + "–" + x.end_time;
const colors = [
  "#FFF0B8",
  "#D9EAFF",
  "#C9F6E5",
  "#E9DEFF",
  "#FFDAD2",
  "#CFF3FB",
];
function contrast(color) {
  const [r, g, b] = color.match(/[a-f0-9]{2}/gi).map((x) => parseInt(x, 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 148 ? "#112547" : "white";
}

function SubjectForm({ close, done, subject }) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  async function submit(e) {
    e.preventDefault();
    set(true);
    try {
      const res = await api(
        "subjects/" + (subject ? subject.id + "/" : ""),
        subject ? "PATCH" : "POST",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      done(res);
    } catch (e) {
      fail(e.message);
    } finally {
      set(false);
    }
  }
  return (
    <Modal
      title={subject ? "Fanni tahrirlash" : "Yangi fan"}
      close={busy ? null : close}
    >
      <form className="fields" onSubmit={submit}>
        <label>
          Fan nomi
          <input
            required
            maxLength={160}
            name="name"
            defaultValue={subject?.name}
            placeholder="Informatika"
          />
        </label>
        <label>
          Qisqa nom
          <input
            name="short_name"
            maxLength={40}
            defaultValue={subject?.short_name}
            placeholder="IT B"
          />
        </label>
        <label className="wide">
          Kartochka rangi
          <input
            name="color"
            type="color"
            list="colors"
            defaultValue={subject?.color || colors[0]}
          />
          <datalist id="colors">
            {colors.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        {error && (
          <p className="wide" role="alert">
            {error}
          </p>
        )}
        <button className="primary wide" disabled={busy}>
          Fanni saqlash
        </button>
      </form>
    </Modal>
  );
}

function EventForm({ initial, db, teachers, subjects, close, done }) {
  const [busy, set] = useState(false),
    [error, fail] = useState(""),
    [repeat, toggle] = useState(initial.repeats ?? true);
  const [teacher, choose] = useState(
    initial.teacher ||
      db.groups.find((g) => g.id === initial.class_group)?.teacher ||
      "",
  );
  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const body = Object.fromEntries(form);
    body.repeats = repeat;
    body.is_active = form.has("is_active");
    body.until = body.until || null;
    body.weekday = dayIndex(body.date) + 1;
    set(true);
    try {
      await api(
        "schedule/" + (initial.id ? initial.id + "/" : ""),
        initial.id ? "PATCH" : "POST",
        body,
      );
      done(body.date);
    } catch (e) {
      fail(e.message);
    } finally {
      set(false);
    }
  }
  return (
    <Modal
      title={initial.id ? "Darsni tahrirlash" : "Jadvalga dars qo‘shish"}
      close={busy ? null : close}
    >
      <form className="fields" onSubmit={submit}>
        <label>
          Sinf
          <select
            required
            name="class_group"
            defaultValue={initial.class_group || ""}
            onChange={(e) =>
              choose(
                db.groups.find((g) => g.id === +e.target.value)?.teacher || "",
              )
            }
          >
            <option value="">Sinfni tanlang</option>
            {db.groups.map((g) => (
              <option value={g.id} key={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fan
          <select name="subject" required defaultValue={initial.subject || ""}>
            <option value="">Fanni tanlang</option>
            {subjects.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          O‘qituvchi
          <select
            name="teacher"
            required
            value={teacher}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">O‘qituvchini tanlang</option>
            {teachers
              .filter((x) => x.is_active)
              .map((x) => (
                <option value={x.id} key={x.id}>
                  {fullname(x)}
                </option>
              ))}
          </select>
        </label>
        <label>
          {repeat ? "Birinchi dars sanasi" : "Dars sanasi"}
          <input
            type="date"
            name="date"
            defaultValue={initial.date}
            required
            min="1900-01-01"
            max="9998-12-31"
          />
        </label>
        <label>
          Boshlanish
          <input
            required
            type="time"
            name="start_time"
            defaultValue={initial.start_time}
          />
        </label>
        <label>
          Tugash
          <input
            required
            type="time"
            name="end_time"
            defaultValue={initial.end_time}
          />
        </label>
        <label>
          Dars raqami
          <input
            name="lesson_number"
            type="number"
            min="1"
            defaultValue={initial.lesson_number}
            required
          />
        </label>
        <label>
          Xona
          <input name="room" maxLength={120} defaultValue={initial.room} />
        </label>
        <label>
          Dars turi
          <input
            name="lesson_type"
            maxLength={80}
            defaultValue={initial.lesson_type}
            placeholder="Amaliy"
          />
        </label>
        {repeat && (
          <label>
            Oxirgi sana (ixtiyoriy)
            <input
              name="until"
              type="date"
              defaultValue={initial.until || ""}
            />
          </label>
        )}
        <label className="check">
          Har hafta takrorlash
          <input
            type="checkbox"
            checked={repeat}
            onChange={(e) => toggle(e.target.checked)}
          />
        </label>
        <label className="check">
          Faol
          <input
            type="checkbox"
            name="is_active"
            defaultChecked={initial.is_active ?? true}
          />
        </label>
        <label className="wide">
          Izoh
          <textarea name="note" defaultValue={initial.note} />
        </label>
        {initial.id && initial.repeats && (
          <p className="wide">
            O‘zgarish ushbu takroriy jadvalning barcha haftalariga tatbiq
            etiladi.
          </p>
        )}
        {error && (
          <p className="wide" role="alert">
            {error}
          </p>
        )}
        <button className="primary wide" disabled={busy}>
          {busy ? "Saqlanmoqda…" : "Darsni saqlash"}
        </button>
      </form>
    </Modal>
  );
}

function Details({ row, admin, close, edit, done, skip, launch }) {
  const [confirm, ask] = useState(false),
    [error, fail] = useState("");
  async function remove() {
    try {
      await api("schedule/" + row.id + "/", "DELETE");
      done();
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <Modal title={row.class_name + " · " + row.name} close={close}>
      {Object.entries({
        "O‘qituvchi": row.teacher_name,
        Sana: row.start.slice(0, 10),
        Vaqt: slot(row),
        "Dars raqami": row.lesson_number,
        Xona: row.room,
        "Dars turi": row.lesson_type,
        Izoh: row.note,
        Takrorlash: row.repeats
          ? "Har hafta · " + row.date + " — " + (row.until || "muddatsiz")
          : "Bir marta",
        Holat: row.is_active ? "Faol" : "Faol emas",
      }).map(
        ([k, v]) =>
          v && (
            <div key={k} className="line">
              <small>{k}</small>
              <b>{v}</b>
            </div>
          ),
      )}
      {admin && !confirm && <div className="toolbar">
        <button onClick={()=>launch("batchAttendance")}>Davomat olish</button>
        <button onClick={()=>launch("batchGrades")}>Ball qo‘yish</button>
        <button onClick={()=>launch("assignments")}>Vazifa berish</button>
        <button onClick={skip}>Shu sanani bekor qilish</button>
      </div>}
      {admin &&
        (confirm ? (
          <>
            <p>
              {row.repeats
                ? "Bu dars barcha haftalardan o‘chiriladi."
                : "Dars o‘chiriladi."}{" "}
              Tasdiqlaysizmi?
            </p>
            <div className="toolbar">
              <button onClick={() => ask(false)}>Bekor qilish</button>
              <button className="danger" onClick={remove}>
                O‘chirishni tasdiqlash
              </button>
            </div>
          </>
        ) : (
          <div className="toolbar">
            <button className="danger" onClick={() => ask(true)}>
              <Trash2 />
              O‘chirish
            </button>
            <button className="primary" onClick={edit}>
              <Pencil />
              Tahrirlash
            </button>
          </div>
        ))}
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
}

export function Timetable({ me, db, notice, refresh, run, edit }) {
  const manage=me.role!=="student";
  const [mobile,setMobile]=useState(()=>window.innerWidth<=710);
  const admin = me.role === "admin";
  const [week, weekOf] = useState(monday(today())),
    [day, only] = useState(""),
    [room, group] = useState(0),
    [subject, filter] = useState(0),
    [teacher, who] = useState(0);
  const [rows, store] = useState([]),
    [subjects, save] = useState([]),
    [popup, open] = useState(null),
    [busy, wait] = useState(true),
    [message, fail] = useState(""),
    [revision, reload] = useState(0);
  const grid = useRef();
  const [monthOpen, showMonth] = useState(false);
  const teachers = [me, ...db.teachers];
  useEffect(() => {
    let live = true,
      active = false;
    async function load() {
      if (active) return;
      active = true;
      try {
        const [items, list] = await Promise.all([
          api("schedule/weekly/?date=" + week),
          api("subjects/"),
        ]);
        if (live) {
          store(items);
          save(list);
          fail("");
        }
      } catch (e) {
        if (live) fail(e.message);
      } finally {
        active = false;
        if (live) wait(false);
      }
    }
    wait(true);
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [week, revision]);
  const available = rows.filter((x) => !teacher || x.teacher === teacher);
  const groups = new Map(
    db.groups
      .filter((g) => !teacher || g.teacher === teacher)
      .map((g) => [g.id, g.name]),
  );
  available.forEach((x) => groups.set(x.group, x.class_name));
  const filtered = available.filter(
    (x) => (!room || x.group === room) && (!subject || x.subject === subject),
  );
  const active = filtered.filter((x) => x.is_active);
  const total = active.reduce(
    (n, x) => n + mins(x.end_time) - mins(x.start_time),
    0,
  );
  const classTotals = [...groups]
    .map(([id, name]) => ({
      id,
      name,
      count: available.filter(x=>x.is_active && x.group===id && (!subject||x.subject===subject)).length,
    }))
    .filter(x=>x.count||x.id===room).sort((a,b)=>a.name.localeCompare(b.name,"en",{numeric:true}));
  const subjectsUsed = [...new Set(active.map((x) => x.name))].map(
    (name) => name + " (" + active.filter((x) => x.name === name).length + ")",
  );
  const singleTeacher = new Set(active.map((x) => x.teacher)).size === 1;
  const cardColor = (x) =>
    /^B[123]$/.test(x.class_name) && x.name === "IT B" ? "#FFF1CF" : x.color;
  const dates = Array.from(
    { length: filtered.some((x) => x.weekday === 7) ? 7 : 6 },
    (_, i) => i + 1,
  );
  const shown = day ? [+day] : dates;
  const items = filtered.filter((x) => shown.includes(x.weekday));
  const columns = [...new Set([...slots, ...items.map(slot)])].sort();
  const counts = dates.map((d) => active.filter((x) => x.weekday === d).length);
  const max = Math.max(1, ...counts);
  function move(w, d = "") {
    if (w !== week) {
      store([]);
      wait(true);
    }
    weekOf(w);
    only(d);
  }
  function close() {
    open(null);
  }
  function done(when) {
    close();
    reload((n) => n + 1);
    notice("Jadval yangilandi");
    if (when) {
      move(monday(when));
      group(0);
      filter(0);
      who(0);
    }
    run(() => refresh());
  }
  function add(d = +day || 1, time = slots[0]) {
    if (!db.groups.length) {
      notice("Avval Guruhlar bo‘limida sinf yarating.");
      return;
    }
    if (!subjects.length) {
      open({ type: "subject" });
      return;
    }
    const [start_time, end_time] = time.split("–");
    open({
      type: "edit",
      row: {
        date: shift(week, d - 1),
        start_time,
        end_time,
        class_group: room,
        subject: subject || subjects[0]?.id,
        teacher,
        lesson_number: Math.max(1, slots.indexOf(time) + 1),
      },
    });
  }
  const range =
    label(week) +
    " – " +
    label(shift(week, 6)) +
    " " +
    shift(week, 6).slice(0, 4);
  const caption = [
    range,
    teacher
      ? fullname(teachers.find((t) => t.id === teacher))
      : me.role === "teacher"
        ? fullname(me)
        : "",
    groups.get(room),
    subjects.find((s) => s.id === subject)?.name,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <section className="timetable">
      <div className="ttActions">
        <div>
          <h2>Haftalik dars jadvali</h2>
          <small>Toshkent vaqti · {range}</small>
        </div>
        <div className="ttButtons">
          <button
            title="Yangilash"
            aria-label="Yangilash"
            onClick={() => reload((n) => n + 1)}
          >
            <RefreshCw />
          </button>
          <button onClick={() => exportRows(items)}>
            <Download />
            CSV
          </button>
          <button onClick={() => run(() => exportGrid(grid.current, "png"))}>
            <Image />
            PNG
          </button>
          <button onClick={() => run(() => exportGrid(grid.current, "pdf"))}>
            <FileDown />
            PDF
          </button>
          <button onClick={() => window.print()}>
            <Printer />
            Chop etish
          </button>
          {manage && (
            <>
              <button onClick={()=>open({type:"skip"})}>Ta’til va istisnolar</button>
              <button onClick={() => open({ type: "subject" })}>+ Fan</button>
              <button className="ttAdd" onClick={() => add()}>
                <Plus />
                Dars qo‘shish
              </button>
            </>
          )}
        </div>
      </div>
      <div className="ttFilters">
        {admin && (
          <select
            aria-label="O‘qituvchi filtri"
            value={teacher}
            onChange={(e) => {
              who(+e.target.value);
              group(0);
            }}
          >
            <option value="0">Barcha o‘qituvchilar</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {fullname(t)}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Fan filtri"
          value={subject}
          onChange={(e) => filter(+e.target.value)}
        >
          <option value="0">Barcha fanlar</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {admin && !!subject && (
          <button
            title="Fanni tahrirlash"
            aria-label="Fanni tahrirlash"
            onClick={() =>
              open({
                type: "subject",
                row: subjects.find((s) => s.id === subject),
              })
            }
          >
            <Pencil />
          </button>
        )}
      </div>
      <section className="weekCard">
        <header><BookOpen/><div><strong>EduCore</strong><small>Mening dars jadvalim</small></div>
        <aside>Haftalik yuklama<strong>{active.length}</strong>dars</aside></header>
        <div className="loadSummary">
          <div>Sinflar<strong>{new Set(active.map(x=>x.group)).size}</strong></div>
          <div>Fan<strong>{new Set(active.map(x=>x.name)).size===1?active[0].name:subjectsUsed.join(", ")||"—"}</strong></div>
          <div>Davomiylik<strong>{Math.floor(total/60)} soat {total%60?total%60+" daq":""}</strong></div>
        </div>
        <p>Biriktirilgan sinflar — filtrlash uchun bosing</p>
        <div className="chips">
          <button aria-pressed={!room} onClick={()=>group(0)}>Barchasi</button>
          {classTotals.map(g=><button key={g.id} aria-pressed={room===g.id} onClick={()=>group(g.id)}>{g.name} · {g.count}</button>)}
        </div>
        <div className="chips">
          <button aria-pressed={!mobile} onClick={()=>setMobile(false)}>Haftalik</button>
          <button aria-pressed={mobile} onClick={()=>setMobile(true)}>Mobil ko‘rinish</button>
        </div>
        {mobile && <div className="mobileList">{shown.map(d=><section key={d}>
          <h4>{days[d-1]} · {counts[d-1]||0} dars</h4>
          {items.filter(x=>x.weekday===d).sort((a,b)=>slot(a).localeCompare(slot(b))).map(x=>
          <button key={x.id} style={{borderLeft:"5px solid "+cardColor(x)}} onClick={()=>open({type:"details",row:x})}>
          <b>{slot(x)}</b> {x.class_name} · {x.name} {x.room} {!x.is_active&&"Nofaol"}</button>)}
        </section>)}</div>}
        <div className={"ttScroll "+(mobile?"listOnly":"")}>
          <div
            className={
              "ttCapture " + (columns.length === 10 ? "standardHours" : "")
            }
            ref={grid}
          >
            <h3>EDUCORE · {caption}</h3>
            {active.length > 0 && (
              <div className="weekOverview">
                <div>
                  <small>Biriktirilgan sinflar (haftalik dars)</small>
                  <div className="weekTags">
                    {classTotals.map((g) => (
                      <span key={g.id}>
                        {g.name} <em>{g.count} soat</em>
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <small>Fanlar</small>
                  <b>{subjectsUsed.join(" · ")}</b>
                </div>
                <div>
                  <small>Haftalik yuklama</small>
                  <strong>{active.length}</strong>
                  <b>dars soati</b>
                </div>
              </div>
            )}
            <table className="ttGrid">
              <thead>
                <tr>
                  <th>Kun / vaqt</th>
                  {columns.map((t, i) => (
                    <th key={t}>
                      {t.slice(0, 5)} <span>– {t.slice(6)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((d) => (
                  <tr key={d}>
                    <th
                      className={
                        shift(week, d - 1) === today() ? "isToday" : ""
                      }
                    >
                      {days[d - 1]}
                      <small>{counts[d - 1] ?? 0} dars</small>
                    </th>
                    {columns.map((t) => {
                      const matches = items.filter(
                        (x) => x.weekday === d && slot(x) === t,
                      );
                      return (
                        <td key={t}>
                          {matches.length ? (
                            matches.map((x) => (
                              <button
                                key={x.id}
                                className="ttLesson"
                                style={{
                                  background: cardColor(x),
                                  color: contrast(cardColor(x)),
                                }}
                                onClick={() =>
                                  open({ type: "details", row: x })
                                }
                              >
                                <strong>{x.class_name}</strong>
                                <span>{x.short_name || x.name}</span>
                                <small>{slot(x)}</small>
                                {x.room && <small>{x.room}</small>}
                                {admin && !singleTeacher && (
                                  <small>{x.teacher_name}</small>
                                )}
                                {!x.is_active && <b>Nofaol</b>}
                              </button>
                            ))
                          ) : manage ? (
                            <button
                              aria-label={days[d - 1] + " " + t}
                              className="ttEmpty"
                              onClick={() => add(d, t)}
                            >
                              +
                            </button>
                          ) : (
                            <span className="free">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
      <div className="panel ttBoard">
        <div className="ttDates">
          <button
            onClick={() => showMonth(!monthOpen)}
            aria-expanded={monthOpen}
          >
            <CalendarDays />
            Kalendar
          </button>
          <button
            title="Oldingi hafta"
            aria-label="Oldingi hafta"
            onClick={() => move(shift(week, -7))}
          >
            <ArrowLeft />
          </button>
          <input
            aria-label="Haftani tanlash"
            type="date"
            min="1900-01-01"
            max="9998-12-31"
            value={week}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid)
                move(monday(e.target.value));
            }}
          />
          <button
            title="Bir hafta oldinga"
            aria-label="Bir hafta oldinga"
            onClick={() => move(shift(week, 7))}
          >
            <ArrowRight />
          </button>
          <button
            onClick={() => move(monday(today()), String(dayIndex(today()) + 1))}
          >
            Bugungi darslar
          </button>
          <button onClick={() => move(monday(today()))}>Shu hafta</button>
          <button onClick={() => move(shift(monday(today()), 7))}>
            Keyingi hafta
          </button>
          <select
            aria-label="Kun filtri"
            value={day}
            onChange={(e) => only(e.target.value)}
          >
            <option value="">Butun hafta</option>
            {days.map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </select>
        </div>
        {busy && <small role="status">Yuklanmoqda…</small>}
        {message && <p role="alert">{message}</p>}
        {monthOpen && (
          <Calendar
            initialDate={week}
            events={db.schedule.filter(
              (x) =>
                x.is_active &&
                (!teacher || x.teacher === teacher) &&
                (!room || x.group === room) &&
                (!subject || x.subject === subject),
            )}
            day={day ? shift(week, +day - 1) : ""}
            select={(d) => {
              if (d) {
                move(monday(d), String(dayIndex(d) + 1));
                showMonth(false);
              } else only("");
            }}
          />
        )}
        {!items.length && !busy && <p>Tanlangan davr uchun darslar yo‘q.</p>}
      </div>
      {popup?.type==="skip" && <Exceptions row={popup.row} close={close} done={done}/>}
      {popup?.type === "edit" && (
        <EventForm
          initial={popup.row}
          {...{ db, teachers, subjects, close, done }}
        />
      )}
      {popup?.type === "subject" && (
        <SubjectForm
          close={close}
          subject={popup.row}
          done={(s) => {
            filter(s.id);
            reload((x) => x + 1);
            close();
            notice("Fan saqlandi");
            run(() => refresh());
          }}
        />
      )}
      {popup?.type === "details" && (
        <Details
          row={popup.row}
          admin={manage} close={close} done={done}
          skip={()=>open({...popup,type:"skip"})}
          launch={type=>{const x=popup.row;close();edit(type,{}, {group:x.group,date:x.start.slice(0,10),period:x.lesson_number,schedule:x.id})}}
          edit={() => open({ ...popup, type: "edit" })}
        />
      )}
    </section>
  );
}

function Exceptions({row,close,done}){
 const [list,set]=useState([]),[error,fail]=useState(""),[busy,wait]=useState(false)
 const path="schedule/exceptions/"
 useEffect(()=>{api(path).then(set).catch(e=>fail(e.message))},[])
 async function submit(data,id){
   wait(true)
   try{await api(path+(id?"?id="+id:""),id?"DELETE":"POST",data);done()}
   catch(e){fail(e.message);wait(false)}
 }
 return <Modal title={row?row.class_name+" · "+slot(row):"Ta’til va istisnolar"} close={close}>
 <form onSubmit={e=>{e.preventDefault();submit({...Object.fromEntries(new FormData(e.currentTarget)),schedule:row?.id})}}>
 {!row&&<p>Tanlangan davr ichidagi barcha boshqarishingiz mumkin bo‘lgan darslar bekor qilinadi. Filtrlar qo‘llanmaydi.</p>}
 <label>Sana<input required type="date" name="date" readOnly={!!row} defaultValue={row?row.start.slice(0,10):today()}/></label>
 {!row&&<label>Oxirgi kun<input type="date" name="until"/></label>}
 <label>Sabab<input name="reason" required maxLength={180}/></label>
 <button className="danger" disabled={busy}>Bekor qilishni tasdiqlash</button></form>
 {error&&<p role="alert">{error}</p>}
 {!row&&list.map(x=><div className="line" key={x.id}>{x.date} · {x.schedule__group__name} · {x.reason}<button disabled={busy} onClick={()=>submit(undefined,x.id)}>Tiklash</button></div>)}
 </Modal>
}
