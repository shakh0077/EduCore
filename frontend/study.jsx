import React, { useState } from "react";
import {
  ArrowRight,
  Play,
  ChevronDown,
  CheckCircle2,
  Circle,
  Layers3,
  BookOpen,
  CalendarDays,
  Search,
  FileText,
  Check,
  GraduationCap,
} from "lucide-react";
import { Player } from "./records";
import { Protected } from "./forms";
import { date, ratio, iso } from "./config";

function outline(db, course) {
  const chapters = db.modules.filter((m) => m.course === course?.id);
  return chapters.map((m) => ({
    ...m,
    lessons: db.lessons.filter((l) => l.module === m.id),
  }));
}
function meter(db, lessons) {
  const done = lessons.filter((l) =>
    db.progress.some((p) => p.lesson === l.id && p.completed),
  ).length;
  return { done, percent: Math.round(ratio(done, lessons.length)) };
}
export function Ring({ percent }) {
  return (
    <span className="learnRing">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" />
        <circle
          cx="50"
          cy="50"
          r="44"
          pathLength="100"
          strokeDasharray={percent + " 100"}
        />
      </svg>
      <strong>{percent}%</strong>
    </span>
  );
}
export function StudySearch({ db, onPick }) {
  const [q, set] = useState("");
  const results = db.lessons
    .filter((l) => l.name.toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 6);
  return (
    <div className="studySearch">
      <Search />
      <input
        type="search"
        aria-label="Darsni qidirish"
        placeholder="Darsni qidirish…"
        value={q}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") set("");
          if (e.key === "Enter" && results.length) {
            onPick(results[0]);
            set("");
          }
        }}
      />
      {q.trim() && (
        <div className="panel">
          {results.map((l) => (
            <button
              key={l.id}
              onClick={() => {
                onPick(l);
                set("");
              }}
            >
              {l.name}{" "}
              <small>{db.modules.find((m) => m.id === l.module)?.name}</small>
            </button>
          ))}
          {!results.length && <small>Dars topilmadi</small>}
        </div>
      )}
    </div>
  );
}
function Poster({ lesson, course, play }) {
  const cover = lesson?.cover || course?.cover;
  return (
    <div className="studyPoster">
      {cover ? (
        <Protected id={cover} className="studyCover" />
      ) : (
        <svg
          className="wave"
          viewBox="0 0 800 450"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="lines">
              <stop stopColor="#155955" />
              <stop offset=".5" stopColor="#2adabc" />
              <stop offset="1" stopColor="#94ff98" />
            </linearGradient>
          </defs>
          {Array.from({ length: 55 }, (_, i) => (
            <path
              key={i}
              d={
                "M-5 " +
                (170 + i * 5) +
                " Q210 " +
                (40 - i * 2) +
                " 400 " +
                (242 + i * 2) +
                " T810 " +
                (55 + i * 6)
              }
              stroke="url(#lines)"
              fill="none"
              opacity=".48"
            />
          ))}
        </svg>
      )}
      <div className="posterCourse">
        <Layers3 /> {course?.name || "EDUCORE"}
      </div>
      {play ? (
        <button
          className="playMain"
          aria-label="Videoni boshlash"
          onClick={play}
        >
          <Play fill="currentColor" />
        </button>
      ) : (
        <BookOpen className="noVideo" />
      )}
      <div className="posterTitle">
        <small>
          {!lesson ? "Hali dars yo‘q" : play ? "Videodars" : "Dars materiali"}
        </small>
        <h1>{lesson?.name || course?.name || "Kurs biriktirilmagan"}</h1>
      </div>
    </div>
  );
}
function Analytics({ db, chapters, lessons }) {
  const { done, percent } = meter(db, lessons);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    const n = db.progress.filter(
      (p) =>
        p.completed &&
        lessons.some((l) => l.id === p.lesson) &&
        iso(new Date(p.updated)).slice(0, 10) === iso(d).slice(0, 10),
    ).length;
    return { n, day: ["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"][d.getDay()] };
  });
  const peak = Math.max(1, ...days.map((d) => d.n));
  return (
    <section className="studyStats">
      <h2>O‘quv natijalari</h2>
      <div className="studyTiles">
        <div className="panel">
          <h3>Kurs bo‘yicha</h3>
          <Ring percent={percent} />
        </div>
        <div className="panel">
          <h3>
            Bajarilgan darslar{" "}
            <b>
              {done}/{lessons.length}
            </b>
          </h3>
          <div className="studyBars">
            {days.map(({ day, n }) => (
              <div key={day} title={day + " · " + n + " ta dars"}>
                <i style={{ height: Math.max(3, (n / peak) * 83) + "%" }} />
                <small>{day}</small>
              </div>
            ))}
          </div>
        </div>
        <div className="panel">
          <h3>Modullar natijasi</h3>
          <div className="moduleBars">
            {chapters.map((m) => {
              const { percent } = meter(db, m.lessons);
              return (
                <div key={m.id}>
                  <span>{m.name}</span>
                  <b>{percent}%</b>
                  <div className="studyMeter">
                    <i style={{ width: percent + "%" }} />
                  </div>
                </div>
              );
            })}
            {!chapters.length && <small>Hali modul yo‘q</small>}
          </div>
        </div>
      </div>
    </section>
  );
}
export function Study({ db, track, go, focus, select }) {
  const [playing, play] = useState(null),
    [expanded, toggle] = useState({}),
    [saving, set] = useState(false);
  const recent = [...db.progress]
    .sort((a, b) => b.updated.localeCompare(a.updated))
    .find((p) => !p.completed);
  const current = db.lessons.find(
    (x) => x.id === (focus.lesson || recent?.lesson),
  );
  const course =
    db.courses.find(
      (c) =>
        c.id ===
        (focus.course ||
          db.modules.find((m) => m.id === current?.module)?.course),
    ) || db.courses[0];
  const chapters = outline(db, course),
    lessons = chapters.flatMap((m) => m.lessons);
  const done = (id) => db.progress.some((p) => p.lesson === id && p.completed);
  const lesson =
    lessons.find((l) => l.id === focus.lesson) ||
    lessons.find((l) => l.id === recent?.lesson) ||
    lessons.find((l) => !done(l.id)) ||
    lessons[0];
  const index = lessons.indexOf(lesson),
    videos = db.videos.filter((v) => v.lesson === lesson?.id);
  const video = videos.find((v) => v.id === playing) || videos[0];
  const next = lessons[index + 1];
  function jump(l, c = course) {
    play(null);
    select({ course: c?.id, lesson: l?.id });
    toggle({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const pending = db.assignments
    .filter((t) => !db.submissions.some((s) => s.assignment === t.id))
    .sort((a, b) => a.due.localeCompare(b.due));
  const schedule = db.schedule
    .filter((x) => new Date(x.end) > new Date())
    .sort((a, b) => a.start.localeCompare(b.start));
  return (
    <div className="learnGrid">
      <section className="learnStage">
        <header>
          <h2>Onlayn videodarslar</h2>
          {course && (
            <select
              aria-label="Kursni tanlash"
              value={course.id}
              onChange={(e) =>
                jump(
                  null,
                  db.courses.find((c) => c.id === +e.target.value),
                )
              }
            >
              {db.courses.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </header>
        <div className="panel lessonStage welcome">
          {video && playing === video.id ? (
            <Player key={video.id} item={video} db={db} track={track} />
          ) : (
            <Poster
              lesson={lesson}
              course={course}
              play={video ? () => play(video.id) : null}
            />
          )}
          {videos.length > 1 && (
            <div className="flex gap-3 flex-wrap">
              {videos.map((v, i) => (
                <button key={v.id} onClick={() => play(v.id)}>
                  Video {i + 1}
                </button>
              ))}
            </div>
          )}
          <div className="stageInfo">
            <div>
              <h2>{lesson?.name || "Darslar"}</h2>
              <p>
                {lesson?.description ||
                  chapters.find((m) => m.id === lesson?.module)?.name ||
                  "O‘qituvchi kurs va darslarni biriktirgach, ular shu yerda ko‘rinadi."}
              </p>
            </div>
            {next && (
              <button className="learnNext" onClick={() => jump(next)}>
                Keyingi dars <ArrowRight />
              </button>
            )}
          </div>
          {lesson && (
            <div className="stageActions">
              {index > 0 && (
                <button onClick={() => jump(lessons[index - 1])}>
                  ← Oldingi dars
                </button>
              )}
              <button
                disabled={saving || done(lesson.id)}
                onClick={async () => {
                  set(true);
                  await track(lesson.id, { completed: true });
                  set(false);
                }}
              >
                <Check />
                {done(lesson.id) ? "Yakunlangan" : "Darsni yakunlash"}
              </button>
              {db.materials.some((m) => m.lesson === lesson.id) && (
                <button onClick={() => go("materials")}>
                  <FileText />
                  Materiallar
                </button>
              )}
            </div>
          )}
        </div>
      </section>
      <section className="panel syllabus">
        <small>Kurs rejasi</small>
        <h2>{course?.name || "Kurs yo‘q"}</h2>
        <h3>Modullar</h3>
        {chapters.map((m, i) => {
          const open = expanded[m.id] ?? lesson?.module === m.id;
          return (
            <div key={m.id} className={"chapter " + (open ? "unfold" : "")}>
              <button
                aria-expanded={open}
                onClick={() => toggle({ ...expanded, [m.id]: !open })}
              >
                <span>
                  {i + 1}. {m.name}{" "}
                  <small>
                    ({meter(db, m.lessons).done}/{m.lessons.length})
                  </small>
                </span>
                <ChevronDown />
              </button>
              {open &&
                m.lessons.map((l) => (
                  <button
                    key={l.id}
                    className={
                      "topic " +
                      (l.id === lesson?.id ? "current " : "") +
                      (done(l.id) ? "finished" : "")
                    }
                    onClick={() => jump(l)}
                  >
                    <span>
                      {String(l.position).padStart(2, "0")}. {l.name}
                      <small>
                        {done(l.id)
                          ? "Yakunlangan"
                          : l.id === lesson?.id
                            ? "Joriy dars"
                            : ""}
                      </small>
                    </span>
                    {done(l.id) ? (
                      <CheckCircle2 />
                    ) : l.id === lesson?.id ? (
                      <Play />
                    ) : (
                      <Circle />
                    )}
                  </button>
                ))}
            </div>
          );
        })}
        {!chapters.length && <p>Modullar mavjud emas.</p>}
      </section>
      <Analytics {...{ db, chapters, lessons }} />
      <section className="learnBottom">
        <h2>Shaxsiy kabinet</h2>
        <div className="studyTiles">
          <div className="panel">
            <h3>
              <GraduationCap /> Kurslar ({db.courses.length})
            </h3>
            {db.courses.map((c) => (
              <button key={c.id} onClick={() => jump(null, c)}>
                {c.name}
                <b>
                  {
                    meter(
                      db,
                      outline(db, c).flatMap((m) => m.lessons),
                    ).percent
                  }
                  %
                </b>
              </button>
            ))}
            {!db.courses.length && <small>Hali kurs yo‘q</small>}
          </div>
          <div className="panel">
            <h3>
              <FileText /> Vazifalar ({pending.length})
            </h3>
            {pending.slice(0, 3).map((t) => (
              <button key={t.id} onClick={() => go("assignments")}>
                {t.name}
                <small>{date(t.due)}</small>
              </button>
            ))}
            {!pending.length && <small>Bajarilmagan vazifa yo‘q</small>}
          </div>
          <div className="panel">
            <h3>
              <CalendarDays /> Yaqin darslar
            </h3>
            {schedule.slice(0, 3).map((s) => (
              <button key={s.id} onClick={() => go("schedule")}>
                {s.name}
                <small>{date(s.start)}</small>
              </button>
            ))}
            {!schedule.length && <small>Yaqin dars yo‘q</small>}
          </div>
        </div>
        <div className="studyTiles">
          {[
            [
              "grades",
              "Ballar",
              db.dashboard.score + " / " + db.dashboard.maximum,
            ],
            ["attendance", "Davomat", db.dashboard.attendance + "%"],
            [
              "notifications",
              "Yangi xabarlar",
              db.notifications.filter((n) => !n.read).length,
            ],
          ].map(([key, title, value]) => (
            <button key={key} className="panel" onClick={() => go(key)}>
              {title}
              <b>{value}</b>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
