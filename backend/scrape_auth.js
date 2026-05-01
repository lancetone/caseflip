/**
 * 优优有品爬虫 - 登录态版
 * 用 Authorization token 翻页抓取所有箱子/胶囊数据
 */
const fs = require('fs');

const AUTH_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJqdGkiOiIyNGYzMDE0MGVlNGQ0ZDAwYmQ4NDc4YjlhNWRlZmQyNyIsIm5hbWVpZCI6IjEyNzI4NjY0IiwiSWQiOiIxMjcyODY2NCIsInVuaXF1ZV9uYW1lIjoiWVAwMDEyNzI4NjY0IiwiTmFtZSI6IllQMDAxMjcyODY2NCIsIm5iZiI6MTc3Njk0NDYyNSwiZXhwIjoxNzc3ODA4NjI1LCJpc3MiOiJ5b3VwaW44OTguY29tIiwidmVyc2lvbiI6Ijh6VSIsImRldmljZUlkIjoiYzMyMzdmYTAtYzk4ZC00MTdiLWJkNWUtZWNlZTM5NzExMjBhIiwiYXVkIjoidXNlciJ9.8qy-GnXnKNQvM-VB_2Uv6QrBnBCqh4jag6WXWbGsRK8';
const UK = '5HtJf8sn73iBS25L4Xot9F4lDvPPPndlI3K6FBpHfzbNY6ZFj3ylAGAcxunBO5l1H';
const B3 = '17a2f21f1670417ea7bad31abc920005-bb7016a4d7fcc5e6-1';
const DEVICE_ID = 'c3237fa0-c98d-417b-bd5e-ecee3971120a';
const DEVICE_UK = '5HtPWu3Ze7HcJpvlY93aw9i2AreWqKQGkdlsBY5sUOpk90tGiWVZuWNE1KU4waT1K';

const RESULT_FILE = __dirname + '/cases_cache.json';
const PAGE_SIZE = 20;

function makeHeaders() {
  return {
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8,en-GB;q=0.7,en-US;q=0.6',
    'App-Version': '5.26.0',
    'AppVersion': '5.26.0',
    'Content-Type': 'application/json',
    'Origin': 'https://www.youpin898.com',
    'Referer': 'https://www.youpin898.com/',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-site',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36 Edg/147.0.0.0',
    'appType': '1',
    'Authorization': AUTH_TOKEN,
    'b3': B3,
    'deviceId': DEVICE_ID,
    'deviceUk': DEVICE_UK,
    'platform': 'pc',
    'secret-v': 'h5_v1',
    'traceparent': '00-17a2f21f1670417ea7bad31abc920005-bb7016a4d7fcc5e6-01',
    'tracestate': 'rum=v2&browser&hwztx6svg3@74450dd02fdbfcd&827e75e74f82416d8a9dbb1497545635&uid_3ck9m3gk97kzahza',
    'uk': UK,
  };
}

function buildBody(pageIndex) {
  return JSON.stringify({ listSortType: 0, sortType: 0, pageSize: PAGE_SIZE, pageIndex });
}

async function fetchPage(pageIndex) {
  const { execSync } = require('child_process');
  const curlCmd = [
    "curl -s 'https://api.youpin898.com/api/homepage/pc/goods/market/querySaleTemplate'",
    ...Object.entries(makeHeaders()).map(([k,v]) => `  -H '${k}: ${v}'`),
    "  --data-raw '" + buildBody(pageIndex) + "'"
  ].join(' \\\n');

  const output = execSync(curlCmd, { timeout: 15000 });
  return JSON.parse(output);
}

async function scrape() {
  console.log('=== 优优有品爬虫 (登录态版) ===\n');

  const allItems = [];
  const TOTAL_KNOWN = 30000;
  let page = 1;

  while (true) {
    process.stdout.write(`\r抓取第 ${page} 页... (${allItems.length}/${TOTAL_KNOWN})`);
    const data = await fetchPage(page);
    if (data.Code !== 0) {
      console.log(`\nAPI错误: Code=${data.Code} Msg=${data.Msg}`);
      break;
    }
    const items = data.Data || [];
    if (items.length === 0) break;
    allItems.push(...items);
    // 检查是否还有下一页
    const hasMore = allItems.length < (data.TotalCount || 0);
    if (!hasMore || items.length < PAGE_SIZE) break;
    page++;
    // 简单延时防限速
    await new Promise(r => setTimeout(r, 200));
    if (page > 1500) break; // 最多1500页保护
  }

  console.log(`\n\n共抓到 ${allItems.length} 条原始数据`);

  // 过滤武器箱/胶囊
  const cases = allItems.filter(item => {
    const t = item.typeName || '';
    const n = item.commodityName || '';
    return t.includes('武器箱') || t.includes('胶囊') || n.includes('武器箱') || n.includes('胶囊');
  });

  // 去重
  const seen = new Set();
  const unique = [];
  for (const c of cases) {
    if (!seen.has(c.commodityName)) {
      seen.add(c.commodityName);
      unique.push({
        name: c.commodityName,
        youpin_price: parseFloat(c.price || 0),
        steam_price: parseFloat(c.steamPrice || 0),
        type: c.typeName,
        on_sale: c.onSaleCount,
        steam_name: c.commodityHashName || '',
        exterior: c.exterior || '',
      });
    }
  }

  unique.sort((a, b) => a.youpin_price - b.youpin_price);

  fs.writeFileSync(RESULT_FILE, JSON.stringify({
    timestamp: new Date().toISOString(),
    count: unique.length,
    cases: unique
  }, null, 2));

  console.log(`\n=== ${unique.length} 个武器箱/胶囊 ===`);
  unique.slice(0, 20).forEach(c => {
    console.log(`  ${c.name} | ¥${c.youpin_price} | Steam:$${c.steam_price} | 在售:${c.on_sale}`);
  });
  if (unique.length > 20) console.log(`  ... 还有 ${unique.length - 20} 个`);

  console.log('\n已保存到', RESULT_FILE);
}

scrape().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
