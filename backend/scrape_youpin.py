"""
优优有品爬虫 - Python无session版
断点续爬 + 每20页自动保存checkpoint + 分批运行
用法:
  python3 scrape_youpin.py              # 从断点继续
  python3 scrape_youpin.py --start 852  # 从指定页开始（忽略checkpoint）
  python3 scrape_youpin.py --start 852 --count 100  # 只跑100页然后退出
"""
import urllib.request, json, time, os, sys, argparse

AUTH_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJqdGkiOiIyNGYzMDE0MGVlNGQ0ZDAwYmQ4NDc4YjlhNWRlZmQyNyIsIm5hbWVpZCI6IjEyNzI4NjY0IiwiSWQiOiIxMjcyODY2NCIsInVuaXF1ZV9uYW1lIjoiWVAwMDEyNzI4NjY0IiwiTmFtZSI6IllQMDAxMjcyODY2NCIsIm5iZiI6MTc3Njk0NDYyNSwiZXhwIjoxNzc3ODA4NjI1LCJpc3MiOiJ5b3VwaW44OTguY29tIiwidmVyc2lvbiI6Ijh6VSIsImRldmljZUlkIjoiYzMyMzdmYTAtYzk4ZC00MTdiLWJkNWUtZWNlZTM5NzExMjBhIiwiYXVkIjoidXNlciJ9.8qy-GnXnKNQvM-VB_2Uv6QrBnBCqh4jag6WXWbGsRK8'
UK = '5HtJf8sn73iBS25L4Xot9F4lDvPPPndlI3K6FBpHfzbNY6ZFj3ylAGAcxunBO5l1H'
B3 = '17a2f21f1670417ea7bad31abc920005-bb7016a4d7fcc5e6-1'
DEVICE_ID = 'c3237fa0-c98d-417b-bd5e-ecee3971120a'
DEVICE_UK = '5HtPWu3Ze7HcJpvlY93aw9i2AreWqKQGkdlsBY5sUOpk90tGiWVZuWNE1KU4waT1K'

URL = 'https://api.youpin898.com/api/homepage/pc/goods/market/querySaleTemplate'
RESULT_FILE = '/mnt/c/Users/aki/case_wardrobe/backend/cases_cache.json'
CHECKPOINT_FILE = '/mnt/c/Users/aki/case_wardrobe/backend/scrape_checkpoint.json'
PAGE_SIZE = 20
MAX_PAGES = 1500
CHECKPOINT_INTERVAL = 20  # save every 20 pages

def log(msg):
    print(msg)

def make_headers():
    return {
        'Accept': 'application/json, text/plain, */*',
        'Content-Type': 'application/json',
        'Origin': 'https://www.youpin898.com',
        'Referer': 'https://www.youpin898.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36 Edg/147.0.0.0',
        'platform': 'pc',
        'secret-v': 'h5_v1',
        'appType': '1',
        'Authorization': AUTH_TOKEN,
        'uk': UK,
        'b3': B3,
        'deviceId': DEVICE_ID,
        'deviceUk': DEVICE_UK,
    }

def fetch_page(page_idx, retries=5):
    body = json.dumps({'listSortType': 0, 'sortType': 0, 'pageSize': PAGE_SIZE, 'pageIndex': page_idx}).encode()
    for attempt in range(retries):
        try:
            req = urllib.request.Request(URL, data=body, headers=make_headers(), method='POST')
            with urllib.request.urlopen(req, timeout=15) as resp:
                return json.loads(resp.read())
        except Exception as e:
            log(f'  Attempt {attempt+1}/{retries} page {page_idx}: {e}')
            if attempt < retries - 1:
                time.sleep(3)
            else:
                raise

def get_delay(page):
    if page < 100: return 0.3
    if page < 200: return 0.5
    if page < 300: return 0.8
    return 1.0

def load_checkpoint():
    if os.path.exists(CHECKPOINT_FILE):
        with open(CHECKPOINT_FILE, 'r', encoding='utf-8') as f:
            data = json.load(f)
        return data.get('page', 1), data.get('all_items', [])
    return 1, []

def save_checkpoint(page, all_items):
    with open(CHECKPOINT_FILE, 'w', encoding='utf-8') as f:
        json.dump({'page': page, 'all_items': all_items, 'saved_at': time.strftime('%Y-%m-%dT%H:%M:%SZ')}, f, ensure_ascii=False)
    log(f'  >> Checkpoint saved page {page}, {len(all_items)} items')

