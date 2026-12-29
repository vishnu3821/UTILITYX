FROM node:24-bookworm-slim

ENV NODE_ENV=production \
    DATA_DIR=/app/data \
    FFMPEG_PATH=/usr/bin/ffmpeg \
    FFPROBE_PATH=/usr/bin/ffprobe \
    PYTHON_PATH=/opt/venv/bin/python3 \
    PORT=3000

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    python3-venv \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir pikepdf

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN mkdir -p /app/data && npm run build

EXPOSE 3000

CMD ["sh", "-c", "node workers/cleanup.mjs --loop & exec npm run start"]
