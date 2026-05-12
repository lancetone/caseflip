/**
 * CaseFlip Backend - 倒箱子记录管理 + 优优有品数据
 * 登录态 API 翻页抓取
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const app = express();
const PORT = 5188;
const LOG_FILE = path.join(__dirname, 'caseflip.log');
const CACHE_FILE = path.join(__dirname, 'cases_cache.json');

// ============ Load cache on startup ============
let casesCache = [];

function loadCache() {
  if (fs.existsSync(CACHE_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
      casesCache = data.cases || [];
      log('INFO', `Loaded ${casesCache.length} cases from cache`);
    } catch (e) {
      log('WARN', `Failed to load cache: ${e.message}`);
      casesCache = [];
    }
  }
}

loadCache();

// ============ 优优有品 API 认证信息（从 Chrome DevTools 获取）============
// TODO: token 过期后需要重新从 Chrome Network 复制
const YP_AUTH = {
  authToken: 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJqdGkiOiIyNGYzMDE0MGVlNGQ0ZDAwYmQ4NDc4YjlhNWRlZmQyNyIsIm5hbWVpZCI6IjEyNzI4NjY0IiwiSWQiOiIxMjcyODY2NCIsInVuaXF1ZV9uYW1lIjoiWVAwMDEyNzI4NjY0IiwiTmFtZSI6IllQMDAxMjcyODY2NCIsIm5iZiI6MTc3Njk0NDYyNSwiZXhwIjoxNzc3ODA4NjI1LCJpc3MiOiJ5b3VwaW44OTguY29tIiwidmVyc2lvbiI6Ijh6VSIsImRldmljZUlkIjoiYzMyMzdmYTAtYzk4ZC00MTdiLWJkNWUtZWNlZTM5NzExMjBhIiwiYXVkIjoidXNlciJ9.8qy-GnXnKNQvM-VB_2Uv6QrBnBCqh4jag6WXWbGsRK8',
  uk: '5HtJf8sn73iBS25L4Xot9F4lDvPPPndlI3K6FBpHfzbNY6ZFj3ylAGAcxunBO5l1H',
  b3: '17a2f21f1670417ea7bad31abc920005-bb7016a4d7fcc5e6-1',
  deviceId: 'c3237fa0-c98d-417b-bd5e-ecee3971120a',
  deviceUk: '5HtPWu3Ze7HcJpvlY93aw9i2AreWqKQGkdlsBY5sUOpk90tGiWVZuWNE1KU4waT1K',
};

app.use(express.json());

function log(level, msg) {
  const ts = new Date().toISOString();
  const line = `${ts} [${level}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + '\n');
}

// ============ 健康检查 ============
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// ============ 优优有品数据（登录态翻页抓取）============
app.get('/api/cases', (req, res) => {
  const { sort, min_price, max_price, type } = req.query;
  
  let results = [...casesCache].map(c => {
    // 折扣比 = 优优价 / (Steam价 × 0.85)，<1.0 即有利润空间
    let discountRatio = null;
    if (c.steam_price != null && c.steam_price > 0) {
      discountRatio = Math.round((c.youpin_price / (c.steam_price * 0.85)) * 1000) / 1000;
    }
    return { ...c, discount_ratio: discountRatio };
  });
  
  // Filter by type
  if (type) {
    results = results.filter(c => c.type === type);
  }
  
  // Filter by price range
  if (min_price != null) {
    const min = parseFloat(min_price);
    results = results.filter(c => c.youpin_price >= min);
  }
  if (max_price != null) {
    const max = parseFloat(max_price);
    results = results.filter(c => c.youpin_price <= max);
  }
  
  // Sort
  if (sort === 'price_asc') {
    results.sort((a, b) => a.youpin_price - b.youpin_price);
  } else if (sort === 'price_desc') {
    results.sort((a, b) => b.youpin_price - a.youpin_price);
  } else if (sort === 'name') {
    results.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  } else if (sort === 'steam_desc') {
    results.sort((a, b) => b.steam_price - a.steam_price);
  } else {
    // 默认按折扣比升序（最值得买的排前面）
    results.sort((a, b) => {
      if (a.discount_ratio == null && b.discount_ratio == null) return 0;
      if (a.discount_ratio == null) return 1;
      if (b.discount_ratio == null) return -1;
      return a.discount_ratio - b.discount_ratio;
    });
  }
  
  res.json({ success: true, count: results.length, data: results });
});

// GET /api/cases/:name - find a specific case by name
app.get('/api/cases/:name', (req, res) => {
  const name = decodeURIComponent(req.params.name);
  const caseItem = casesCache.find(c => c.name === name);
  if (caseItem) {
    res.json({ success: true, data: caseItem });
  } else {
    res.status(404).json({ success: false, error: 'Case not found' });
  }
});

// 手动刷新缓存
app.post('/api/cases/refresh', async (req, res) => {
  try {
    const cases = await scrapeAllCases();
    casesCache = cases; // Update in-memory cache
    res.json({ success: true, count: cases.length });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

async function scrapeAllCases() {
  log('INFO', '开始抓取优优有品 (登录态)...');

  const allItems = [];
  const PAGE_SIZE = 20;
  const MAX_PAGES = 1500;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const items = await fetchYoupinPage(page, PAGE_SIZE);
    if (!items || items.length === 0) break;
    allItems.push(...items);
    log('INFO', `第 ${page} 页: +${items.length} 条 (累计 ${allItems.length})`);
    if (items.length < PAGE_SIZE) break;
    // 限速
    await sleep(250);
  }

  log('INFO', `抓取完成，共 ${allItems.length} 条原始数据`);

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

  // 写入缓存
  fs.writeFileSync(CACHE_FILE, JSON.stringify({
    timestamp: new Date().toISOString(),
    count: unique.length,
    cases: unique
  }, null, 2));
  log('INFO', `写入缓存: ${unique.length} 个箱子`);

  return unique;
}

async function fetchYoupinPage(pageIndex, pageSize) {
  const headers = {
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
    'Authorization': YP_AUTH.authToken,
    'b3': YP_AUTH.b3,
    'deviceId': YP_AUTH.deviceId,
    'deviceUk': YP_AUTH.deviceUk,
    'platform': 'pc',
    'secret-v': 'h5_v1',
    'traceparent': '00-17a2f21f1670417ea7bad31abc920005-bb7016a4d7fcc5e6-01',
    'tracestate': 'rum=v2&browser&hwztx6svg3@74450dd02fdbfcd&827e75e74f82416d8a9dbb1497545635&uid_3ck9m3gk97kzahza',
    'uk': YP_AUTH.uk,
  };

  const body = JSON.stringify({ listSortType: 0, sortType: 0, pageSize, pageIndex });

  // 用 curl 调用（稳定可靠）
  const headerArgs = Object.entries(headers).map(([k, v]) => `-H '${k}: ${v}'`).join(' \\\n  ');
  const cmd = `curl -s 'https://api.youpin898.com/api/homepage/pc/goods/market/querySaleTemplate' \\
  ${headerArgs} \\
  --data-raw '${body}'`;

  const output = execSync(cmd, { timeout: 15000 });
  const data = JSON.parse(output);

  if (data.Code !== 0) {
    throw new Error(`API Error: Code=${data.Code} Msg=${data.Msg}`);
  }

  return data.Data || [];
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// ============ 买入记录 ============
const RECORDS_FILE = path.join(__dirname, 'records.json');

function readRecords() {
  if (fs.existsSync(RECORDS_FILE)) return JSON.parse(fs.readFileSync(RECORDS_FILE, 'utf-8'));
  return [];
}
function writeRecords(records) {
  fs.writeFileSync(RECORDS_FILE, JSON.stringify(records, null, 2), 'utf-8');
}

app.get('/api/records', (req, res) => {
  res.json({ success: true, data: readRecords() });
});

app.post('/api/records', (req, res) => {
  const { case_name, buy_price, buy_count, buy_date, note } = req.body;
  if (!case_name || buy_price == null || !buy_count) {
    return res.status(400).json({ success: false, error: '缺少字段' });
  }
  const record = {
    id: Date.now(),
    case_name, buy_price: parseFloat(buy_price), buy_count: parseInt(buy_count),
    buy_date: buy_date || new Date().toISOString().split('T')[0],
    note: note || '', created_at: new Date().toISOString()
  };
  const records = readRecords();
  records.push(record);
  writeRecords(records);
  log('INFO', `添加记录: ${case_name} x${buy_count} @ ¥${buy_price}`);
  res.json({ success: true, data: record });
});

app.delete('/api/records/:id', (req, res) => {
  const id = parseInt(req.params.id);
  let records = readRecords();
  const before = records.length;
  records = records.filter(r => r.id !== id);
  if (records.length < before) { writeRecords(records); res.json({ success: true }); }
  else res.status(404).json({ success: false, error: '记录不存在' });
});

app.put('/api/records/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const { sell_price, sell_date } = req.body;
  let records = readRecords();
  const idx = records.findIndex(r => r.id === id);
  if (idx === -1) return res.status(404).json({ success: false, error: '不存在' });
  if (sell_price != null) records[idx].sell_price = parseFloat(sell_price);
  if (sell_date) records[idx].sell_date = sell_date;
  records[idx].updated_at = new Date().toISOString();
  writeRecords(records);
  res.json({ success: true, data: records[idx] });
});

app.get('/api/stats', (req, res) => {
  const records = readRecords();
  const totalCost = records.reduce((sum, r) => sum + r.buy_price * r.buy_count, 0);
  const totalSell = records.reduce((sum, r) => sum + (r.sell_price || 0) * r.buy_count, 0);
  res.json({ success: true, data: { total_records: records.length, total_cost: Math.round(totalCost*100)/100, total_sell: Math.round(totalSell*100)/100, profit: Math.round((totalSell-totalCost)*100)/100 } });
});

// ============ Steam 市场实时价格 ============
const STEAM_PROXY = 'http://172.18.224.1:7890';  // Windows Clash 代理
const STEAM_API = 'https://steamcommunity.com/market/priceoverview/';

async function fetchSteamPrice(hashName) {
  const url = `${STEAM_API}?appid=730&currency=1&market_hash_name=${encodeURIComponent(hashName)}`;
  // Steam API 不走代理会超时，用 curl 强制走代理
  const cmd = `curl -s -x "${STEAM_PROXY}" "${url}"`;
  const output = execSync(cmd, { timeout: 15000 });
  return JSON.parse(output.toString());
}

app.get('/api/steam/:hashName', async (req, res) => {
  const hashName = decodeURIComponent(req.params.hashName);
  try {
    const data = await fetchSteamPrice(hashName);
    if (data.success) {
      // lowest_price 格式如 "$0.03" → 转换为人民币（乘以7.2）
      const parseUsd = (s) => {
        if (!s) return null;
        const usd = parseFloat(s.replace('$', ''));
        return Math.round(usd * 7.2 * 100) / 100;
      };
      res.json({
        success: true,
        steam_success: true,
        lowest_price: parseUsd(data.lowest_price),
        median_price: parseUsd(data.median_price),
        volume: data.volume,
        hash_name: hashName,
      });
    } else {
      res.json({ success: true, steam_success: false, hash_name: hashName });
    }
  } catch (e) {
    log('WARN', `Steam价格获取失败 [${hashName}]: ${e.message}`);
    res.json({ success: true, steam_success: false, hash_name: hashName, error: e.message });
  }
});

// ============ 启动 ============
app.listen(PORT, '0.0.0.0', () => {
  log('INFO', `CaseFlip Backend 启动 http://localhost:${PORT}`);
});
