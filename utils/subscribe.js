const config = require('../config')

function isConfigured() {
  return !!config.subscribeTemplateId
}

function requestReminderSubscribe() {
  if (!isConfigured()) {
    return Promise.resolve({ status: 'not_configured' })
  }
  if (!wx.requestSubscribeMessage) {
    return Promise.resolve({ status: 'unsupported' })
  }

  return new Promise((resolve) => {
    wx.requestSubscribeMessage({
      tmplIds: [config.subscribeTemplateId],
      success(res) {
        const result = res[config.subscribeTemplateId]
        resolve({
          status: result === 'accept' ? 'accept' : 'reject',
          raw: res
        })
      },
      fail(error) {
        console.warn('[subscribe]', error)
        resolve({ status: 'fail', error: error })
      }
    })
  })
}

module.exports = {
  isConfigured,
  requestReminderSubscribe
}
