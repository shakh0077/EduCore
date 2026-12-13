import React, { useState, useRef } from "react";
import {
  Search,
  Plus,
  FolderOpen,
  Download,
  ChevronLeft,
  ChevronRight,
  Play,
  Check,
} from "lucide-react";
import { api, download } from "./api";
import {
  pages,
  forms,
  fullname,
  labels,
  states,
  rel,
  summary,
  date,
  ratio,
} from "./config";
import { Protected, Modal } from "./forms";
import { Calendar } from "./calendar";
import { iso } from "./config";
import { Chart, Mini, Cards } from "./dashboard";

export function PersonDetail({ person, db, close }) {
  const select = (key) => db[key].filter((x) => x.student === person.id);
  const grades = select("grades"),
    att = select("attendance"),
    subs = select("submissions"),
    progress = select("progress");
  const groups = db.groups.filter((g) => person.groups.includes(g.id));
  const tasks = db.assignments.filter(
    (t) =>
      person.groups.includes(t.group) &&
      (!t.student || t.student === person.id),
  );
  return (
    <Modal title={fullname(person)} close={close}>
      <p>
        {person.username} · {person.email} · {person.phone}
      </p>
      <p>
        {groups.map((x) => x.name).join(", ")} ·{" "}
        {db.courses
          .filter((c) => groups.some((g) => g.course === c.id))
          .map((c) => c.name)
          .join(", ")}
      </p>
      <p>
        Oxirgi faollik · {date(person.last_seen)} · Qabul ·{" "}
        {date(person.admitted)}
      </p>
      <Cards
        keys={["score", "percent", "attendance", "completed"]}
        values={{
          ...summary(grades, att),
          completed: progress.filter((p) => p.completed).length,
        }}
      />
      <Chart grades={grades} />
      {[
        ["Ballar", grades.map((g) => [g.name, g.score + "/" + g.maximum])],
        ["Davomat", att.map((a) => [date(a.date), states[a.status]])],
        [
          "Topshiriqlar",
          tasks.map((t) => [
            t.name,
            states[subs.find((s) => s.assignment === t.id)?.status] ||
              "Bajarilmagan",
          ]),
        ],
        [
          "Darslar",
          progress.map((p) => [
            db.lessons.find((l) => l.id === p.lesson)?.name,
            p.completed ? "Tugallangan" : p.seconds + " s",
          ]),
        ],
        [
          "Ichki izohlar",
          select("notes").map((n) => [n.text, date(n.created)]),
        ],
      ].map(([title, rows]) => (
        <div className="panel" key={title}>
          <h2>{title}</h2>
          {rows.map(([a, b], i) => (
            <div className="line" key={i}>
              {a}
              <b>{b}</b>
            </div>
          ))}
        </div>
      ))}
    </Modal>
  );
}

