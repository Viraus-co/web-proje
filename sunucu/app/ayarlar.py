from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Ayarlar(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    secret_key: str = Field(min_length=32)
    database_url: str = "sqlite:///./restoran.db"
    token_dakika: int = 60


@lru_cache
def ayarlari_getir() -> Ayarlar:
    return Ayarlar()
