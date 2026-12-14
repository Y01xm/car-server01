const { SERVICES } = require('../../data/services')
const config = require('../../config')
const api = require('../../utils/api')

Page({
  data: {
    brand: config.brand,
    services: SERVICES,
    activeFaq: -1,
    faqs: [
      {
        q: '到期提醒是怎么设置的？',
        a: '年检、维保服务完成后，门店会按年设置下次提醒。到期前您能在「我的 - 到期提醒」看到，也可以让门店电话提醒。'
      },
      {
        q: '可以上门取车吗？',
        a: '支持。提交预约时填写取车地址，门店确认后会按约定时间联系您。'
      },
      {
        q: '预约需要先付款吗？',
        a: '不需要。本小程序暂不支持在线支付，服务价格与项目由门店当面确认，明明白白再施工。'
      }
    ]
  },

  onShow() {
    api.listServices()
      .then((services) => this.setData({ services: services }))
      .catch((error) => console.error(error))
  },

  goBooking(event) {
    const type = event.currentTarget.dataset.type
    wx.navigateTo({ url: `/pages/booking/index?type=${type}` })
  },

  goReminders() {
    wx.navigateTo({ url: '/pages/reminders/index' })
  },

  toggleFaq(event) {
    const index = Number(event.currentTarget.dataset.index)
    this.setData({ activeFaq: this.data.activeFaq === index ? -1 : index })
  },

  callShop() {
    wx.makePhoneCall({ phoneNumber: config.brand.phone })
  },

  onShareAppMessage() {
    return {
      title: '春来汽车服务｜10 项车辆服务',
      path: '/pages/services/index',
      imageUrl: '/assets/share-cover.png'
    }
  },

  onShareTimeline() {
    return {
      title: '春来汽车服务｜10 项车辆服务',
      query: '',
      imageUrl: '/assets/share-cover.png'
    }
  }
})
