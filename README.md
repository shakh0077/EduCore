# Kalit

## Mahalliy ishga tushirish

Loyiha papkasida PowerShell orqali bajaring.

```powershell
venv/Scripts/python.exe -m pip install -r requirements.txt
venv/Scripts/python.exe manage.py migrate
venv/Scripts/python.exe manage.py createsuperuser
venv/Scripts/python.exe manage.py runserver 127.0.0.1:8000
```

Yangi nusxada .secret-key bo‘lmasa, birinchi migratsiyadan oldin quyidagi buyruqni bajaring.

```powershell
venv/Scripts/python.exe -c "import secrets; open('.secret-key','x').write(secrets.token_hex(48))"
```

## Internetga chiqarish

Docker Compose o‘rnatilgan serverda domenni server IP manziliga yo‘naltiring. 80 va 443 portlari ochiq bo‘lsin. Loyiha fayllarini serverga ko‘chiring. Mahalliy baza, .secret-key va venv kerak emas.

Serverda loyiha papkasida .env faylini yarating. DOMAIN qiymatiga protokolsiz haqiqiy domen yozing. Har bir maxfiy qiymat uchun alohida `openssl rand -hex 48` natijasini ishlating.

```
DOMAIN=example.org
DB_PASSWORD=
DJANGO_SECRET_KEY=
```

```sh
docker compose up -d --build
docker compose logs web
docker compose exec web python manage.py createsuperuser
```

Caddy HTTPS sertifikatini oladi. Faqat proxy xizmatini tashqi tarmoqqa oching. Waitress ichki tarmoqdagi proksiga ishonadi. PostgreSQL bazasi yangi bo‘ladi. Muntazam zaxira nusxa oling va har kuni `docker compose exec -T web python manage.py flushexpiredtokens` buyrug‘ini bajaring.

## Sinflarni boshqarish

/admin/ orqali Classrooms bo‘limida sinf yarating. Saqlangach 12 belgili kod ko‘rinadi. Uni faqat shu sinfga bering. Enrollments bo‘limida ro‘yxatni sinf bo‘yicha filtrlang. Qabul yopilsa yoki kod almashtirilsa, oldingi hisoblar saqlanadi. Hisobni bloklash uchun Users bo‘limida Active belgisini olib tashlang. Kodni bilgan har kim qabul ochiq paytda hisob yarata oladi.

O‘quvchi bosh sahifada ro‘yxatdan o‘tishni tanlaydi. API orqali POST /api/register/ uchun username, password va invite_code talab qilinadi. Email ixtiyoriy. Kirishda faqat username va password kerak.

## Render Free + Neon Free

1. Neon Console orqali Frankfurt hududida yangi PostgreSQL loyihasi oching. Connect orqali SSL parametrli ulanish satrini oling.
2. Arxiv ichidagi fayllarni GitHub yopiq repozitoriysiga joylang. render.yaml va Dockerfile yuqori papkada tursin.
3. Render Dashboard ichida New > Blueprint orqali repozitoriyni tanlang. DATABASE_URL maydoniga Neon ulanish satrini kiriting. Free tarifini tekshirib tasdiqlang.
4. Sayt ishga tushgach Render Environment ichidagi INITIAL_ADMIN_PASSWORD bilan /admin/ sahifasiga kalit_admin sifatida kiring. Parolni darhol almashtiring va INITIAL_ADMIN_PASSWORD qiymatini Render muhitidan olib tashlang.
5. Classrooms ichidagi 1-guruh uchun yangi kodni oling. Mahalliy kod va hisoblar serverga ko‘chirilmaydi. Sinov uchun avval bitta hisob yarating.
