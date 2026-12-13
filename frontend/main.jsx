import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LogOut,
  Menu,
  Sun,
  Moon,
  Bell,
  ChevronsLeft,
  X,
  ChevronDown,
} from "lucide-react";
import { api, renew, logout } from "./api";
import { pages, studentPages, fullname, roles, labels } from "./config";
import { Login, Logo, Modal, Editor, Protected } from "./forms";
import { Dashboard, Journal } from "./dashboard";
import {BrowserRouter} from "react-router-dom"
import {QueryClientProvider} from "@tanstack/react-query"
import {client,usePages,Installer,Updates} from "./platform"
const Timetable=React.lazy(()=>import("./timetable").then(m=>({default:m.Timetable})))
import { Records, PersonDetail } from "./records";
import { Study, StudySearch, Ring } from "./study";
import { LessonSMS } from "./sms";
import {Batch} from "./batch"
function App() {
  const [focus, select] = useState({});
  const [studentDark, studentTheme] = useState(
    localStorage.studyTheme !== "light",
  );
  const [me, user] = useState(null),
    [db, data] = useState(null),
    [loading, load] = useState(true),
    [error, fail] = useState("");
  const [page, choose] = useState("home"),
    [dialog, open] = useState(null),
    [toast, tell] = useState(""),
    [show, menu] = useState(false);
  const [dark, theme] = useState(localStorage.theme === "dark"),
    [fold, collapse] = useState(false),
    [mobile, drawer] = useState(false);
  const learner = me?.role === "student" && !me.temporary;
  const night = learner ? studentDark : dark;
  const timer = useRef(),
    progress = useRef({}),
    version = useRef(0);
  function notice(text) {
    clearTimeout(timer.current);
    tell(text);
    timer.current = setTimeout(() => tell(""), 3800);
  }
  async function run(action) {
    try {
      await action();
    } catch (e) {
      notice(e.message);
    }
  }
  function clear() {
    version.current++;
    client.clear();
    select({});
    user(null);
    data(null);
    open(null);
    choose("home");
    menu(false);
    drawer(false);
    progress.current = {};
  }
  function go(key) {
    tell("");
    navigate(key);
    drawer(false);
    menu(false);
    window.scrollTo(0, 0);
  }
  async function refresh(current = me) {
    const v = ++version.current;
    const dashboard = await client.fetchQuery({queryKey:["dashboard",current.id],queryFn:()=>api("dashboard/")});
    const keys = [
      "groups",
      "courses",
      "modules",
      "lessons",
      "videos",
      "materials",
      "assignments",
      "submissions",
      "grades",
      "attendance",
      "schedule",
      "progress",
      "announcements",
      "notifications",
      "scale",
    ];
    if (current.role !== "student")
      keys.push("students", "notes", "history", "activity");
    if (current.role === "admin") keys.push("teachers");
    const result = { dashboard, teachers: [], students: [], activity: [] };
    for (let i = 0; i < keys.length && version.current === v; i += 5)
      await Promise.all(
        keys.slice(i, i + 5).map(async (k) => (result[k] = await api(k + "/"))),
      );
    if (v !== version.current) return;
    result.videos.sort(
      (a, b) =>
        result.lessons.findIndex((l) => l.id === a.lesson) -
        result.lessons.findIndex((l) => l.id === b.lesson),
    );
    progress.current = Object.fromEntries(
      result.progress.map((x) => [x.lesson, x]),
    );
    data(result);
    fail("");
  }
  async function enter() {
    tell("");
    const current = await api("auth/profile/");
    user(current);
    if (!current.temporary)
      try {
        await refresh(current);
      } catch (e) {
        fail(e.message);
      }
  }
  useEffect(() => {
    const expire = () => {
      clear();
      load(false);
    };
    window.addEventListener("expired", expire);
    renew()
      .then(enter)
      .catch((e) => {
        if (e.status !== 401) fail(e.message);
      })
      .finally(() => load(false));
    return () => window.removeEventListener("expired", expire);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", night);
    localStorage.theme = dark ? "dark" : "light";
  }, [dark, night]);
  useEffect(() => {
    if (!me || me.temporary) return;
    const id = setInterval(() => {
      if (!document.hidden)
        run(async () => {
          const v = version.current;
          const items = await api("notifications/");
          if (version.current !== v) return;
          data((prev) => (prev ? { ...prev, notifications: items } : prev));
        });
    }, 60000);
    return () => clearInterval(id);
  }, [me]);
  function edit(type, record = {}, initial = {}) {
    open({ type, record, initial });
  }
  function credentials(result) {
    open({
      type: "message",
      title: "Kirish ma’lumotlari",
      content: (
        <>
          <p>
            Vaqtinchalik parol faqat bir marta ko‘rsatiladi. Uni hisob egasiga
            shaxsiy tarzda bering.
          </p>
          <div className="hint">
            Login · {result.username}
            <br />
            Parol · {result.temporary_password}
          </div>
        </>
      ),
    });
  }
  async function save(type, record, body) {
    if (type === "password") {
      await api("auth/change-password/", "POST", body);
      clear();
      notice("Parol yangilandi. Qayta kiring.");
      return;
    }
    const path =
      type === "profile"
        ? "auth/profile/"
        : (type === "review" ? "submissions" : type) +
          "/" +
          (record.id ? record.id + "/" : "");
    let payload = body;
    if (body.upload || body.photo) {
      payload = new FormData();
      for (const [key, value] of Object.entries(body))
        for (const item of [].concat(value)) payload.append(key, item);
    }
    const result = await api(path, record.id ? "PATCH" : "POST", payload);
    await run(() => refresh());
    if (type === "profile") user(result);
    open(null);
    if (result.temporary_password) credentials(result);
    else notice("Saqlandi");
  }
  function manage(key, p, op) {
    open({
      type: "confirm",
      title: fullname(p),
      content: "Hisobga o‘zgartirish kiritishni tasdiqlaysizmi?",
      action: async () => {
        const result = await api(key + "/" + p.id + "/" + op + "/", "POST", {});
        open(null);
        if (result.temporary_password) credentials(result);
        await refresh();
      },
    });
  }
  function track(lesson, extra, announce = true) {
    return run(async () => {
      const p = progress.current[lesson];
      const v = version.current;
      const item = await api(
        "progress/" + (p ? p.id + "/" : ""),
        p ? "PATCH" : "POST",
        { lesson, ...extra },
      );
      if (v !== version.current) return;
      progress.current[lesson] = item;
      data((old) =>
        old
          ? {
              ...old,
              progress: Object.values(progress.current),
              dashboard: {
                ...old.dashboard,
                completed: Object.values(progress.current).filter(
                  (x) => x.completed,
                ).length,
              },
            }
          : old,
      );
      if (announce) notice("Dars yakunlandi");
    });
  }
  const close = () => open(null);
  const out = () =>
    run(async () => {
      version.current++;
      await logout();
      clear();
    });
  const admin = me?.role === "admin";
  const menuKeys =
    me?.role === "student"
      ? studentPages
      : Object.keys(pages).filter((k) => admin || k !== "teachers");
  const [detail,detailId]=useState()
  const navigate=usePages(me,loading,menuKeys,(name,id)=>{choose(name);detailId(id);drawer(false);menu(false);open(null)})
  const titles = (k) =>
    k === "submissions" && me?.role === "student" ? "Javoblarim" : pages[k]?.[0]||"Sahifa";
  const profile = me && (
    <>
      <div className="panel">
        <h2>{fullname(me)}</h2>
        <p>
          {roles[me.role]} · @{me.username}
        </p>
        <p>
          {me.email} {me.phone}
        </p>
        <div className="toolbar">
          <button onClick={() => edit("profile", me)}>
            Profilni tahrirlash
          </button>
          <button onClick={() => edit("password")}>Parolni almashtirish</button>
        </div>
      </div>
      {page==="settings"&&<Installer/>}
      {me.sms_owner && page === "settings" && (
        <LessonSMS me={me} notice={notice} />
      )}
      {admin && page === "settings" && db && (
        <div className="panel">
          <h2>Baholash mezonlari</h2>
          <p>
            A’lo ≥ {db.scale[0]?.excellent}% · Yaxshi ≥ {db.scale[0]?.good}% ·
            Qoniqarli ≥ {db.scale[0]?.passing}%
          </p>
          <button onClick={() => edit("scale", db.scale[0])}>Tahrirlash</button>
        </div>
      )}
    </>
  );
  return (
    <>
      {loading ? (
        <div className="loading m-10 h-48" />
      ) : error ? (
        <div className="panel m-10">
          <p>{error}</p>
          <button onClick={() => location.reload()}>Qayta urinish</button>
        </div>
      ) : !me ? (
        <Login enter={enter} dark={dark} theme={theme}/>
      ) : me.temporary ? (
        <Editor dialog={{ type: "password" }} me={me} save={save} close={out} />
      ) : !db ? (
        <div className="loading m-10 h-48" />
      ) : (
        <div
          className={
            "shell " +
            (learner ? "study " : "") +
            (fold ? "fold " : "") +
            (mobile ? "open" : "")
          }
        >
          {mobile && <div className="veil" onClick={() => drawer(false)} />}
          <aside className="sidebar">
            <Logo />
            <button
              className="toggle"
              aria-label="Menyu"
              onClick={() =>
                innerWidth <= 850 ? drawer(false) : collapse(!fold)
              }
            >
              <ChevronsLeft />
            </button>
            <nav>
              {menuKeys.map((k) => {
                const Icon = pages[k][1];
                return (
                  <button
                    key={k}
                    title={titles(k)}
                    className={page === k ? "selected" : ""}
                    onClick={() => go(k)}
                  >
                    <Icon />
                    <span>{titles(k)}</span>
                  </button>
                );
              })}
            </nav>
            <button className="out" onClick={out}>
              <LogOut />
              <span>Chiqish</span>
            </button>
          </aside>
          <nav className="bottomNav" aria-label="Quyi menyu">{(learner?["home","courses","assignments","grades","profile"]:["home","students","schedule","assignments","profile"]).map((key,i)=>{const Icon=pages[key][1];return <button key={key} aria-current={key===page?"page":undefined} onClick={()=>go(key)}><Icon/>{(learner?["Bosh","Kurslar","Vazifalar","Ballar","Profil"]:["Bosh","O‘quvchilar","Jadval","Vazifalar","Profil"])[i]}</button>})}</nav>
          <div className="workspace">
            <div className="top"><img className="mobileBrand" src="/static/users/logo.svg" alt="EduCore"/>
              <button
                aria-label="Menyu ochish"
                onClick={() => drawer(true)}
                className="hamb"
              >
                <Menu />
              </button>
              {learner ? (
                <>
                  <Logo />
                  <StudySearch
                    db={db}
                    onPick={(l) => {
                      select({ lesson: l.id });
                      go("home");
                    }}
                  />
                </>
              ) : (
                <h2>{titles(page)}</h2>
              )}
              <button
                aria-label="Rang rejimi"
                onClick={() => {
                  if (learner) {
                    localStorage.studyTheme = night ? "light" : "dark";
                    studentTheme(!night);
                  } else theme(!dark);
                }}
              >
                {night ? <Sun /> : <Moon />}
              </button>
              <button
                aria-label="Xabarlar"
                className="relative"
                onClick={() => go("notifications")}
              >
                <Bell />
                {db.notifications.some((x) => !x.read) && <i className="countBadge">{db.notifications.filter(n=>!n.read).length}</i>}
              </button>
              <button className="identity" onClick={() => menu(!show)}>
                {me.avatar ? (
                  <Protected id={me.avatar} />
                ) : (
                  <i className="avatar">{fullname(me)[0]}</i>
                )}
                <div>
                  {fullname(me)}
                  <small>{roles[me.role]}</small>
                </div>
                <ChevronDown />
              </button>
              {learner && (
                <Ring
                  percent={
                    db.lessons.length
                      ? Math.round(
                          (db.dashboard.completed * 100) / db.lessons.length,
                        )
                      : 0
                  }
                />
              )}
              {show && (
                <div className="dropdown panel">
                  <button onClick={() => go("profile")}>Profil</button>
                  <button onClick={() => go("settings")}>Sozlamalar</button>
                  <button onClick={out}>Chiqish</button>
                </div>
              )}
            </div>
            <main className="content">
              {learner && page !== "home" && page !== "schedule" && (
                <h2>{titles(page)}</h2>
              )}
              {!learner && ["attendance","grades","journal"].includes(page)&&<button className="primary" onClick={()=>edit(page==="attendance"?"batchAttendance":"batchGrades")}>{page==="attendance"?"Sinf davomati":"Sinf ballari"}</button>}
              {["403","404"].includes(page)?<div className="panel empty"><h1>{page}</h1><p>{page==="403"?"Bu sahifaga kirish uchun ruxsat yo‘q.":"Sahifa topilmadi."}</p><button onClick={()=>go("home")}>Bosh sahifa</button></div>:page === "home" ? (
                learner ? (
                  <Study {...{ db, go, focus, select, track }} />
                ) : (
                  <Dashboard {...{ me, db, go }} />
                )
              ) : ["reports", "journal"].includes(page) ? (
                <Journal
                  key={page}
                  report={page === "reports"}
                  {...{ db, edit, run }}
                />
              ) : page === "schedule" ? (
                <React.Suspense fallback={<div className="loading h-48"/>}><Timetable {...{ me, db, run, refresh, notice, edit, go }} /></React.Suspense>
              ) : ["profile", "settings"].includes(page) ? (
                profile
              ) : (
                <Records
                  key={page}
                  {...{ me, db, go, page, edit, run, manage, refresh, track }}
                  inspect={(person) => open({ type: "person", person })}
                />
              )}
            </main>
          </div>
        </div>
      )}
      {dialog &&
        (dialog.type?.startsWith("batch")?<Batch {...{db,dialog,close,refresh,notice}}/>:dialog.type === "person" ? (
          <PersonDetail person={dialog.person} db={db} close={close} />
        ) : dialog.title ? (
          <Modal title={dialog.title} close={close}>
            {dialog.content}
            {dialog.action && (
              <button
                className="primary mt-5"
                onClick={() => run(dialog.action)}
              >
                Tasdiqlash
              </button>
            )}
          </Modal>
        ) : (
          <Editor {...{ dialog, close, me, db, save }} />
        ))}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<BrowserRouter><QueryClientProvider client={client}><App/><Updates/></QueryClientProvider></BrowserRouter>);
