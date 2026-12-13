function save(url, name) {
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
}
export function exportRows(rows) {
  const clean = (v) => {
    const text = String(v ?? "");
    return (
      '"' +
      (/^[\s]*[=+@-]/.test(text) ? "'" : "") +
      text.replaceAll('"', '""') +
      '"'
    );
  };
  const lines = [
    [
      "Sana",
      "Dars",
      "Sinf",
      "Fan",
      "O‘qituvchi",
      "Boshlanish",
      "Tugash",
      "Xona",
      "Dars turi",
      "Izoh",
      "Faol",
    ],
    ...rows.map((x) => [
      x.start.slice(0, 10),
      x.lesson_number,
      x.class_name,
      x.name,
      x.teacher_name,
      x.start_time,
      x.end_time,
      x.room,
      x.lesson_type,
      x.note,
      x.is_active ? "Ha" : "Yo‘q",
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(
      ["\uFEFF" + lines.map((row) => row.map(clean).join(";")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  save(url, "EDUCORE-jadval.csv");
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
export async function exportGrid(element, format) {
  const { render } = await import("./export.js");
  await render(element, format, save);
}
