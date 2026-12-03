const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const COLLECTION = 'records'
const TEMPLATE_ID = process.env.SUBSCRIBE_TEMPLATE_ID || ''
const MINIPROGRAM_STATE = process.env.MINIPROGRAM_STATE || 'formal'

function todayInChina() {
  const now = new Date(Date.now() + 8 * 3600 * 1000)
  return now.toISOString().slice(0, 10)
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function formatCN(dateString) {
  const parts = String(dateString).split('-')
  if (parts.length !== 3) return dateString
  return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日 09:00`
}

/**
 * 这里的 thing1 / time2 / thing3 必须和你在微信公众平台选定的
 * 「订阅消息」模板字段一一对应。换模板后请同步改这三个 key。
 */
function buildTemplateData(record) {
  return {
    thing1: { value: String(record.serviceName || '车辆服务').slice(0, 20) },
    time2: { value: formatCN(record.nextDueDate) },
    thing3: { value: String(record.vehiclePlate || '您的车辆').slice(0, 20) }
  }
}

exports.main = async () => {
  if (!TEMPLATE_ID) {
    return { ok: true, skipped: 'SUBSCRIBE_TEMPLATE_ID 未配置' }
  }

  const today = todayInChina()
  const endDate = addDays(today, 7)
  const res = await db.collection(COLLECTION)
    .where({
      type: 'service',
      status: 'done',
      reminderEnabled: true,
      reminderStatus: 'pending',
      nextDueDate: _.gte('2000-01-01').and(_.lte(endDate))
    })
    .orderBy('nextDueDate', 'asc')
    .limit(20)
    .get()

  const list = res.data || []
  const result = { ok: true, total: list.length, sent: 0, failed: 0, errors: [] }

  for (const record of list) {
    try {
      await cloud.openapi.subscribeMessage.send({
        touser: record.ownerOpenid,
        templateId: TEMPLATE_ID,
        page: 'pages/reminders/index',
        miniprogramState: MINIPROGRAM_STATE,
        data: buildTemplateData(record)
      })
      await db.collection(COLLECTION).doc(record._id).update({
        data: {
          reminderStatus: 'notified',
          notifiedAt: Date.now(),
          updatedAt: Date.now()
        }
      })
      result.sent += 1
    } catch (error) {
      result.failed += 1
      result.errors.push({
        id: record._id,
        message: error.errMsg || error.message || String(error)
      })
      console.error('[reminder] send failed', record._id, error)
    }
  }

  return result
}
