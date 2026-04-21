const app = getApp();

function request({ url, method = "GET", data = {}, header = {} }) {
  function normalizeError(err) {
    const rawMessage = (err && err.errMsg) || "";
    if (rawMessage.includes("url not in domain list")) {
      return new Error(
        "当前开发环境未配置接口域名，请先在微信开发者工具配置合法域名或使用本地代理。",
      );
    }
    if (rawMessage.includes("timeout")) {
      return new Error("请求超时，请稍后重试。");
    }
    if (rawMessage.includes("fail") || rawMessage.includes("network")) {
      return new Error("网络连接异常，请检查服务是否已启动。");
    }
    return new Error(rawMessage || "网络异常，请稍后重试");
  }

  return new Promise((resolve, reject) => {
    const token = app.globalData.token || "";
    const mergedHeader = {
      "Content-Type": "application/json",
      ...header,
    };
    if (token) {
      mergedHeader.Authorization = `Bearer ${token}`;
    }

    wx.request({
      url: `${app.globalData.baseUrl}${url}`,
      method,
      data,
      header: mergedHeader,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
          return;
        }
        const message = res?.data?.detail || `请求失败(${res.statusCode})`;
        reject(new Error(message));
      },
      fail(err) {
        reject(normalizeError(err));
      },
    });
  });
}

module.exports = {
  request,
};
