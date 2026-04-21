Page({
  data: {
    user: null,
    statusText: "健康待关注",
    authStatus: "未同步",
    menus: [
      { title: "就诊摘要", desc: "门诊前快速生成沟通要点", action: "summary" },
      {
        title: "数据授权与审计",
        desc: "管理联邦学习授权状态",
        action: "privacy",
      },
      { title: "档案检索", desc: "查看历史检查与处方记录", action: "records" },
    ],
  },
  onShow() {
    const app = getApp();
    if (!app.isLoggedIn()) {
      wx.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    const user = app.globalData.user || {};
    this.setData({
      user,
      statusText: user?.chronicTags?.length ? "慢病随访中" : "健康待关注",
      authStatus: app.globalData.token ? "已登录" : "未登录",
    });
  },
  onMenuTap(e) {
    const action = e.currentTarget.dataset.action;
    if (action === "summary") {
      wx.navigateTo({ url: "/pages/summary/index" });
      return;
    }
    if (action === "privacy") {
      wx.navigateTo({ url: "/pages/privacy/index" });
      return;
    }
    if (action === "records") {
      wx.switchTab({ url: "/pages/records/index" });
    }
  },
  onLogout() {
    const app = getApp();
    app.clearAuth();
    wx.redirectTo({ url: "/pages/auth/login/index" });
  },
  goHome() {
    wx.switchTab({ url: "/pages/home/index" });
  },
  goFollowup() {
    wx.switchTab({ url: "/pages/followup/index" });
  },
  goRecords() {
    wx.switchTab({ url: "/pages/records/index" });
  },
});
