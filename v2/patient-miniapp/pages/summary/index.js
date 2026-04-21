const api = require("../../utils/api");

Page({
  data: {
    chiefComplaint: "",
    summary: "",
    loading: false,
    presets: [
      "最近血糖波动较大，想确认饮食和药物是否需要调整",
      "血压偏高并伴有头晕，想做复诊评估",
      "按时服药但仍担心指标控制不稳定",
    ],
  },
  pickPreset(e) {
    this.setData({ chiefComplaint: e.currentTarget.dataset.text });
  },
  onShow() {
    const app = getApp();
    if (!app.isLoggedIn()) {
      wx.redirectTo({ url: "/pages/auth/login/index" });
    }
  },
  onInput(e) {
    this.setData({ chiefComplaint: e.detail.value });
  },
  async onGenerate() {
    if (!this.data.chiefComplaint) {
      wx.showToast({ title: "请先填写本次问题", icon: "none" });
      return;
    }
    const app = getApp();
    const user = app.globalData.user || {};
    this.setData({ loading: true });
    try {
      const res = await api.generateVisitSummary({
        patient_id: user.id,
        chief_complaint: this.data.chiefComplaint,
      });
      const content =
        res?.answer || res?.summary || res?.result || res?.report || "";
      const summary = String(content || "").trim();
      this.setData({
        summary: summary || "未获取到摘要内容，请稍后重试。",
      });
    } catch (error) {
      wx.showToast({ title: error.message || "生成失败", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },
  onCopySummary() {
    if (!this.data.summary) return;
    wx.setClipboardData({ data: this.data.summary });
  },
  onClear() {
    this.setData({ chiefComplaint: "", summary: "" });
  },
});
