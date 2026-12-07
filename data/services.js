const SERVICES = [
  {
    key: 'inspection',
    name: '年检代办',
    short: '年检',
    char: '检',
    tone: 'amber',
    desc: '代排队、代上线，年检到期提前提醒',
    detail: '六年免检标申领、上线检测代办、年检到期提醒。您只需把车交给我们，其余流程由门店跟进。',
    points: ['年检到期提前提醒', '代排队、代上线检测', '服务完成后按年建立下次提醒'],
    reminder: true,
    priceText: '按车型报价'
  },
  {
    key: 'license',
    name: '上牌过户',
    short: '上牌',
    char: '牌',
    tone: 'cyan',
    desc: '新车上牌、二手车过户、提档迁出',
    detail: '代办新车上牌、二手车过户、提档迁出，所需材料与办理流程一次说清。',
    points: ['新车上牌', '二手车过户', '提档迁出'],
    reminder: false,
    priceText: '按车型报价'
  },
  {
    key: 'maintenance',
    name: '车辆维保',
    short: '维保',
    char: '养',
    tone: 'green',
    desc: '保养、维修、轮胎刹车，按年提醒',
    detail: '常规保养、易损件更换、轮胎与刹车检查。每次服务后记录车况，并按年设置下次保养提醒。',
    points: ['保养 / 维修 / 轮胎刹车', '服务记录长期留存', '下次保养按年提醒'],
    reminder: true,
    priceText: '到店报价'
  },
  {
    key: 'trade',
    name: '车辆买卖',
    short: '买卖',
    char: '卖',
    tone: 'blue',
    desc: '收车估价、代卖寄售，流程透明',
    detail: '免费评估车况，支持直接收车或寄售代卖。价格、手续、过户节点提前讲清，不藏费用。',
    points: ['免费车况评估', '收车 / 寄售两种方式', '过户手续协助办理'],
    reminder: false,
    priceText: '免费估价'
  },
  {
    key: 'scrap',
    name: '车辆报废',
    short: '报废',
    char: '废',
    tone: 'slate',
    desc: '报废注销、残值结算，一站办结',
    detail: '协助办理车辆报废、注销登记与残值结算，避免车辆闲置带来的指标与合规风险。',
    points: ['报废注销一站代办', '残值当场结算', '协助更新指标材料'],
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
    name: '汽车服务',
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
