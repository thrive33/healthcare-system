Page({
  data: {
    taskGroups: [
      {
        title: '待完成',
        status: 'todo',
        items: [
          { id: 1, text: '20:00 服用二甲双胍 500mg', done: false },
          { id: 2, text: '晚饭后测量血压并记录', done: false }
        ]
      },
      {
        title: '已完成',
        status: 'done',
        items: [
          { id: 3, text: '08:00 服用氨氯地平', done: true },
          { id: 4, text: '晨起空腹血糖记录完成', done: true }
        ]
      }
    ]
  },
  toggleTask(e) {
    const { gid, tid } = e.currentTarget.dataset
    const groups = this.data.taskGroups
    const group = groups[gid]
    const task = group.items.find(i => i.id === tid)
    if (!task) return
    task.done = !task.done
    this.setData({ taskGroups: groups })
  }
})
