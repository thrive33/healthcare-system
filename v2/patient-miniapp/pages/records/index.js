const api = require("../../utils/api");

Page({
  data: {
    query: "",
    filter: "全部",
    filters: ["全部", "门诊", "检验", "处方", "影像"],
    searching: false,
    displayRecords: [],
    hasDisplayRecords: false,
    fallback: false,
  },
  onShow() {
    this.onSearch();
  },
  onInput(e) {
    this.setData({ query: e.detail.value });
  },
  onFilterTap(e) {
    this.setData({ filter: e.currentTarget.dataset.filter });
    this.onSearch();
  },
  async onSearch() {
    const app = getApp();
    if (!app.isLoggedIn()) {
      wx.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    const user = app.globalData.user || {};
    this.setData({ searching: true });
    try {
      const data = await api.searchRecords({
        patient_id: user.id,
        query: this.data.query,
        top_k: 8,
      });
      const list = (data?.results || [])
        .map((item) => ({
          id: item.id,
          type: item.record_type || "健康记录",
          date: item.date || "-",
          text: item.content || "",
          category: item.record_type || "全部",
        }))
        .filter(
          (item) =>
            this.data.filter === "全部" ||
            item.category.includes(this.data.filter),
        );
      this.setData({
        displayRecords: list,
        hasDisplayRecords: list.length > 0,
        fallback: !!data?.fallback,
      });
    } catch (error) {
      wx.showToast({ title: error.message || "搜索失败", icon: "none" });
      this.setData({
        displayRecords: [],
        hasDisplayRecords: false,
      });
    } finally {
      this.setData({ searching: false });
    }
  },
});