def save_results(all_items, final=False):
    cases = [i for i in all_items
             if ('武器箱' in (i.get('typeName') or '') or '胶囊' in (i.get('typeName') or '')
                 or '武器箱' in (i.get('commodityName') or '') or '胶囊' in (i.get('commodityName') or ''))]

    seen = set()
    unique = []
    for c in cases:
        name = c.get('commodityName', '')
        if name not in seen:
            seen.add(name)
            unique.append({
                'name': name,
                'youpin_price': round(float(c.get('price') or 0) / 100, 2),
                'steam_price': round(float(c.get('steamPrice') or 0), 2),
                'type': c.get('typeName', ''),
                'on_sale': c.get('onSaleCount', 0),
                'steam_name': c.get('commodityHashName', ''),
                'exterior': c.get('exterior', ''),
            })

    unique.sort(key=lambda x: x['youpin_price'])
    result = {
        'timestamp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'count': len(unique),
        'cases': unique,
        'total_raw': len(all_items)
    }

    with open(RESULT_FILE, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)

    tag = '最终' if final else '临时'
    log(f'\n=== [{tag}] {len(unique)} 个武器箱/胶囊（原始 {len(all_items)} 条）===')
    for c in unique[:20]:
        log(f"  {c['name']} | ¥{c['youpin_price']} | Steam:${c['steam_price']} | 在售:{c['on_sale']}")
    if len(unique) > 20:
        log(f'  ... 还有 {len(unique)-20} 个')
    log(f'\n已保存到 {RESULT_FILE}')

def scrape(args):
    # Always load checkpoint to preserve existing data
    start_page, all_items = load_checkpoint()

    # Override start page if --start specified
    if args.start is not None:
        if args.start > start_page:
            log(f'--start={args.start} overrides checkpoint page={start_page}, keeping {len(all_items)} existing items')
            start_page = args.start
        elif args.start < start_page:
            log(f'--start={args.start} < checkpoint page={start_page}, ignoring --start, resuming from checkpoint')
        # If args.start == start_page, just resume normally
    elif all_items:
        log(f'Resuming from checkpoint: page={start_page}, items={len(all_items)}')
    else:
        log('No checkpoint found, starting from page 1')

    total = 0
    end_page = start_page + args.count if args.count else MAX_PAGES

    # First page fetch to get total
    if start_page == 1 and not all_items:
        log('Fetching page 1 to get total count...')
        d = fetch_page(1)
        if d.get('Code') == 0:
            total = d.get('TotalCount', 30000)
            log(f'Total items: {total}')
            all_items = d.get('Data', [])
            start_page = 2
            # Save checkpoint at page 2
            save_checkpoint(2, all_items)

    page = start_page
    while page <= end_page:
        delay = get_delay(page)
        if delay > 0:
            time.sleep(delay)

        log(f'Page {page} (raw:{len(all_items)})... ')
        try:
            d = fetch_page(page)
        except Exception as e:
            log(f'\nError at page {page}: {e}')
            log(f'Saving checkpoint before exit...')
            save_checkpoint(page, all_items)
            save_results(all_items)
            return

        if d.get('Code') != 0:
            log(f'API Error: Code={d.get("Code")} Msg={d.get("Msg")}')
            break

        items = d.get('Data', [])
        if not items:
            log('No more items, done')
            break

        if total == 0:
            total = d.get('TotalCount', 30000)

        all_items.extend(items)
        log(f'+{len(items)} (total:{len(all_items)}/{total})')

        if len(items) < PAGE_SIZE or len(all_items) >= total:
            log('Reached end of data')
            break

        # Checkpoint every CHECKPOINT_INTERVAL pages
        if page % CHECKPOINT_INTERVAL == 0:
            save_checkpoint(page + 1, all_items)

        page += 1

    log(f'\n批处理完成: {len(all_items)} 条原始数据（pages {start_page}-{page-1}）')
    save_results(all_items, final=(page > MAX_PAGES - 10))
    if page > MAX_PAGES - 10:
        if os.path.exists(CHECKPOINT_FILE):
            os.remove(CHECKPOINT_FILE)
            log('Checkpoint cleared (scrape complete)')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Youpin898 scraper')
    parser.add_argument('--start', type=int, default=None, help='Start page (overrides checkpoint)')
    parser.add_argument('--count', type=int, default=None, help='Number of pages to scrape then exit')
    args = parser.parse_args()
    scrape(args)
