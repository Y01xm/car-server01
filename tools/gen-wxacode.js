#!/usr/bin/env node
/**
 * 生成门店小程序码（正式上线后使用）。
 *
 * 用法：
 *   set WX_APPID=wx...
 *   set WX_SECRET=...
 *   node tools/gen-wxacode.js
 *
 * 可选参数：
 *   --page=pages/home/index
 *   --scene=shop
 *   --out=assets/shop-qrcode.jpg
 *   --env=release|trial|develop
 *
 * 注意：
 * 1. WX_SECRET 只放在本机环境变量里，不要写进代码或发给别人。
 * 2. 小程序需要先发布（或在开发者工具上传体验版），小程序码才能打开对应版本。
 * 3. scene 最长 32 个字符，进入首页后可通过 options.scene 读取。
 */
const https = require('https')
const fs = require('fs')
const path = require('path')

function parseArgs() {
  const args = {}
  process.argv.slice(2).forEach((item) => {
    const match = item.match(/^--([^=]+)=(.*)$/)
    if (match) args[match[1]] = match[2]
  })
  return args
}

function request(options, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
    })
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
        } catch (error) {
          reject(new Error('微信接口返回了非 JSON 内容'))
        }
      })
    }).on('error', reject)
  })
}

async function main() {
  const args = parseArgs()
  const appid = process.env.WX_APPID
  const secret = process.env.WX_SECRET
  const page = args.page || 'pages/home/index'
  const scene = args.scene || 'shop'
  const out = path.resolve(args.out || 'assets/shop-qrcode.jpg')
  const envVersion = args.env || 'release'

  if (!appid || !secret) {
    console.error('缺少 WX_APPID 或 WX_SECRET 环境变量。')
    console.error('PowerShell 示例：')
    console.error('  $env:WX_APPID="wx..."')
    console.error('  $env:WX_SECRET="..."')
    console.error('  node tools/gen-wxacode.js')
    process.exit(1)
  }
  if (scene.length > 32) {
    console.error('scene 最长 32 个字符')
    process.exit(1)
  }

  const tokenUrl = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(appid)}&secret=${encodeURIComponent(secret)}`
  const tokenRes = await getJson(tokenUrl)
  if (!tokenRes.access_token) {
    console.error('获取 access_token 失败：', tokenRes)
    process.exit(1)
  }

  const payload = JSON.stringify({
    scene: scene,
    page: page,
    check_path: false,
    env_version: envVersion,
    width: 1000,
    auto_color: false,
    line_color: { r: 217, g: 93, b: 57 },
    is_hyaline: false
  })

  const res = await request({
    hostname: 'api.weixin.qq.com',
    path: `/wxa/getwxacodeunlimit?access_token=${tokenRes.access_token}`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload)
    }
  }, payload)

  const contentType = String(res.headers['content-type'] || '')
  if (contentType.indexOf('application/json') >= 0 || res.body[0] === 0x7b) {
    let error
    try {
      error = JSON.parse(res.body.toString('utf8'))
    } catch (e) {
      error = { errmsg: res.body.toString('utf8').slice(0, 200) }
    }
    console.error('生成小程序码失败：', error)
    process.exit(1)
  }

  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, res.body)
  console.log(`小程序码已保存：${out}`)
  console.log(`落地页：${page}?scene=${scene}`)
  console.log('下一步：python tools/make_poster.py（把小程序码合成门店海报）')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
