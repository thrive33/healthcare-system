Component({
  properties: {
    status: {
      type: String,
      value: 'normal'
    }
  },
  methods: {
    labelByStatus() {
      if (this.data.status === 'done') return '已完成'
      if (this.data.status === 'todo') return '待完成'
      if (this.data.status === 'soon') return '即将开始'
      if (this.data.status === 'risk') return '风险预警'
      if (this.data.status === 'warn') return '需关注'
      if (this.data.status === 'danger') return '较高风险'
      return '稳定'
    }
  },
  lifetimes: {
    attached() {
      this.setData({ label: this.labelByStatus() })
    }
  },
  observers: {
    status() {
      this.setData({ label: this.labelByStatus() })
    }
  },
  data: {
    label: '稳定'
  }
})
