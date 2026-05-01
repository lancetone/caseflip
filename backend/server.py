"""
CaseFlip Backend - 倒箱子价格监控服务
从优优有品和Steam Market爬取CS2武器箱价格
"""
import os
import sys
import json
import time
import logging
from datetime import datetime
from flask import Flask, jsonify, request
import requests
from playwright.sync_api import sync_playwright

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler('caseflip.log', encoding='utf-8')
    ]
)
logger = logging.getLogger(__name__)

app = Flask(__name__)

# ============ Steam API ============
STEAM_API_BASE = "https://steamcommunity.com/market/priceoverview/"
STEAM_APPID = "730"

def get_steam_price(hash_name: str) -> dict:
    """从Steam Market获取箱子价格"""
    url = f"{STEAM_API_BASE}?appid={STEAM_APPID}&currency=1&market_hash_name={requests.utils.quote(hash_name)}"
    try:
        resp = requests.get(url, timeout=10)
        data = resp.json()
        if data.get('success'):
            # Steam价格是美元，转换为CNY（近似用7.2汇率）
            steam_usd = data.get('lowest_price', '0').replace('$', '').replace(',', '')
            steam_median = data.get('median_price', '0').replace('$', '').replace(',', '')
            return {
                'success': True,
                'steam_lowest_usd': float(steam_usd),
                'steam_median_usd': float(steam_median),
                'steam_lowest_cny': round(float(steam_usd) * 7.2, 2),
                'steam_median_cny': round(float(steam_median) * 7.2, 2),
                'volume': data.get('volume', '0'),
                'last_updated': datetime.now().isoformat()
            }
        return {'success': False, 'error': 'Steam API返回失败'}
    except Exception as e:
        logger.error(f"Steam API错误: {e}")
        return {'success': False, 'error': str(e)}

# ============ 优优有品爬虫 ============
YOUPIN_BASE = "https://www.youpin898.com"

def fetch_youpin_page(keyword: str = None, page: int = 1) -> list:
    """
    用Playwright从优优有品市场页面抓取箱子数据
    """
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(headless=True, args=['--no-sandbox'])
            context = browser.new_context(
                user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
            )
            page_obj = context.new_page()
            
            # 设置超时
            page_obj.set_default_timeout(30000)
            
            # 访问市场页面
            url = f"{YOUPIN_BASE}/market"
            if keyword:
                # 搜索URL
                page_obj.goto(url)
                page_obj.wait_for_load_state('networkidle')
                
                # 在搜索框输入关键词
                search_input = page_obj.locator('input[placeholder*="物品名称"]')
                search_input.fill(keyword)
                page_obj.locator('button:has-text("搜 索")').click()
            else:
                page_obj.goto(f"{YOUPIN_BASE}/market")
            
            # 等待商品列表加载
            page_obj.wait_for_load_state('networkidle', timeout=15000)
            time.sleep(2)  # 等待JS渲染
            
            # 提取商品数据
            items = []
            
            # 尝试多种选择器来定位商品
            # 方式1: 通过价格符号定位
            price_blocks = page_obj.locator('text=/¥[\\d.]+/').all()
            
            for block in price_blocks[:30]:  # 最多取30个
                try:
                    parent = block.locator('xpath=ancestor::*[contains(@class,"item") or contains(@class,"card") or contains(@class,"list")][1]').first
                    if parent.count() == 0:
                        # 向上找更通用的容器
                        parent = block.locator('xpath=ancestor::div[contains(@class,"flex") or contains(@class,"row")]').first
                    
                    text = parent.inner_text() if parent.count() > 0 else block.inner_text()
                    
                    # 解析价格
                    price_match = text.match(r'¥([\d.]+)')
                    if price_match:
                        price = float(price_match.group(1))
                        # 解析名称（去掉价格部分）
                        name = text.split('¥')[0].strip()
                        # 过滤箱子（名称含"武器箱"或"胶囊"）
                        if '武器箱' in name or '胶囊' in name or 'Case' in name.upper():
                            items.append({
                                'name': name,
                                'youpin_price': price,
                                'raw_text': text[:100]
                            })
                except Exception as e:
                    continue
            
            # 如果上面的方法没找到，尝试文字匹配
            if not items:
                all_text = page_obj.inner_text('body')
                lines = all_text.split('\n')
                for i, line in enumerate(lines):
                    if '武器箱' in line or '胶囊' in line:
                        # 找同行的价格
                        name = line.strip()
                        price = None
                        for j in range(max(0, i-5), min(len(lines), i+5)):
                            l = lines[j].strip()
                            if l.startswith('¥') and not l.startswith('¥最低'):
                                try:
                                    price = float(l.replace('¥', ''))
                                    break
                                except:
                                    pass
                        if price:
                            items.append({
                                'name': name,
                                'youpin_price': price,
                                'raw_text': f"{name} ¥{price}"
                            })
            
            browser.close()
            logger.info(f"从优优有品抓取到 {len(items)} 个箱子")
            return items
            
        except Exception as e:
            logger.error(f"优优有品爬取失败: {e}")
            try:
                browser.close()
            except:
                pass
            return []

# ============ 缓存机制 ============
# 内存缓存，5分钟刷新一次
_price_cache = {
    'youpin_cases': {'data': [], 'timestamp': 0},
    'steam_prices': {},
}
CACHE_TTL = 300  # 5分钟

