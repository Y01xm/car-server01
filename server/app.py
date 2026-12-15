#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
春来汽车服务 API
零第三方依赖，兼容 Python 3.6+，由 gunicorn 承载。
"""

import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import sqlite3
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, quote, unquote, urlparse
from urllib.request import Request, urlopen

APP_VERSION = '1.2.2'

APP_ID = os.environ.get('WX_APPID', '').strip()
APP_SECRET = os.environ.get('WX_SECRET', '').strip()
ADMIN_PIN = os.environ.get('ADMIN_PIN', '606670')
ADMIN_OPENIDS = [x.strip() for x in os.environ.get('ADMIN_OPENIDS', '').split(',') if x.strip()]
DB_PATH = os.environ.get('DB_PATH', '/var/lib/chunlai-auto/records.db')
ALLOW_DEV_LOGIN = os.environ.get('ALLOW_DEV_LOGIN', '0') == '1'
SUBSCRIBE_TEMPLATE_ID = os.environ.get('SUBSCRIBE_TEMPLATE_ID', '').strip()
MINIPROGRAM_STATE = os.environ.get('MINIPROGRAM_STATE', 'formal').strip()
CRON_TOKEN = os.environ.get('CRON_TOKEN', '').strip()
WECOM_WEBHOOK_URL = os.environ.get('WECOM_WEBHOOK_URL', '').strip()

_token_cache = {'token': '', 'expires_at': 0}

DEFAULT_SERVICES = [
    {
        'id': 'inspection', 'name': '车辆年检', 'short': '年检', 'char': '检', 'tone': 'amber',
        'description': '车辆年检代办',
        'detail': '六年免检标申领、上线检测代办、年检到期提醒。',
        'points': ['年检到期提前提醒', '代排队、代上线检测'],
        'reminder': 1, 'price_text': '按车型报价', 'sort': 1
    },
    {
        'id': 'maintenance', 'name': '车辆维保', 'short': '维保', 'char': '养', 'tone': 'green',
        'description': '保养、维修、轮胎刹车',
        'detail': '常规保养、易损件更换、轮胎与刹车检查。',
        'points': ['保养 / 维修 / 轮胎刹车', '服务记录长期留存'],
        'reminder': 1, 'price_text': '到店报价', 'sort': 2
    },
    {
        'id': 'trade', 'name': '车辆买卖', 'short': '买卖', 'char': '卖', 'tone': 'blue',
        'description': '收车估价、代卖寄售',
        'detail': '免费评估车况，支持直接收车或寄售代卖。',
        'points': ['免费车况评估', '收车 / 寄售两种方式'],
        'reminder': 0, 'price_text': '免费估价', 'sort': 3
    },
    {
        'id': 'vehicle-license', 'name': '车辆上牌', 'short': '上牌', 'char': '牌', 'tone': 'cyan',
        'description': '新车上牌代办',
        'detail': '代办新车上牌，材料与流程一次说清。',
        'points': ['新车上牌', '材料协助'],
        'reminder': 0, 'price_text': '按车型报价', 'sort': 4
    },
    {
        'id': 'vehicle-transfer', 'name': '车辆过户', 'short': '过户', 'char': '过', 'tone': 'purple',
        'description': '二手车过户、提档迁出',
        'detail': '代办二手车过户、提档迁出。',
        'points': ['二手车过户', '提档迁出'],
        'reminder': 0, 'price_text': '按车型报价', 'sort': 5
    },
    {
        'id': 'insurance', 'name': '车辆保险', 'short': '保险', 'char': '保', 'tone': 'teal',
        'description': '车险咨询与续保',
        'detail': '车险咨询、续保协助，具体方案电话沟通。',
        'points': ['车险咨询', '续保协助'],
        'reminder': 0, 'price_text': '电话咨询', 'sort': 6
    },
    {
        'id': 'scrap', 'name': '车辆报废', 'short': '报废', 'char': '废', 'tone': 'slate',
        'description': '报废注销、残值结算',
        'detail': '协助办理车辆报废、注销登记与残值结算。',
        'points': ['报废注销一站代办', '残值结算'],
        'reminder': 0, 'price_text': '电话咨询', 'sort': 7
    },
    {
        'id': 'rental', 'name': '车辆租赁', 'short': '租赁', 'char': '租', 'tone': 'brown',
        'description': '单位用车租赁',
        'detail': '单位用车短期、长期租赁，车型与价格电话确认。',
        'points': ['短期租赁', '长期租赁'],
        'reminder': 0, 'price_text': '电话咨询', 'sort': 8
    },
    {
        'id': 'driving', 'name': '长途代驾', 'short': '代驾', 'char': '驾', 'tone': 'orange',
        'description': '长途代驾服务',
        'detail': '长途代驾，出发地与目的地电话确认。',
        'points': ['长途代驾', '按行程报价'],
        'reminder': 0, 'price_text': '电话咨询', 'sort': 9
    },
    {
        'id': 'delivery', 'name': '异地送车', 'short': '送车', 'char': '送', 'tone': 'red',
        'description': '异地送车服务',
        'detail': '异地送车，路线、时间与费用电话确认。',
        'points': ['异地送车', '按路线报价'],
        'reminder': 0, 'price_text': '电话咨询', 'sort': 10
    }
]

SERVICE_TONES = ['amber', 'green', 'blue', 'slate', 'cyan', 'purple', 'red', 'brown', 'teal', 'orange']

DEFAULT_CATEGORIES = [
    {'id': 'oil', 'name': '油液养护', 'sort': 1, 'enabled': True},
    {'id': 'clean', 'name': '清洁美容', 'sort': 2, 'enabled': True},
    {'id': 'interior', 'name': '内饰舒适', 'sort': 3, 'enabled': True},
    {'id': 'electronics', 'name': '车载电子', 'sort': 4, 'enabled': True}
]

DEFAULT_PRODUCTS = [
    {'id': 'oil-5w30', 'name': '全合成机油 5W-30', 'categoryId': 'oil', 'spec': '4L / SN 级', 'price': 268, 'unit': '桶', 'char': '油', 'tone': 'amber', 'tag': '保养必备', 'desc': '适合日常通勤与长途行驶。', 'sort': 1, 'enabled': True},
    {'id': 'coolant', 'name': '防冻液 -25℃', 'categoryId': 'oil', 'spec': '4L / 红色', 'price': 89, 'unit': '桶', 'char': '水', 'tone': 'blue', 'tag': '', 'desc': '防冻、防沸、防腐蚀。', 'sort': 2, 'enabled': True},
    {'id': 'glass-water', 'name': '四季玻璃水', 'categoryId': 'oil', 'spec': '2L / 0℃', 'price': 15, 'unit': '瓶', 'char': '玻', 'tone': 'cyan', 'tag': '常备', 'desc': '清洁虫胶、油膜与灰尘。', 'sort': 3, 'enabled': True},
    {'id': 'fuel-cleaner', 'name': '燃油系统清洁剂', 'categoryId': 'oil', 'spec': '100ml / 瓶', 'price': 39, 'unit': '瓶', 'char': '燃', 'tone': 'red', 'tag': '', 'desc': '帮助清洁喷油嘴与燃烧室积碳。', 'sort': 4, 'enabled': True},
    {'id': 'floor-mat', 'name': '全包围汽车脚垫', 'categoryId': 'interior', 'spec': '专车定制 / 一套', 'price': 299, 'unit': '套', 'char': '垫', 'tone': 'brown', 'tag': '可定制', 'desc': '按车型开版，防水易打理。', 'sort': 5, 'enabled': True},
    {'id': 'neck-pillow', 'name': '记忆棉车载头枕', 'categoryId': 'interior', 'spec': '一对装 / 米灰', 'price': 69, 'unit': '对', 'char': '枕', 'tone': 'purple', 'tag': '', 'desc': '慢回弹记忆棉，支撑颈部。', 'sort': 6, 'enabled': True},
    {'id': 'vacuum', 'name': '无线车载吸尘器', 'categoryId': 'electronics', 'spec': '大吸力 / 无线', 'price': 129, 'unit': '台', 'char': '吸', 'tone': 'teal', 'tag': '热卖', 'desc': '清理座椅缝隙与后备箱灰尘。', 'sort': 7, 'enabled': True},
    {'id': 'dashcam', 'name': '2K 行车记录仪', 'categoryId': 'electronics', 'spec': '前后双录 / 64G', 'price': 399, 'unit': '台', 'char': '录', 'tone': 'slate', 'tag': '包安装', 'desc': '前后双镜头，到店包安装。', 'sort': 8, 'enabled': True},
    {'id': 'wax', 'name': '划痕修复研磨蜡', 'categoryId': 'clean', 'spec': '200g / 瓶', 'price': 59, 'unit': '瓶', 'char': '蜡', 'tone': 'orange', 'tag': '', 'desc': '针对轻微太阳纹与浅表划痕。', 'sort': 9, 'enabled': True},
    {'id': 'wheel-cleaner', 'name': '轮毂清洁剂', 'categoryId': 'clean', 'spec': '500ml / 瓶', 'price': 45, 'unit': '瓶', 'char': '洁', 'tone': 'green', 'tag': '', 'desc': '分解刹车粉尘与油污。', 'sort': 10, 'enabled': True}
]

PRODUCTS = {
    'oil-5w30': {'name': '全合成机油 5W-30', 'spec': '4L / SN 级', 'price': 268},
    'coolant': {'name': '防冻液 -25℃', 'spec': '4L / 红色', 'price': 89},
    'glass-water': {'name': '四季玻璃水', 'spec': '2L / 0℃', 'price': 15},
    'fuel-cleaner': {'name': '燃油系统清洁剂', 'spec': '100ml / 瓶', 'price': 39},
    'floor-mat': {'name': '全包围汽车脚垫', 'spec': '专车定制 / 一套', 'price': 299},
    'neck-pillow': {'name': '记忆棉车载头枕', 'spec': '一对装 / 米灰', 'price': 69},
    'vacuum': {'name': '无线车载吸尘器', 'spec': '大吸力 / 无线', 'price': 129},
    'dashcam': {'name': '2K 行车记录仪', 'spec': '前后双录 / 64G', 'price': 399},
    'wax': {'name': '划痕修复研磨蜡', 'spec': '200g / 瓶', 'price': 59},
    'wheel-cleaner': {'name': '轮毂清洁剂', 'spec': '500ml / 瓶', 'price': 45}
}

STATUSES = ['pending', 'confirmed', 'done', 'cancelled']
REMINDER_STATUSES = ['pending', 'notified', 'none']

PHONE_RE = re.compile(r'^1[3-9]\d{9}$')
DATE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
ID_RE = re.compile(r'^[A-Za-z0-9_-]{1,64}$')

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
log = logging.getLogger('chunlai')

_attempts = {}
_attempts_lock = None


def now_ms():
    return int(time.time() * 1000)


def get_lock():
    global _attempts_lock
    if _attempts_lock is None:
        import threading
        _attempts_lock = threading.Lock()
    return _attempts_lock


class ApiError(Exception):
    def __init__(self, status, message):
        Exception.__init__(self, message)
        self.status = status
        self.message = message


def db_connect():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA busy_timeout=5000')
    return conn


def init_db():
    directory = os.path.dirname(DB_PATH)
    if directory and not os.path.isdir(directory):
        os.makedirs(directory, exist_ok=True)
    conn = db_connect()
    try:
        conn.execute('PRAGMA journal_mode=WAL')
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS records (
                id TEXT PRIMARY KEY,
                owner_openid TEXT NOT NULL,
                type TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                next_due_date TEXT NOT NULL DEFAULT '',
                reminder_enabled INTEGER NOT NULL DEFAULT 0,
                reminder_status TEXT NOT NULL DEFAULT 'none',
                payload TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_records_owner_created
                ON records(owner_openid, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_records_created
                ON records(created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_records_due
                ON records(reminder_enabled, reminder_status, next_due_date);

            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                openid TEXT NOT NULL,
                role TEXT NOT NULL,
                expires_at INTEGER NOT NULL,
                created_at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

            CREATE TABLE IF NOT EXISTS services (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                short TEXT NOT NULL DEFAULT '',
                char TEXT NOT NULL DEFAULT '服',
                tone TEXT NOT NULL DEFAULT 'slate',
                description TEXT NOT NULL DEFAULT '',
                detail TEXT NOT NULL DEFAULT '',
                points TEXT NOT NULL DEFAULT '[]',
                reminder INTEGER NOT NULL DEFAULT 0,
                price_text TEXT NOT NULL DEFAULT '电话咨询',
                sort INTEGER NOT NULL DEFAULT 0,
                enabled INTEGER NOT NULL DEFAULT 1,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS app_meta (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )
        version_row = conn.execute(
            "SELECT value FROM app_meta WHERE key = 'services_version'"
        ).fetchone()
        if not version_row or version_row['value'] != '2':
            for item in DEFAULT_SERVICES:
                conn.execute(
                    """INSERT OR REPLACE INTO services
                       (id, name, short, char, tone, description, detail, points,
                        reminder, price_text, sort, enabled, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)""",
                    (
                        item['id'], item['name'], item['short'], item['char'], item['tone'],
                        item['description'], item['detail'],
                        json.dumps(item['points'], ensure_ascii=False),
                        1 if item['reminder'] else 0, item['price_text'], item['sort'],
                        now_ms(), now_ms()
                    )
                )
            conn.execute("UPDATE services SET enabled = 0 WHERE id = 'license'")
            conn.execute(
                "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('services_version', '2')"
            )
        catalog_row = conn.execute(
            "SELECT value FROM app_meta WHERE key = 'catalog_v1'"
        ).fetchone()
        if not catalog_row:
            conn.execute(
                "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('catalog_v1', ?)",
                (json.dumps({'categories': DEFAULT_CATEGORIES, 'products': DEFAULT_PRODUCTS}, ensure_ascii=False),)
            )
        conn.commit()
    finally:
        conn.close()


def clean_string(value, max_len):
    return str(value or '').strip()[:max_len]


def is_date(value):
    if not DATE_RE.match(str(value or '')):
        return False
    try:
        time.strptime(str(value), '%Y-%m-%d')
        return True
    except ValueError:
        return False


def valid_type(value):
    return 'product' if value == 'product' else 'service'


def make_record_id(prefix):
    stamp = base36(now_ms())[-7:]
    return (prefix + stamp + secrets.token_hex(3).upper())[:32]


def base36(number):
    chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    result = ''
    while number:
        number, rem = divmod(number, 36)
        result = chars[rem] + result
    return result or '0'


def row_to_service(row):
    try:
        points = json.loads(row['points'] or '[]')
    except (TypeError, ValueError):
        points = []
    return {
        'id': row['id'],
        'key': row['id'],
        'name': row['name'],
        'short': row['short'],
        'char': row['char'],
        'tone': row['tone'],
        'desc': row['description'],
        'description': row['description'],
        'detail': row['detail'],
        'points': points,
        'reminder': bool(row['reminder']),
        'priceText': row['price_text'],
        'price_text': row['price_text'],
        'sort': row['sort'],
        'enabled': bool(row['enabled'])
    }


def list_services(include_disabled=False):
    conn = db_connect()
    try:
        sql = 'SELECT * FROM services'
        if not include_disabled:
            sql += ' WHERE enabled = 1'
        sql += ' ORDER BY sort ASC, created_at ASC'
        return [row_to_service(row) for row in conn.execute(sql).fetchall()]
    finally:
        conn.close()


def load_catalog():
    conn = db_connect()
    try:
        row = conn.execute("SELECT value FROM app_meta WHERE key = 'catalog_v1'").fetchone()
        if not row:
            return {'categories': DEFAULT_CATEGORIES, 'products': DEFAULT_PRODUCTS}
        return json.loads(row['value'])
    except (TypeError, ValueError):
        return {'categories': DEFAULT_CATEGORIES, 'products': DEFAULT_PRODUCTS}
    finally:
        conn.close()


def public_catalog():
    catalog = load_catalog()
    categories = [c for c in catalog.get('categories', []) if c.get('enabled', True)]
    cat_map = {c['id']: c['name'] for c in categories}
    products = []
    for item in catalog.get('products', []):
        if not item.get('enabled', True):
            continue
        if item.get('categoryId') not in cat_map:
            continue
        product = dict(item)
        product['category'] = cat_map[item['categoryId']]
        products.append(product)
    products.sort(key=lambda x: (int(x.get('sort', 0)), x.get('name', '')))
    return {'categories': categories, 'products': products}


def save_catalog(data):
    if not isinstance(data, dict):
        raise ApiError(400, '数据格式不正确')
    categories = data.get('categories')
    products = data.get('products')
    if not isinstance(categories, list) or not isinstance(products, list):
        raise ApiError(400, '分类或用品格式不正确')
    clean_categories = []
    for index, item in enumerate(categories):
        if not isinstance(item, dict):
            continue
        cid = clean_string(item.get('id'), 40) or 'cat' + secrets.token_hex(3)
        name = clean_string(item.get('name'), 20)
        if not name:
            continue
        clean_categories.append({
            'id': cid,
            'name': name,
            'sort': int(item.get('sort') or index + 1),
            'enabled': bool(item.get('enabled', True))
        })
    cat_ids = {c['id'] for c in clean_categories}
    clean_products = []
    for index, item in enumerate(products):
        if not isinstance(item, dict):
            continue
        pid = clean_string(item.get('id'), 40) or 'p' + secrets.token_hex(4)
        name = clean_string(item.get('name'), 60)
        category_id = clean_string(item.get('categoryId'), 40)
        if not name or category_id not in cat_ids:
            continue
        try:
            price = max(0, int(item.get('price') or 0))
        except (TypeError, ValueError):
            price = 0
        clean_products.append({
            'id': pid,
            'name': name,
            'categoryId': category_id,
            'spec': clean_string(item.get('spec'), 60),
            'price': price,
            'unit': clean_string(item.get('unit'), 10) or '件',
            'char': clean_string(item.get('char'), 2) or name[:1],
            'tone': clean_string(item.get('tone'), 20) or 'slate',
            'tag': clean_string(item.get('tag'), 10),
            'desc': clean_string(item.get('desc'), 200),
            'sort': int(item.get('sort') or index + 1),
            'enabled': bool(item.get('enabled', True))
        })
    catalog = {'categories': clean_categories, 'products': clean_products}
    conn = db_connect()
    try:
        conn.execute(
            "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('catalog_v1', ?)",
            (json.dumps(catalog, ensure_ascii=False),)
        )
        conn.commit()
    finally:
        conn.close()
    return catalog


def get_catalog_product(product_id):
    for item in load_catalog().get('products', []):
        if item.get('id') == product_id and item.get('enabled', True):
            return item
    return None


def get_service_row(service_id):
    if not service_id:
        return None
    conn = db_connect()
    try:
        return conn.execute('SELECT * FROM services WHERE id = ?', (service_id,)).fetchone()
    finally:
        conn.close()


def validate_service_payload(data, existing=None):
    if existing is not None and not isinstance(existing, dict):
        existing = dict(existing)
    base = existing or {}
    base_points = base.get('points', [])
    if isinstance(base_points, str):
        try:
            base_points = json.loads(base_points)
        except (TypeError, ValueError):
            base_points = []
    name = clean_string(data.get('name', base.get('name')), 20)
    short = clean_string(data.get('short', base.get('short')), 6)
    char = clean_string(data.get('char', base.get('char')), 2) or '服'
    tone = clean_string(data.get('tone', base.get('tone')), 20) or 'slate'
    description = clean_string(data.get('desc', data.get('description', base.get('description'))), 120)
    detail = clean_string(data.get('detail', base.get('detail')), 600)
    price_text = clean_string(data.get('priceText', data.get('price_text', base.get('price_text'))), 40)
    points = data.get('points', base_points)
    reminder = data.get('reminder', base.get('reminder', False))
    enabled = data.get('enabled', base.get('enabled', True))
    try:
        sort = int(data.get('sort', base.get('sort', 0)))
    except (TypeError, ValueError):
        sort = 0

    if len(name) < 2:
        raise ApiError(400, '服务名称至少 2 个字')
    if not short:
        short = name[:2]
    if tone not in SERVICE_TONES:
        tone = 'slate'
    if not isinstance(points, list):
        points = []
    points = [clean_string(item, 40) for item in points if clean_string(item, 40)][:10]
    if not price_text:
        price_text = '电话咨询'

    return {
        'name': name,
        'short': short,
        'char': char,
        'tone': tone,
        'description': description,
        'detail': detail,
        'points': points,
        'reminder': 1 if reminder else 0,
        'price_text': price_text,
        'sort': sort,
        'enabled': 1 if enabled else 0
    }


def create_service(data):
    payload = validate_service_payload(data)
    service_id = clean_string(data.get('key'), 32).lower()
    if not service_id:
        service_id = 'svc' + base36(now_ms())[-6].lower() + secrets.token_hex(2)
    if not re.match(r'^[a-z][a-z0-9_-]{1,31}$', service_id):
        raise ApiError(400, '服务标识只能使用小写字母、数字、- 和 _')
    if get_service_row(service_id):
        raise ApiError(400, '服务标识已存在，请换一个')
    now = now_ms()
    conn = db_connect()
    try:
        conn.execute(
            """INSERT INTO services
               (id, name, short, char, tone, description, detail, points,
                reminder, price_text, sort, enabled, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                service_id, payload['name'], payload['short'], payload['char'], payload['tone'],
                payload['description'], payload['detail'],
                json.dumps(payload['points'], ensure_ascii=False),
                payload['reminder'], payload['price_text'], payload['sort'],
                payload['enabled'], now, now
            )
        )
        conn.commit()
        row = conn.execute('SELECT * FROM services WHERE id = ?', (service_id,)).fetchone()
        return row_to_service(row)
    finally:
        conn.close()


