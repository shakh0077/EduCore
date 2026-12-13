import React, { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  Users,
  Layers,
  BookOpen,
  ClipboardList,
  CheckCircle2,
  Medal,
  CalendarCheck,
  GraduationCap,
  Clock,
  Video,
  Download,
} from "lucide-react";
import { fullname, summary, date, iso, ratio } from "./config";
import { download } from "./api";
const metrics = {
  students: ["O‘quvchilar", Users],
  teachers: ["O‘qituvchilar", GraduationCap],
  groups: ["Guruhlar", Layers],
  courses: ["Kurslar", BookOpen],
  pending: ["Tekshirilmagan", Clock],
  submissions: ["Topshirilgan", ClipboardList],
  videos: ["Videodarslar", Video],
  completed: ["Bajarilgan darslar", CheckCircle2],
  score: ["Jami ball", Medal],
  percent: ["Natija", Medal],
  attendance: ["Davomat", CalendarCheck],
  missing: ["Bajarilmagan", ClipboardList],
};
export function Cards({ values, keys }) {
  return (
    <div className="stats">
      {keys.map((k, i) => {
        const [label, Icon] = metrics[k];
        return (
          <div className="panel metric" key={k}>
            <i className={"tone" + (i % 4)}>
              <Icon />
            </i>
            <div>
              <p>{label}</p>
              <strong>
                {values[k] ?? 0}
                {["attendance", "percent"].includes(k) ? "%" : ""}
              </strong>
              {k === "students" && <small> / {values.active} faol</small>}
              {k === "score" && <small> / {values.maximum}</small>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
export function Chart({ grades }) {
  const [range, change] = useState(7);
  const data = Array.from({ length: range }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - range + 1 + i);
    const list = grades.filter((g) => g.date === iso(d).slice(0, 10));
    return {
      day: d.getDate() + "." + String(d.getMonth() + 1).padStart(2, "0"),
      Natija: summary(list, []).percent,
    };
  });
  return (
    <div className="panel chart">
      <header>
        <h2>O‘zlashtirish</h2>
        <select
          aria-label="Davr"
          value={range}
          onChange={(e) => change(+e.target.value)}
        >
          <option value="7">Haftalik</option>
          <option value="30">Oylik</option>
        </select>
      </header>
      <ResponsiveContainer width="100%" height={215}>
        <BarChart data={data} margin={{ left: -22, top: 14 }}>
          <CartesianGrid
            vertical={false}
            stroke="var(--line)"
            strokeDasharray="4 4"
          />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            fontSize={11}
          />
          <YAxis
            domain={[0, 100]}
            axisLine={false}
            tickLine={false}
            fontSize={11}
          />
          <Tooltip
            formatter={(v) => v + "%"}
            cursor={{ fill: "#6366f115" }}
            contentStyle={{ background: "var(--card)", borderRadius: 12 }}
          />
          <Bar
            dataKey="Natija"
            fill="#6366f1"
            radius={[6, 6, 0, 0]}
            maxBarSize={34}
          />
        </BarChart>
      </ResponsiveContainer>
      {!grades.length && <p>Baholar kiritilgach grafik yangilanadi.</p>}
    </div>
  );
}
export function Mini({ title, rows, go }) {
  return (
    <div className="panel">
      <header>
        <h2>{title}</h2>
        {go && <button onClick={go}>Barchasi →</button>}
      </header>
      {!rows.length ? (
        <p className="py-5">Hozircha yozuv yo‘q</p>
      ) : (
        rows.slice(0, 5).map(([a, b], i) => (
          <div className="line" key={i}>
            <b>{a}</b>
            <small>{b}</small>
          </div>
        ))
      )}
    </div>
  );
}
export function Dashboard({ me, db, go }) {
  const student = me.role === "student",
    d = db.dashboard;
  const tasks = db.assignments
    .filter((a) => !db.submissions.some((s) => s.assignment === a.id))
    .sort((a, b) => a.due.localeCompare(b.due));
  const schedule = [...db.schedule]
    .filter((x) => new Date(x.end) > new Date())
    .sort((a, b) => a.start.localeCompare(b.start));
  return (
    <>
      <div className="welcome">
        <div>
          <h1>Salom, {me.first_name || me.username}!</h1>
          <p>
            {student
              ? "Bugungi darslaringiz va shaxsiy natijalaringiz."
              : "O‘quv jarayoni bo‘yicha umumiy ma’lumotlar."}
          </p>
        </div>
        <div className="stamp">
          <GraduationCap size={100} />
        </div>
      </div>
      <Cards
        values={{ ...d, missing: tasks.length }}
        keys={
          student
            ? [
                "score",
                "percent",
                "courses",
                "completed",
                "missing",
                "attendance",
              ]
            : [
                "students",
                ...(me.role === "admin" ? ["teachers"] : []),
                "groups",
                "courses",
                "videos",
                "submissions",
                "pending",
                "percent",
                "attendance",
              ]
        }
      />
      <div className="split">
        <Chart grades={db.grades} />
        <Mini
          title="Yaqin darslar"
          go={() => go("schedule")}
          rows={schedule.map((s) => [s.name, date(s.start)])}
        />
      </div>
      <div className="split">
        <Mini
          title={student ? "Yaqin vazifalar" : "So‘nggi amallar"}
          go={student ? () => go("assignments") : null}
          rows={
            student
              ? tasks.map((x) => [x.name, date(x.due)])
              : db.activity.map((a) => [a.text, date(a.created)])
          }
        />
        <Mini
          title="Bildirishnomalar"
          go={() => go("notifications")}
          rows={db.notifications.map((n) => [n.text, date(n.created)])}
        />
      </div>
      {student && (
        <div className="panel">
          <h2>Baholash mezoni · {d.label}</h2>
          <p>
            Olingan ball {d.score} / {d.maximum} · {d.percent}%
          </p>
        </div>
      )}
      {student ? (
        <Mini
          title="Oxirgi ballar"
          go={() => go("grades")}
          rows={db.grades.map((g) => [g.name, g.score + "/" + g.maximum])}
        />
      ) : (
        <Mini
          title="Oxirgi kirishlar"
          rows={[...db.students, ...db.teachers]
            .filter((x) => x.last_login)
            .sort((a, b) => b.last_login.localeCompare(a.last_login))
            .map((x) => [fullname(x), date(x.last_login)])}
        />
      )}
    </>
  );
}
export function Journal({ db, edit, run, report = false }) {
  const [group, choose] = useState(""),
    [student, pick] = useState(""),
    [course, select] = useState(""),
    [period, set] = useState(0);
  const start = new Date();
  start.setDate(start.getDate() - period + 1);
  const from = period ? iso(start).slice(0, 10) : "",
    to = period ? iso(new Date()).slice(0, 10) : "";
  const groups = db.groups
    .filter((x) => (!course || x.course == course) && (!group || x.id == group))
    .map((x) => x.id);
  const people = db.students.filter(
    (x) =>
      (!student || x.id == student) &&
      (!(group || course) || x.groups.some((g) => groups.includes(g))),
  );
  const matches = (x, d = x.date) =>
    groups.includes(x.group) &&
    (!student || x.student == student) &&
    (!period || (d >= from && d <= to));
  const grades = db.grades.filter((x) => matches(x)),
    attendance = db.attendance.filter((x) => matches(x));
  const subs = db.submissions.filter((s) =>
    matches(
      { ...s, group: db.assignments.find((a) => a.id === s.assignment)?.group },
      iso(new Date(s.created)).slice(0, 10),
    ),
  );
  const columns = [...new Set(grades.map((x) => x.name))];
  const params = new URLSearchParams({
    group,
    course,
    student,
    from,
    to,
    export: "xlsx",
  });
  return (
    <>
      <div className="toolbar">
        {[
          ["Kurs", db.courses, select],
          ["Guruh", db.groups, choose],
          ["O‘quvchi", db.students, pick],
        ].map(([label, list, fn]) => (
          <select
            key={label}
            aria-label={label}
            onChange={(e) => fn(e.target.value)}
          >
            <option value="">{label} · Barchasi</option>
            {list.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name || fullname(x)}
              </option>
            ))}
          </select>
        ))}
        <select aria-label="Davr" onChange={(e) => set(+e.target.value)}>
          <option value="0">Barcha vaqt</option>
          <option value="1">Bugun</option>
          <option value="7">7 kun</option>
          <option value="30">30 kun</option>
        </select>
        <button
          className="primary"
          onClick={() =>
            run(() => download("reports/?" + params, "Educore.xlsx"))
          }
        >
          <Download /> Excel
        </button>
      </div>
      {report && (
        <>
          <Cards
            keys={["score", "percent", "attendance", "submissions", "pending"]}
            values={{
              ...summary(grades, attendance),
              submissions: subs.length,
              pending: subs.filter((x) => ["sent", "review"].includes(x.status))
                .length,
            }}
          />
          <Chart grades={grades} />
        </>
      )}
      <div className="panel tableWrap">
        <table>
          <thead>
            <tr>
              <th>O‘quvchi</th>
              {columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
              <th>Jami</th>
              <th>Natija</th>
              <th>Davomat</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {people.map((p) => {
              const list = grades.filter((g) => g.student === p.id),
                a = summary(
                  list,
                  attendance.filter((x) => x.student === p.id),
                );
              const add = (name) =>
                edit(
                  "grades",
                  {},
                  { student: p.id, group: +group || p.groups[0], name },
                );
              return (
                <tr key={p.id}>
                  <td>{fullname(p)}</td>
                  {columns.map((c) => {
                    const items = list.filter((x) => x.name === c);
                    return (
                      <td key={c}>
                        {items.length ? (
                          items.map((g) => (
                            <button
                              key={g.id}
                              onClick={() => edit("grades", g)}
                            >
                              {g.score}/{g.maximum}
                            </button>
                          ))
                        ) : (
                          <button onClick={() => add(c)}>＋</button>
                        )}
                      </td>
                    );
                  })}
                  <td>
                    {a.score}/{a.maximum}
                  </td>
                  <td>{a.percent}%</td>
                  <td>{a.attendance}%</td>
                  <td>
                    <button onClick={() => add("")}>+ Ball</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!people.length && <p>O‘quvchilar topilmadi.</p>}
      </div>
    </>
  );
}
