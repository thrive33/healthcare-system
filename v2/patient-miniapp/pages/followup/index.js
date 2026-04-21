const api = require("../../utils/api");

Page({
  data: {
    condition: "高血压",
    bloodPressure: "138/88",
    glucose: "6.9",
    riskResult: null,
    questionnaire: "",
    loadingRisk: false,
    loadingFollowup: false,
  },
  onShow() {
    const app = getApp();
    if (!app.isLoggedIn()) {
      wx.redirectTo({ url: "/pages/auth/login/index" });
    }
  },
  onInput(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ [key]: e.detail.value });
  },
  async onPredictRisk() {
    const app = getApp();
    const user = app.globalData.user || {};
    const [s, d] = (this.data.bloodPressure || "130/85").split("/");
    this.setData({ loadingRisk: true });
    try {
      const res = await api.getRiskPrediction({
        patient_id: user.id,
        systolic_bp: Number(s) || 130,
        diastolic_bp: Number(d) || 85,
        glucose: Number(this.data.glucose) || 6.8,
        lipid: 5.5,
        weight: 68,
        creatinine: 90,
      });
      this.setData({ riskResult: res });
    } catch (error) {
      wx.showToast({ title: error.message || "风险预测失败", icon: "none" });
    } finally {
      this.setData({ loadingRisk: false });
    }
  },
  async onGenerateFollowup() {
    const app = getApp();
    const user = app.globalData.user || {};
    this.setData({ loadingFollowup: true });
    try {
      const res = await api.getFollowupSuggestion({
        patient_id: user.id,
        patient_name: user.name,
        condition: this.data.condition,
        key_metrics: {
          血压: this.data.bloodPressure,
          血糖: this.data.glucose,
        },
      });
      this.setData({ questionnaire: res.followup_questionnaire || "" });
    } catch (error) {
      wx.showToast({ title: error.message || "生成失败", icon: "none" });
    } finally {
      this.setData({ loadingFollowup: false });
    }
  },
  onReset() {
    this.setData({
      condition: "高血压",
      bloodPressure: "138/88",
      glucose: "6.9",
      riskResult: null,
      questionnaire: "",
    });
  },
});
