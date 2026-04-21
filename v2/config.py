"""
v2/config.py
统一配置管理 —— 从 .env 读取所有参数，全项目唯一入口
"""
import os
from pathlib import Path
from dotenv import load_dotenv

# 自动向上查找 .env 文件
_env_path = Path(__file__).parent / ".env"
if not _env_path.exists():
    _env_path = Path(__file__).parent / ".env.example"
load_dotenv(dotenv_path=_env_path)


# ── 大模型 ──────────────────────────────────────────────────
MODEL_TYPE: str = os.getenv("MODEL_TYPE", "oneapi")

OPENAI_API_BASE: str = os.getenv("OPENAI_API_BASE", "https://api.openai.com/v1")
OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
OPENAI_CHAT_MODEL: str = os.getenv("OPENAI_CHAT_MODEL", "gpt-4o-mini")

ONEAPI_API_BASE: str = os.getenv("ONEAPI_API_BASE", "https://dashscope.aliyuncs.com/compatible-mode/v1")
ONEAPI_API_KEY: str = os.getenv("ONEAPI_API_KEY", "")
ONEAPI_CHAT_MODEL: str = os.getenv("ONEAPI_CHAT_MODEL", "qwen-max")

OLLAMA_API_BASE: str = os.getenv("OLLAMA_API_BASE", "http://localhost:11434/v1")
OLLAMA_API_KEY: str = os.getenv("OLLAMA_API_KEY", "ollama")
OLLAMA_CHAT_MODEL: str = os.getenv("OLLAMA_CHAT_MODEL", "qwen2:latest")

# ── Embedding ───────────────────────────────────────────────
EMBEDDING_TYPE: str = os.getenv("EMBEDDING_TYPE", "oneapi")
EMBEDDING_API_BASE: str = os.getenv("EMBEDDING_API_BASE", ONEAPI_API_BASE)
EMBEDDING_API_KEY: str = os.getenv("EMBEDDING_API_KEY", ONEAPI_API_KEY)
EMBEDDING_MODEL: str = os.getenv("EMBEDDING_MODEL", "text-embedding-v1")

# ── 向量数据库 ──────────────────────────────────────────────
CHROMADB_DIRECTORY: str = os.getenv("CHROMADB_DIRECTORY", "./data/chromaDB")
CHROMADB_COLLECTION: str = os.getenv("CHROMADB_COLLECTION", "health_records")

# ── Neo4j 知识图谱 ──────────────────────────────────────────
NEO4J_URI: str = os.getenv("NEO4J_URI", "bolt://localhost:7687")
NEO4J_USER: str = os.getenv("NEO4J_USER", "neo4j")
NEO4J_PASSWORD: str = os.getenv("NEO4J_PASSWORD", "")

# ── 文件路径 ────────────────────────────────────────────────
OUTPUT_DIR: str = os.getenv("OUTPUT_DIR", "./output")
UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "./uploads")
FONT_PATH: str = os.getenv("FONT_PATH", "./assets/simhei.ttf")
FEDERATED_STATE_PATH: str = os.getenv("FEDERATED_STATE_PATH", "./data/federated_state.json")

# ── 服务 ────────────────────────────────────────────────────
PORT: int = int(os.getenv("PORT", "8012"))
LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")

# ── 目录自动创建 ─────────────────────────────────────────────
for _d in [OUTPUT_DIR, UPLOAD_DIR, CHROMADB_DIRECTORY, str(Path(FEDERATED_STATE_PATH).parent)]:
    Path(_d).mkdir(parents=True, exist_ok=True)