def update_service(service_id, data):
    row = get_service_row(service_id)
    if not row:
        raise ApiError(404, '服务不存在')
    payload = validate_service_payload(data, row)
    conn = db_connect()
    try:
        conn.execute(
            """UPDATE services SET name = ?, short = ?, char = ?, tone = ?,
               description = ?, detail = ?, points = ?, reminder = ?,
               price_text = ?, sort = ?, enabled = ?, updated_at = ?
               WHERE id = ?""",
            (
                payload['name'], payload['short'], payload['char'], payload['tone'],
                payload['description'], payload['detail'],
                json.dumps(payload['points'], ensure_ascii=False),
                payload['reminder'], payload['price_text'], payload['sort'],
                payload['enabled'], now_ms(), service_id
            )
        )
        conn.commit()
        updated = conn.execute('SELECT * FROM services WHERE id = ?', (service_id,)).fetchone()
        return row_to_service(updated)
    finally:
        conn.close()


def disable_service(service_id):
    row = get_service_row(service_id)
    if not row:
        raise ApiError(404, '服务不存在')
    conn = db_connect()
    try:
        conn.execute(
            'UPDATE services SET enabled = 0, updated_at = ? WHERE id = ?',
            (now_ms(), service_id)
        )
        conn.commit()
    finally:
        conn.close()
    return {'id': service_id, 'enabled': False}


