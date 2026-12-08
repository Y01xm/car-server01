const config = require('../config')
const dateUtil = require('./date')
const { SERVICES, setServices } = require('../data/services')
const productData = require('../data/products')

const STORAGE_RECORDS = 'cls_records_v1'
const STORAGE_PROFILE = 'cls_profile_v1'
const STORAGE_ADMIN = 'cls_admin_session_v1'
const STORAGE_TOKEN = 'cls_server_token_v1'

let loginPromise = null
let servicesCache = null
let servicesCacheAt = 0
let catalogCache = null
let catalogCacheAt = 0

function isServer() {
  return !!(config.apiBaseUrl && wx.request)
}

function isCloud() {
  try {
    return !!(config.cloudEnv && wx.cloud && getApp().globalData.cloudEnabled)
  } catch (error) {
    return false
  }
}

function isCloudMode() {
  return isServer() || isCloud()
}

function getModeLabel() {
  if (isServer()) return '服务器数据模式'
  if (isCloud()) return '云端数据模式'
  return '本地演示模式'
}

function clearServerToken() {
  wx.removeStorageSync(STORAGE_TOKEN)
}

function readServerToken() {
  const cached = wx.getStorageSync(STORAGE_TOKEN)
  if (!cached || !cached.token) return ''
  if (Number(cached.expiresAt || 0) <= Date.now() + 30000) {
    clearServerToken()
    return ''
  }
  return cached.token
}

function saveServerToken(data) {
  wx.setStorageSync(STORAGE_TOKEN, {
    token: data.token,
    expiresAt: Number(data.expiresAt) || (Date.now() + 30 * 24 * 3600 * 1000)
  })
}

function requestLoginCode() {
  return new Promise((resolve, reject) => {
    wx.login({
      success(res) {
        if (res.code) resolve(res.code)
        else reject(new Error('微信登录失败，请重新进入小程序'))
      },
      fail() {
        reject(new Error('微信登录失败，请检查网络后重试'))
      }
    })
  })
}

function rawServerRequest(path, options) {
  const opts = options || {}
  return new Promise((resolve, reject) => {
    const header = Object.assign({ 'Content-Type': 'application/json' }, opts.header || {})
    if (opts.token) header.Authorization = `Bearer ${opts.token}`
    wx.request({
      url: String(config.apiBaseUrl).replace(/\/+$/, '') + path,
      method: opts.method || 'GET',
      data: opts.data,
      header: header,
      timeout: 15000,
      success(res) {
        const body = res.data || {}
        if (res.statusCode >= 200 && res.statusCode < 300 && body.ok) {
          resolve(body.data || {})
          return
        }
        const error = new Error(body.message || '服务暂时不可用，请稍后重试')
        error.statusCode = res.statusCode
        reject(error)
      },
      fail(error) {
        console.error('[server]', path, error)
        reject(new Error('网络连接失败，请检查网络或服务器域名配置'))
      }
    })
  })
}

function loginServer(force) {
  if (!force) {
    const cached = readServerToken()
    if (cached) return Promise.resolve(cached)
  }
  if (loginPromise) return loginPromise

  loginPromise = requestLoginCode()
    .then((code) => rawServerRequest('/api/login', { method: 'POST', data: { code: code } }))
    .then((data) => {
      if (!data.token) throw new Error('登录失败，请重试')
      saveServerToken(data)
      return data.token
    })

  loginPromise.then(
    () => { loginPromise = null },
    () => { loginPromise = null }
  )
  return loginPromise
}

async function serverRequest(path, options) {
  const opts = options || {}
  const needAuth = opts.auth !== false
  let token = needAuth ? readServerToken() : ''
  if (needAuth && !token) token = await loginServer()

  try {
    return await rawServerRequest(path, Object.assign({}, opts, { token: token }))
  } catch (error) {
    if (needAuth && error.statusCode === 401) {
      clearServerToken()
      token = await loginServer(true)
      return rawServerRequest(path, Object.assign({}, opts, { token: token }))
    }
    throw error
  }
}

function readLocal() {
  const list = wx.getStorageSync(STORAGE_RECORDS)
  return Array.isArray(list) ? list : []
}

function writeLocal(list) {
  wx.setStorageSync(STORAGE_RECORDS, list)
}

function normalize(record) {
  if (!record) return record
  return Object.assign({}, record, { id: record.id || record._id })
}

function sortByCreatedAt(list) {
  return list.slice().sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
}

function cloudCall(action, payload) {
  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      name: 'carService',
      data: Object.assign({ action: action }, payload || {}),
      success(res) {
        const result = res.result || {}
        if (result.ok) {
          resolve(result.data)
        } else {
          reject(new Error(result.message || '服务暂时不可用，请稍后重试'))
        }
      },
      fail(error) {
        console.error('[cloud]', action, error)
        reject(new Error('网络连接失败，请检查网络后重试'))
      }
    })
  })
}

function saveProfile(profile) {
  const current = getProfile()
  const next = Object.assign({}, current, profile || {})
  wx.setStorageSync(STORAGE_PROFILE, next)
  return next
}

