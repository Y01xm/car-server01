const api = require('../../utils/api')
const config = require('../../config')

Page({
  data: {
    services: [],
    loading: true,
    isServer: false,
    formVisible: false,
    editingId: '',
    saving: false,
    tones: ['amber', 'cyan', 'green', 'blue', 'slate', 'purple', 'red', 'brown', 'teal', 'orange'],
    form: {
      name: '',
      short: '',
      char: '',
      tone: 'blue',
      desc: '',
      detail: '',
      pointsText: '',
      priceText: '按车型报价',
      reminder: false,
      sort: 0,
      enabled: true
    }
  },

  onLoad() {
    const session = api.getAdminSession()
    if (!session || !session.pin) {
      wx.showToast({ title: '请先登录商家后台', icon: 'none' })
      setTimeout(() => wx.redirectTo({ url: '/pages/admin/index' }), 700)
      return
    }
    this.pin = session.pin
    this.setData({ isServer: api.isServer() })
    this.loadServices()
  },

  onPullDownRefresh() {
    this.loadServices().finally(() => wx.stopPullDownRefresh())
  },

  async loadServices() {
    try {
      const services = await api.adminListServices(this.pin)
      this.setData({ services: services, loading: false })
    } catch (error) {
      console.error(error)
      this.setData({ loading: false })
      wx.showToast({ title: error.message || '加载失败', icon: 'none' })
    }
  },

  openAdd() {
    this.setData({
      formVisible: true,
      editingId: '',
      form: {
        name: '',
        short: '',
        char: '',
        tone: 'blue',
        desc: '',
        detail: '',
        pointsText: '',
        priceText: '按车型报价',
        reminder: false,
        sort: this.data.services.length + 1,
        enabled: true
      }
    })
  },

  openEdit(event) {
    const id = event.currentTarget.dataset.id
    const service = this.data.services.find((item) => item.key === id)
    if (!service) return
    this.setData({
      formVisible: true,
      editingId: id,
      form: {
        name: service.name,
        short: service.short,
        char: service.char,
        tone: service.tone,
        desc: service.desc,
        detail: service.detail,
        pointsText: (service.points || []).join('\n'),
        priceText: service.priceText,
        reminder: !!service.reminder,
        sort: Number(service.sort || 0),
        enabled: service.enabled !== false
      }
    })
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },

  closeForm() {
    if (this.data.saving) return
    this.setData({ formVisible: false })
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({ [`form.${field}`]: event.detail.value })
  },

  onToneTap(event) {
    this.setData({ 'form.tone': event.currentTarget.dataset.tone })
  },

  onSwitch(event) {
    const field = event.currentTarget.dataset.field
    this.setData({ [`form.${field}`]: event.detail.value })
  },

  async saveService() {
    if (this.data.saving) return
    const form = this.data.form
    const name = form.name.trim()
    if (name.length < 2) {
      wx.showToast({ title: '服务名称至少 2 个字', icon: 'none' })
      return
    }
    if (!api.isServer()) {
      wx.showToast({ title: '本地演示模式不能修改服务', icon: 'none' })
      return
    }

    const payload = {
      name: name,
      short: form.short.trim() || name.slice(0, 2),
      char: form.char.trim() || name.slice(0, 1),
      tone: form.tone,
      desc: form.desc.trim(),
      detail: form.detail.trim(),
      points: form.pointsText.split('\n').map((item) => item.trim()).filter(Boolean),
      priceText: form.priceText.trim() || '电话咨询',
      reminder: form.reminder,
      sort: Number(form.sort) || 0,
      enabled: form.enabled
    }

    this.setData({ saving: true })
    try {
      if (this.data.editingId) {
        await api.updateService(this.data.editingId, payload, this.pin)
      } else {
        await api.createService(payload, this.pin)
      }
      this.setData({ saving: false, formVisible: false })
      wx.showToast({ title: '已保存', icon: 'success' })
      this.loadServices()
    } catch (error) {
      this.setData({ saving: false })
      wx.showToast({ title: error.message || '保存失败', icon: 'none' })
    }
  },

  async toggleService(event) {
    const id = event.currentTarget.dataset.id
    const currentEnabled = event.currentTarget.dataset.enabled === true || event.currentTarget.dataset.enabled === 'true'
    try {
      await api.updateService(id, { enabled: !currentEnabled }, this.pin)
      wx.showToast({ title: currentEnabled ? '已停用' : '已启用', icon: 'none' })
      this.loadServices()
    } catch (error) {
      wx.showToast({ title: error.message || '操作失败', icon: 'none' })
    }
  },

  async removeService(event) {
    const id = event.currentTarget.dataset.id
    const service = this.data.services.find((item) => item.key === id)
    const res = await new Promise((resolve) => {
      wx.showModal({
        title: '删除这个服务？',
        content: service ? `删除「${service.name}」后，客户端将不再显示；历史记录不受影响。` : '删除后客户端不再显示。',
        confirmText: '确认删除',
        confirmColor: '#D95D39',
        success: resolve
      })
    })
    if (!res.confirm) return
    try {
      await api.deleteService(id, this.pin)
      wx.showToast({ title: '已删除', icon: 'none' })
      this.loadServices()
    } catch (error) {
      wx.showToast({ title: error.message || '删除失败', icon: 'none' })
    }
  },

  goBack() {
    wx.navigateBack()
  }
})