export function Player({ item, db, track }) {
  const progress = db.progress.find((x) => x.lesson === item.lesson);
  const last = useRef(0);
  const onTime = (t, auto) => {
    if (!track || (auto && Date.now() - last.current < 15000)) return;
    last.current = Date.now();
    track(item.lesson, { seconds: Math.floor(t) }, false);
  };
  const vid = item.url?.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/,
  )?.[1];
  if (vid)
    return (
      <iframe
        title="Videodars"
        allowFullScreen
        src={"https://www.youtube-nocookie.com/embed/" + vid}
      />
    );
  if (item.file)
    return (
      <Protected
        id={item.file}
        video
        seconds={progress?.seconds}
        onTime={onTime}
      />
    );
  if (item.url)
    return (
      <video
        controls
        playsInline
        src={item.url}
        onLoadedMetadata={(e) =>
          (e.target.currentTime = progress?.seconds || 0)
        }
        onTimeUpdate={(e) => onTime(e.target.currentTime, true)}
        onPause={(e) => onTime(e.target.currentTime)}
      />
    );
}
export function Records({
  page,
  db,
  me,
  edit,
  run,
  manage,
  refresh,
  track,
  inspect,
  go,
}) {
  const [query, search] = useState(""),
    [group, filter] = useState(""),
    [offset, set] = useState(0),
    [sort, order] = useState(false),
    [watch, play] = useState(null),
    [unread, toggle] = useState(false);
  const [day, setDay] = useState("");
  const staff = me.role !== "student",
    admin = me.role === "admin",
    people = ["students", "teachers"].includes(page);
  const canCreate =
    staff &&
    forms[page] &&
    page !== "submissions" &&
    (page !== "students" || admin || me.can_add) &&
    (page !== "groups" || admin || me.can_group);
  const find = (key, id) => db[key]?.find((x) => x.id === id);
  const title = (key, id) => {
    const x = find(key, id);
    return x?.name || (x ? fullname(x) : "#" + id);
  };
  const by = (x) => db.grades.filter((g) => g.student === x.id);
  const stats = (x) =>
    summary(
      by(x),
      db.attendance.filter((a) => a.student === x.id),
    );
  const related = (x, key) =>
    key === "teacher" && x[key] === me.id
      ? fullname(me)
      : title(rel[key], x[key]);
  const groupOf = (x) => x.group || find("assignments", x.assignment)?.group;
  const name = (x) =>
    people
      ? fullname(x)
      : x.name ||
        (x.assignment
          ? title("assignments", x.assignment)
          : x.lesson
            ? title("lessons", x.lesson)
            : x.student
              ? title("students", x.student)
              : x.grade
                ? title("grades", x.grade)
                : x.text);
  let list = db[page].filter(
    (x) =>
      (!day || iso(new Date(x.start)).startsWith(day)) &&
      (!group || groupOf(x) == group || x.groups?.includes(+group)) &&
      (!unread || !x.read) &&
      [
        name(x),
        x.username,
        x.description,
        x.text,
        x.student && title("students", x.student),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  if (sort) list.sort((a, b) => stats(b).percent - stats(a).percent);
  if (page === "schedule") list.sort((a, b) => a.start.localeCompare(b.start));
  const pageSize = 8,
    number = Math.max(
      0,
      Math.min(offset, Math.ceil(list.length / pageSize) - 1),
    );
  function buttons(x) {
    if (people)
      return (
        <>
          <button onClick={() => inspect(x)}>Profil</button>
          {admin && (
            <>
              <button onClick={() => edit(page, x)}>Tahrirlash</button>
              {[
                x.is_active ? "block" : "activate",
                "reset-password",
                ...(!x.archived ? ["archive"] : []),
              ].map((op) => (
                <button key={op} onClick={() => manage(page, x, op)}>
                  {
                    {
                      block: "Bloklash",
                      activate: "Faollashtirish",
                      archive: "Arxivlash",
                      "reset-password": "Parolni tiklash",
                    }[op]
                  }
                </button>
              ))}
            </>
          )}
        </>
      );
    if (page === "notifications")
      return (
        !x.read && (
          <button
            onClick={() =>
              run(async () => {
                await api("notifications/" + x.id + "/", "PATCH", {
                  read: true,
                });
                await refresh();
              })
            }
          >
            O‘qildi
          </button>
        )
      );
    if (page === "submissions" && staff) {
      const task = find("assignments", x.assignment);
      const grade = db.grades.find(
        (g) =>
          g.student === x.student &&
          find("submissions", g.submission)?.assignment === x.assignment,
      );
      return (
        <>
          <button onClick={() => edit("review", x, { status: "review" })}>
            Tekshirish
          </button>
          <button
            onClick={() =>
              edit("grades", grade || {}, {
                group: task.group,
                name: task.name,
                maximum: task.maximum,
                kind: "Uyga vazifa",
                student: x.student,
                submission: x.id,
              })
            }
          >
            {grade ? "Ballni tahrirlash" : "Ball qo‘yish"}
          </button>
        </>
      );
    }
    if (page === "assignments" && !staff) {
      const sub = db.submissions.find((s) => s.assignment === x.id);
      return (!sub || x.retry) &&
        (new Date(x.due) > new Date() || x.allow_late) ? (
        <button onClick={() => edit("submissions", {}, { assignment: x.id })}>
          {sub ? "Qayta topshirish" : "Topshirish"}
        </button>
      ) : null;
    }
    return (
      <>
        {page === "videos" && (
          <button onClick={() => play(x)}>
            <Play />
            Ko‘rish
          </button>
        )}
        {page === "lessons" && !staff && (
          <button onClick={() => track(x.id, { completed: true })}>
            <Check />
            {db.progress.find((p) => p.lesson === x.id)?.completed
              ? "Yakunlangan"
              : "Yakunlash"}
          </button>
        )}
        {staff && forms[page] && (
          <button onClick={() => edit(page, x)}>Tahrirlash</button>
        )}
      </>
    );
  }
  function row(x) {
    const result = people ? stats(x) : null;
    const task = find("assignments", x.assignment);
    const sub =
      page === "assignments" && !staff
        ? db.submissions.find((s) => s.assignment === x.id)
        : null;
    const lessons =
      page === "courses"
        ? db.lessons.filter((l) => find("modules", l.module)?.course === x.id)
        : [];
    const rate = ratio(
      lessons.filter((l) =>
        db.progress.some((p) => p.lesson === l.id && p.completed),
      ).length,
      lessons.length,
    );
    return (
      <section key={x.id} className="panel record">
        {x.cover && <Protected id={x.cover} className="cover" />}
        <header>
          {x.avatar && <Protected id={x.avatar} />}
          <h2>{name(x)}</h2>
          {x.status && <span className="badge">{states[x.status]}</span>}
          {people && (
            <span className="badge">
              {x.archived ? "Arxiv" : x.is_active ? "Faol" : "Bloklangan"}
            </span>
          )}
          {page === "notifications" && (
            <span className="badge">{x.read ? "O‘qilgan" : "Yangi"}</span>
          )}
          {x.late && <span className="warn">Kechikdi</span>}
        </header>
        {people ? (
          <>
            <p>
              @{x.username} ·{" "}
              {x.groups.map((id) => title("groups", id)).join(", ")}
            </p>
            {page === "students" && (
              <p>
                Natija {result.percent}% · Davomat {result.attendance}%
              </p>
            )}
            <small>So‘nggi faollik · {date(x.last_seen)}</small>
          </>
        ) : (
          <>
            <div className="meta">
              {Object.keys(rel)
                .filter(
                  (key) =>
                    x[key] &&
                    related(x, key) !== name(x) &&
                    !(key === "student" && !staff),
                )
                .map((key) => (
                  <span key={key}>
                    {labels[key]} · {related(x, key)}
                  </span>
                ))}
            </div>
            {x.description && <p>{x.description}</p>}
            {x.text !== name(x) && x.text && <pre>{x.text}</pre>}
            {page === "history" && (
              <p>
                Baholovchi ·{" "}
                {x.teacher === me.id
                  ? fullname(me)
                  : title("teachers", x.teacher)}
              </p>
            )}
            {x.feedback && <blockquote>{x.feedback}</blockquote>}
            <div className="meta">
              {[
                "kind",
                "date",
                "created",
                "time",
                "days",
                "start",
                "end",
                "room",
                "position",
                "duration",
                "period",
                "due",
                "old",
                "reason",
              ]
                .filter((k) => x[k] != null && x[k] !== "")
                .map((k) => (
                  <span key={k}>
                    {labels[k]} ·{" "}
                    {["date", "start", "end", "created", "due"].includes(k)
                      ? date(x[k])
                      : x[k]}
                  </span>
                ))}
              {x.published === false && <span>Qoralama</span>}
              {x.active === false && <span>Nofaol</span>}
              {x.maximum && (
                <b>
                  {x.score ?? "Maksimal"} / {x.maximum} ball
                </b>
              )}
              {page === "history" && <b>Yangi ball · {x.score}</b>}
              {task && <b>Maksimal · {task.maximum}</b>}
              {page === "assignments" && !staff && (
                <b>
                  {sub
                    ? states[sub.status]
                    : new Date(x.due) < new Date()
                      ? "Muddati o‘tgan"
                      : "Topshirilmagan"}
                </b>
              )}
            </div>
            {page === "courses" && !staff && (
              <>
                <p>
                  {lessons.length} dars · {rate}% yakunlandi
                </p>
                <progress value={rate} max="100" />
              </>
            )}
            {page === "groups" && staff && (
              <p>
                {db.students
                  .filter((s) => s.groups.includes(x.id))
                  .map(fullname)
                  .join(", ") || "O‘quvchi yo‘q"}
              </p>
            )}
          </>
        )}
        <footer>
          {x.url && (
            <a href={x.url} target="_blank" rel="noopener noreferrer">
              Havola ↗
            </a>
          )}
          {x.file && (
            <button
              onClick={() =>
                run(() =>
                  download("files/" + x.file + "/", x.filename || "material"),
                )
              }
            >
              <Download />
              {x.filename || "Fayl"}
            </button>
          )}
          {x.attachments?.map((a) => (
            <button
              key={a.asset}
              onClick={() =>
                run(() => download("files/" + a.asset + "/", a.name))
              }
            >
              <Download />
              {a.name}
            </button>
          ))}
          {buttons(x)}
        </footer>
      </section>
    );
  }
  const idx = watch ? db.videos.findIndex((v) => v.id === watch.id) : -1;
  return (
    <>
      {page === "schedule" && (
        <Calendar
          events={db.schedule}
          day={day}
          select={(d) => {
            setDay(d);
            set(0);
          }}
        />
      )}
      <div className="toolbar">
        <div className="search">
          <Search />
          <input
            type="search"
            placeholder="Qidirish…"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              set(0);
            }}
          />
        </div>
        {[
          "students",
          "grades",
          "assignments",
          "submissions",
          "attendance",
          "schedule",
          "announcements",
          "notes",
        ].includes(page) && (
          <select
            aria-label="Guruh"
            value={group}
            onChange={(e) => {
              filter(e.target.value);
              set(0);
            }}
          >
            <option value="">Barcha guruhlar</option>
            {db.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        )}
        {page === "students" && (
          <button onClick={() => order(!sort)}>
            {sort ? "Asl tartib" : "Ball bo‘yicha ↓"}
          </button>
        )}
        {page === "notifications" && (
          <button onClick={() => toggle(!unread)}>
            {unread ? "Barchasi" : "O‘qilmagan"}
          </button>
        )}
        {canCreate && (
          <button className="primary" onClick={() => edit(page)}>
            <Plus />
            Qo‘shish
          </button>
        )}
      </div>
      {!list.length ? (
        <div className="panel empty">
          <FolderOpen size={48} />
          <h2>Ma’lumot topilmadi</h2>
          <p>
            {query ? "Qidiruvni o‘zgartiring." : "Bu bo‘limda hali yozuv yo‘q."}
          </p>
        </div>
      ) : page === "students" ? (
        <div className="panel tableWrap">
          <table>
            <thead>
              <tr>
                {[
                  "O‘quvchi",
                  "Guruh",
                  "Natija",
                  "Davomat",
                  "Faollik",
                  "Holat",
                  "Amallar",
                ].map((key) => (
                  <th key={key}>{key}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list
                .slice(number * pageSize, (number + 1) * pageSize)
                .map((x) => (
                  <tr key={x.id}>
                    <td>
                      <div className="flex items-center gap-2">
                        {x.avatar && <Protected id={x.avatar} />}
                        <div>
                          {fullname(x)}
                          <br />
                          <small>@{x.username}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      {x.groups.map((id) => title("groups", id)).join(", ")}
                    </td>
                    <td>{stats(x).percent}%</td>
                    <td>{stats(x).attendance}%</td>
                    <td>{date(x.last_seen)}</td>
                    <td>
                      {x.archived
                        ? "Arxiv"
                        : x.is_active
                          ? "Faol"
                          : "Bloklangan"}
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-2 max-w-52">
                        {buttons(x)}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="records">
          {list.slice(number * pageSize, (number + 1) * pageSize).map(row)}
        </div>
      )}
      {list.length > pageSize && (
        <div className="toolbar">
          <button disabled={!number} onClick={() => set(number - 1)}>
            <ChevronLeft />
          </button>
          {number + 1} / {Math.ceil(list.length / pageSize)}
          <button
            disabled={(number + 1) * pageSize >= list.length}
            onClick={() => set(number + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      {watch && (
        <Modal title={title("lessons", watch.lesson)} close={() => play(null)}>
          <Player
            key={watch.id}
            item={watch}
            db={db}
            track={staff ? null : track}
          />
          <div className="toolbar">
            <button disabled={!idx} onClick={() => play(db.videos[idx - 1])}>
              ← Oldingi
            </button>
            {!staff && (
              <button onClick={() => track(watch.lesson, { completed: true })}>
                Yakunlash
              </button>
            )}
            <button
              disabled={idx === db.videos.length - 1}
              onClick={() => play(db.videos[idx + 1])}
            >
              Keyingi →
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
