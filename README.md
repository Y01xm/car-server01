# 春来汽车服务 · 微信小程序

根据 2026-12-02 微信沟通记录与手写需求整理实现的一站式汽车服务小程序。

当前版本：**v1.2.0**（2026-12-08）

- 品牌：春来汽车服务
- 服务理念：立足机关、服务机关
- 联系人：王春来　手机 `13905168282`　座机 `606670`
- 技术栈：微信原生小程序（WXML / WXSS / JS）+ Python API + SQLite，无第三方 UI 库
- 数据：正式版走自有服务器 `https://car01.zhsk-ai.com`；也保留本地演示模式
- 后端：`server/app.py`，Nginx + gunicorn，部署在 `47.93.254.179`

![界面预览](docs/preview.png)

## 一、已经实现的功能

| 模块 | 内容 |
| --- | --- |
| 扫码进入 | 首页支持小程序码 `scene` 参数；附小程序码生成脚本和门店海报脚本 |
| 汽车用品 | 10 件用品、分类、搜索、详情、留货登记（不在线支付） |
| 汽车服务 | 车辆年检、车辆维保、车辆买卖、车辆上牌、车辆过户、车辆保险、车辆报废、车辆租赁、长途代驾、异地送车 10 类预约 |
| 客户信息 | 姓名、手机号、车牌、车型、里程、取车地址、特别要求备注 |
| 年度提醒 | 年检/维保服务完成后，商家默认按 1 年设置下次到期日；客户在「我的 - 到期提醒」查看 |
| 微信通知 | 默认小程序内提醒；可选微信订阅消息（服务器每日 09:00 检查），未配置模板时用电话兜底 |
| 商家后台 | 密码登录、查看预约/留货、确认接单、完成服务、设置下次到期日、标记已提醒、服务项目增删改、复制数据 |
| 客户档案 | 自动记住最近一次提交的姓名与手机号，减少重复填写 |
| 服务记录 | 全部/服务预约/用品留货筛选、状态跟踪、取消待确认预约 |

> 根据沟通记录，本期**不做在线支付**，用品采用「提交留货 → 门店确认库存和价格 → 到店/配送」的方式；价格均为参考价。
>
> 后续要接真实微信支付，请看 **[docs/微信支付接入教程.md](docs/微信支付接入教程.md)**（当前只是教程，支付功能尚未实现）。

## 二、当前运行模式

打开微信开发者工具导入本文件夹，`project.config.json` 已配置：

- AppID：`wx481d196b031aa8cc`
- 数据接口：`https://car01.zhsk-ai.com`
- 商家后台：首页 → 我的 → 商家管理，初始密码 `606670`

`https://car01.zhsk-ai.com` 已加入微信 request 合法域名，开发者工具 `urlCheck` 已开启，登录与请求验证通过。

想切回本地演示：把 `config.js` 的 `apiBaseUrl` 改成空字符串，数据会重新保存在本机。

> **安全提醒**：AppSecret 和服务器 root 密码已经在聊天中出现过，**没有写进任何项目文件**。建议生成完物料后立即重置 AppSecret、修改服务器密码。不要把两者提交到代码仓库或发到客户群。

本地缓存键：

- `cls_server_token_v1`：服务器登录 token（正常使用）
- `cls_records_v1` / `cls_profile_v1` / `cls_admin_session_v1`：本地演示模式使用

## 三、正式数据模式（已部署）

正式链路：

```
小程序 wx.login
  → https://car01.zhsk-ai.com/api/login
  → 微信 jscode2session 换 openid
  → 签发 token
  → 预约/记录/后台接口
  → SQLite (/var/lib/chunlai-auto/records.db)
```

服务器、证书、数据库、定时任务、更新方式的完整说明见：

**[docs/服务器部署.md](docs/服务器部署.md)**

常用检查：

```bash
curl https://car01.zhsk-ai.com/api/health
systemctl status chunlai-auto
journalctl -u chunlai-auto -n 100 --no-pager
```

`cloudfunctions/` 目录仍保留，作为不使用自有服务器时的备选方案，当前不参与运行。