def build_record(data, openid):
    record_type = valid_type(data.get('type'))
    customer_name = clean_string(data.get('customerName'), 20)
    phone = clean_string(data.get('phone'), 20)

    if len(customer_name) < 2:
        raise ApiError(400, '请填写姓名')
    if not PHONE_RE.match(phone):
        raise ApiError(400, '手机号格式不正确')

    record = {
        'type': record_type,
        'customerName': customer_name,
        'phone': phone,
        'remark': clean_string(data.get('remark'), 300),
        'status': 'pending',
        'createdAt': now_ms(),
        'updatedAt': now_ms(),
        'reminderEnabled': False,
        'reminderStatus': 'none',
        'nextDueDate': ''
    }

    if record_type == 'service':
        requested_type = str(data.get('serviceType') or '')
        service_row = get_service_row(requested_type)
        if not service_row or not service_row['enabled']:
            raise ApiError(400, '服务项目不存在，请刷新后重试')
        record.update({
            'serviceType': service_row['id'],
            'serviceName': service_row['name'],
            'vehiclePlate': clean_string(data.get('vehiclePlate'), 12).upper(),
            'vehicleModel': clean_string(data.get('vehicleModel'), 30),
            'mileage': clean_string(data.get('mileage'), 10),
            'pickupMode': 'pickup',
            'pickupModeText': '上门取车',
            'pickupAddress': clean_string(data.get('pickupAddress'), 100),
            'appointmentDate': clean_string(data.get('appointmentDate'), 10),
            'reminderEnabled': bool(data.get('reminderEnabled') and service_row['reminder'])
        })
        if len(record['vehiclePlate']) < 5:
            raise ApiError(400, '请填写完整的车牌号')
        if len(record['pickupAddress']) < 5:
            raise ApiError(400, '请填写取车地址')
        if not is_date(record['appointmentDate']):
            raise ApiError(400, '请选择预约日期')
        if record['reminderEnabled']:
            record['reminderStatus'] = 'pending'
    else:
        product_id = clean_string(data.get('productId'), 40)
        product = get_catalog_product(product_id)
        if not product:
            raise ApiError(400, '商品不存在，请刷新后重试')
        try:
            qty = int(data.get('qty') or 1)
        except (TypeError, ValueError):
            qty = 1
        qty = max(1, min(99, qty))
        pickup_mode = 'delivery' if data.get('pickupMode') == 'delivery' else 'shop'
        record.update({
            'productId': product_id,
            'productName': product['name'],
            'productSpec': product['spec'],
            'productPrice': product['price'],
            'qty': qty,
            'amount': product['price'] * qty,
            'pickupMode': pickup_mode,
            'pickupModeText': '送上门' if pickup_mode == 'delivery' else '到店自取',
            'address': clean_string(data.get('address'), 100)
        })
        if pickup_mode == 'delivery' and len(record['address']) < 5:
            raise ApiError(400, '请填写收货地址')

    record['id'] = make_record_id('P' if record_type == 'product' else 'S')
    record['ownerOpenid'] = openid
    return record


