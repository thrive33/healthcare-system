import requests
import json
import logging


# 设置日志模版
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


url = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions"
api_key = "sk-207543db5f4b4862b6f7384db909b0fd"  # 替换为你的 API Key
headers = {
    "Content-Type": "application/json",
    "Authorization": f"Bearer {api_key}"
}


# 构造消息体
# 默认非流式输出 True or False
stream_flag = False
# 用户输入
content = "张三九最近的头痛与之前的体检记录是否有关"
data = {
    "model": "qwen-plus",  # 替换为你要使用的模型名称，如 qwen-plus、qwen-turbo 等
    "messages": [{"role": "user", "content": content}],
    "stream": stream_flag,
}


# 接收流式输出
if stream_flag:
    try:
        with requests.post(url, stream=True, headers=headers, data=json.dumps(data)) as response:
            for line in response.iter_lines():
                if line:
                    json_str = line.decode('utf-8').strip("data: ")
                    # 检查是否为空或不合法的字符串
                    if not json_str:
                        logger.info(f"收到空字符串，跳过...")
                        continue
                    # 确保字符串是有效的JSON格式
                    if json_str.startswith('{') and json_str.endswith('}'):
                        try:
                            data = json.loads(json_str)
                            if data['choices'][0]['finish_reason'] == "stop":
                                logger.info(f"接收JSON数据结束")
                            else:
                                logger.info(f"流式输出，响应内容是: {data['choices'][0]['delta']['content']}")
                        except json.JSONDecodeError as e:
                            logger.info(f"JSON解析错误: {e}")
                    else:
                        print(f"无效JSON格式: {json_str}")
    except Exception as e:
        print(f"Error occurred: {e}")

# 接收非流式输出处理
else:
    # 发送post请求
    response = requests.post(url, headers=headers, data=json.dumps(data))
    logger.info(f"HTTP状态码: {response.status_code}")
    result = response.json()
    logger.info(f"接收到返回的响应原始内容: {result}\n")
    if 'choices' in result:
        content = result['choices'][0]['message']['content']
        logger.info(f"非流式输出，响应内容是: {content}\n")
    else:
        logger.error(f"响应中无 choices 字段，完整响应: {result}")