function getProfile() {
  return wx.getStorageSync(STORAGE_PROFILE) || {}
}

function createLocalId(prefix) {
  const stamp = Date.now().toString(36).slice(-6)
  const random = Math.random().toString(36).slice(2, 5)
  return `${prefix}${stamp}${random}`.toUpperCase()
}

function cleanPayload(payload) {
  const result = {}
  Object.keys(payload || {}).forEach((key) => {
    if (payload[key] !== undefined) result[key] = payload[key]
  })
  return result
}

function normalizeService(item) {
  return {
    key: item.key || item.id,
    name: item.name,
    short: item.short || item.name,
    char: item.char || '服',
    tone: item.tone || 'slate',
    desc: item.desc || item.description || '',
    detail: item.detail || item.description || '',
    points: Array.isArray(item.points) ? item.points : [],
    reminder: !!item.reminder,
    priceText: item.priceText || item.price_text || '电话咨询'
  }
}

async function listServices(force) {
  if (!force && servicesCache && Date.now() - servicesCacheAt < 5 * 60 * 1000) {
    return servicesCache
  }
  if (isServer()) {
    try {
      const data = await serverRequest('/api/services', { auth: false })
      const list = (data.list || []).map(normalizeService).filter((item) => item.key && item.name)
      if (list.length) {
        setServices(list)
        servicesCache = list
        servicesCacheAt = Date.now()
        return list
      }
    } catch (error) {
      console.warn('[services] fallback to local data', error)
    }
  }
  servicesCache = SERVICES.slice()
  servicesCacheAt = Date.now()
  return servicesCache
}

function clearServicesCache() {
  servicesCache = null
  servicesCacheAt = 0
}

async function getCatalog(force) {
  if (!force && catalogCache && Date.now() - catalogCacheAt < 5 * 60 * 1000) {
    return catalogCache
  }
  if (isServer()) {
    try {
      const data = await serverRequest('/api/catalog', { auth: false })
      if (data && Array.isArray(data.products)) {
        productData.setCatalog(data.categories || [], data.products)
        catalogCache = {
          categories: (data.categories || []).filter((item) => item.enabled !== false),
          products: data.products.filter((item) => item.enabled !== false)
        }
        catalogCacheAt = Date.now()
        return catalogCache
      }
    } catch (error) {
      console.warn('[catalog] fallback to local data', error)
    }
  }
  catalogCache = {
    categories: productData.CATEGORIES.slice().filter((item) => item !== '全部'),
    products: productData.PRODUCTS.slice()
  }
  catalogCacheAt = Date.now()
  return catalogCache
}

async function adminGetCatalog(pin) {
  const data = await serverRequest('/api/admin/catalog', {
    auth: false,
    header: { 'X-Admin-Pin': String(pin || '') }
  })
  return data
}

async function adminSaveCatalog(catalog, pin) {
  const data = await serverRequest('/api/admin/catalog', {
    method: 'PUT',
    auth: false,
    header: { 'X-Admin-Pin': String(pin || '') },
    data: catalog
  })
  catalogCache = null
  catalogCacheAt = 0
  productData.setCatalog(data.categories || [], data.products || [])
  return data
}

async function adminListServices(pin) {
  if (!isServer()) {
    return SERVICES.map((item, index) => Object.assign({}, item, {
      enabled: true,
      sort: index + 1
    }))
  }
  const data = await serverRequest('/api/admin/services', {
    auth: false,
    header: { 'X-Admin-Pin': String(pin || '') }
  })
  return (data.list || []).map((item) => Object.assign(normalizeService(item), {
    enabled: item.enabled !== false,
    sort: Number(item.sort || 0)
  }))
}

async function createService(payload, pin) {
  const data = await serverRequest('/api/admin/services', {
    method: 'POST',
    auth: false,
    header: { 'X-Admin-Pin': String(pin || '') },
    data: payload
  })
  clearServicesCache()
  return normalizeService(data.service)
}

async function updateService(id, payload, pin) {
  const data = await serverRequest(`/api/admin/services/${encodeURIComponent(id)}`, {
    method: 'PUT',
    auth: false,
    header: { 'X-Admin-Pin': String(pin || '') },
    data: payload
  })
  clearServicesCache()
  return normalizeService(data.service)
}

