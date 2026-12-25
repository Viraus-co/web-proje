FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /uygulama
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
RUN useradd --system --create-home restoran && mkdir /veri && chown restoran:restoran /veri
COPY app/ ./app/
COPY docker_baslat.py .
USER restoran
CMD ["python", "docker_baslat.py"]
