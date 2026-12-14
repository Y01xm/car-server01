const api = require('../../utils/api')
const dateUtil = require('../../utils/date')
const config = require('../../config')
const { getService } = require('../../data/services')

Page({
  data: {
    type: 'service',
    record: null,
    service: null,
    brand: config.brand,
    loading: true,
    recordNo: '',
    appointmentText: '',
    reminderText: ''
  },

  async onLoad(options) {
    const type = (options && options.type) || 'service'
    const id = (options && options.id) || ''
    this.setData({ type: type })

    try {
      const records = await api.listMyRecords()
      const record = records.find((item) => item.id === id || item._id === id)
      if (!record) {
        this.setData({ loading: false })
        return
      }
      const service = record.type === 'service' ? getService(record.serviceType) : null
      this.setData({
        record: record,
        service: service,
        loading: false,
        recordNo: String(record.id || '').slice(-8),
        appointmentText: record.appointmentDate ? dateUtil.formatDateCN(record.appointmentDate) : '',
        reminderText: record.reminderEnabled
          ? '已登记年度提醒，服务完成后由门店设置下次到期时间'
          : '本次未开启年度提醒，可致电门店补设'
      })
      wx.setNavigationBarTitle({ title: type === 'service' ? '预约成功' : '留货成功' })
    } catch (error) {
      console.error(error)
      this.setData({ loading: false })
    }
  },

  goRecords() {
    wx.redirectTo({ url: '/pages/records/index' })
  },

  goHome() {
    wx.switchTab({ url: '/pages/home/index' })
  },

  callShop() {
    wx.makePhoneCall({ phoneNumber: config.brand.phone })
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
  }
})