async function deleteService(id, pin) {
  const data = await serverRequest(`/api/admin/services/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    auth: false,
    header: { 'X-Admin-Pin': String(pin || '') }
  })
  clearServicesCache()
  return data
}

async function submitRecord(payload) {
  const now = Date.now()
  const record = Object.assign({}, cleanPayload(payload), {
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    reminderStatus: payload.reminderEnabled ? 'pending' : 'none'
  })

  if (record.customerName || record.phone) {
    saveProfile({ name: record.customerName, phone: record.phone })
  }

  if (isServer()) {
    const data = await serverRequest('/api/records', { method: 'POST', data: record })
    return normalize(data.record)
  }

  if (isCloud()) {
    const data = await cloudCall('submit', record)
    return normalize(data.record)
  }

  const prefix = record.type === 'product' ? 'P' : 'S'
  record.id = createLocalId(prefix)
  const list = readLocal()
  list.unshift(record)
  writeLocal(list)
  return normalize(record)
}

async function listMyRecords() {
  if (isServer()) {
    const data = await serverRequest('/api/records/mine')
    return sortByCreatedAt((data.list || []).map(normalize))
  }
  if (isCloud()) {
    const data = await cloudCall('mine')
    return sortByCreatedAt((data.list || []).map(normalize))
  }
  return sortByCreatedAt(readLocal().map(normalize))
}

async function adminList(pin) {
  if (isServer()) {
    const data = await serverRequest('/api/admin/records', {
      auth: false,
      header: { 'X-Admin-Pin': String(pin || '') }
    })
    return sortByCreatedAt((data.list || []).map(normalize))
  }
  if (isCloud()) {
    const data = await cloudCall('adminList', { pin: pin })
    return sortByCreatedAt((data.list || []).map(normalize))
  }
  if (String(pin) !== String(config.adminPin)) {
    throw new Error('密码不正确')
  }
  return sortByCreatedAt(readLocal().map(normalize))
}

async function updateRecord(id, patch, pin) {
  const now = Date.now()
  if (isServer()) {
    const data = await serverRequest(`/api/admin/records/${encodeURIComponent(id)}`, {
      method: 'PUT',
      auth: false,
      header: { 'X-Admin-Pin': String(pin || '') },
      data: { patch: cleanPayload(patch) }
    })
    return normalize(data.record)
  }
  if (isCloud()) {
    const data = await cloudCall('update', {
      id: id,
      patch: cleanPayload(patch),
      pin: pin
    })
    return normalize(data.record)
  }
  if (String(pin) !== String(config.adminPin)) {
    throw new Error('密码不正确')
  }
  const list = readLocal()
  const index = list.findIndex((item) => item.id === id || item._id === id)
  if (index < 0) throw new Error('记录不存在或已被删除')
  list[index] = Object.assign({}, list[index], cleanPayload(patch), { updatedAt: now })
  writeLocal(list)
  return normalize(list[index])
}

async function cancelRecord(id) {
  const now = Date.now()
  if (isServer()) {
    const data = await serverRequest(`/api/records/${encodeURIComponent(id)}/cancel`, { method: 'POST' })
    return normalize(data.record)
  }
  if (isCloud()) {
    const data = await cloudCall('cancel', { id: id })
    return normalize(data.record)
  }
  const list = readLocal()
  const index = list.findIndex((item) => item.id === id)
  if (index < 0) throw new Error('记录不存在')
  if (list[index].status !== 'pending') {
    throw new Error('当前状态不可取消，请联系门店')
  }
  list[index] = Object.assign({}, list[index], { status: 'cancelled', updatedAt: now })
  writeLocal(list)
  return normalize(list[index])
}

function setAdminSession(pin) {
  wx.setStorageSync(STORAGE_ADMIN, { pin: pin, at: Date.now() })
}

function getAdminSession() {
  const session = wx.getStorageSync(STORAGE_ADMIN)
  if (!session || !session.pin) return null
  if (Date.now() - Number(session.at || 0) > 12 * 3600 * 1000) {
    wx.removeStorageSync(STORAGE_ADMIN)
    return null
  }
  return session
}

function clearAdminSession() {
  wx.removeStorageSync(STORAGE_ADMIN)
}

function summarize(records) {
  const list = records || []
  const service = list.filter((item) => item.type === 'service')
  const product = list.filter((item) => item.type === 'product')
  const pending = list.filter((item) => item.status === 'pending')
  const done = list.filter((item) => item.status === 'done')
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const monthNew = list.filter((item) => Number(item.createdAt) >= monthStart)
  const reminders = service
    .filter((item) => item.reminderEnabled && item.nextDueDate && item.status === 'done')
    .sort((a, b) => String(a.nextDueDate).localeCompare(String(b.nextDueDate)))

  return {
    total: list.length,
    service: service.length,
    product: product.length,
    pending: pending.length,
    done: done.length,
    monthNew: monthNew.length,
    reminders: reminders.length,
    nearest: reminders[0] || null
  }
}

function dueReminders(records) {
  const list = records || []
  return list
    .filter((item) => item.type === 'service' && item.reminderEnabled && item.nextDueDate && item.status === 'done')
    .sort((a, b) => String(a.nextDueDate).localeCompare(String(b.nextDueDate)))
    .map((item) => Object.assign({}, item, { due: dateUtil.dueInfo(item.nextDueDate, config.reminderDaysAhead) }))
}

module.exports = {
  isServer,
  isCloudMode,
  getModeLabel,
  listServices,
  getCatalog,
  adminGetCatalog,
  adminSaveCatalog,
  adminListServices,
  createService,
  updateService,
  deleteService,
  submitRecord,
  listMyRecords,
  adminList,
  updateRecord,
  cancelRecord,
  getProfile,
  saveProfile,
  setAdminSession,
  getAdminSession,
  clearAdminSession,
  summarize,
  dueReminders
}
