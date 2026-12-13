from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    sqlite_path: str = "data/weather.db"
    sync_interval_minutes: int = 15
    extras_ttl_minutes: int = 15
    cors_origins: str = "http://localhost:8781,http://127.0.0.1:8781"
    openweathermap_api_key: str = ""
    tomorrow_api_key: str = ""
    visualcrossing_api_key: str = ""
    # LLM consensus (OpenCode Go, OpenAI-compatible): the model makes the
    # final decision from all provider responses on every aggregate.
    # Empty key or llm_consensus_enabled=false = deterministic consensus only.
    opencode_api_key: str = ""
    opencode_model: str = "deepseek-v4.1-flash"
    opencode_base_url: str = "https://opencode.ai/inference/go/openai/v1"
    llm_consensus_enabled: bool = True
    llm_timeout_seconds: float = 60.0
    # Optional accounts: guests are auto-provisioned (no login wall); sessions
    # last this many days. The admin token gates GET /api/admin/accounts
    # (empty = endpoint disabled).
    account_session_days: int = 90
    accounting_admin_token: str = ""
    # Default admin account seeded on startup (override in .env for real deploys).
    admin_email: str = "admin@wegent.local"
    admin_password: str = "admin@wegent.local"
    admin_first_name: str = "admin"
    admin_last_name: str = "admin"


settings = Settings()