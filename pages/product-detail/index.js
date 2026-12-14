const { getProduct } = require('../../data/products')
const config = require('../../config')
const api = require('../../utils/api')

Page({
  data: {
    product: null,
    brand: config.brand
  },

  async onLoad(options) {
    await api.getCatalog().catch(() => null)
    const product = getProduct(options && options.id)
    if (!product) {
      wx.showToast({ title: '商品不存在', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 800)
      return
    }
    this.setData({ product: product })
    wx.setNavigationBarTitle({ title: product.name })
  },

  goOrder() {
    if (!this.data.product) return
    wx.navigateTo({ url: `/pages/product-order/index?id=${this.data.product.id}` })
  },

  callShop() {
    wx.makePhoneCall({ phoneNumber: config.brand.phone })
  },

  onShareAppMessage() {
    const product = this.data.product
    return {
      title: product ? `${product.name}｜春来汽车服务` : '春来汽车服务',
      path: product ? `/pages/product-detail/index?id=${product.id}` : '/pages/products/index',
      imageUrl: '/assets/share-cover.png'
    }
  },

  onShareTimeline() {
    const product = this.data.product
    return {
      title: product ? `${product.name}｜春来汽车服务` : '春来汽车服务',
      query: product ? `id=${product.id}` : '',
      imageUrl: '/assets/share-cover.png'
    }
  }
})
