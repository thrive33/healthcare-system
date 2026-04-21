Page({
  data: {
    meds: [
      { id: 1, name: '二甲双胍', dose: '500mg', time: '08:00 / 20:00', status: 'soon', done: false },
      { id: 2, name: '氨氯地平', dose: '5mg', time: '08:00', status: 'done', done: true },
      { id: 3, name: '阿司匹林', dose: '100mg', time: '08:00', status: 'risk', done: false, warning: '与华法林合用需谨慎' }
    ]
  },
  toggleDone(e) {
    const { id } = e.currentTarget.dataset
    const meds = this.data.meds.map(m => m.id === id ? { ...m, done: !m.done, status: !m.done ? 'done' : 'soon' } : m)
    this.setData({ meds })
  }
})