## 四、二维码 / 门店海报

小程序码不是前端能直接画出来的，需要用小程序 AppID + AppSecret 调微信接口生成。

```powershell
$env:WX_APPID="春来小程序 AppID"
$env:WX_SECRET="小程序 AppSecret"
node tools/gen-wxacode.js --page=pages/home/index --scene=shop --out=assets/shop-qrcode.jpg
python tools/make_poster.py
```

> 生成脚本需要本机有 Node.js 18+；海报脚本还需要 Python 3 + Pillow，并默认使用 Windows 的微软雅黑字体。不会影响小程序本身运行。

当前已经用 `wx481d196b031aa8cc` 生成好：

- `assets/shop-qrcode.jpg`：正式版小程序码
- `assets/shop-poster.png`：1080×1440 门店海报，可直接打印或发朋友圈

> 正式版小程序码要等小程序**发布上线后**才能被普通客户打开；如果扫码提示未发布，先完成上传、审核、发布，再重新生成一次即可。

![门店海报](assets/shop-poster.png)

客户扫码 / 在聊天里长按识别，会打开首页并带上 `scene=shop`。二维码生成、IP 白名单、体验版/正式版注意事项见 `docs/上线清单.md`。

## 五、订阅消息（可选）

不配置也能用：到期提醒会显示在小程序「我的 - 到期提醒」里，商家也可以电话提醒。

如果希望客户收到微信服务通知：

1. 微信公众平台 → 订阅消息 → 选一个包含「服务项目 / 到期时间 / 车牌号」的模板。
2. 模板 ID 同时填入：
   - `config.js` 的 `subscribeTemplateId`（客户端申请授权用）
   - 服务器 `/etc/chunlai-auto.env` 的 `SUBSCRIBE_TEMPLATE_ID`（发送用）
3. 检查 `server/app.py` 的 `send_reminder()`，`thing1 / time2 / thing3` 必须和模板字段完全一致。
4. 服务器环境变量 `MINIPROGRAM_STATE`：测试填 `developer` 或 `trial`，正式发布填 `formal`。
5. `/etc/cron.d/chunlai-reminder` 每天 09:00 触发；没配模板时自动跳过。

注意：微信订阅消息是「一次授权一次推送」。客户每次预约时授权一次；如果拒绝，不影响预约，仍可在小程序内看到提醒。

## 六、目录结构

```
├─ app.js / app.json / app.wxss        小程序入口与全局样式
├─ config.js                           品牌、API 地址、后台密码、订阅模板
├─ data/
│  ├─ products.js                      汽车用品数据
│  └─ services.js                      四大服务数据
├─ utils/
│  ├─ api.js                           服务器/云开发/本地三模式数据层
│  ├─ date.js                          日期与到期计算
│  └─ subscribe.js                     订阅消息授权
├─ server/
│  ├─ app.py                           Python API（登录、记录、后台、提醒）
│  ├─ chunlai.service                  systemd 服务
│  └─ nginx-car01-*.conf               Nginx 配置
├─ pages/
│  ├─ home/                            首页（扫码落地、板块、提醒）
│  ├─ products/                        用品列表
│  ├─ product-detail/                  用品详情
│  ├─ product-order/                   留货登记
│  ├─ services/                        服务介绍
│  ├─ booking/                         服务预约表单
│  ├─ success/                         提交成功
│  ├─ records/                         我的记录
│  ├─ reminders/                       到期提醒
│  ├─ mine/                            我的
│  ├─ admin/                           商家工作台
│  └─ admin-services/                  服务项目增删改
├─ cloudfunctions/                      备选：微信云开发版本（当前不启用）
├─ assets/                              图标、分享封面、二维码/海报输出
├─ tools/                               小程序码、海报、图标、测试脚本
└─ docs/                                需求对照、服务器部署、上线清单
```

## 七、核心数据字段

一条记录同时承载服务预约和用品留货，用 `type` 区分。

