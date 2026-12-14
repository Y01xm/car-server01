const api = require('../../utils/api')
const dateUtil = require('../../utils/date')
const config = require('../../config')
const { SERVICES, getService } = require('../../data/services')
const { PRODUCTS } = require('../../data/products')

Page({
  data: {
    brand: config.brand,
    greeting: '',
    profile: {},
    services: SERVICES,
    steps: ['线上登记', '门店确认', '服务完成', '到期提醒'],
    featuredProducts: PRODUCTS.slice(0, 2),
    sceneTip: false,
    stats: { service: 0, product: 0, reminders: 0 },
    nextReminder: null,
    dueCount: 0,
    loading: true
  },

  onLoad(options) {
    const app = getApp()
    const scene = (options && options.scene) || app.globalData.scene || ''
    this.setData({
      greeting: dateUtil.greeting(),
      sceneTip: !!scene
    })
  },

  onShow() {
    this.loadData()
  },

  async loadData() {
    try {
      const services = await api.listServices()
      const catalog = await api.getCatalog()
      this.setData({
        services: services,
        featuredProducts: catalog.products.slice(0, 2)
      })
      const records = await api.listMyRecords()
      const summary = api.summarize(records)
      const reminders = api.dueReminders(records)
      let nextReminder = null

      if (reminders.length) {
        const item = reminders[0]
        const service = getService(item.serviceType)
        nextReminder = Object.assign({}, item, {
          serviceName: service.name,
          serviceChar: service.char,
          vehicleText: item.vehiclePlate || item.vehicleModel || '您的车辆',
          due: dateUtil.dueInfo(item.nextDueDate, config.reminderDaysAhead)
        })
      }

      this.setData({
        profile: api.getProfile(),
        stats: {
          service: summary.service,
          product: summary.product,
          reminders: summary.reminders
        },
        dueCount: reminders.filter((item) => item.due.level === 'soon' || item.due.level === 'overdue').length,
        nextReminder: nextReminder,
        loading: false
      })
    } catch (error) {
      console.error(error)
      this.setData({ loading: false })
    }
  },

  goProducts() {
    wx.switchTab({ url: '/pages/products/index' })
  },

  goServices() {
    wx.switchTab({ url: '/pages/services/index' })
  },

  goBooking(event) {
    const type = (event.currentTarget.dataset.type) || 'inspection'
    wx.navigateTo({ url: `/pages/booking/index?type=${type}` })
  },

  goProduct(event) {
    const id = event.currentTarget.dataset.id
    wx.navigateTo({ url: `/pages/product-detail/index?id=${id}` })
  },

  goRecords() {
    wx.navigateTo({ url: '/pages/records/index' })
  },

  goReminders() {
    wx.navigateTo({ url: '/pages/reminders/index' })
  },

  onReminderTap() {
    if (this.data.nextReminder) {
      this.goReminders()
    } else {
      this.goServices()
    }
  },

  callShop() {
    wx.makePhoneCall({ phoneNumber: config.brand.phone })
  },

  onShareAppMessage() {
    return {
      title: '春来汽车服务｜立足机关、服务机关',
      path: '/pages/home/index?scene=share',
      imageUrl: '/assets/share-cover.png'
    }
  },

  onShareTimeline() {
    return {
      title: '春来汽车服务｜立足机关、服务机关',
      query: 'scene=timeline',
      imageUrl: '/assets/share-cover.png'
    }
  }
})
