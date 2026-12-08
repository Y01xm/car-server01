const api = require('../../utils/api')

Page({
  data: {
    products: [],
    categories: [],
    formVisible: false,
    editingId: '',
    form: { name: '', categoryIndex: 0, spec: '', price: '', unit: '件', char: '', tone: 'blue', tag: '', desc: '', sort: 0, enabled: true },
    newCategory: '',
    saving: false
  },

  onLoad() {
    const session = api.getAdminSession()
    if (!session || !session.pin) {
      wx.showToast({ title: '请先登录商家后台', icon: 'none' })
      setTimeout(() => wx.redirectTo({ url: '/pages/admin/index' }), 700)
      return
    }
    this.pin = session.pin
    this.loadCatalog()
  },

  async loadCatalog() {
    try {
      const data = await api.adminGetCatalog(this.pin)
      this.setData({ products: data.products || [], categories: data.categories || [] })
    } catch (error) {
      wx.showToast({ title: error.message || '加载失败', icon: 'none' })
    }
  },

  openAdd() {
    this.setData({
      formVisible: true,
      editingId: '',
      form: { name: '', categoryIndex: 0, spec: '', price: '', unit: '件', char: '', tone: 'blue', tag: '', desc: '', sort: this.data.products.length + 1, enabled: true }
    })
  },

  openEdit(event) {
    const id = event.currentTarget.dataset.id
    const product = this.data.products.find((item) => item.id === id)
    if (!product) return
    let categoryIndex = this.data.categories.findIndex((item) => item.id === product.categoryId)
    if (categoryIndex < 0) categoryIndex = 0
    this.setData({
      formVisible: true,
      editingId: id,
      form: {
        name: product.name, categoryIndex: categoryIndex, spec: product.spec || '', price: String(product.price || ''),
        unit: product.unit || '件', char: product.char || '', tone: product.tone || 'blue', tag: product.tag || '',
        desc: product.desc || '', sort: Number(product.sort || 0), enabled: product.enabled !== false
      }
    })
  },

  closeForm() { this.setData({ formVisible: false }) },
  onInput(event) { this.setData({ [`form.${event.currentTarget.dataset.field}`]: event.detail.value }) },
  onSwitch(event) { this.setData({ [`form.${event.currentTarget.dataset.field}`]: event.detail.value }) },
  onCategory(event) { this.setData({ 'form.categoryIndex': Number(event.detail.value) }) },

  async saveProduct() {
    const form = this.data.form
    const name = form.name.trim()
    if (name.length < 2) return wx.showToast({ title: '请填写商品名称', icon: 'none' })
    const category = this.data.categories[form.categoryIndex]
    if (!category) return wx.showToast({ title: '请先添加分类', icon: 'none' })
    const item = {
      id: this.data.editingId || 'p' + Date.now().toString(36),
      name: name,
      categoryId: category.id,
      spec: form.spec.trim(),
      price: Number(form.price) || 0,
      unit: form.unit.trim() || '件',
      char: form.char.trim() || name.slice(0, 1),
      tone: form.tone,
      tag: form.tag.trim(),
      desc: form.desc.trim(),
      sort: Number(form.sort) || 0,
      enabled: form.enabled
    }
    const products = this.data.products.slice()
    const index = products.findIndex((p) => p.id === item.id)
    if (index >= 0) products[index] = item
    else products.push(item)
    await this.saveCatalog(products, this.data.categories)
    this.setData({ formVisible: false })
  },

  async deleteProduct(event) {
    const id = event.currentTarget.dataset.id
    const products = this.data.products.filter((item) => item.id !== id)
    await this.saveCatalog(products, this.data.categories)
  },

  onNewCategory(event) {
    this.setData({ newCategory: event.detail.value })
  },

  saveCategories() {
    this.saveCatalog(this.data.products, this.data.categories)
  },

  async addCategory() {
    const name = this.data.newCategory.trim()
    if (!name) return
    const categories = this.data.categories.concat([{
      id: 'cat' + Date.now().toString(36), name: name, sort: this.data.categories.length + 1, enabled: true
    }])
    await this.saveCatalog(this.data.products, categories)
    this.setData({ newCategory: '' })
  },

  onCategoryName(event) {
    const id = event.currentTarget.dataset.id
    const categories = this.data.categories.map((item) => item.id === id ? Object.assign({}, item, { name: event.detail.value }) : item)
    this.setData({ categories: categories })
  },

  async saveCatalog(products, categories) {
    this.setData({ saving: true })
    try {
      const data = await api.adminSaveCatalog({ products: products, categories: categories }, this.pin)
      this.setData({ products: data.products || products, categories: data.categories || categories, saving: false })
      wx.showToast({ title: '已保存', icon: 'success' })
    } catch (error) {
      this.setData({ saving: false })
      wx.showToast({ title: error.message || '保存失败', icon: 'none' })
    }
  },

  goBack() { wx.navigateBack() }
})
