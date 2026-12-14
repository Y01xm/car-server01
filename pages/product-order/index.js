const { getProduct } = require('../../data/products')
const api = require('../../utils/api')
const config = require('../../config')

Page({
  data: {
    product: null,
    qty: 1,
    mode: 'shop',
    total: 0,
    form: {
      name: '',
      phone: '',
      address: '',
      remark: ''
    },
    submitting: false,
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
    const profile = api.getProfile()
    this.setData({
      product: product,
      total: product.price,
      'form.name': profile.name || '',
      'form.phone': profile.phone || ''
    })
  },

  onQtyChange(event) {
    const delta = Number(event.currentTarget.dataset.delta)
    let qty = this.data.qty + delta
    if (qty < 1) qty = 1
    if (qty > 99) qty = 99
    this.setData({ qty: qty, total: this.data.product.price * qty })
  },

  onModeChange(event) {
    this.setData({ mode: event.currentTarget.dataset.mode })
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({ [`form.${field}`]: event.detail.value })
  },

  async onSubmit() {
    if (this.data.submitting || !this.data.product) return

    const form = this.data.form
    const name = form.name.trim()
    const phone = form.phone.trim()
    const address = form.address.trim()

    if (name.length < 2) {
      wx.showToast({ title: '请填写您的姓名', icon: 'none' })
      return
    }
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      wx.showToast({ title: '请填写正确的手机号', icon: 'none' })
      return
    }
    if (this.data.mode === 'delivery' && address.length < 5) {
      wx.showToast({ title: '请填写收货地址', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    try {
      const product = this.data.product
      const record = await api.submitRecord({
        type: 'product',
        productId: product.id,
        productName: product.name,
        productSpec: product.spec,
        productPrice: product.price,
        qty: this.data.qty,
        amount: product.price * this.data.qty,
        pickupMode: this.data.mode,
        pickupModeText: this.data.mode === 'shop' ? '到店自取' : '送上门',
        address: this.data.mode === 'delivery' ? address : '',
        customerName: name,
        phone: phone,
        remark: form.remark.trim()
      })
      wx.redirectTo({ url: `/pages/success/index?type=product&id=${record.id}` })
    } catch (error) {
      console.error(error)
      wx.showToast({ title: error.message || '提交失败，请重试', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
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
