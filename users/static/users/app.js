const $ = selector => document.querySelector(selector);
const form = $('form'), fields = form.elements, alertBox = $('[role=alert]');
let signup = false, access = '';

function mode(register) {
  signup = register;
  alertBox.textContent = '';
  $('h1').textContent = signup ? 'Ro‘yxatdan o‘tish' : 'Kirish';
  $('#intro').textContent = signup ? 'Yangi hisob yarating.' : 'Shaxsiy kabinetingizga xush kelibsiz!';
  fields.email.disabled = fields.email.parentElement.hidden = $('small').hidden = !signup;
  fields.invite_code.disabled = fields.invite_code.parentElement.hidden = !signup;
  fields.invite_code.required = signup;
  if (!signup) fields.invite_code.value = '';
  fields.password.autocomplete = signup ? 'new-password' : 'current-password';
  fields.password.type = 'password';
  fields.password.value = '';
  $('#show').textContent = 'Ko‘rsatish';
  $('form .primary').textContent = signup ? 'Hisob yaratish →' : 'Kirish →';
  $('footer span').textContent = signup ? 'Hisobingiz bormi?' : 'Hisobingiz yo‘qmi?';
  $('#switch').textContent = signup ? 'Kirish' : 'Ro‘yxatdan o‘tish';
}
$('#switch').onclick = () => mode(!signup);
$('#show').onclick = () => {
  const reveal = fields.password.type === 'password';
  fields.password.type = reveal ? 'text' : 'password';
  $('#show').textContent = reveal ? 'Yashirish' : 'Ko‘rsatish';
};

async function api(path, data) {
  const headers = {'X-CSRFToken': fields.csrfmiddlewaretoken.value, 'Content-Type':'application/json'};
  if (!data) headers.Authorization = 'Bearer ' + access;
  const res = await fetch('/api/' + path + '/', {
    method: data ? 'POST' : 'GET', headers, body: JSON.stringify(data), cache:'no-store'
  });
  if (res.status === 204) return;
  const result = await res.json().catch(() => ({}));
  if (!res.ok) {
    let message = 'So‘rov bajarilmadi. Sahifani yangilab ko‘ring.';
    if (result.username) message = 'Bu nom band yoki noto‘g‘ri yozilgan. Boshqa nom tanlang.';
    if (result.password) message = 'Kuchliroq parol tanlang. Parol login yoki pochtaga o‘xshamasin.';
    if (result.invite_code) message = 'Sinf kodi noto‘g‘ri yoki qabul yopilgan. O‘qituvchingizga murojaat qiling.';
    if (result.email) message = 'Elektron pochta manzilini tekshiring.';
    if (res.status === 401) message = path === 'browser/login' ? 'Login yoki parol xato.' : 'Qayta kiring.';
    if (res.status === 429) message = 'So‘rovlar ko‘paydi. Bir daqiqadan keyin urinib ko‘ring.';
    throw Object.assign(new Error(message), {status:res.status});
  }
  return result;
}

async function run(task) {
  alertBox.textContent = '';
  const buttons = document.querySelectorAll('button');
  buttons.forEach(button => button.disabled = true);
  try {
    await task();
  } catch (error) {
    alertBox.textContent = error.status ? error.message : 'Server bilan aloqani tekshiring.';
  } finally {
    $('#loading').hidden = true;
    form.hidden = !$('article').hidden;
    buttons.forEach(button => button.disabled = false);
  }
}

async function profile() {
  const user = await api('profile');
  $('#name').textContent = user.username;
  $('#classroom').textContent = user.classroom || 'Biriktirilmagan';
  $('#mail').textContent = user.email || 'Kiritilmagan';
  form.reset();
  mode(false);
  $('article').hidden = false;
}

form.onsubmit = event => {
  event.preventDefault();
  const credentials = {username:fields.username.value.trim(), password:fields.password.value};
  run(async () => {
    if (signup) {
      await api('register', {...credentials, email:fields.email.value, invite_code:fields.invite_code.value.trim()});
      mode(false);
    }
    access = (await api('browser/login', credentials)).access;
    await profile();
  });
};
$('#logout').onclick = () => run(async () => {
  await api('browser/logout', {});
  access = $('#classroom').textContent = $('#name').textContent = $('#mail').textContent = '';
  $('article').hidden = true;
});

run(async () => {
  try {
    access = (await api('browser/refresh', {})).access;
    await profile();
  } catch (error) {
    if (error.status !== 401) throw error;
  }
});