def get_cached_youpin_cases():
    """获取缓存的优优有品箱子数据"""
    now = time.time()
    if now - _price_cache['youpin_cases']['timestamp'] < CACHE_TTL:
        return _price_cache['youpin_cases']['data']
    # 缓存过期，重新抓取
    items = fetch_youpin_page()
    _price_cache['youpin_cases'] = {'data': items, 'timestamp': now}
    return items

# ============ Flask 路由 ============

@app.route('/api/health')
def health():
    return jsonify({'status': 'ok', 'time': datetime.now().isoformat()})

@app.route('/api/cases')
def get_cases():
    """
    获取所有箱子价格对比
    返回: [{name, youpin_price, steam_lowest_cny, discount_ratio, volume}]
    """
    try:
        cases = get_cached_youpin_cases()
        
        # 为每个箱子匹配Steam价格
        result = []
        for case in cases:
            name = case['name']
            # 简单匹配：去掉等级前缀
            # 例如 "普通级 热潮武器箱" -> "热潮武器箱"
            clean_name = name.replace('普通级 ', '').replace('受限级 ', '').replace('秘密级 ', '').replace('违禁级 ', '')
            
            # 尝试构造Steam hash name
            steam_name = clean_name.replace('武器箱', 'Weapon Case').replace('胶囊', 'Capsule')
            
            steam_data = get_steam_price(steam_name)
            
            # 计算折扣比
            if steam_data.get('success') and case['youpin_price'] > 0:
                steam_cny = steam_data['steam_lowest_cny']
                discount = round(case['youpin_price'] / (steam_cny * 0.85), 3)
            else:
                steam_cny = None
                discount = None
            
            result.append({
                'name': name,
                'youpin_price': case['youpin_price'],
                'steam_price': steam_cny,
                'discount_ratio': discount,
                'volume': steam_data.get('volume'),
                'steam_name': steam_name
            })
        
        # 按折扣比排序（低于1的值得买）
        result.sort(key=lambda x: x['discount_ratio'] if x['discount_ratio'] else 999)
        
        return jsonify({
            'success': True,
            'count': len(result),
            'data': result,
            'cached_at': datetime.fromtimestamp(_price_cache['youpin_cases']['timestamp']).isoformat() if _price_cache['youpin_cases']['timestamp'] else None
        })
    except Exception as e:
        logger.error(f"获取箱子列表失败: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/steam_price/<path:hash_name>')
def steam_price(hash_name):
    """从Steam获取单个箱子价格"""
    data = get_steam_price(hash_name)
    return jsonify(data)

@app.route('/api/youpin_search/<keyword>')
def youpin_search(keyword):
    """从优优有品搜索箱子"""
    try:
        items = fetch_youpin_page(keyword=keyword)
        return jsonify({
            'success': True,
            'keyword': keyword,
            'count': len(items),
            'data': items
        })
    except Exception as e:
        logger.error(f"优优有品搜索失败: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/records', methods=['GET'])
def get_records():
    """获取所有买入记录"""
    records_file = 'records.json'
    if os.path.exists(records_file):
        with open(records_file, 'r', encoding='utf-8') as f:
            records = json.load(f)
    else:
        records = []
    return jsonify({'success': True, 'data': records})

@app.route('/api/records', methods=['POST'])
def add_record():
    """添加买入记录"""
    data = request.json
    required = ['case_name', 'buy_price', 'buy_count']
    for field in required:
        if field not in data:
            return jsonify({'success': False, 'error': f'缺少字段: {field}'}), 400
    
    record = {
        'id': int(time.time() * 1000),
        'case_name': data['case_name'],
        'buy_price': float(data['buy_price']),
        'buy_count': int(data['buy_count']),
        'buy_date': data.get('buy_date', datetime.now().strftime('%Y-%m-%d')),
        'created_at': datetime.now().isoformat(),
        'note': data.get('note', '')
    }
    
    # 读取现有记录
    records_file = 'records.json'
    records = []
    if os.path.exists(records_file):
        with open(records_file, 'r', encoding='utf-8') as f:
            records = json.load(f)
    
    records.append(record)
    
    # 保存
    with open(records_file, 'w', encoding='utf-8') as f:
        json.dump(records, f, ensure_ascii=False, indent=2)
    
    logger.info(f"添加记录: {record['case_name']} x{record['buy_count']} @ ¥{record['buy_price']}")
    return jsonify({'success': True, 'data': record})

@app.route('/api/records/<int:record_id>', methods=['DELETE'])
def delete_record(record_id):
    """删除买入记录"""
    records_file = 'records.json'
    if os.path.exists(records_file):
        with open(records_file, 'r', encoding='utf-8') as f:
            records = json.load(f)
    else:
        records = []
    
    records = [r for r in records if r['id'] != record_id]
    
    with open(records_file, 'w', encoding='utf-8') as f:
        json.dump(records, f, ensure_ascii=False, indent=2)
    
    return jsonify({'success': True})

# ============ 主程序 ============

if __name__ == '__main__':
    logger.info("="*50)
    logger.info("CaseFlip Backend 启动中...")
    logger.info("="*50)
    
    # 启动时预热缓存
    logger.info("预热: 首次抓取优优有品数据...")
    cases = fetch_youpin_page()
    if cases:
        _price_cache['youpin_cases'] = {'data': cases, 'timestamp': time.time()}
        logger.info(f"预热完成，获取到 {len(cases)} 个箱子")
    else:
        logger.warning("预热未获取到数据，API将实时抓取")
    
    logger.info("服务运行在 http://localhost:5188")
    app.run(host='0.0.0.0', port=5188, debug=False)
