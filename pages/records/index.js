const api = require('../../utils/api')
const dateUtil = require('../../utils/date')
const config = require('../../config')
const { getService } = require('../../data/services')

const STATUS = {
  pending: { text: '待确认', className: 'status--pending' },
  confirmed: { text: '已接单', className: 'status--confirmed' },
  done: { text: '已完成', className: 'status--done' },
  cancelled: { text: '已取消', className: 'status--cancelled' }
}

Page({
  data: {
    tabs: [
      { key: 'all', label: '全部' },
      { key: 'service', label: '服务预约' },
      { key: 'product', label: '用品留货' }
    ],
    activeTab: 'all',
    allRecords: [],
    records: [],
    loading: true,
    counts: { service: 0, product: 0 },
    brand: config.brand
  },

  onLoad() {
    this.loadData()
  },

  onShow() {
    if (!this.data.loading) this.loadData()
  },

  onPullDownRefresh() {
    this.loadData().finally(() => wx.stopPullDownRefresh())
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
      const list = await api.listMyRecords()
      const enriched = list.map((item) => this.enrich(item))
      this.setData({
        allRecords: enriched,
        counts: {
          service: enriched.filter((item) => item.type === 'service').length,
          product: enriched.filter((item) => item.type === 'product').length
        },
        loading: false
      })
      this.applyTab()
    } catch (error) {
      console.error(error)
      this.setData({ loading: false })
      wx.showToast({ title: error.message || '加载失败', icon: 'none' })
    }
  },

  enrich(item) {
    const status = STATUS[item.status] || STATUS.pending
    const isService = item.type === 'service'
    const service = isService ? getService(item.serviceType) : null
    return Object.assign({}, item, {
      isService: isService,
      service: service,
      title: isService ? (item.serviceName || service.name) : item.productName,
      statusText: status.text,
      statusClass: status.className,
      createdText: dateUtil.formatDateTime(item.createdAt),
      appointmentText: item.appointmentDate ? dateUtil.formatDateCN(item.appointmentDate) : '',
      totalText: item.amount ? `¥${item.amount}` : '',
      due: item.nextDueDate && item.reminderEnabled
        ? dateUtil.dueInfo(item.nextDueDate, config.reminderDaysAhead)
        : null,
      canCancel: item.status === 'pending',
      canRemind: item.status === 'done' && item.reminderEnabled && !!item.nextDueDate
    })
  },

  applyTab() {
    const tab = this.data.activeTab
    const records = tab === 'all'
      ? this.data.allRecords
      : this.data.allRecords.filter((item) => item.type === tab)
    this.setData({ records: records })
  },

  onTabTap(event) {
    this.setData({ activeTab: event.currentTarget.dataset.key })
    this.applyTab()
  },

  callShop() {
    wx.makePhoneCall({ phoneNumber: config.brand.phone })
  },

  goReminders() {
    wx.navigateTo({ url: '/pages/reminders/index' })
  },

  goBooking() {
    wx.navigateTo({ url: '/pages/booking/index?type=inspection' })
  },

  goProducts() {
    wx.switchTab({ url: '/pages/products/index' })
  },

  async cancelRecord(event) {
    const id = event.currentTarget.dataset.id
    const res = await new Promise((resolve) => {
      wx.showModal({
        title: '取消这次预约？',
        content: '取消后如需服务，可以重新提交预约。',
        confirmText: '确认取消',
        confirmColor: '#D95D39',
        success: resolve
      })
    })
    if (!res.confirm) return
    try {
      await api.cancelRecord(id)
      wx.showToast({ title: '已取消', icon: 'none' })
      this.loadData()
    } catch (error) {
      wx.showToast({ title: error.message || '取消失败', icon: 'none' })
    }
  }
})
