function pad(value) {
  return value < 10 ? `0${value}` : `${value}`
}

function toDate(input) {
  if (input instanceof Date) return new Date(input.getTime())
  if (typeof input === 'number') return new Date(input)
  if (typeof input === 'string') {
    const match = input.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    }
  }
  return new Date()
}

function formatDate(input) {
  const date = toDate(input)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function formatDateCN(input) {
  const date = toDate(input)
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`
}

function formatMonthDay(input) {
  const date = toDate(input)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

function formatDateTime(input) {
  const date = toDate(input)
  return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function today() {
  return formatDate(new Date())
}

function addDays(input, days) {
  const date = toDate(input)
  date.setDate(date.getDate() + days)
  return formatDate(date)
}

function addYears(input, years) {
  const date = toDate(input)
  const month = date.getMonth()
  const day = date.getDate()
  date.setFullYear(date.getFullYear() + years)
  // 2 月 29 日顺延到 2 月 28 日，避免日期溢出到 3 月。
  if (date.getMonth() !== month) {
    date.setDate(0)
  } else if (date.getDate() !== day) {
    date.setDate(0)
  }
  return formatDate(date)
}

function daysUntil(input) {
  const target = toDate(input)
  target.setHours(0, 0, 0, 0)
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - now.getTime()) / 86400000)
}

function dueInfo(input, warnDays) {
  if (!input) {
    return { days: null, text: '未设置提醒', short: '未设置', level: 'none', date: '' }
  }
  const days = daysUntil(input)
  const threshold = typeof warnDays === 'number' ? warnDays : 30
  let text = ''
  let short = ''
  let level = 'normal'

  if (days > 0) {
    text = `${days} 天后到期`
    short = `${days} 天`
    level = days <= threshold ? 'soon' : 'normal'
  } else if (days === 0) {
    text = '今天到期'
    short = '今天'
    level = 'soon'
  } else {
    text = `已到期 ${Math.abs(days)} 天`
    short = `逾期 ${Math.abs(days)} 天`
    level = 'overdue'
  }

  return {
    days,
    text,
    short,
    level,
    date: formatDate(input),
    dateCN: formatDateCN(input)
  }
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

module.exports = {
  formatDate,
  formatDateCN,
  formatMonthDay,
  formatDateTime,
  today,
  addDays,
  addYears,
  daysUntil,
  dueInfo,
  greeting
}
