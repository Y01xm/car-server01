const PRODUCTS = [
  {
    id: 'oil-5w30',
    name: '全合成机油 5W-30',
    cat: '油液养护',
    spec: '4L / SN 级',
    price: 268,
    unit: '桶',
    char: '油',
    tone: 'amber',
    tag: '保养必备',
    desc: '适合日常通勤与长途行驶，低温启动顺滑，高温抗衰减。到店可同步预约保养工时。',
    points: ['4L 装，覆盖多数家用车型', '全合成基础油，换油周期更长', '到店核验车型与用量后报价']
  },
  {
    id: 'coolant',
    name: '防冻液 -25℃',
    cat: '油液养护',
    spec: '4L / 红色',
    price: 89,
    unit: '桶',
    char: '水',
    tone: 'blue',
    tag: '',
    desc: '防冻、防沸、防腐蚀，适合冬季低温环境。更换前建议先检查冷却系统是否渗漏。',
    points: ['冰点 -25℃，四季通用', '4L 装，按车型用量添加', '可与保养服务一起预约']
  },
  {
    id: 'glass-water',
    name: '四季玻璃水',
    cat: '油液养护',
    spec: '2L / 0℃',
    price: 15,
    unit: '瓶',
    char: '玻',
    tone: 'cyan',
    tag: '常备',
    desc: '清洁虫胶、油膜与灰尘，不伤雨刮胶条。后备箱常备一瓶，跑高速更安心。',
    points: ['0℃ 配方，春夏秋适用', '2L 大容量', '到店可免费代加']
  },
  {
    id: 'fuel-cleaner',
    name: '燃油系统清洁剂',
    cat: '油液养护',
    spec: '100ml / 瓶',
    price: 39,
    unit: '瓶',
    char: '燃',
    tone: 'red',
    tag: '',
    desc: '帮助清洁喷油嘴与燃烧室积碳，改善怠速抖动。建议按保养周期使用。',
    points: ['加油前添加，使用方便', '适合里程数较高的车辆', '首次使用请咨询门店']
  },
  {
    id: 'floor-mat',
    name: '全包围汽车脚垫',
    cat: '内饰舒适',
    spec: '专车定制 / 一套',
    price: 299,
    unit: '套',
    char: '垫',
    tone: 'brown',
    tag: '可定制',
    desc: '按车型开版，贴合原车地毯，防水易打理。可到店选色、看样后再定。',
    points: ['专车专用，服帖不卡踏板', '双层结构，上层可拆洗', '下单后确认车型与颜色']
  },
  {
    id: 'neck-pillow',
    name: '记忆棉车载头枕',
    cat: '内饰舒适',
    spec: '一对装 / 米灰',
    price: 69,
    unit: '对',
    char: '枕',
    tone: 'purple',
    tag: '',
    desc: '慢回弹记忆棉，支撑颈部，长途驾驶更放松。套面可拆洗。',
    points: ['一对装，主副驾通用', '可调节绑带，安装简单', '米灰配色，耐看耐脏']
  },
  {
    id: 'vacuum',
    name: '无线车载吸尘器',
    cat: '车载电子',
    spec: '大吸力 / 无线',
    price: 129,
    unit: '台',
    char: '吸',
    tone: 'teal',
    tag: '热卖',
    desc: '清理座椅缝隙、脚垫碎屑与后备箱灰尘。无线手持，充满一次可用多次。',
    points: ['无线手持，车里家里都能用', '附扁嘴与毛刷吸头', 'Type-C 充电']
  },
  {
    id: 'dashcam',
    name: '2K 行车记录仪',
    cat: '车载电子',
    spec: '前后双录 / 64G',
    price: 399,
    unit: '台',
    char: '录',
    tone: 'slate',
    tag: '包安装',
    desc: '前后双镜头，夜间成像清晰。到店安装走暗线，不挡视线。',
    points: ['2K 前录 + 1080P 后录', '含 64G 存储卡', '门店包安装、包调试']
  },
  {
    id: 'wax',
    name: '划痕修复研磨蜡',
    cat: '清洁美容',
    spec: '200g / 瓶',
    price: 59,
    unit: '瓶',
    char: '蜡',
    tone: 'orange',
    tag: '',
    desc: '针对轻微太阳纹与浅表划痕，配合海绵手工打磨。深划痕建议先到店评估。',
    points: ['浅表划痕日常处理', '附打磨海绵', '深划痕 / 露底漆不建议自行处理']
  },
  {
    id: 'wheel-cleaner',
    name: '轮毂清洁剂',
    cat: '清洁美容',
    spec: '500ml / 瓶',
    price: 45,
    unit: '瓶',
    char: '洁',
    tone: 'green',
    tag: '',
    desc: '分解轮毂表面的刹车粉尘与油污，喷洗后清水冲净即可。',
    points: ['免拆洗，操作简单', '500ml 约可用 6–8 次', '铝制轮毂请先小面积试用']
  }
]

const CATEGORIES = ['全部', '油液养护', '清洁美容', '内饰舒适', '车载电子']

function getProduct(id) {
  return PRODUCTS.find((item) => item.id === id) || null
}

function setCatalog(categories, products) {
  const categoryNames = (categories || []).filter((item) => item.enabled !== false).map((item) => item.name)
  CATEGORIES.splice(0, CATEGORIES.length, '全部')
  categoryNames.forEach((name) => {
    if (name && CATEGORIES.indexOf(name) < 0) CATEGORIES.push(name)
  })
  if (Array.isArray(products)) {
    PRODUCTS.splice(0, PRODUCTS.length)
    products.forEach((item) => {
      PRODUCTS.push({
        id: item.id,
        name: item.name,
        cat: item.category || item.cat,
        categoryId: item.categoryId,
        spec: item.spec,
        price: Number(item.price || 0),
        unit: item.unit || '件',
        char: item.char || '用',
        tone: item.tone || 'slate',
        tag: item.tag || '',
        desc: item.desc || '',
        points: Array.isArray(item.points) ? item.points : []
      })
    })
  }
  return { categories: CATEGORIES, products: PRODUCTS }
}

module.exports = {
  PRODUCTS,
  CATEGORIES,
  getProduct,
  setCatalog
}
