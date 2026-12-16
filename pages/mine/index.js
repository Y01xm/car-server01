const api = require('../../utils/api')
const config = require('../../config')

Page({
  data: {
    brand: config.brand,
    profile: {},
    displayName: '车主朋友',
    phoneMask: '',
    stats: { service: 0, product: 0, reminders: 0, due: 0 },
    modeLabel: '本地演示模式',
    version: '1.2.3'
  },

  onShow() {
    this.loadData()
  },

  async loadData() {
    const profile = api.getProfile()
    let stats = { service: 0, product: 0, reminders: 0, due: 0 }
    try {
      const records = await api.listMyRecords()
      const summary = api.summarize(records)
      const reminders = api.dueReminders(records)
      stats = {
        service: summary.service,
        product: summary.product,
        reminders: summary.reminders,
        due: reminders.filter((item) => item.due.days <= 30).length
      }
    } catch (error) {
      console.error(error)
    }

    this.setData({
      profile: profile,
      displayName: profile.name || '车主朋友',
      phoneMask: this.maskPhone(profile.phone),
      stats: stats,
      modeLabel: api.getModeLabel()
    })
  },

  maskPhone(phone) {
    if (!phone || phone.length < 7) return ''
    return `${phone.slice(0, 3)}****${phone.slice(-4)}`
  },

  goRecords() {
    wx.navigateTo({ url: '/pages/records/index' })
  },

  goReminders() {
    wx.navigateTo({ url: '/pages/reminders/index' })
  },

  goProducts() {
    wx.switchTab({ url: '/pages/products/index' })
  },

  goServices() {
    wx.switchTab({ url: '/pages/services/index' })
  },

  goAdmin() {
    wx.navigateTo({ url: '/pages/admin/index' })
  },

  callShop() {
    wx.makePhoneCall({ phoneNumber: config.brand.phone })
  },

  onShareAppMessage() {
    return {
      title: '春来汽车服务｜立足机关、服务机关',
      path: '/pages/home/index',
      imageUrl: '/assets/share-cover.png'
    }
  },

  onShareTimeline() {
    return {
      title: '春来汽车服务｜立足机关、服务机关',
      query: '',
      imageUrl: '/assets/share-cover.png'
    }
  }
})
