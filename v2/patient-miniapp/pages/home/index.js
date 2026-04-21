const api = require("../../utils/api");

Page({
  data: {
    user: null,
    healthState: "稳定",
    reminderText: "今天建议完成一次血压和血糖自测，并查看随访建议。",
    taskProgress: 2,
    taskTotal: 3,
    highlightCards: [],
    quickEntries: [
      { title: "档案检索", desc: "查看最近检查与门诊记录", action: "records" },
      { title: "风险随访", desc: "联邦模型风险评估", action: "followup" },
      { title: "就诊摘要", desc: "门诊前快速整理重点", action: "summary" },
      { title: "数据授权", desc: "查看联邦审计与授权", action: "privacy" },
    ],
    summaryCards: [
      { title: "今日任务", value: "2/3", desc: "完成自测、查看提醒、准备问诊" },
      { title: "家庭成员", value: "3 人", desc: "共享慢病管理状态" },
      { title: "最近提醒", value: "1 条", desc: "关注夜间血压与复诊安排" },
    ],
    familyMembers: [
      { name: "张晓明", tag: "本人", status: "已授权" },
      { name: "张女士", tag: "家属", status: "同步中" },
      { name: "小张", tag: "协同", status: "已关注" },
    ],
    recentTips: [
      "夜间血压偏高，建议记录三天家庭监测。",
      "近期档案已更新，可直接在医生端查看。",
      "建议在门诊前整理本周服药情况。",
    ],
    loading: false,
  },
  onShow() {
    const app = getApp();
    if (!app.isLoggedIn()) {
      wx.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    this.setData({ user: app.globalData.user });
    this.loadDashboard();
  },
  async loadDashboard() {
    const app = getApp();
    const user = app.globalData.user || {};
    this.setData({ loading: true });
    try {
      const data = await api.getDashboard(user.id);
      const modelNorm = data?.model?.global_weight_norm;
      const roundStatus = data?.round?.status || "idle";
      const consentGranted = !!data?.consent?.granted;
      const taskProgress = consentGranted ? 3 : 2;

      const highlightCards = [
        {
          title: "今日健康状态",
          value:
            modelNorm != null
              ? Number(modelNorm) < 1
                ? "稳定"
                : "需关注"
              : "稳定",
          desc: "联邦模型、随访与授权状态综合判断",
          tone:
            modelNorm != null && Number(modelNorm) >= 1 ? "warn" : "primary",
        },
        {
          title: "联邦进度",
          value: `${data?.round?.received_updates || 0}/${data?.round?.min_updates || 0}`,
          desc: `轮次状态：${roundStatus}`,
          tone: roundStatus === "running" ? "calm" : "primary",
        },
        {
          title: "授权状态",
          value: consentGranted ? "已授权" : "未授权",
          desc: consentGranted ? "可参与模型优化" : "建议前往隐私页开启",
          tone: consentGranted ? "calm" : "warn",
        },
      ];

      this.setData({
        highlightCards,
        healthState: consentGranted ? "稳定" : "建议关注",
        reminderText:
          roundStatus === "running"
            ? "医生端联邦训练进行中，您可继续完成随访与档案更新。"
            : "今天建议完成一次血压和血糖自测，并查看随访建议。",
        taskProgress,
      });
    } catch (error) {
      wx.showToast({ title: error.message || "加载失败", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },
  goRecords() {
    wx.switchTab({ url: "/pages/records/index" });
  },
  goFollowup() {
    wx.switchTab({ url: "/pages/followup/index" });
  },
  goSummary() {
    wx.navigateTo({ url: "/pages/summary/index" });
  },
  goPrivacy() {
    wx.navigateTo({ url: "/pages/privacy/index" });
  },
  onQuickEntry(e) {
    const action = e.currentTarget.dataset.action;
    if (action === "records") return this.goRecords();
    if (action === "followup") return this.goFollowup();
    if (action === "summary") return this.goSummary();
    if (action === "privacy") return this.goPrivacy();
  },
  onTapReminder() {
    wx.navigateTo({ url: "/pages/summary/index" });
  },
});
