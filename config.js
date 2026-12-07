/**
 * 全局配置：品牌信息、数据模式、提醒模板。
 *
 * 服务器模式（当前）：apiBaseUrl 填自有 HTTPS API，客户与商家跨手机同步。
 * 云开发模式（备选）：apiBaseUrl 留空、cloudEnv 填微信云开发环境 ID。
 * 本地演示模式：两者都留空，数据只保存在当前手机/开发者工具缓存。
 * 详见 README.md 和 docs/服务器部署.md。
 */
module.exports = {
  brand: {
    name: '春来汽车服务',
    shortName: '春来',
    slogan: '立足机关、服务机关',
    motto: '您的满意、我的目标',
    subSlogan: '年检 · 上牌过户 · 维保 · 买卖 · 报废，一站式省心服务',
    contact: '王春来',
    phone: '13905168282',
    landline: '606670',
    hours: '营业时间请电话确认',
    addressTip: '支持上门取车，到店地址请电话确认',
    servicePromise: '一次登记，长期守护'
  },

  // 自有服务器 API（当前生产模式）。留空则回退到微信云开发/本地模式。
  apiBaseUrl: 'https://car01.zhsk-ai.com',

  // 微信云开发环境 ID。apiBaseUrl 为空且填入此项时使用云开发。
  cloudEnv: '',

  // 商家后台初始密码。上线前请修改，并与服务器 /etc/chunlai-auto.env 的 ADMIN_PIN 同步。
  adminPin: '606670',

  // 微信公众平台「订阅消息」模板 ID。留空时，前端不申请订阅，改为小程序内提醒 + 电话提醒。
  subscribeTemplateId: '',

  // 到期前多少天开始在小程序内提示。
  reminderDaysAhead: 30
}
