App({
  globalData: {
    baseUrl: "http://localhost:8012",
    token: "",
    user: {
      id: "P001",
      name: "张晓明",
      age: 45,
      chronicTags: ["高血压", "2型糖尿病"],
    },
  },
  onLaunch() {
    const token = wx.getStorageSync("miniapp_token") || "";
    const user = wx.getStorageSync("miniapp_user") || null;
    if (token) {
      this.globalData.token = token;
    }
    if (user) {
      this.globalData.user = user;
    }
  },
  isLoggedIn() {
    return !!this.globalData.token;
  },
  setAuth(token, user) {
    this.globalData.token = token || "";
    if (user) {
      this.globalData.user = user;
      wx.setStorageSync("miniapp_user", user);
    }
    wx.setStorageSync("miniapp_token", this.globalData.token);
  },
  clearAuth() {
    this.globalData.token = "";
    this.globalData.user = null;
    wx.removeStorageSync("miniapp_token");
    wx.removeStorageSync("miniapp_user");
  },
});
