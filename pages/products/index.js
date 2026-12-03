const { PRODUCTS, CATEGORIES } = require('../../data/products')
const config = require('../../config')

Page({
  data: {
    categories: CATEGORIES,
    activeCategory: '全部',
    keyword: '',
    list: PRODUCTS,
    total: PRODUCTS.length
  },

  onLoad(options) {
    if (options && options.category && CATEGORIES.indexOf(options.category) >= 0) {
      this.setData({ activeCategory: options.category })
      this.applyFilter()
    }
  },

  onCategoryTap(event) {
    this.setData({ activeCategory: event.currentTarget.dataset.category })
    this.applyFilter()
  },

  onKeywordInput(event) {
    this.setData({ keyword: event.detail.value })
    this.applyFilter()
  },

  onSearchClear() {
    this.setData({ keyword: '' })
    this.applyFilter()
  },

  applyFilter() {
    const category = this.data.activeCategory
    const keyword = this.data.keyword.trim().toLowerCase()
    const list = PRODUCTS.filter((item) => {
      const matchCategory = category === '全部' || item.cat === category
      const text = `${item.name}${item.spec}${item.cat}${item.desc}`.toLowerCase()
      const matchKeyword = !keyword || text.indexOf(keyword) >= 0
      return matchCategory && matchKeyword
    })
    this.setData({ list: list, total: list.length })
  },

  goDetail(event) {
    wx.navigateTo({ url: `/pages/product-detail/index?id=${event.currentTarget.dataset.id}` })
  },

  callShop() {
    wx.makePhoneCall({ phoneNumber: config.brand.phone })
  },

  onShareAppMessage() {
    return {
      title: '春来汽车服务｜门店严选汽车用品',
      path: '/pages/products/index',
      imageUrl: '/assets/share-cover.png'
    }
  }
})
