import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  Library,
  Layers,
  Clapperboard,
  Files,
  ClipboardList,
  ListChecks,
  Medal,
  BookOpenCheck,
  CalendarCheck,
  CalendarDays,
  Megaphone,
  ChartColumn,
  Bell,
  UserRound,
  Settings,
  History,
  StickyNote,
  School,
} from "lucide-react";
export const pages = {
  home: ["Bosh sahifa", LayoutDashboard],
  students: ["O‘quvchilar", Users],
  teachers: ["O‘qituvchilar", GraduationCap],
  groups: ["Guruhlar", School],
  courses: ["Kurslar", BookOpen],
  modules: ["Modullar", Layers],
  lessons: ["Darslar", Library],
  videos: ["Videodarslar", Clapperboard],
  materials: ["Materiallar", Files],
  assignments: ["Uyga vazifalar", ClipboardList],
  submissions: ["Vazifalarni tekshirish", ListChecks],
  grades: ["Ballar", Medal],
  journal: ["Elektron jurnal", BookOpenCheck],
  attendance: ["Davomat", CalendarCheck],
  schedule: ["Dars jadvali", CalendarDays],
  announcements: ["E’lonlar", Megaphone],
  notes: ["Ichki izohlar", StickyNote],
  reports: ["Hisobotlar", ChartColumn],
  history: ["Ballar tarixi", History],
  notifications: ["Bildirishnomalar", Bell],
  profile: ["Shaxsiy profil", UserRound],
  settings: ["Sozlamalar", Settings],
};
export const studentPages = [
  "home",
  "courses",
  "lessons",
  "videos",
  "materials",
  "assignments",
  "submissions",
  "grades",
  "attendance",
  "schedule",
  "announcements",
  "notifications",
  "profile",
  "settings",
];
export const labels = {
  first_name: "Ism",
  last_name: "Familiya",
  email: "Elektron pochta",
  phone: "Telefon",
  admitted: "Qabul sanasi",
  username: "Login",
  password: "Vaqtinchalik parol",
  photo: "Profil rasmi",
  classrooms: "Guruhlar",
  can_add: "O‘quvchi qo‘shish huquqi",
  can_group: "Guruh yaratish huquqi",
  name: "Nomi",
  teacher: "O‘qituvchi",
  course: "Kurs",
  description: "Tavsif",
  active: "Faol",
  level: "Bosqich", section: "Sinf harfi", days: "Dars kunlari",
  time: "Vaqt",
  start: "Boshlanish",
  end: "Tugash",
  position: "Tartib raqami",
  module: "Modul",
  lesson: "Dars",
  published: "Nashr qilingan",
  duration: "Davomiyligi (soniya)",
  url: "HTTPS havola",
  upload: "Fayl",
  group: "Guruh",
  student: "O‘quvchi",
  due: "Topshirish muddati",
  maximum: "Maksimal ball",
  allow_late: "Kechikishga ruxsat",
  retry: "Qayta topshirish mumkin",
  assignment: "Vazifa",
  text: "Matn",
  feedback: "Izoh",
  score: "Ball",
  date: "Sana",
  kind: "Baholash turi",
  reason: "O‘zgartirish sababi",
  period: "Dars raqami",
  status: "Holat",
  room: "Xona",
  excellent: "A’lo",
  good: "Yaxshi",
  passing: "Qoniqarli",
  old_password: "Joriy parol",
  new_password: "Yangi parol",
  created: "Sana",
  old: "Eski ball",
  archived:"Arxivlangan", missing_as_zero:"Topshirilmagan ishlar uchun nol", count_excused:"Sababli yo‘qlikni hisoblash", count_late:"Kechikishni qatnashgan deb hisoblash", pinned:"Yuqoriga biriktirish", opens:"Boshlanish", color:"Rang",
  grade: "Baho",
  late: "Kechikdi",
  submission: "Topshirilgan ish",
  last_seen: "So‘nggi faollik",
};
export const forms = {
  students:
    "first_name! last_name! username password phone email admitted:date classrooms!:multi photo:file",
  teachers:
    "first_name! last_name! username password phone email photo:file can_add:check can_group:check",
  profile: "first_name last_name phone email photo:file",
  password: "old_password!:password new_password!:password",
  groups:
    "name! course! teacher! description:area color:color level section days time:time start:date end:date active:check",
  courses: "name! teacher! level description:area upload:file active:check published:check missing_as_zero:check",
  modules: "course! name! position:number",
  lessons:
    "module! name! position:number description:area upload:file published:check",
  videos: "lesson! url:url upload:file duration:number",
  materials: "lesson! name! url:url upload:file archived:check",
  assignments:
    "group! student lesson name! description:area upload:file opens:datetime-local due!:datetime-local maximum!:number allow_late:check retry:check",
  submissions: "assignment! text:area upload:file url:url",
  review: "status! feedback:area",
  grades:
    "group! student! kind name! score!:number maximum!:number feedback:area date:date reason:area",
  attendance: "group! student! date:date period:number status! note:area",
  schedule: "group! name! start!:datetime-local end!:datetime-local room",
  announcements: "group! student name! text!:area upload:file pinned:check published:check",
  notes: "group! student! text!:area",
  scale: "excellent!:number good!:number passing!:number count_late:check count_excused:check",
};
export const rel = {
  teacher: "teachers",
  course: "courses",
  module: "modules",
  lesson: "lessons",
  group: "groups",
  student: "students",
  assignment: "assignments",
  grade: "grades",
  classrooms: "groups",
};
export const states = {
  present: "Keldi",
  late: "Kechikdi",
  absent: "Kelmadi",
  excused: "Sababli kelmadi",
  sent: "Topshirildi",
  review: "Tekshirilmoqda",
  redo: "Qayta ishlash kerak",
  graded: "Baholandi",
};
export const roles = {
  admin: "Administrator",
  teacher: "O‘qituvchi",
  student: "O‘quvchi",
};
export const kinds = [
  "Faollik",
  "Uyga vazifa",
  "Amaliy mashg‘ulot",
  "Nazorat ishi",
  "Mustaqil ish",
  "Test",
  "Yakuniy loyiha",
  "Bonus",
];
export const fullname = (p) =>
  [p?.first_name, p?.last_name].filter(Boolean).join(" ") || p?.username || "—";
export const date = (value) =>
  value
    ? new Date(value).toLocaleString("uz-UZ", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        ...(String(value).includes("T")
          ? { hour: "2-digit", minute: "2-digit" }
          : {}),
      })
    : "—";
export const iso = (d) =>
  new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export const ratio = (sum, max) =>
  max ? Math.round((10000 * sum) / max) / 100 : 0;
export function summary(grades, attendance) {
  grades=grades.filter(g=>g.kind!=="Bonus")
  const score = grades.reduce((a, x) => a + x.score, 0),
    maximum = grades.reduce((a, x) => a + x.maximum, 0);
  return {
    score,
    maximum,
    percent: ratio(score, maximum),
    attendance: ratio(
      attendance.filter((x) => ["present", "late"].includes(x.status)).length,
      attendance.length,
    ),
  };
}
