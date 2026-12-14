const api = require('../../utils/api')
const dateUtil = require('../../utils/date')
const config = require('../../config')
const subscribe = require('../../utils/subscribe')
const { getService } = require('../../data/services')

Page({
  data: {
    reminders: [],
    filtered: [],
    activeFilter: 'all',
    filters: [
      { key: 'all', label: '全部' },
      { key: 'soon', label: '30 天内' },
      { key: 'overdue', label: '已到期' }
    ],
    loading: true,
    subscribed: false,
    subscribeConfigured: subscribe.isConfigured(),
    brand: config.brand
  },

  onShow() {
    this.loadData()
  },

  onShareAppMessage() {
    return {
      title: '春来汽车服务｜车辆全周期服务',
      path: '/pages/home/index',
      imageUrl: '/assets/share-cover.png'
    }
  },

  onShareTimeline() {
    return {
      title: '春来汽车服务｜车辆全周期服务',
      query: '',
      imageUrl: '/assets/share-cover.png'
    }
  },

  async loadData() {
    try {
      await api.listServices().catch(() => null)
      const records = await api.listMyRecords()
      const reminders = api.dueReminders(records).map((item) => {
        const service = getService(item.serviceType)
        const date = String(item.nextDueDate)
        return Object.assign({}, item, {
          service: service,
          dateBlock: date.slice(5).replace('-', '.'),
          yearText: date.slice(0, 4),
          serviceName: item.serviceName || service.name,
          vehicleText: item.vehiclePlate || item.vehicleModel || '您的车辆',
          statusText: item.reminderStatus === 'notified' ? '已提醒' : '待提醒',
          isNotified: item.reminderStatus === 'notified'
        })
      })
      this.setData({ reminders: reminders, loading: false })
      this.applyFilter()
    } catch (error) {
      console.error(error)
      this.setData({ loading: false })
      wx.showToast({ title: error.message || '加载失败', icon: 'none' })
    }
  },

  applyFilter() {
    const filter = this.data.activeFilter
    let list = this.data.reminders
    if (filter === 'soon') {
      list = list.filter((item) => item.due.days >= 0 && item.due.days <= 30)
    } else if (filter === 'overdue') {
      list = list.filter((item) => item.due.days < 0)
    }
    this.setData({ filtered: list })
  },

  onFilterTap(event) {
    this.setData({ activeFilter: event.currentTarget.dataset.key })
    this.applyFilter()
  },

  async enableSubscribe() {
    const result = await subscribe.requestReminderSubscribe()
    if (result.status === 'accept') {
      this.setData({ subscribed: true })
      wx.showToast({ title: '已开启微信提醒', icon: 'none' })
    } else if (result.status === 'reject') {
      wx.showToast({ title: '未开启，可随时再来设置', icon: 'none' })
    } else if (result.status === 'not_configured') {
      wx.showModal({
        title: '小程序内提醒已开启',
        content: '当前可直接在本页查看到期提醒。如需微信服务通知或电话提醒，请联系门店登记。',
        showCancel: false,
        confirmText: '知道了'
      })
    } else {
      wx.showToast({ title: '暂时无法开启，请稍后再试', icon: 'none' })
    }
  },

  callShop() {
    wx.makePhoneCall({ phoneNumber: config.brand.phone })
  },

  goBooking() {
    wx.navigateTo({ url: '/pages/booking/index?type=inspection' })
  }
})