def insert_record(record):
    payload = json.dumps(record, ensure_ascii=False, separators=(',', ':'))
    conn = db_connect()
    try:
        conn.execute(
            """INSERT INTO records
               (id, owner_openid, type, status, created_at, updated_at,
                next_due_date, reminder_enabled, reminder_status, payload)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                record['id'], record['ownerOpenid'], record['type'], record['status'],
                record['createdAt'], record['updatedAt'], record.get('nextDueDate', ''),
                1 if record.get('reminderEnabled') else 0, record.get('reminderStatus', 'none'),
                payload
            )
        )
        conn.commit()
    finally:
        conn.close()
    return record


def wecom_content(record):
    lines = ['【春来汽车服务】新订单']
    if record.get('type') == 'service':
        lines.extend([
            '类型：服务预约',
            '服务：' + str(record.get('serviceName') or ''),
            '客户：' + str(record.get('customerName') or ''),
            '手机：' + str(record.get('phone') or ''),
            '车牌：' + str(record.get('vehiclePlate') or ''),
            '车型：' + str(record.get('vehicleModel') or ''),
            '预约日期：' + str(record.get('appointmentDate') or ''),
            '取车地址：' + str(record.get('pickupAddress') or ''),
        ])
    else:
        lines.extend([
            '类型：用品留货',
            '商品：' + str(record.get('productName') or '') + ' × ' + str(record.get('qty') or 1),
            '规格：' + str(record.get('productSpec') or ''),
            '金额：¥' + str(record.get('amount') or 0),
            '客户：' + str(record.get('customerName') or ''),
            '手机：' + str(record.get('phone') or ''),
            '方式：' + str(record.get('pickupModeText') or ''),
            '地址：' + str(record.get('address') or ''),
        ])
    remark = str(record.get('remark') or '').strip()
    if remark:
        lines.append('备注：' + remark)
    lines.append('订单号：' + str(record.get('id') or ''))
    return '\n'.join(lines)


def notify_wecom(record):
    if not WECOM_WEBHOOK_URL:
        return
    try:
        payload = json.dumps({
            'msgtype': 'text',
            'text': {'content': wecom_content(record)}
        }, ensure_ascii=False).encode('utf-8')
        request = Request(
            WECOM_WEBHOOK_URL,
            data=payload,
            headers={'Content-Type': 'application/json; charset=utf-8'},
            method='POST'
        )
        with urlopen(request, timeout=4) as response:
            body = response.read().decode('utf-8', 'replace')
        try:
            result = json.loads(body)
        except ValueError:
            result = {}
        if result.get('errcode') not in (None, 0):
            log.warning('wecom notify failed: %s', body[:300])
    except Exception as error:
        log.warning('wecom notify error: %s', error)


def notify_wecom_async(record):
    if not WECOM_WEBHOOK_URL:
        return
    thread = threading.Thread(target=notify_wecom, args=(record,))
    thread.daemon = True
    thread.start()


def row_to_record(row):
    try:
        record = json.loads(row['payload'])
    except (TypeError, ValueError):
        record = {}
    record['id'] = row['id']
    record['type'] = row['type']
    record['status'] = row['status']
    record['createdAt'] = row['created_at']
    record['updatedAt'] = row['updated_at']
    record['nextDueDate'] = row['next_due_date']
    record['reminderEnabled'] = bool(row['reminder_enabled'])
    record['reminderStatus'] = row['reminder_status']
    record.pop('ownerOpenid', None)
    return record


def list_records(openid=None, limit=100):
    conn = db_connect()
    try:
        if openid:
            rows = conn.execute(
                'SELECT * FROM records WHERE owner_openid = ? ORDER BY created_at DESC LIMIT ?',
                (openid, limit)
            ).fetchall()
        else:
            rows = conn.execute(
                'SELECT * FROM records ORDER BY created_at DESC LIMIT ?',
                (limit,)
            ).fetchall()
        return [row_to_record(row) for row in rows]
    finally:
        conn.close()


def get_record(record_id):
    if not ID_RE.match(str(record_id or '')):
        raise ApiError(404, '记录不存在')
    conn = db_connect()
    try:
        row = conn.execute('SELECT * FROM records WHERE id = ?', (record_id,)).fetchone()
        return row_to_record(row) if row else None
    finally:
        conn.close()


def update_record(record_id, patch):
    record = get_record(record_id)
    if not record:
        raise ApiError(404, '记录不存在或已被删除')

    if 'status' in patch:
        status = patch['status']
        if status not in STATUSES:
            raise ApiError(400, '状态不正确')
        record['status'] = status
        if status == 'done' and not record.get('completedAt'):
            record['completedAt'] = now_ms()

    if 'nextDueDate' in patch:
        value = patch['nextDueDate']
        if value == '':
            record['nextDueDate'] = ''
        elif is_date(value):
            record['nextDueDate'] = value
        else:
            raise ApiError(400, '提醒日期格式不正确')

    if 'reminderEnabled' in patch:
        record['reminderEnabled'] = bool(patch['reminderEnabled'])

    if 'reminderStatus' in patch:
        if patch['reminderStatus'] not in REMINDER_STATUSES:
            raise ApiError(400, '提醒状态不正确')
        record['reminderStatus'] = patch['reminderStatus']

    if 'completedAt' in patch and isinstance(patch['completedAt'], (int, float)):
        record['completedAt'] = int(patch['completedAt'])

    if 'adminNote' in patch:
        record['adminNote'] = clean_string(patch['adminNote'], 300)

    if not record.get('reminderEnabled') or not record.get('nextDueDate'):
        record['reminderEnabled'] = False
        record['reminderStatus'] = 'none'
    elif record.get('reminderStatus') not in ('notified',):
        record['reminderStatus'] = 'pending'

    record['updatedAt'] = now_ms()
    payload = json.dumps(record, ensure_ascii=False, separators=(',', ':'))
    conn = db_connect()
    try:
        conn.execute(
            """UPDATE records SET status = ?, updated_at = ?, next_due_date = ?,
               reminder_enabled = ?, reminder_status = ?, payload = ?
               WHERE id = ?""",
            (
                record['status'], record['updatedAt'], record.get('nextDueDate', ''),
                1 if record.get('reminderEnabled') else 0, record.get('reminderStatus', 'none'),
                payload, record_id
            )
        )
        conn.commit()
    finally:
        conn.close()
    record.pop('ownerOpenid', None)
    return record


def cancel_record(record_id, openid):
    record = get_record(record_id)
    if not record:
        raise ApiError(404, '记录不存在')
    conn = db_connect()
    try:
        row = conn.execute('SELECT owner_openid, status FROM records WHERE id = ?', (record_id,)).fetchone()
        if not row or row['owner_openid'] != openid:
            raise ApiError(403, '无权操作这条记录')
        if row['status'] != 'pending':
            raise ApiError(400, '当前状态不可取消，请联系门店')
        record['status'] = 'cancelled'
        record['updatedAt'] = now_ms()
        payload = json.dumps(record, ensure_ascii=False, separators=(',', ':'))
        conn.execute(
            'UPDATE records SET status = ?, updated_at = ?, payload = ? WHERE id = ?',
            (record['status'], record['updatedAt'], payload, record_id)
        )
        conn.commit()
    finally:
        conn.close()
    return record


def token_hash(token):
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


def create_session(openid, role='customer'):
    token = secrets.token_urlsafe(32)
    expires_at = now_ms() + (30 * 24 * 3600 * 1000 if role == 'customer' else 12 * 3600 * 1000)
    conn = db_connect()
    try:
        conn.execute(
            'INSERT INTO sessions (token_hash, openid, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
            (token_hash(token), openid, role, expires_at, now_ms())
        )
        conn.execute('DELETE FROM sessions WHERE expires_at < ?', (now_ms(),))
        conn.commit()
    finally:
        conn.close()
    return token, expires_at


def session_from_token(token):
    if not token:
        return None
    conn = db_connect()
    try:
        row = conn.execute(
            'SELECT openid, role, expires_at FROM sessions WHERE token_hash = ?',
            (token_hash(token),)
        ).fetchone()
        if not row:
            return None
        if row['expires_at'] < now_ms():
            return None
        return {'openid': row['openid'], 'role': row['role']}
    finally:
        conn.close()


def bearer_token(environ):
    auth = environ.get('HTTP_AUTHORIZATION', '')
    if auth.startswith('Bearer '):
        return auth[7:].strip()
    return ''


def require_customer(environ):
    session = session_from_token(bearer_token(environ))
    if not session or session['role'] != 'customer':
        raise ApiError(401, '登录已过期，请重新进入小程序')
    return session['openid']


def is_admin(environ):
    pin = environ.get('HTTP_X_ADMIN_PIN', '')
    if pin and hmac.compare_digest(str(pin), str(ADMIN_PIN)):
        return True
    session = session_from_token(bearer_token(environ))
    return bool(session and session.get('openid') in ADMIN_OPENIDS)


def require_admin(environ):
    if not is_admin(environ):
        raise ApiError(403, '密码不正确')


def client_ip(environ):
    forwarded = environ.get('HTTP_X_FORWARDED_FOR', '')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return environ.get('REMOTE_ADDR', 'unknown')


def allow_attempt(environ, bucket, limit, window_seconds):
    ip = client_ip(environ)
    key = bucket + ':' + ip
    now = time.time()
    lock = get_lock()
    with lock:
        items = _attempts.get(key, [])
        items = [t for t in items if t > now - window_seconds]
        if len(items) >= limit:
            _attempts[key] = items
            return False
        items.append(now)
        _attempts[key] = items
        if len(_attempts) > 5000:
            for stale in [k for k, v in _attempts.items() if not v or v[-1] < now - 3600]:
                _attempts.pop(stale, None)
    return True


def wechat_login(code):
    if not APP_ID or not APP_SECRET:
        raise ApiError(503, '服务器未配置微信登录参数')
    url = (
        'https://api.weixin.qq.com/sns/jscode2session?appid=' + quote(APP_ID) +
        '&secret=' + quote(APP_SECRET) + '&js_code=' + quote(code) + '&grant_type=authorization_code'
    )
    try:
        with urlopen(url, timeout=10) as response:
            data = json.loads(response.read().decode('utf-8'))
    except (URLError, HTTPError, ValueError) as error:
        log.warning('wechat login request failed: %s', error)
        raise ApiError(502, '微信登录服务暂时不可用，请稍后重试')
    if data.get('errcode'):
        log.warning('wechat login error: %s', data.get('errcode'))
        raise ApiError(401, '微信登录失败，请重新进入小程序')
    openid = data.get('openid')
    if not openid:
        raise ApiError(401, '微信登录失败，请重新进入小程序')
    return openid


def wechat_access_token():
    if not APP_ID or not APP_SECRET:
        raise ApiError(503, '服务器未配置微信参数')
    if _token_cache['token'] and _token_cache['expires_at'] > time.time() + 300:
        return _token_cache['token']
    url = (
        'https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=' +
        quote(APP_ID) + '&secret=' + quote(APP_SECRET)
    )
    try:
        with urlopen(url, timeout=10) as response:
            data = json.loads(response.read().decode('utf-8'))
    except (URLError, HTTPError, ValueError) as error:
        log.warning('access token request failed: %s', error)
        raise ApiError(502, '微信接口暂时不可用')
    token = data.get('access_token')
    if not token:
        log.warning('access token error: %s', data.get('errcode'))
        raise ApiError(502, '获取微信 access_token 失败')
    _token_cache['token'] = token
    _token_cache['expires_at'] = time.time() + int(data.get('expires_in') or 7200)
    return token


def format_cn(date_string):
    parts = str(date_string or '').split('-')
    if len(parts) != 3:
        return date_string
    try:
        return '%s年%d月%d日 09:00' % (parts[0], int(parts[1]), int(parts[2]))
    except ValueError:
        return date_string


def send_reminder(row):
    if not SUBSCRIBE_TEMPLATE_ID:
        return False
    record = row_to_record(row)
    openid = row['owner_openid']
    payload = {
        'touser': openid,
        'template_id': SUBSCRIBE_TEMPLATE_ID,
        'page': 'pages/reminders/index',
        'miniprogram_state': MINIPROGRAM_STATE,
        'lang': 'zh_CN',
        'data': {
            'thing1': {'value': str(record.get('serviceName') or '车辆服务')[:20]},
            'time2': {'value': format_cn(record.get('nextDueDate'))},
            'thing3': {'value': str(record.get('vehiclePlate') or '您的车辆')[:20]}
        }
    }
    body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    url = 'https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=' + quote(wechat_access_token())
    request = Request(url, data=body, headers={'Content-Type': 'application/json'})
    try:
        with urlopen(request, timeout=10) as response:
            result = json.loads(response.read().decode('utf-8'))
    except (URLError, HTTPError, ValueError) as error:
        log.warning('subscribe send failed for %s: %s', record.get('id'), error)
        return False
    if result.get('errcode'):
        log.warning('subscribe send error for %s: %s', record.get('id'), result.get('errcode'))
        return False
    return True


def run_reminders():
    if not SUBSCRIBE_TEMPLATE_ID:
        return {'ok': True, 'skipped': 'SUBSCRIBE_TEMPLATE_ID 未配置'}
    end_date = time.strftime('%Y-%m-%d', time.localtime(time.time() + 7 * 86400))
    conn = db_connect()
    try:
        rows = conn.execute(
            """SELECT * FROM records
               WHERE type = 'service' AND status = 'done'
                 AND reminder_enabled = 1 AND reminder_status = 'pending'
                 AND next_due_date >= '2000-01-01' AND next_due_date <= ?
               ORDER BY next_due_date ASC LIMIT 20""",
            (end_date,)
        ).fetchall()
    finally:
        conn.close()

    sent = 0
    failed = 0
    for row in rows:
        if send_reminder(row):
            conn = db_connect()
            try:
                conn.execute(
                    "UPDATE records SET reminder_status = 'notified', updated_at = ? WHERE id = ?",
                    (now_ms(), row['id'])
                )
                conn.commit()
            finally:
                conn.close()
            sent += 1
        else:
            failed += 1
    return {'ok': True, 'total': len(rows), 'sent': sent, 'failed': failed}


def read_json(environ):
    try:
        length = int(environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        length = 0
    if length > 1024 * 1024:
        raise ApiError(413, '请求内容过大')
    if length <= 0:
        return {}
    raw = environ['wsgi.input'].read(length)
    try:
        data = json.loads(raw.decode('utf-8'))
    except (ValueError, UnicodeDecodeError):
        raise ApiError(400, '请求格式不正确')
    if not isinstance(data, dict):
        raise ApiError(400, '请求格式不正确')
    return data


def json_response(start_response, status, payload):
    body = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    headers = [
        ('Content-Type', 'application/json; charset=utf-8'),
        ('Content-Length', str(len(body))),
        ('Cache-Control', 'no-store'),
        ('X-Content-Type-Options', 'nosniff'),
    ]
    if status == 401:
        headers.append(('WWW-Authenticate', 'Bearer'))
    start_response('%d %s' % (status, 'OK' if status < 400 else 'ERROR'), headers)
    return [body]


def ok(start_response, data=None):
    return json_response(start_response, 200, {'ok': True, 'data': data or {}})


def fail(start_response, status, message):
    return json_response(start_response, status, {'ok': False, 'message': message, 'retryable': status >= 500})


def dispatch(environ, start_response):
    method = environ.get('REQUEST_METHOD', 'GET').upper()
    path = environ.get('PATH_INFO', '/')

    if method == 'OPTIONS':
        start_response('204 No Content', [
            ('Access-Control-Allow-Origin', '*'),
            ('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS'),
            ('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Admin-Pin'),
            ('Content-Length', '0')
        ])
        return [b'']

    if path == '/api/health' and method == 'GET':
        conn = db_connect()
        try:
            conn.execute('SELECT 1').fetchone()
        finally:
            conn.close()
        return ok(start_response, {'service': 'chunlai-auto', 'version': APP_VERSION, 'time': now_ms()})

    if path == '/api/login' and method == 'POST':
        if not allow_attempt(environ, 'login', 20, 60):
            raise ApiError(429, '登录太频繁，请稍后再试')
        body = read_json(environ)
        code = clean_string(body.get('code'), 200)
        if not code and ALLOW_DEV_LOGIN and body.get('devOpenid'):
            openid = clean_string(body.get('devOpenid'), 100)
        elif not code:
            raise ApiError(400, '缺少登录凭证')
        else:
            openid = wechat_login(code)
        token, expires_at = create_session(openid, 'customer')
        return ok(start_response, {
            'token': token,
            'expiresAt': expires_at,
            'expiresIn': max(0, int((expires_at - now_ms()) / 1000))
        })

    if path == '/api/admin/login' and method == 'POST':
        if not allow_attempt(environ, 'admin_login', 10, 60):
            raise ApiError(429, '尝试太频繁，请稍后再试')
        body = read_json(environ)
        pin = clean_string(body.get('pin'), 100)
        if not hmac.compare_digest(pin, str(ADMIN_PIN)):
            raise ApiError(403, '密码不正确')
        return ok(start_response, {'admin': True})

    if path == '/api/services' and method == 'GET':
        return ok(start_response, {'list': list_services()})

    if path == '/api/catalog' and method == 'GET':
        return ok(start_response, public_catalog())

    if path == '/api/admin/catalog' and method == 'GET':
        require_admin(environ)
        return ok(start_response, load_catalog())

    if path == '/api/admin/catalog' and method in ('PUT', 'POST'):
        require_admin(environ)
        return ok(start_response, save_catalog(read_json(environ)))

    if path == '/api/admin/services' and method == 'GET':
        require_admin(environ)
        return ok(start_response, {'list': list_services(include_disabled=True)})

    if path == '/api/admin/services' and method == 'POST':
        require_admin(environ)
        service = create_service(read_json(environ))
        return ok(start_response, {'service': service})

    match = re.match(r'^/api/admin/services/([^/]+)$', path)
    if match and method in ('PUT', 'POST', 'PATCH'):
        require_admin(environ)
        service = update_service(unquote(match.group(1)), read_json(environ))
        return ok(start_response, {'service': service})

    if match and method == 'DELETE':
        require_admin(environ)
        return ok(start_response, {'service': disable_service(unquote(match.group(1)))})

    if path == '/api/records' and method == 'POST':
        openid = require_customer(environ)
        body = read_json(environ)
        if not allow_attempt(environ, 'submit', 30, 60):
            raise ApiError(429, '提交太频繁，请稍后再试')
        record = build_record(body, openid)
        insert_record(record)
        notify_wecom_async(record)
        record.pop('ownerOpenid', None)
        return ok(start_response, {'record': record})

    if path == '/api/records/mine' and method == 'GET':
        openid = require_customer(environ)
        return ok(start_response, {'list': list_records(openid=openid, limit=100)})

    match = re.match(r'^/api/records/([^/]+)/cancel$', path)
    if match and method == 'POST':
        openid = require_customer(environ)
        record = cancel_record(unquote(match.group(1)), openid)
        record.pop('ownerOpenid', None)
        return ok(start_response, {'record': record})

    if path == '/api/admin/records' and method == 'GET':
        require_admin(environ)
        return ok(start_response, {'list': list_records(limit=200)})

    match = re.match(r'^/api/admin/records/([^/]+)$', path)
    if match and method in ('PATCH', 'PUT', 'POST'):
        require_admin(environ)
        body = read_json(environ)
        patch = body.get('patch') if isinstance(body.get('patch'), dict) else body
        record = update_record(unquote(match.group(1)), patch)
        return ok(start_response, {'record': record})

    if path == '/api/internal/reminders/run' and method == 'POST':
        token = environ.get('HTTP_X_CRON_TOKEN', '')
        if not CRON_TOKEN or not hmac.compare_digest(str(token), CRON_TOKEN):
            raise ApiError(403, '无权执行')
        return ok(start_response, run_reminders())

    raise ApiError(404, '接口不存在')


def app(environ, start_response):
    try:
        return dispatch(environ, start_response)
    except ApiError as error:
        return fail(start_response, error.status, error.message)
    except Exception as error:
        log.exception('unhandled error: %s', error)
        return fail(start_response, 500, '服务异常，请稍后重试')


init_db()


if __name__ == '__main__':
    from wsgiref.simple_server import make_server
    port = int(os.environ.get('PORT', '18090'))
    log.info('starting development server on 127.0.0.1:%s', port)
    make_server('127.0.0.1', port, app).serve_forever()
