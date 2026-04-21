const api = require("../../../utils/api");

Page({
  data: {
    patientId: "P001",
    password: "123456",
    loading: false,
  },
  onPatientInput(e) {
    this.setData({ patientId: e.detail.value });
  },
  onPasswordInput(e) {
    this.setData({ password: e.detail.value });
  },
  async onLogin() {
    const { patientId, password, loading } = this.data;
    if (loading) return;
    if (!patientId || !password) {
      wx.showToast({ title: "请填写账号和密码", icon: "none" });
      return;
    }

    this.setData({ loading: true });
    try {
      const res = await api.login({ patient_id: patientId, password });
      const app = getApp();
      app.setAuth(res.token, res.user);
      wx.switchTab({ url: "/pages/home/index" });
    } catch (error) {
      wx.showToast({ title: error.message || "登录失败", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },
  goRegister() {
    wx.navigateTo({ url: "/pages/auth/register/index" });
  },
});
