const { SERVICES, getService } = require('../../data/services')
const api = require('../../utils/api')
const dateUtil = require('../../utils/date')
const subscribe = require('../../utils/subscribe')
const config = require('../../config')

Page({
  data: {
    brand: config.brand,
    services: SERVICES,
    serviceType: 'inspection',
    service: SERVICES[0],
    form: {
      name: '',
      phone: '',
      plate: '',
      model: '',
      mileage: '',
      address: '',
      appointmentDate: '',
      remark: ''
    },
    dateLabel: '',
    minDate: '',
    maxDate: '',
    pickupMode: 'pickup',
    reminderEnabled: true,
    submitting: false,
    today: ''
  },

  onLoad(options) {
    const service = getService(options && options.type)
    const profile = api.getProfile()
    const minDate = dateUtil.today()
    const defaultDate = dateUtil.addDays(minDate, 1)
    this.setData({
      serviceType: service.key,
      service: service,
      minDate: minDate,
      maxDate: dateUtil.addYears(minDate, 2),
      today: minDate,
      'form.appointmentDate': defaultDate,
      'form.name': profile.name || '',
      'form.phone': profile.phone || '',
      dateLabel: this.formatDateLabel(defaultDate)
    })

    api.listServices()
      .then((services) => {
        const current = getService(service.key)
        this.setData({
          services: services,
          serviceType: current.key,
          service: current,
          reminderEnabled: !!current.reminder
        })
      })
      .catch((error) => console.error(error))
  },

  formatDateLabel(value) {
    const today = dateUtil.today()
    if (value === today) return `今天 · ${dateUtil.formatMonthDay(value)}`
    if (value === dateUtil.addDays(today, 1)) return `明天 · ${dateUtil.formatMonthDay(value)}`
    return dateUtil.formatDateCN(value)
  },

  onServiceTap(event) {
    const service = getService(event.currentTarget.dataset.type)
    this.setData({
      serviceType: service.key,
      service: service,
      reminderEnabled: !!service.reminder
    })
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({ [`form.${field}`]: event.detail.value })
  },

  onDateChange(event) {
    const value = event.detail.value
    this.setData({
      'form.appointmentDate': value,
      dateLabel: this.formatDateLabel(value)
    })
  },

  onReminderChange(event) {
    this.setData({ reminderEnabled: event.detail.value })
  },

  async onSubmit() {
    if (this.data.submitting) return

    const form = this.data.form
    const service = this.data.service
    const name = form.name.trim()
    const phone = form.phone.trim()
    const plate = form.plate.replace(/[\s·.]/g, '').toUpperCase()
    const address = form.address.trim()

    if (name.length < 2) {
      wx.showToast({ title: '请填写您的姓名', icon: 'none' })
      return
    }
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      wx.showToast({ title: '请填写正确的手机号', icon: 'none' })
      return
    }
    if (plate.length < 5) {
      wx.showToast({ title: '请填写完整的车牌号', icon: 'none' })
      return
    }
    if (address.length < 5) {
      wx.showToast({ title: '请填写取车地址', icon: 'none' })
      return
    }
    if (!form.appointmentDate) {
      wx.showToast({ title: '请选择预约日期', icon: 'none' })
      return
    }

    this.setData({ submitting: true })

    if (this.data.reminderEnabled && service.reminder && subscribe.isConfigured()) {
      await subscribe.requestReminderSubscribe()
    }

    try {
      const record = await api.submitRecord({
        type: 'service',
        serviceType: service.key,
        serviceName: service.name,
        customerName: name,
        phone: phone,
        vehiclePlate: plate,
        vehicleModel: form.model.trim(),
        mileage: form.mileage.trim(),
        pickupMode: 'pickup',
        pickupModeText: '上门取车',
        pickupAddress: address,
        appointmentDate: form.appointmentDate,
        remark: form.remark.trim(),
        reminderEnabled: service.reminder ? this.data.reminderEnabled : false,
        nextDueDate: ''
      })
      wx.redirectTo({ url: `/pages/success/index?type=service&id=${record.id}` })
    } catch (error) {
      console.error(error)
      wx.showToast({ title: error.message || '提交失败，请重试', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  },

  onShareAppMessage() {
    const service = this.data.service
    return {
      title: `春来汽车服务｜${service.name}预约`,
      path: `/pages/booking/index?type=${this.data.serviceType}`,
      imageUrl: '/assets/share-cover.png'
    }
  },

  onShareTimeline() {
    const service = this.data.service
    return {
      title: `春来汽车服务｜${service.name}预约`,
      query: `type=${this.data.serviceType}`,
      imageUrl: '/assets/share-cover.png'
    }
  }
})
