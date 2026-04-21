"""
v2/agents/llm_factory.py
统一 LLM 工厂 —— 根据配置返回对应的 LangChain LLM 实例
"""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from langchain_openai import ChatOpenAI
from config import (
    MODEL_TYPE,
    OPENAI_API_BASE, OPENAI_API_KEY, OPENAI_CHAT_MODEL,
    ONEAPI_API_BASE, ONEAPI_API_KEY, ONEAPI_CHAT_MODEL,
    OLLAMA_API_BASE, OLLAMA_API_KEY, OLLAMA_CHAT_MODEL,
)


def get_llm(temperature: float = 0.3) -> ChatOpenAI:
    """根据 MODEL_TYPE 返回对应的 LLM 实例"""
    if MODEL_TYPE == "openai":
        return ChatOpenAI(
            base_url=OPENAI_API_BASE,
            api_key=OPENAI_API_KEY,
            model=OPENAI_CHAT_MODEL,
            temperature=temperature,
        )
    elif MODEL_TYPE == "ollama":
        os.environ["OPENAI_API_KEY"] = "NA"
        return ChatOpenAI(
            base_url=OLLAMA_API_BASE,
            api_key=OLLAMA_API_KEY,
            model=OLLAMA_CHAT_MODEL,
            temperature=temperature,
        )
    else:  # oneapi / 通义千问
        return ChatOpenAI(
            base_url=ONEAPI_API_BASE,
            api_key=ONEAPI_API_KEY,
            model=ONEAPI_CHAT_MODEL,
            temperature=temperature,
        )
