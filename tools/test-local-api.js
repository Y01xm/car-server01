/**
 * 本地数据层测试（不参与小程序打包）：
 *   node tools/test-local-api.js
 */
const assert = require('assert')

const storage = {}
global.wx = {
  getStorageSync(key) {
    return storage[key]
  },
  setStorageSync(key, value) {
    storage[key] = value
  },
  removeStorageSync(key) {
    delete storage[key]
  }
}
global.getApp = () => ({ globalData: { cloudEnabled: false } })

const api = require('../utils/api')
const dateUtil = require('../utils/date')

async function main() {
  const service = await api.submitRecord({
    type: 'service',
    serviceType: 'inspection',
    serviceName: '年检代办',
    customerName: '测试车主',
    phone: '13800138000',
    vehiclePlate: '苏A12345',
    pickupMode: 'pickup',
    pickupModeText: '上门取车',
    pickupAddress: '测试地址 1 号',
    appointmentDate: '2026-12-06',
    reminderEnabled: true
  })

  assert.ok(service.id, 'service id')
  assert.strictEqual(service.status, 'pending')
  assert.strictEqual(api.getProfile().name, '测试车主')

  const product = await api.submitRecord({
    type: 'product',
    productId: 'glass-water',
    productName: '四季玻璃水',
    productPrice: 15,
    qty: 2,
    amount: 30,
    customerName: '测试车主',
    phone: '13800138000',
    pickupMode: 'shop'
  })
  assert.ok(product.id.startsWith('P'))

  let list = await api.listMyRecords()
  assert.strictEqual(list.length, 2)
  let summary = api.summarize(list)
  assert.strictEqual(summary.service, 1)
  assert.strictEqual(summary.product, 1)
  assert.strictEqual(summary.pending, 2)

  await assert.rejects(() => api.adminList('000000'), /密码/)
  const adminRecords = await api.adminList('606670')
  assert.strictEqual(adminRecords.length, 2)

  const completed = await api.updateRecord(service.id, {
    status: 'done',
    nextDueDate: '2027-12-02',
    reminderEnabled: true,
    reminderStatus: 'pending'
  }, '606670')
  assert.strictEqual(completed.status, 'done')

  list = await api.listMyRecords()
  const reminders = api.dueReminders(list)
  assert.strictEqual(reminders.length, 1)
  assert.strictEqual(reminders[0].nextDueDate, '2027-12-02')

  const cancelled = await api.cancelRecord(product.id)
  assert.strictEqual(cancelled.status, 'cancelled')
  await assert.rejects(() => api.cancelRecord(product.id), /不可取消/)

  assert.strictEqual(dateUtil.addYears('2024-02-29', 1), '2025-02-28')
  assert.strictEqual(dateUtil.addYears('2026-12-02', 1), '2027-12-02')
  assert.strictEqual(dateUtil.daysUntil(dateUtil.today()), 0)
  console.log('local api tests passed')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
