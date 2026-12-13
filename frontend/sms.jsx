import React, { useEffect, useState } from "react";
import { MessageSquare } from "lucide-react";
import { api } from "./api";
import { date } from "./config";

export function LessonSMS({ me, notice }) {
  const [data, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const path = "auth/lesson-sms/";
  useEffect(() => {
    let active = true;
    const load = () =>
      api(path)
        .then((result) => {
          if (active) set(result);
        })
        .catch((e) => {
          if (active) fail(e.message);
        });
    load();
    const timer = setInterval(load, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  async function submit(e) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const body = {
      enabled: values.has("enabled"),
      phone: values.get("phone"),
      all_groups: values.get("scope") === "all",
    };
    fail("");
    wait(true);
    try {
      const result = await api(path, "PATCH", body);
      set(result);
      notice(
        !result.enabled
          ? "SMS o‘chirildi"
          : result.configured && result.online
            ? "SMS eslatmasi yoqildi"
            : "Saqlandi. SMS xizmati hali tayyor emas.",
      );
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel">
      <header>
        <h2 className="flex items-center gap-2">
          <MessageSquare />
          Darsdan 10 daqiqa oldin SMS
        </h2>
      </header>
      {data && (
        <>
          <p>
            {!data.configured
              ? "Eskiz SMS xizmati ulanmagan. Hozir SMS yuborilmaydi."
              : !data.online
                ? "SMS tekshiruvi ishlamayapti."
                : "SMS xizmati sozlangan."}
          </p>
          <p>
            Tekshiruv · {data.online ? "Ishlayapti" : "Faol emas"} · Eslatma ·{" "}
            {data.enabled ? "Yoqilgan" : "O‘chirilgan"}
          </p>
          {data.last_status && (
            <p>
              Oxirgi urinish · {date(data.last_time)} ·{" "}
              {data.last_status === "accepted"
                ? "SMS xizmati qabul qildi"
                : data.last_status === "pending"
                  ? "Yuborilmoqda"
                  : "Qabul qilingani tasdiqlanmadi"}
            </p>
          )}
          <form className="fields mt-5" onSubmit={submit}>
            <label>
              SMS uchun shaxsiy telefon
              <input
                type="tel"
                name="phone"
                autoComplete="tel"
                placeholder="+998 XX XXX XX XX"
                defaultValue={data.phone || me.phone}
              />
            </label>
            {me.role === "admin" && (
              <label>
                Darslar
                <select
                  name="scope"
                  defaultValue={data.all_groups ? "all" : "mine"}
                >
                  <option value="mine">
                    Faqat menga biriktirilgan darslar
                  </option>
                  <option value="all">Barcha guruhlarning darslari</option>
                </select>
              </label>
            )}
            <label className="check wide">
              <input
                name="enabled"
                type="checkbox"
                defaultChecked={data.enabled}
              />
              O‘z telefonimga SMS olishni xohlayman
            </label>
            <small className="wide">
              Har bir dars uchun alohida SMS yuboriladi. Xizmat operator
              tarifiga ko‘ra pulli bo‘lishi mumkin.
            </small>
            <button className="primary" disabled={busy}>
              SMS sozlamalarini saqlash
            </button>
          </form>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