| 字段 | 说明 |
| --- | --- |
| `type` | `service` 服务 / `product` 用品 |
| `serviceType` | `inspection` / `maintenance` / `trade` / `scrap` |
| `status` | `pending` 待确认 / `confirmed` 已接单 / `done` 已完成 / `cancelled` 已取消 |
| `customerName` / `phone` | 客户姓名、手机号 |
| `vehiclePlate` / `vehicleModel` / `mileage` | 车辆信息 |
| `pickupMode` | `shop` 到店 / `pickup` 上门取车 |
| `pickupAddress` | 取车地址 |
| `appointmentDate` | 预约日期 |
| `remark` | 特别要求 |
| `productId` / `qty` / `amount` | 用品、数量、参考金额 |
| `nextDueDate` | 下次到期日（年检/维保完成后设置） |
| `reminderEnabled` / `reminderStatus` | 是否提醒 / `pending` 待提醒、`notified` 已提醒 |
| `ownerOpenid` | 服务器根据微信登录 openid 记录归属，只返回给本人 |

## 八、当前边界（先说明，避免误解）

- **数据已跨手机同步**：客户提交进入自有服务器，商家在另一台手机登录后台即可看到。
- **request 域名已配置**：`https://car01.zhsk-ai.com` 已加入微信 request 合法域名。
- **不做在线支付**：按沟通记录，本期是「提交需求 → 门店确认 → 到店/上门成交」。
- **商家新单推送未做**：客户提交后，商家打开「商家管理」即可看到；当前没有给商家发微信新单通知。小门店可每天定时查看，后续可加商家订阅消息或企业微信通知。
- **提醒不是短信/公众号**：默认小程序内提醒；订阅消息需客户每次授权，且要配置模板；电话是兜底。
- **列表上限**：客户记录单次最多 100 条，商家后台单次最多 200 条；数据量大后需要加分页。
- **价格为参考**：用品价格、服务报价口径需商家最终确认。

## 九、验证情况

- 微信开发者工具 2.02.0，新 AppID `wx481d196b031aa8cc` 编译通过，预览包约 256 KB。
- 自有服务器已部署：`https://car01.zhsk-ai.com/api/health` 返回正常，HTTPS 证书有效。
- request 合法域名已配置；`urlCheck: true` 下 `wx.login`、服务器 token 获取验证通过。
- 已跑通真实 `wx.login` → 服务器换 openid → 提交服务预约 → 成功页 → 商家后台看到记录。
- 已跑通服务器后台完成服务、设置下次到期日、客户到期提醒出现。
- 已生成正式版小程序码与门店海报（发布前扫码可能提示未发布）。
- 本地数据层测试：`node tools/test-local-api.js`；服务器 API 测试：`node server/test_api.js`。
- 订阅消息模板尚未配置，当前只用小程序内提醒 + 电话。

## 十、还需要确认/完成的内容

1. **品牌名**：当前用「春来汽车服务」，可改 `config.js`。
2. **地址/营业时间**：沟通记录里没有，当前统一提示「到店地址请电话确认」，没有编造地址。
3. **商品价格**：当前是参考价，需按门店实际进价/售价修改 `data/products.js`，并同步 `server/app.py` 的 `PRODUCTS`。
4. **后台密码**：`606670` 是初始值，上线前必须修改，并同步 `config.js` 与服务器 `/etc/chunlai-auto.env` 的 `ADMIN_PIN`。
5. **隐私协议**：收集姓名、电话、地址，发布前需在公众平台配置用户隐私保护指引。
6. **上传与发布**：代码尚未上传到微信后台，需要上传体验版 → 真机测试 → 提交审核 → 发布。
7. **确认 AppID 归属（重要）**：当前二维码中间是学校大门头像；查询接口还显示这个 AppID 已配置了 `97jindianzi.com`、地图等业务域名，**明显是一个正在使用的旧小程序**，不是空号。如果直接上传，会覆盖原小程序。请先确认这是春来专用 AppID，或换一个新注册的小程序；换好名称/头像后再重新生成二维码、海报。

需求逐条对照见 **[docs/需求对照.md](docs/需求对照.md)**，发布前检查见 **[docs/上线清单.md](docs/上线清单.md)**。

