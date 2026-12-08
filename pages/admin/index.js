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
    brand: config.brand,
    authed: false,
    pin: '',
    loginLoading: false,
    loading: false,
    records: [],
    currentList: [],
    tab: 'service',
    tabs: [],
    stats: { pending: 0, monthNew: 0, done: 0, reminders: 0 },
    todayText: '',
    cloudMode: false,
    modeText: '本地演示模式 · 数据仅保存在本机',
    completeVisible: false,
    completeRecord: null,
    completeService: null,
    nextDueDate: '',
    nextDueLabel: '',
    reminderOn: true,
    minDate: '',
    maxDate: '',
    saving: false
  },

  onLoad() {
    const today = dateUtil.today()
    this.setData({
      todayText: dateUtil.formatDateCN(today),
      minDate: today,
      maxDate: dateUtil.addYears(today, 5),
      cloudMode: api.isCloudMode(),
      modeText: api.isServer() ? '服务器模式 · 客户提交实时同步' : (api.isCloudMode() ? '云端模式 · 客户提交实时同步' : '本地演示模式 · 数据仅保存在本机')
    })

    if (wx.createInnerAudioContext) {
      this.noticeAudio = wx.createInnerAudioContext()
      this.noticeAudio.src = '/assets/order-notice.wav'
      this.noticeAudio.volume = 1
      this.noticeAudio.obeyMuteSwitch = false
    }

    const session = api.getAdminSession()
    if (session) {
      this.setData({ authed: true, pin: session.pin })
      this.loadRecords()
      this.startPolling()
    }
  },

  onShow() {
    if (this.data.authed) this.startPolling()
  },

  onHide() {
    this.stopPolling()
  },

  onUnload() {
    this.stopPolling()
    if (this.noticeAudio) {
      this.noticeAudio.destroy()
      this.noticeAudio = null
    }
  },

  startPolling() {
    if (this.pollTimer || !this.data.pin) return
    this.pollTimer = setInterval(() => this.checkNewOrders(), 10000)
  },

  stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  },

  async checkNewOrders() {
    if (!this.data.authed || this.checking) return
    this.checking = true
    try {
      const list = await api.adminList(this.data.pin)
      const pending = list.filter((item) => item.status === 'pending').map((item) => item.id)
      if (!this.knownPending) {
        this.knownPending = pending
        this.checking = false
        return
      }
      const newOnes = pending.filter((id) => this.knownPending.indexOf(id) < 0)
      this.knownPending = pending
      if (newOnes.length) {
        this.playNotice()
        this.applyRecords(list)
        wx.showToast({ title: '有新订单', icon: 'none' })
      }
    } catch (error) {
      console.error(error)
    } finally {
      this.checking = false
    }
  },

  playNotice() {
    if (this.noticeAudio) {
      try {
        this.noticeAudio.stop()
        this.noticeAudio.play()
      } catch (error) {
        console.error(error)
      }
    }
    if (wx.vibrateShort) wx.vibrateShort({ type: 'heavy' })
  },

  onPullDownRefresh() {
    if (!this.data.authed) {
      wx.stopPullDownRefresh()
      return
    }
    this.loadRecords().finally(() => wx.stopPullDownRefresh())
  },

  onPinInput(event) {
    this.setData({ pin: event.detail.value })
  },

  async login() {
    const pin = this.data.pin.trim()
    if (!pin) {
      wx.showToast({ title: '请输入管理密码', icon: 'none' })
      return
    }
    this.setData({ loginLoading: true })
    try {
      const records = await api.adminList(pin)
      api.setAdminSession(pin)
      this.setData({ authed: true, loginLoading: false })
      this.applyRecords(records)
      this.startPolling()
    } catch (error) {
      this.setData({ loginLoading: false })
      wx.showToast({ title: error.message || '密码不正确', icon: 'none' })
    }
  },

  async loadRecords() {
    if (!this.data.pin) return
    this.setData({ loading: true })
    try {
      await api.listServices().catch(() => null)
      const records = await api.adminList(this.data.pin)
      this.applyRecords(records)
    } catch (error) {
      console.error(error)
      this.setData({ loading: false })
      if (String(error.message).indexOf('密码') >= 0) {
        api.clearAdminSession()
        this.setData({ authed: false, pin: '' })
      }
      wx.showToast({ title: error.message || '加载失败', icon: 'none' })
    }
  },

  applyRecords(list) {
    const enriched = list.map((item) => {
      const status = STATUS[item.status] || STATUS.pending
      const isService = item.type === 'service'
      const service = isService ? getService(item.serviceType) : null
      return Object.assign({}, item, {
        isService: isService,
        service: service,
        statusText: status.text,
        statusClass: status.className,
        title: isService ? (item.serviceName || service.name) : item.productName,
        avatar: item.customerName ? String(item.customerName).slice(0, 1) : '客',
        createdText: dateUtil.formatDateTime(item.createdAt),
        appointmentText: item.appointmentDate ? dateUtil.formatDateCN(item.appointmentDate) : '',
        due: item.nextDueDate ? dateUtil.dueInfo(item.nextDueDate, config.reminderDaysAhead) : null,
        isPending: item.status === 'pending',
        isConfirmed: item.status === 'confirmed',
        isDone: item.status === 'done'
      })
    })

    const serviceCount = enriched.filter((item) => item.isService).length
    const productCount = enriched.filter((item) => !item.isService).length
    const reminderCount = enriched.filter((item) => item.nextDueDate && item.reminderEnabled).length
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()

    this.setData({
      records: enriched,
      tabs: [
        { key: 'service', label: '服务预约', count: serviceCount },
        { key: 'product', label: '用品留货', count: productCount },
        { key: 'reminder', label: '到期提醒', count: reminderCount }
      ],
      stats: {
        pending: enriched.filter((item) => item.status === 'pending').length,
        monthNew: enriched.filter((item) => Number(item.createdAt) >= monthStart).length,
        done: enriched.filter((item) => item.status === 'done').length,
        reminders: reminderCount
      },
      loading: false
    })
    if (!this.knownPending) {
      this.knownPending = enriched.filter((item) => item.status === 'pending').map((item) => item.id)
    }
    this.applyTab()
  },

  applyTab() {
    const tab = this.data.tab
    let list
    if (tab === 'service') {
      list = this.data.records.filter((item) => item.isService)
    } else if (tab === 'product') {
      list = this.data.records.filter((item) => !item.isService)
    } else {
      list = this.data.records
        .filter((item) => item.nextDueDate && item.reminderEnabled)
        .sort((a, b) => String(a.nextDueDate).localeCompare(String(b.nextDueDate)))
    }
    this.setData({ currentList: list })
  },

  onTabTap(event) {
    this.setData({ tab: event.currentTarget.dataset.key })
    this.applyTab()
  },

  async confirmRecord(event) {
    const id = event.currentTarget.dataset.id
    await this.updateStatus(id, 'confirmed', '已接单')
  },

  async finishProduct(event) {
    const id = event.currentTarget.dataset.id
    await this.updateStatus(id, 'done', '已完成')
  },

  openComplete(event) {
    const id = event.currentTarget.dataset.id
    const record = this.data.records.find((item) => item.id === id)
    if (!record) return
    const defaultDate = dateUtil.addYears(dateUtil.today(), 1)
    const reminderOn = !!(record.service && record.service.reminder)
    this.setData({
      completeVisible: true,
      completeRecord: record,
      completeService: record.service,
      nextDueDate: defaultDate,
      nextDueLabel: this.formatDueLabel(defaultDate),
      reminderOn: reminderOn
    })
  },

  closeComplete() {
    if (this.data.saving) return
    this.setData({ completeVisible: false })
  },

  noop() {},

  formatDueLabel(value) {
    if (!value) return '未设置'
    return `${dateUtil.formatDateCN(value)} · ${dateUtil.dueInfo(value, config.reminderDaysAhead).text}`
  },

  onNextDueChange(event) {
    const value = event.detail.value
    this.setData({ nextDueDate: value, nextDueLabel: this.formatDueLabel(value) })
  },

  onReminderToggle(event) {
    this.setData({ reminderOn: event.detail.value })
  },

  async confirmComplete() {
    if (this.data.saving || !this.data.completeRecord) return
    const record = this.data.completeRecord
    if (this.data.reminderOn && !this.data.nextDueDate) {
      wx.showToast({ title: '请选择下次提醒日期', icon: 'none' })
      return
    }

    this.setData({ saving: true })
    try {
      await api.updateRecord(record.id, {
        status: 'done',
        completedAt: Date.now(),
        nextDueDate: this.data.reminderOn ? this.data.nextDueDate : '',
        reminderEnabled: this.data.reminderOn,
        reminderStatus: this.data.reminderOn ? 'pending' : 'none'
      }, this.data.pin)
      this.setData({ saving: false, completeVisible: false })
      wx.showToast({ title: '已完成服务', icon: 'success' })
      this.loadRecords()
    } catch (error) {
      this.setData({ saving: false })
      wx.showToast({ title: error.message || '操作失败', icon: 'none' })
    }
  },

  async updateStatus(id, status, toast) {
    try {
      await api.updateRecord(id, { status: status }, this.data.pin)
      wx.showToast({ title: toast, icon: 'success' })
      this.loadRecords()
    } catch (error) {
      wx.showToast({ title: error.message || '操作失败', icon: 'none' })
    }
  },

  async markNotified(event) {
    const id = event.currentTarget.dataset.id
    try {
      await api.updateRecord(id, { reminderStatus: 'notified' }, this.data.pin)
      wx.showToast({ title: '已标记提醒', icon: 'none' })
      this.loadRecords()
    } catch (error) {
      wx.showToast({ title: error.message || '操作失败', icon: 'none' })
    }
  },

  async cancelRecord(event) {
    const id = event.currentTarget.dataset.id
    const res = await new Promise((resolve) => {
      wx.showModal({
        title: '取消这条记录？',
        content: '取消后客户会看到「已取消」状态。',
        confirmText: '确认取消',
        confirmColor: '#D95D39',
        success: resolve
      })
    })
    if (!res.confirm) return
    await this.updateStatus(id, 'cancelled', '已取消')
  },

  callCustomer(event) {
    const phone = event.currentTarget.dataset.phone
    if (!phone) return
    wx.makePhoneCall({ phoneNumber: phone })
  },

  copyData() {
    const text = JSON.stringify(this.data.records, null, 2)
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '数据已复制', icon: 'none' })
    })
  },

  logout() {
    this.stopPolling()
    api.clearAdminSession()
    this.setData({ authed: false, pin: '', records: [], currentList: [] })
  },

  goServicesAdmin() {
    wx.navigateTo({ url: '/pages/admin-services/index' })
  },

  goProductsAdmin() {
    wx.navigateTo({ url: '/pages/admin-products/index' })
  },

  goHome() {
    wx.switchTab({ url: '/pages/home/index' })
  }
})
