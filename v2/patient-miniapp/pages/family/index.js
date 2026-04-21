Page({
  data: {
    members: [
      { id: 'P001', name: '张晓明', relation: '本人', status: 'warn', tags: ['高血压', '2 型糖尿病'] },
      { id: 'P002', name: '李丽', relation: '配偶', status: 'normal', tags: ['高脂血症'] },
      { id: 'P003', name: '张明远', relation: '父亲', status: 'danger', tags: ['冠心病', '高血压'] }
    ],
    selectedId: 'P001'
  },
  pickMember(e) {
    this.setData({ selectedId: e.currentTarget.dataset.id })
  }
})
