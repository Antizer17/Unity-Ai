FROM python:3.12-slim

# ffmpeg: audio decoding/chunking (pydub). nodejs: JS runtime yt-dlp needs for YouTube links.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg nodejs \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Bake the embedding model into the image so the first chat request isn't slow.
RUN python -c "from chromadb.utils import embedding_functions as e; e.DefaultEmbeddingFunction()(['warm up'])"

COPY app ./app

ENV PYTHONUNBUFFERED=1 \
    DATA_DIR=/data \
    PORT=8000
EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
