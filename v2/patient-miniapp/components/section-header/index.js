Component({
  properties: {
    title: String,
    subtitle: String,
    actionText: String
  },
  methods: {
    onActionTap() {
      this.triggerEvent('action')
    }
  }
})
