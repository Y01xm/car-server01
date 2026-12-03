const config = require('./config')

App({
  globalData: {
    config: config,
    scene: '',
    cloudEnabled: false
  },

  onLaunch(options) {
    const query = (options && options.query) || {}
    if (query.scene) {
      try {
        this.globalData.scene = decodeURIComponent(query.scene)
      } catch (error) {
        this.globalData.scene = String(query.scene)
      }
    }

    if (config.cloudEnv) {
      if (wx.cloud) {
        wx.cloud.init({
          env: config.cloudEnv,
          traceUser: true
        })
        this.globalData.cloudEnabled = true
      } else {
        console.warn('当前基础库不支持云开发，已回退到本地模式')
      }
    }

    this.checkUpdate()
  },

  checkUpdate() {
    if (!wx.getUpdateManager) return
    const updateManager = wx.getUpdateManager()
    updateManager.onUpdateReady(() => {
      wx.showModal({
        title: '发现新版本',
        content: '新版本已准备好，是否立即重启使用？',
        confirmText: '立即重启',
        success: (res) => {
          if (res.confirm) updateManager.applyUpdate()
        }
      })
    })
  }
})
