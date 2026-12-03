const base = process.env.API_BASE || 'http://127.0.0.1:18090'

async function call(path, options = {}) {
  const res = await fetch(base + path, {
    method: options.method || 'GET',
    headers: Object.assign({ 'Content-Type': 'application/json' }, options.headers || {}),
    body: options.body ? JSON.stringify(options.body) : undefined
  })
  const data = await res.json()
  return { status: res.status, data }
}

async function main() {
  const health = await call('/api/health')
  console.log('health', health.status, health.data.ok)

  const login = await call('/api/login', { method: 'POST', body: { devOpenid: 'test-openid-001' } })
  console.log('login', login.status, !!login.data.data.token)
  const token = login.data.data.token
  const headers = { Authorization: 'Bearer ' + token }

  const service = await call('/api/records', {
    method: 'POST',
    headers,
    body: {
      type: 'service',
      serviceType: 'inspection',
      customerName: '测试车主',
      phone: '13800138000',
      vehiclePlate: '苏A12345',
      vehicleModel: '大众朗逸',
      pickupMode: 'pickup',
      pickupAddress: '测试地址 1 号',
      appointmentDate: '2026-12-06',
      reminderEnabled: true,
      remark: '测试备注'
    }
  })
  console.log('create service', service.status, service.data.data.record.id, service.data.data.record.serviceName)
  const serviceId = service.data.data.record.id

  const product = await call('/api/records', {
    method: 'POST',
    headers,
    body: {
      type: 'product',
      productId: 'glass-water',
      qty: 2,
      customerName: '测试车主',
      phone: '13800138000',
      pickupMode: 'delivery',
      address: '测试收货地址 2 号'
    }
  })
  console.log('create product', product.status, product.data.data.record.amount, product.data.data.record.status)

  const mine = await call('/api/records/mine', { headers })
  console.log('mine', mine.status, mine.data.data.list.length)

  const wrongAdmin = await call('/api/admin/records', { headers: { 'X-Admin-Pin': '000000' } })
  console.log('wrong admin', wrongAdmin.status, wrongAdmin.data.message)

  const admin = await call('/api/admin/records', { headers: { 'X-Admin-Pin': '606670' } })
  console.log('admin', admin.status, admin.data.data.list.length)

  const done = await call('/api/admin/records/' + serviceId, {
    method: 'PUT',
    headers: { 'X-Admin-Pin': '606670' },
    body: { patch: { status: 'done', nextDueDate: '2027-12-02', reminderEnabled: true } }
  })
  console.log('complete', done.status, done.data.data.record.status, done.data.data.record.nextDueDate, done.data.data.record.reminderStatus)

  const cancel = await call('/api/records/' + product.data.data.record.id + '/cancel', {
    method: 'POST',
    headers
  })
  console.log('cancel', cancel.status, cancel.data.data.record.status)

  const unauthorized = await call('/api/records/mine')
  console.log('unauthorized', unauthorized.status, unauthorized.data.message)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
