# One container: the API and the built screens. Run exactly one, with a permanent disk at /data.

FROM node:24-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM python:3.14-slim
WORKDIR /srv
ENV PYTHONUNBUFFERED=1
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ app/
COPY db/ db/
COPY addons/ addons/
COPY --from=web /web/dist/ web/dist/

RUN useradd --uid 10001 --no-create-home dental && mkdir -p /data/files && chown -R dental:dental /data
ENV DENTAL_DB_PATH=/data/dental.db DENTAL_FILES_DIR=/data/files
VOLUME /data
USER dental

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=4)"]
# --workers 1 on purpose: login limits are kept in memory, and some hosts ask for more through WEB_CONCURRENCY.
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
