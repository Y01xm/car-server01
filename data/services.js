const SERVICES = [
  {
    key: 'inspection',
    name: '车辆年检',
    short: '年检',
    char: '检',
    tone: 'amber',
    desc: '车辆年检代办',
    detail: '六年免检标申领、上线检测代办、年检到期提醒。',
    points: ['年检到期提前提醒', '代排队、代上线检测'],
    reminder: true,
    priceText: '按车型报价'
  },
  {
    key: 'maintenance',
    name: '车辆维保',
    short: '维保',
    char: '养',
    tone: 'green',
    desc: '保养、维修、轮胎刹车',
    detail: '常规保养、易损件更换、轮胎与刹车检查。',
    points: ['保养 / 维修 / 轮胎刹车', '服务记录长期留存'],
    reminder: true,
    priceText: '到店报价'
  },
  {
    key: 'trade',
    name: '车辆买卖',
    short: '买卖',
    char: '卖',
    tone: 'blue',
    desc: '收车估价、代卖寄售',
    detail: '免费评估车况，支持直接收车或寄售代卖。',
    points: ['免费车况评估', '收车 / 寄售两种方式'],
    reminder: false,
    priceText: '免费估价'
  },
  {
    key: 'vehicle-license',
    name: '车辆上牌',
    short: '上牌',
    char: '牌',
    tone: 'cyan',
    desc: '新车上牌代办',
    detail: '代办新车上牌，材料与流程一次说清。',
    points: ['新车上牌', '材料协助'],
    reminder: false,
    priceText: '按车型报价'
  },
  {
    key: 'vehicle-transfer',
    name: '车辆过户',
    short: '过户',
    char: '过',
    tone: 'purple',
    desc: '二手车过户、提档迁出',
    detail: '代办二手车过户、提档迁出。',
    points: ['二手车过户', '提档迁出'],
    reminder: false,
    priceText: '按车型报价'
  },
  {
    key: 'insurance',
    name: '车辆保险',
    short: '保险',
    char: '保',
    tone: 'teal',
    desc: '车险咨询与续保',
    detail: '车险咨询、续保协助，具体方案电话沟通。',
    points: ['车险咨询', '续保协助'],
    reminder: false,
    priceText: '电话咨询'
  },
  {
    key: 'scrap',
    name: '车辆报废',
    short: '报废',
    char: '废',
    tone: 'slate',
    desc: '报废注销、残值结算',
    detail: '协助办理车辆报废、注销登记与残值结算。',
    points: ['报废注销一站代办', '残值结算'],
    reminder: false,
    priceText: '电话咨询'
  },
  {
    key: 'rental',
    name: '车辆租赁',
    short: '租赁',
    char: '租',
    tone: 'brown',
    desc: '单位用车租赁',
    detail: '单位用车短期、长期租赁，车型与价格电话确认。',
    points: ['短期租赁', '长期租赁'],
    reminder: false,
    priceText: '电话咨询'
  },
  {
    key: 'driving',
    name: '长途代驾',
    short: '代驾',
    char: '驾',
    tone: 'orange',
    desc: '长途代驾服务',
    detail: '长途代驾，出发地与目的地电话确认。',
    points: ['长途代驾', '按行程报价'],
    reminder: false,
    priceText: '电话咨询'
  },
  {
    key: 'delivery',
    name: '异地送车',
    short: '送车',
    char: '送',
    tone: 'red',
    desc: '异地送车服务',
    detail: '异地送车，路线、时间与费用电话确认。',
    points: ['异地送车', '按路线报价'],
    reminder: false,
    priceText: '电话咨询'
  }
]

const SERVICE_MAP = SERVICES.reduce((map, item) => {
  map[item.key] = item
  return map
}, {})

function setServices(list) {
  if (!Array.isArray(list) || !list.length) return SERVICES
  SERVICES.splice(0, SERVICES.length)
  Object.keys(SERVICE_MAP).forEach((key) => { delete SERVICE_MAP[key] })
  list.forEach((item) => {
    SERVICES.push(item)
    SERVICE_MAP[item.key] = item
  })
  return SERVICES
}

function getService(key) {
  if (SERVICE_MAP[key]) return SERVICE_MAP[key]
  return {
    key: key,
    name: '车辆服务',
    short: '服务',
    char: '服',
    tone: 'slate',
    desc: '',
    detail: '',
    points: [],
    reminder: false,
    priceText: '电话咨询'
  }
}

module.exports = {
  SERVICES,
  SERVICE_MAP,
  getService,
  setServices
}
