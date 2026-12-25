import os
import secrets
from pathlib import Path

import uvicorn


def baslat() -> None:
    # Her kurulum kendi imzalama anahtarını aynı veri biriminde saklar.
    anahtar = Path("/veri/secret_key")
    if "SECRET_KEY" not in os.environ:
        if not anahtar.exists():
            anahtar.write_text(secrets.token_urlsafe(48), encoding="ascii")
        os.environ["SECRET_KEY"] = anahtar.read_text(encoding="ascii").strip()

    from app.tohum import tohumla

    tohumla()
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000)


if __name__ == "__main__":
    baslat()
