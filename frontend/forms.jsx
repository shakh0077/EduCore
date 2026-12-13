import React, { useState, useEffect } from "react";
import {
  X,
  Eye,
  EyeOff,
  GraduationCap,
  ArrowRight,
  ShieldCheck,
  BookOpen,
  Check,
  LoaderCircle,
} from "lucide-react";
import {
  forms,
  pages,
  labels,
  rel,
  states,
  kinds,
  fullname,
  iso,
} from "./config";
import { login, api, blob } from "./api";

export function Logo() {
  return (
    <div className="brand">
      <i>
        <img src="/static/users/educore.svg" width="36" height="36" alt=""/>
      </i>
      EDUCORE
    </div>
  );
}
export function Secret({ name, label, required = true }) {
  const [show, toggle] = useState(false);
  return (
    <label>
      {label}
      <span className="secret">
        <input
          required={required}
          name={name}
          type={show ? "text" : "password"}
          autoComplete={
            name === "password" ? "current-password" : "new-password"
          }
          placeholder="••••••••"
        />
        <button
          type="button"
          aria-label={show ? "Yashirish" : "Ko‘rsatish"}
          onClick={() => toggle(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  );
}
export function Login({ enter,dark,theme }) {
  const [help,showHelp]=useState(false)
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  async function submit(e) {
    e.preventDefault();
    set(true);
    fail("");
    try {
      await login(Object.fromEntries(new FormData(e.currentTarget)));
      await enter();
    } catch (e) {
      fail(e.message);
    } finally {
      set(false);
    }
  }
  return (
    <main className="login">
      <aside>
        <Logo />
        <div className="hero">
          <div className="orbit">
            <div className="book">
              <BookOpen size={94} strokeWidth={1.35} />
            </div>
            <div className="float f1">
              <Check /> Dars yakunlandi
            </div>
            <div className="float f2">
              <span>✦</span> A’lo natija
            </div>
          </div>
          <h1>
            Har bir dars —<br />
            yangi imkoniyat.
          </h1>
          <p>Kurslar, topshiriqlar va natijalar bir joyda.</p>
        </div>
        <small>EDUCORE &nbsp; / &nbsp; Ta’lim platformasi</small>
      </aside>
      <section>
        <form onSubmit={submit}>
          <div className="mobileLogo">
            <Logo />
          </div>
          <div className="tag">SHAXSIY KABINET</div>
          <h1>Xush kelibsiz!</h1>
          <p>Davom etish uchun hisobingizga kiring.</p>
          <label>
            Login
            <input
              name="username"
              placeholder="Loginingizni kiriting"
              autoComplete="username"
              required
            />
          </label>
          <Secret name="password" label="Parol" />
          {error && <p role="alert">{error}</p>}
          <button className="primary w-full" disabled={busy}>
            {busy ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <>
                Kirish <ArrowRight />
              </>
            )}
          </button>
          <div className="loginTools"><button type="button" onClick={()=>showHelp(!help)}>Parolni unutdingizmi?</button><button type="button" onClick={()=>theme(!dark)}>{dark?"Kunduzgi":"Tungi"} rejim</button></div>
          {help&&<p>Administratorga shaxsan murojaat qiling. Shaxsingiz tasdiqlangach, vaqtinchalik parol oling va ilk kirishda almashtiring. Eski parolni hech kimga bermang.</p>}
          <div className="hint">
            <ShieldCheck />{" "}
            <span>
              Login va vaqtinchalik parolni o‘qituvchi yoki administratordan
              oling.
            </span>
          </div>
        </form>
      </section>
    </main>
  );
}
export function Modal({ title, close, children }) {
  useEffect(() => {
    const esc = (e) => {
      if (e.key === "Escape") close?.();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [close]);
  return (
    <div className="shade">
      <section role="dialog" aria-modal="true" className="dialog">
        <header>
          <h2>{title}</h2>
          {close && (
            <button aria-label="Yopish" onClick={close}>
              <X />
            </button>
          )}
        </header>
        {children}
      </section>
    </div>
  );
}
export function Protected({
  id,
  video,
  onTime,
  seconds,
  className = "avatar",
}) {
  const [src, set] = useState(""),
    [error, fail] = useState(false);
  useEffect(() => {
    let url,
      stop = false;
    set("");
    fail(false);
    if(video&&navigator.serviceWorker?.controller){
      set("/api/files/"+id+"/stream/")
      return
    }
    blob("files/" + id + "/")
      .then((b) => {
        if (!stop) {
          url = URL.createObjectURL(b);
          set(url);
        }
      })
      .catch(() => fail(true));
    return () => {
      stop = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id,video]);
  if (error) return <span>Fayl ochilmadi</span>;
  if (!src) return <span className={"loading " + className} />;
  if (!video) return <img src={src} className={className} alt="" />;
  return (
    <video
      controls
      playsInline
      src={src}
      onLoadedMetadata={(e) => (e.target.currentTime = seconds || 0)}
      onPause={(e) => onTime(e.target.currentTime)}
      onTimeUpdate={(e) => onTime(e.target.currentTime, true)}
    />
  );
}
export function Editor({ dialog, close, save, db, me }) {
  const { type, record = {}, initial = {} } = dialog,
    editing = !!record.id;
  const defaults = {
    maximum: 100,
    position: 1,
    period: 1,
    active: true,
    published: true,
    retry: true,
    teacher: me.id,
    date: iso(new Date()).slice(0, 10),
    ...record,
    ...initial,
  };
  const [group, select] = useState(defaults.group),
    [course, choose] = useState(defaults.course);
  const [error, fail] = useState(""),
    [busy, set] = useState(false);
  const fields = forms[type].split(" ").filter((x) => {
    if (x === "teacher!" && me.role !== "admin") return false;
    if (
      type === "profile" &&
      me.role === "student" &&
      ["first_name", "last_name"].includes(x)
    )
      return false;
    if (x === "password" && editing) return false;
    return x !== "reason:area" || editing;
  });
  async function send(e) {
    e.preventDefault();
    set(true);
    fail("");
    const form = new FormData(e.currentTarget);
    const data = {};
    for (const el of e.currentTarget.elements) {
      if (!el.name || el.disabled) continue;
      const key = el.name;
      if (el.type === "checkbox") data[key] = el.checked;
      else if (el.multiple) data[key] = form.getAll(key);
      else if (el.type === "file") {
        if (el.files.length)
          data[key] = el.multiple ? Array.from(el.files) : el.files[0];
      } else if (el.value)
        data[key] =
          el.type === "datetime-local"
            ? new Date(el.value).toISOString()
            : el.value;
      else if (
        editing &&
        [
          "email",
          "phone",
          "description",
          "feedback",
          "text",
          "room",
          "days",
          "url",
        ].includes(key)
      )
        data[key] = "";
    }
    if (initial.submission) data.submission = initial.submission;
    try {
      await save(type, record, data);
    } catch (e) {
      fail(e.message);
    } finally {
      set(false);
    }
  }
  const title =
    {
      password: "Parolni almashtirish",
      review: "Ishni tekshirish",
      scale: "Baholash mezonlari",
      profile: "Shaxsiy profil",
    }[type] || pages[type]?.[0];
  return (
    <Modal title={title} close={busy ? null : close}>
      <form className="fields" onSubmit={send}>
        {me.temporary && (
          <p className="wide">
            Birinchi kirishda vaqtinchalik parolni almashtiring. So‘ng yangi
            parol bilan qayta kiring.
          </p>
        )}
        {!editing && ["students", "teachers"].includes(type) && (
          <p className="wide">
            Login va parolni bo‘sh qoldirsangiz, tizim ularni yaratadi.
          </p>
        )}
        {fields.map((spec) => {
          const [raw, t = "text"] = spec.split(":"),
            name = raw.replace("!", ""),
            required = raw.includes("!") || name === "reason";
          let value = defaults[name] ?? "",
            label = labels[name];
          if (name === "upload")
            label = ["courses", "lessons"].includes(type)
              ? "Muqova (JPG, PNG)"
              : type === "videos"
                ? "MP4 (50 MB gacha)"
                : "Fayl (8 MB gacha)";
          if (t === "password")
            return <Secret name={name} label={label} key={name} />;
          const locked =
            editing &&
            [
              "group",
              "student",
              "module",
              "lesson",
              "course",
              "assignment",
            ].includes(name) &&
            !!record[name];
          const props = {
            name,
            required,
            disabled: locked,
            defaultValue:
              t === "datetime-local" && value ? iso(new Date(value)) : value,
          };
          let control;
          if (rel[name] || name === "status" || name === "kind") {
            let list = db[rel[name]] || [];
            if (name === "teacher") list = [me, ...db.teachers];
            if (name === "student" && group)
              list = list.filter((x) => x.groups.includes(+group));
            if (name === "course" && type === "groups" && me.role === "admin")
              list = db.courses;
            if (name === "lesson" && group)
              list = list.filter(
                (x) =>
                  db.modules.find((m) => m.id === x.module)?.course ===
                  db.groups.find((g) => g.id === +group)?.course,
              );
            if (name === "status")
              list = (
                type === "review"
                  ? ["review", "redo"]
                  : ["present", "late", "absent", "excused"]
              ).map((id) => ({ id, name: states[id] }));
            if (name === "kind")
              list = kinds.map((name) => ({ id: name, name }));
            if (name === "teacher" && type === "groups" && course)
              props.value = db.courses.find((c) => c.id === +course)?.teacher;
            if (props.value) delete props.defaultValue;
            control = (
              <select
                {...props}
                multiple={t === "multi"}
                defaultValue={
                  t === "multi" ? record.groups || [] : props.defaultValue
                }
                onChange={(e) => {
                  if (name === "group") select(e.target.value);
                  if (name === "course") choose(e.target.value);
                }}
              >
                {t !== "multi" && (
                  <option value="">
                    {name === "student" && type === "assignments"
                      ? "Barcha o‘quvchilar"
                      : "Tanlang"}
                  </option>
                )}
                {list.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name || fullname(x)}
                  </option>
                ))}
              </select>
            );
          } else if (t === "area") control = <textarea {...props} rows={3} />;
          else if (t === "check")
            control = (
              <input name={name} type="checkbox" defaultChecked={!!value} />
            );
          else if (t === "file")
            control = (
              <input
                name={name}
                type="file"
                multiple={type === "submissions"}
              />
            );
          else
            control = (
              <input
                {...props}
                type={name === "email" ? "email" : t}
                min={
                  t === "number"
                    ? ["score", "duration"].includes(name)
                      ? 0
                      : 1
                    : undefined
                }
              />
            );
          return (
            <label
              key={name}
              className={
                t === "area" || t === "file" || t === "multi"
                  ? "wide"
                  : t === "check"
                    ? "check"
                    : ""
              }
            >
              {label}
              {required ? " *" : ""}
              {control}
            </label>
          );
        })}
        {error && (
          <p className="wide" role="alert">
            {error}
          </p>
        )}
        <div className="wide flex gap-3 justify-end">
          {close && (
            <button type="button" onClick={close}>
              Bekor qilish
            </button>
          )}
          <button disabled={busy} className="primary">
            {busy ? "Saqlanmoqda…" : "Saqlash"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
