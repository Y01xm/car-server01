const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const COLLECTION = 'records'
const ADMIN_PIN = process.env.ADMIN_PIN || '606670'
const ADMIN_OPENIDS = String(process.env.ADMIN_OPENIDS || '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean)

const SERVICE_TYPES = ['inspection', 'maintenance', 'trade', 'scrap']
const STATUSES = ['pending', 'confirmed', 'done', 'cancelled']

function ok(data) {
  return { ok: true, data: data || {} }
}

function fail(message) {
  return { ok: false, message: message }
}

function isAdmin(openid, pin) {
  if (openid && ADMIN_OPENIDS.indexOf(openid) >= 0) return true
  return String(pin || '') === String(ADMIN_PIN)
}

function cleanString(value, maxLength) {
  return String(value || '').trim().slice(0, maxLength)
}

function isDateString(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))
}

function buildRecord(event, openid) {
  const type = event.type === 'product' ? 'product' : 'service'
  const record = {
    ownerOpenid: openid,
    type: type,
    customerName: cleanString(event.customerName, 20),
    phone: cleanString(event.phone, 20),
    remark: cleanString(event.remark, 300),
    pickupMode: event.pickupMode === 'delivery' || event.pickupMode === 'pickup' ? event.pickupMode : 'shop',
    pickupModeText: cleanString(event.pickupModeText, 20),
    status: 'pending',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    reminderEnabled: false,
    reminderStatus: 'none',
    nextDueDate: ''
  }

  if (!/^1[3-9]\d{9}$/.test(record.phone)) {
    throw new Error('手机号格式不正确')
  }
  if (record.customerName.length < 2) {
    throw new Error('请填写姓名')
  }

  if (type === 'service') {
    const serviceType = SERVICE_TYPES.indexOf(event.serviceType) >= 0 ? event.serviceType : 'inspection'
    record.serviceType = serviceType
    record.serviceName = cleanString(event.serviceName, 30)
    record.vehiclePlate = cleanString(event.vehiclePlate, 12).toUpperCase()
    record.vehicleModel = cleanString(event.vehicleModel, 30)
    record.mileage = cleanString(event.mileage, 10)
    record.pickupAddress = cleanString(event.pickupAddress, 100)
    record.appointmentDate = isDateString(event.appointmentDate) ? event.appointmentDate : ''
    record.reminderEnabled = !!event.reminderEnabled
    record.reminderStatus = record.reminderEnabled ? 'pending' : 'none'
    if (!record.vehiclePlate || record.vehiclePlate.length < 5) {
      throw new Error('请填写完整的车牌号')
    }
    if (record.pickupMode === 'pickup' && record.pickupAddress.length < 5) {
      throw new Error('请填写取车地址')
    }
  } else {
    record.productId = cleanString(event.productId, 40)
    record.productName = cleanString(event.productName, 50)
    record.productSpec = cleanString(event.productSpec, 50)
    record.productPrice = Math.max(0, Number(event.productPrice) || 0)
    record.qty = Math.min(99, Math.max(1, Number(event.qty) || 1))
    record.amount = record.productPrice * record.qty
    record.address = cleanString(event.address, 100)
    if (record.pickupMode === 'delivery' && record.address.length < 5) {
      throw new Error('请填写收货地址')
    }
  }

  return record
}

function buildPatch(input) {
  const patch = {}
  if (input.status && STATUSES.indexOf(input.status) >= 0) {
    patch.status = input.status
  }
  if (typeof input.reminderEnabled === 'boolean') {
    patch.reminderEnabled = input.reminderEnabled
  }
  if (isDateString(input.nextDueDate)) {
    patch.nextDueDate = input.nextDueDate
  } else if (input.nextDueDate === '') {
    patch.nextDueDate = ''
  }
  if (['pending', 'notified', 'none'].indexOf(input.reminderStatus) >= 0) {
    patch.reminderStatus = input.reminderStatus
  }
  if (typeof input.completedAt === 'number') {
    patch.completedAt = input.completedAt
  }
  if (typeof input.adminNote === 'string') {
    patch.adminNote = cleanString(input.adminNote, 300)
  }
  patch.updatedAt = Date.now()
  return patch
}

async function getDoc(id) {
  if (!id) throw new Error('缺少记录编号')
  const res = await db.collection(COLLECTION).doc(id).get()
  return res.data
}

async function assertAdmin(event, openid) {
  if (!isAdmin(openid, event.pin)) {
    throw new Error('密码不正确')
  }
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const action = event.action

  try {
    if (action === 'submit') {
      if (!openid) return fail('无法识别用户身份，请在小程序内提交')
      const record = buildRecord(event, openid)
      const res = await db.collection(COLLECTION).add({ data: record })
      return ok({ record: Object.assign({}, record, { _id: res._id, id: res._id }) })
    }

    if (action === 'mine') {
      if (!openid) return fail('无法识别用户身份')
      const res = await db.collection(COLLECTION)
        .where({ ownerOpenid: openid })
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get()
      return ok({ list: res.data })
    }

    if (action === 'cancel') {
      if (!openid) return fail('无法识别用户身份')
      const record = await getDoc(event.id)
      if (record.ownerOpenid !== openid) return fail('无权操作这条记录')
      if (record.status !== 'pending') return fail('当前状态不可取消，请联系门店')
      await db.collection(COLLECTION).doc(event.id).update({
        data: { status: 'cancelled', updatedAt: Date.now() }
      })
      const updated = await getDoc(event.id)
      return ok({ record: updated })
    }

    if (action === 'adminList') {
      await assertAdmin(event, openid)
      const res = await db.collection(COLLECTION)
        .orderBy('createdAt', 'desc')
        .limit(200)
        .get()
      return ok({ list: res.data })
    }

    if (action === 'update') {
      await assertAdmin(event, openid)
      const record = await getDoc(event.id)
      if (!record) return fail('记录不存在')
      const patch = buildPatch(event.patch || {})
      await db.collection(COLLECTION).doc(event.id).update({ data: patch })
      const updated = await getDoc(event.id)
      return ok({ record: updated })
    }

    return fail('未知操作')
  } catch (error) {
    console.error('[carService]', action, error)
    return fail(error.message || '服务异常，请稍后重试')
  }
}
