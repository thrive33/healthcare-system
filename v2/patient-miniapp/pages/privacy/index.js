const api = require("../../utils/api");

Page({
  data: {
    granted: false,
    loading: false,
    logs: [],
  },
  onShow() {
    const app = getApp();
    if (!app.isLoggedIn()) {
      wx.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    this.loadData();
  },
  async loadData() {
    const app = getApp();
    const user = app.globalData.user || {};
    this.setData({ loading: true });
    try {
      const [consent, audit] = await Promise.all([
        api.getDashboard(user.id),
        api.getAuditLogs(10),
      ]);

      const granted = !!consent?.consent?.granted;
      const logs = (audit?.logs || []).map((item, index) => {
        const actionText = item.action || "模型使用";
        const target = item.target || "";
        const detail = target ? `${actionText} · ${target}` : actionText;
        return {
          id: `${item.timestamp || ""}-${index}`,
          event: item.action || "联邦事件",
          time: item.timestamp || "-",
          detail,
        };
      });

      this.setData({ granted, logs });
    } catch (error) {
      wx.showToast({ title: error.message || "加载失败", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },
  async toggleGrant() {
    const app = getApp();
    const user = app.globalData.user || {};
    const nextGranted = !this.data.granted;
    this.setData({ loading: true });
    try {
      if (nextGranted) {
        await api.grantConsent(user.id);
      } else {
        await api.revokeConsent(user.id);
      }
      this.setData({ granted: nextGranted });
      wx.showToast({
        title: nextGranted ? "已开启授权" : "已关闭授权",
        icon: "none",
      });
      this.loadData();
    } catch (error) {
      wx.showToast({ title: error.message || "操作失败", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },
});
