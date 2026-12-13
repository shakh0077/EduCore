import axios from "axios";
let token = "",
  renewing;
const csrf = () => document.querySelector("[name=csrfmiddlewaretoken]").value;
async function send(path, method = "GET", data, retry = true, binary = false) {
  const sentToken = token;
  const headers = { "X-CSRFToken": csrf() };
  if (token) headers.Authorization = "Bearer " + token;
  const multi = data instanceof FormData;
  if (data && !multi) headers["Content-Type"] = "application/json";
  const result=await axios({url:"/api/"+path,validateStatus:()=>true,responseType:binary?"blob":"json",
    method,
    headers,
    data,
  })
  const response={status:result.status,ok:result.status>=200&&result.status<300,blob:()=>result.data,json:async()=>result.data||{}};
  if (response.status === 401 && retry && !path.startsWith("browser/")) {
    if (!token) throw new Error("Sessiya tugagan.");
    if (sentToken === token) await renew();
    return send(path, method, data, false, binary);
  }
  if (response.status === 204) return;
  if (response.ok && binary) return response.blob();
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const [key, value] = Object.entries(json)[0] || [];
    const text = Array.isArray(json)
      ? json[0]
      : Array.isArray(value)
        ? value[0]
        : value;
    let message =
      typeof text === "string" ? text : "So‘rovni bajarib bo‘lmadi.";
    if (response.status === 401)
      message = "Login yoki parol noto‘g‘ri. Hisob faolligini tekshiring.";
    else if (response.status === 429)
      message = "Biroz kutib, qayta urinib ko‘ring.";
    else if (response.status === 403) message = "Amalga ruxsat berilmagan.";
    else if (response.status >= 500)
      message = "Serverda xatolik. Qayta urinib ko‘ring.";
    else if (/required|blank|null/.test(message))
      message = "Majburiy maydonlarni to‘ldiring.";
    else if (/already exists/.test(message))
      message = "Bu nom allaqachon band.";
    throw Object.assign(new Error(message), { status: response.status });
  }
  return json;
}
export const api = send;
export async function login(data) {
  token = (await send("browser/login/", "POST", data)).access;
}
export function renew() {
  return (renewing ??= send("browser/refresh/", "POST", {})
    .then((x) => (token = x.access))
    .catch((e) => {
      if (e.status === 401) {
        token = "";
        window.dispatchEvent(new Event("expired"));
      }
      throw e;
    })
    .finally(() => (renewing = null)));
}
export async function logout() {
  await send("browser/logout/", "POST", {});
  token = "";
}
export const blob = (path) => send(path, "GET", undefined, true, true);
export async function download(path, name) {
  const file = await blob(path);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name || "material";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

navigator.serviceWorker?.addEventListener("message",async e=>{
 if(e.source!==navigator.serviceWorker.controller||e.data?.type!=="videoAuth"||!e.ports[0])return
 try{
  if(e.data.retry&&token)await renew()
  e.ports[0].postMessage(token)
 }catch{e.ports[0].postMessage("")}
})
