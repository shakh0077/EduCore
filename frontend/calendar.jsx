import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { iso } from "./config";

export function Calendar({ events, day, select, initialDate }) {
  const [month, set] = useState(() =>
    initialDate ? new Date(initialDate + "T12:00") : new Date(),
  );
  const y = month.getFullYear(),
    m = month.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const count = new Date(y, m + 1, 0).getDate();
  const move = (delta) => {
    set(new Date(y, m + delta, 1));
    select("");
  };
  const key = (d) => iso(d).slice(0, 10);
  const names = [
    "Yanvar",
    "Fevral",
    "Mart",
    "Aprel",
    "May",
    "Iyun",
    "Iyul",
    "Avgust",
    "Sentabr",
    "Oktabr",
    "Noyabr",
    "Dekabr",
  ];
  return (
    <section className="panel">
      <header>
        <button aria-label="Oldingi oy" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <h2>
          {names[m]} {y}
        </h2>
        <button aria-label="Keyingi oy" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </header>
      <div className="calendar">
        {["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"].map((n) => (
          <small key={n}>{n}</small>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={"gap" + i} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const date = key(new Date(y, m, i + 1)),
            items = events.filter((x) => !x.skipped?.includes(date) && (
              x.repeats
                ? date >= x.date &&
                  (!x.until || date <= x.until) &&
                  x.weekday === (new Date(y, m, i + 1).getDay() || 7)
                : x.start.slice(0, 10) === date),
            );
          return (
            <button
              key={date}
              className={
                (date === day ? "picked " : "") +
                (key(new Date()) === date ? "today" : "")
              }
              title={items.map((x) => x.name).join(", ")}
              onClick={() => select(date === day ? "" : date)}
            >
              {i + 1}
              {!!items.length && <i />}
            </button>
          );
        })}
      </div>
      {day && (
        <button className="mt-4" onClick={() => select("")}>
          Barcha darslar
        </button>
      )}
    </section>
  );
}
