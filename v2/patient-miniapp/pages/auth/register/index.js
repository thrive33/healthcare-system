const api = require("../../../utils/api");

Page({
  data: {
    patientId: "",
    name: "",
    password: "",
    loading: false,
  },
  onInput(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ [key]: e.detail.value });
  },
  async onRegister() {
    const { patientId, name, password, loading } = this.data;
    if (loading) return;
    if (!patientId || !name || !password) {
      wx.showToast({ title: "请完整填写注册信息", icon: "none" });
      return;
    }

    this.setData({ loading: true });
    try {
      await api.register({ patient_id: patientId, name, password });
      wx.showToast({ title: "注册成功，请登录", icon: "success" });
      setTimeout(() => wx.navigateBack(), 500);
    } catch (error) {
      wx.showToast({ title: error.message || "注册失败", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },
  onGoLogin() {
    wx.navigateBack({ delta: 1 });
  },
});
