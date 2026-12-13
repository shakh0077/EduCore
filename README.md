# EDUCORE

Django, DRF, Simple JWT, React, Tailwind CSS va Recharts asosidagi o‘zbekcha o‘quv platformasi. Ilova va API bitta domen orqali ishlaydi. Kompilyatsiya qilingan frontend users/static/users ichida.

## Mahalliy ishga tushirish

Mavjud kompyuterda PowerShell orqali loyiha papkasida bajaring.

```powershell
venv/Scripts/python.exe manage.py migrate
venv/Scripts/python.exe manage.py runserver 127.0.0.1:8000
```

[EDUCORE](http://127.0.0.1:8000/) va [Swagger](http://127.0.0.1:8000/api/docs/) manzillari mahalliy. Boshqa qurilmalar uchun HTTPS hosting kerak.

Yangi nusxada Python 3.13 bilan virtual muhit yarating. .secret-key mavjud bo‘lsa yangisini yaratish qatorini o‘tkazib yuboring. DJANGO_SECRET_KEY qiymatini .env orqali ham berish mumkin.

```powershell
py -3.13 -m venv venv
venv/Scripts/python.exe -m pip install -r requirements.txt
venv/Scripts/python.exe -c "import secrets; open('.secret-key','x').write(secrets.token_hex(48))"
venv/Scripts/python.exe manage.py migrate
venv/Scripts/python.exe manage.py createsuperuser
venv/Scripts/python.exe manage.py runserver
```

## Birinchi guruh

1. Administrator bilan kiring. Vaqtinchalik parol ishlatilsa yangi parol belgilang va qayta kiring.
2. O‘qituvchilar bo‘limida ism va familiyani kiriting. Guruh va o‘quvchi yaratish huquqlarini alohida yoqing. Login va parol bo‘sh qolsa tizim ularni yaratadi. Parol faqat bir marta ko‘rsatiladi.
3. Kurs yarating va o‘qituvchini tanlang. Administrator o‘zini ham tanlay oladi. Guruh yarating va kursni belgilang. Har bir guruh shu kurs egasiga tegishli. Eski guruhni ishlatishdan avval kurs va o‘qituvchini biriktiring.
4. O‘quvchilar bo‘limidan o‘quvchini bir yoki bir nechta guruhga kiriting. Hisobni faqat egasiga shaxsan bering. Ochiq ro‘yxatdan o‘tish va eski taklif kodlari o‘chirilgan.
5. Modul, dars, videodars va material qo‘shing. Yopiq fayl to‘g‘ridan to‘g‘ri saytga yuklanadi. Tashqi havolaga kirishni tashqi xizmat boshqaradi.
6. Vazifa yarating. O‘quvchi Uyga vazifalar sahifasida ishni topshiradi. O‘qituvchi Vazifalarni tekshirish bo‘limida ishni ko‘rib, baholaydi. Elektron jurnalda ballni bosib, sabab bilan o‘zgartiring. Hisobotlarni davr, kurs, guruh va o‘quvchi bo‘yicha filtrlang.
7. Hisobni arxivlash ma’lumotlarni saqlaydi. Faollashtirish bilan kirishni qaytarish mumkin. Unutilgan parolni administrator tiklaydi.

## Hisoblash va chegaralar

- Natija jami olingan ballning jami maksimal ballga nisbati. Faqat baholangan ishlar hisoblanadi. Dastlabki chegaralar 90, 70, 60. Administrator Sozlamalar orqali o‘zgartiradi.
- Davomatda kelgan va kechikkanlar qatnashgan hisoblanadi. Sababli kelmaslik ham umumiy darslar soniga kiradi. Har bir kun va dars raqami alohida hisoblanadi.
- Haftalik va oylik ko‘rsatkichlar oxirgi 7 va 30 kun bo‘yicha. Muddat eslatmasi o‘quvchi panel yoki xabarlarni so‘raganda oxirgi 24 soat ichida bir marta yaratiladi. Xabarlar faol sahifada har daqiqada tekshiriladi.
- MP4 chegarasi 50 MB. Boshqa fayllar 8 MB gacha. Javobga 5 tagacha fayl yuklanadi. Fayllar ma’lumotlar bazasida saqlanadi. Katta hajm uchun yopiq obyekt ombori va oqimli video xizmatiga o‘tish kerak. MP4 brauzerga to‘liq olinadi. YouTube ijro vaqtini tiklash yo‘q.
- Mavjud Django User bilan bog‘langan Profile ishlatiladi. Guruhga a’zolik kurslarga kirishni belgilaydi. Avvalgi eski foydalanuvchilar avtomatik administrator bo‘lmaydi.
- JWT access token xotirada, refresh token HttpOnly cookie ichida. Brauzer /api/browser/ orqali ishlaydi. Tashqi mijoz uchun /api/auth/login/, /api/auth/refresh/, /api/auth/logout/, /api/auth/profile/ va /api/auth/change-password/ mavjud. Logout refresh tokenni bekor qiladi. Oldingi access token ko‘pi bilan 5 daqiqagacha amal qiladi.
- Frontend ro‘yxatlarni sahifalarga ajratadi. Katta maktab hajmida server paginatsiyasi va yuklama sinovi kerak.

## Kod va tekshiruv

```powershell
npm.cmd ci
npm.cmd run build
venv/Scripts/python.exe manage.py test
venv/Scripts/python.exe manage.py spectacular --validate --fail-on-warn --file backups/schema.yml
npm.cmd test
```

Oxirgi buyruq Windows va mahalliy Chrome bilan vaqtinchalik bazada ishlaydi. Test skrinshotlari test-results papkasida. frontend ichidagi kodni o‘zgartirgandan so‘ng buildni qayta bajaring. Docker tayyor statik fayllarni oladi.

## Serverga joylash

Render uchun GitHub yopiq repozitoriysida render.yaml, Dockerfile va loyiha manbalari bo‘lsin. Neon PostgreSQL bilan yangi bazani yarating. Render Blueprint orqali DATABASE_URL sifatida SSL bilan ulanish satrini kiriting. DJANGO_SECRET_KEY va INITIAL_ADMIN_PASSWORD tasodifiy yaratiladi. Birinchi administrator edu_admin bilan tizimga kirib parolni almashtirgach INITIAL_ADMIN_PASSWORD ni hosting muhitidan olib tashlang. Mahalliy ma’lumotlar avtomatik ko‘chmaydi.

Docker Compose uchun .env da DOMAIN, DB_PASSWORD va DJANGO_SECRET_KEY ni belgilang. Parol va kalit uchun alohida uzun tasodifiy hex satrlar ishlating. DNS manzilini serverga yo‘naltiring, faqat 80 va 443 portlarini oching. docker compose up -d --build dan keyin docker compose exec web python manage.py createsuperuser bajaring. Waitress faqat ishonchli proksi ortida ishlashi kerak.

Haqiqiy o‘quvchilarni ulashdan avval ma’lumotlarni saqlash joyi, kirish siyosati, zaxira, saqlash muddati va uchinchi tomon xizmatlari bo‘yicha muassasa talablarini tasdiqlang. Hosting, PostgreSQL, yuklama va zaxirani tiklash alohida muhitda sinovdan o‘tkazilishi kerak. Bepul tarifdagi saqlash va hisoblash limitlarini kuzating.

## Zaxira

```powershell
venv/Scripts/python.exe manage.py school_backup
venv/Scripts/python.exe manage.py flushexpiredtokens
```

SQLite nusxasi yaxlitlik tekshiruvidan o‘tadi. PostgreSQL nusxasi uchun pg_dump o‘rnatilgan ishonchli muhitdan foydalaning. --directory orqali yopiq papka bering. Zaxira nusxalarida foydalanuvchi ma’lumotlari bor. Ularni shifrlangan tashqi joyda saqlang va tiklashni alohida bazada sinang. Buyruqlarni reja bo‘yicha ishga tushirish hostingda alohida sozlanadi.

GitHub yoki umumiy arxivga .env, .secret-key, *.local, db.sqlite3, backups, test-results va venv fayllarini qo‘shmang.


## 27. Haftalik dars jadvali

Administrator Dars jadvali bo‘limida + Fan orqali fan nomi, qisqa nom va rangni kiritadi. Sinflar Guruhlar bo‘limida yaratiladi. Avvalgi Classroom modeliga level va section qo‘shildi. Yangi sinf jadvali ham avvalgi o‘quvchi a’zoliklaridan foydalanadi.

Bo‘sh katakni bosib yoki Dars qo‘shish orqali sinf, fan, o‘qituvchi, sana, vaqt va xona belgilanadi. Takrorlash yoqilsa, tanlangan sanadan boshlab shu hafta kunida dars takrorlanadi. Oxirgi sana ham hisobga olinadi. Oxirgi sanasiz dars cheksiz takrorlanadi. Tahrirlash va o‘chirish butun takroriy yozuvga ta’sir qiladi. Jadvalni ma’lum sanadan boshlab almashtirish uchun avval eski yozuvga oxirgi sana bering, keyin yangi yozuv oching.

Darslar Toshkent vaqti bilan hisoblanadi. Bir dars tugagan paytda ikkinchisi boshlanishi mumkin. Faol darslar vaqtida o‘qituvchi, sinf yoki bir xil nomdagi xona band bo‘lsa, saqlash rad etiladi. Haftalik yuklama faol darslarning haqiqiy davomiyligi yig‘indisi. Kun filtri jadval kataklarini toraytiradi, yuqoridagi hisob butun haftaga tegishli. Dushanba–shanba asosiy qatorlar, yakshanba darsi bo‘lsa alohida qator paydo bo‘ladi. Har 30 soniyada ochiq sahifa yangilanadi.

O‘qituvchi o‘ziga belgilangan darslarni, o‘quvchi faqat o‘z guruhlarining darslarini ko‘radi. PDF va PNG jadvalni rasm ko‘rinishida chiqaradi. CSV jadvalni tahrirlanadigan satrlarga aylantiradi. Chop etish uchun A4 gorizontal uslubi ishlatiladi.

API manzillari /api/subjects/ va /api/schedule/. Jadvaldagi class_group maydoni Classroom identifikatori, subject fan identifikatori, teacher foydalanuvchi identifikatori. weekday dushanba uchun 1 dan yakshanba uchun 7 gacha. start_time va end_time HH:MM ko‘rinishida. date birinchi sana, until takrorlashning so‘nggi sanasi. repeats takrorlash, is_active esa faollik belgisi. weekly/?date=YYYY-MM-DD tanlangan hafta, today/ bugungi jadval, my/ shaxsiy jadval. by-class/{id}/ va by-teacher/{id}/ tegishli yozuvlarni qaytaradi. PATCH va DELETE /api/schedule/{id}/ orqali ishlaydi.

## Darsdan 10 daqiqa oldin SMS

Sozlamalar bo‘limida SMS_OWNER hisobiga shaxsiy raqamni +998 formatida kiriting. Eslatmaga rozilik belgisini qo‘yib, saqlang. Alohida SMS raqami o‘quvchilar ro‘yxatiga chiqarilmaydi. Standart hisob edu_admin. Boshqa mas’ul shaxs kerak bo‘lsa SMS_OWNER qiymatiga uning administrator yoki o‘qituvchi loginini yozing. Faqat o‘ziga biriktirilgan darslar uchun eslatma odatiy tanlov. Administrator barcha guruhlarni ham tanlashi mumkin.

SMS operatori sifatida Eskiz.uz uchun integratsiya bor. .env.example namunasi asosida .env faylida ESKIZ_EMAIL, ESKIZ_PASSWORD va ESKIZ_FROM qiymatlarini SMS shlyuzi bergan ma’lumotlar bilan to‘ldiring. Xabar matni va yuboruvchi nomini operator bilan kelishing. Maxfiy ma’lumotlarni GitHub yoki chatga joylamang. Xizmat xarajatlari operator hisobidan yechiladi. Sozlamalar o‘zgargach Django va SMS jarayonini qayta ishga tushiring.

Windows uchun lesson-sms.cmd faylini ishga tushiring. Oyna ochiq qolishi va kompyuter uyqu rejimiga o‘tmasligi kerak. Serverda doimiy jarayon sifatida python manage.py lesson_sms --watch buyrug‘ini ishlating yoki har daqiqa python manage.py lesson_sms bajaring. Docker Compose reminders xizmatini o‘z ichiga oladi. Render uchun alohida doimiy worker yoki har daqiqalik rejalashtiruvchi kerak. Oddiy web serverning o‘zi SMS yubormaydi.

Har bir faol dars boshlanishidan 10 daqiqa oldingi daqiqada bitta yuborish urinishi qilinadi. Masalan, soat 09:00 uchun 08:50 da. Jadval Toshkent vaqtida tekshiriladi. Dastur shu daqiqada ishlamasa eslatma keyinroq qayta yuborilmaydi. Noaniq tarmoq javobida ham ikkinchi SMS yuborilmaydi. Operator so‘rovni qabul qilgani telefon xabarni olganini tasdiqlamaydi. Oxirgi holat Sozlamalar sahifasida ko‘rinadi.
