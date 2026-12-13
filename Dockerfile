FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DJANGO_DEBUG=0
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY config config
COPY users users
COPY manage.py .
RUN DJANGO_SECRET_KEY=build-only python manage.py collectstatic --noinput
USER 10001
CMD ["sh","-ec","test -n \"$DATABASE_URL\" && test -n \"$DJANGO_SECRET_KEY\" || exit 1; python manage.py migrate --noinput; python manage.py bootstrap_school; exec waitress-serve --listen=0.0.0.0:${PORT:-8080} --threads=8 --trusted-proxy='*' --trusted-proxy-headers='x-forwarded-proto x-forwarded-for' config.wsgi:application"]
