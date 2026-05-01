/**
 * 优优有品爬虫 - 独立子进程版（每页一个curl进程，完全隔离连接）
 */
const { spawn } = require('child_process');
const fs = require('fs');

const AUTH_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJqdGkiOiIyNGYzMDE0MGVlNGQ0ZDAwYmQ4NDc4YjlhNWRlZmQyNyIsIm5hbWVpZCI6IjEyNzI4NjY0IiwiSWQiOiIxMjcyODY2NCIsInVuaXF1ZV9uYW1lIjoiWVAwMDEyNzI4NjY0IiwiTmFtZSI6IllQMDAxMjcyODY2NCIsIm5iZiI6MTc3Njk0NDYyNSwiZXhwIjoxNzc3ODA4NjI1LCJpc3MiOiJ5b3VwaW44OTguY29tIiwidmVyc2lvbiI6Ijh6VSIsImRldmljZUlkIjoiYzMyMzdmYTAtYzk4ZC00MTdiLWJkNWUtZWNlZTM5NzExMjBhIiwiYXVkIjoidXNlciJ9.8qy-GnXnKNQvM-VB_2Uv6QrBnBCqh4jag6WXWbGsRK8';
const UK = '5HtJf8sn73iBS25L4Xot9F4lDvPPPndlI3K6FBpHfzbNY6ZFj3ylAGAcxunBO5l1H';
const B3 = '17a2f21f1670417ea7bad31abc920005-bb7016a4d7fcc5e6-1';
const DEVICE_ID = 'c3237fa0-c98d-417b-bd5e-ecee3971120a';
const DEVICE_UK = '5HtPWu3Ze7HcJpvlY93aw9i2AreWqKQGkdlsBY5sUOpk90tGiWVZuWNE1KU4waT1K';

const URL = 'https://api.youpin898.com/api/homepage/pc/goods/market/querySaleTemplate';
const RESULT_FILE = __dirname + '/cases_cache.json';
const PAGE_SIZE = 20;
const MAX_PAGES = 1500;

function curl(pageIdx) {
  return new Promise((resolve, reject) => {
    const args = [
      '-s', '-X', 'POST', URL,
      '-H', 'Accept: application/json, text/plain, */*',
      '-H', 'Content-Type: application/json',
      '-H', 'Origin: https://www.youpin898.com',
      '-H', 'Referer: https://www.youpin898.com/',
      '-H', 'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36 Edg/147.0.0.0',
      '-H', 'platform: pc',
      '-H', 'secret-v: h5_v1',
      '-H', 'appType: 1',
      '-H', `Authorization: ${AUTH_TOKEN}`,
      '-H', `uk: ${UK}`,
      '-H', `b3: ${B3}`,
      '-H', `deviceId: ${DEVICE_ID}`,
      '-H', `deviceUk: ${DEVICE_UK}`,
      '--data-raw', JSON.stringify({ listSortType: 0, sortType: 0, pageSize: PAGE_SIZE, pageIndex: pageIdx }),
      '--max-time', '20',
    ];
    const child = spawn('curl', args);
    let stdout = '';
    child.stdout.on('data', d => { stdout += d.toString(); });
    let stderr = '';
    child.stderr.on('data', d => { stderr += d.toString(); });
    child.on('close', code => {
      if (code !== 0) {
        reject(new Error(`curl exit ${code}: ${stderr.substring(0, 200)}`));
      } else {
        try {
          resolve(JSON.parse(stdout));
        } catch (e) {
          reject(new Error(`JSON parse error: ${stdout.substring(0, 100)}`));
        }
      }
    });
    child.on('error', e => reject(e));
  });
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function getDelay(page) {
  if (page < 100) return 300;
  if (page < 200) return 500;
  return 800;
}

async function scrape() {
  const allItems = [];
  let page = 1;

  while (page <= MAX_PAGES) {
    const delay = getDelay(page);
    process.stdout.write(`\rPage ${page} | total: ${allItems.length}     `);

    let d;
    for (let retry = 0; retry < 3; retry++) {
      try {
        d = await curl(page);
        break;
      } catch (e) {
        if (retry < 2) {
          console.log(`\n  Retry ${retry+1}/3: ${e.message.split('\n')[0]}`);
          await sleep(2000);
        } else {
          console.log(`\n\nFailed at page ${page}: ${e.message.split('\n')[0]}`);
          console.log(`Saving ${allItems.length} items collected so far`);
          saveResults(allItems);
          return;
        }
      }
    }

    if (d.Code !== 0) {
      console.log(`\nAPI Error: Code=${d.Code} Msg=${d.Msg}`);
      break;
    }

    const items = d.Data || [];
    if (items.length === 0) break;

    allItems.push(...items);
    process.stdout.write(`\rPage ${page}: +${items.length} (total: ${allItems.length}/${d.TotalCount})   \n`);

    if (items.length < PAGE_SIZE || allItems.length >= (d.TotalCount || 0)) break;

    page++;
    await sleep(delay);
  }

  console.log(`\n\n共抓取 ${allItems.length} 条原始数据`);
  saveResults(allItems);
}

function saveResults(allItems) {
  const cases = allItems.filter(item => {
    const t = item.typeName || '';
    const n = item.commodityName || '';
    return t.includes('武器箱') || t.includes('胶囊') || n.includes('武器箱') || n.includes('胶囊');
  });

  const seen = new Set();
  const unique = [];
  for (const c of cases) {
    if (!seen.has(c.commodityName)) {
      seen.add(c.commodityName);
      unique.push({
        name: c.commodityName,
        youpin_price: Math.round(parseFloat(c.price || 0) / 100 * 100) / 100,
        steam_price: Math.round(parseFloat(c.steamPrice || 0) * 100) / 100,
        type: c.typeName,
        on_sale: c.onSaleCount,
        steam_name: c.commodityHashName || '',
        exterior: c.exterior || '',
      });
    }
  }

  unique.sort((a, b) => a.youpin_price - b.youpin_price);

  const result = {
    timestamp: new Date().toISOString(),
    count: unique.length,
    cases: unique,
  };

  fs.writeFileSync(RESULT_FILE, JSON.stringify(result, null, 2));

  console.log(`\n=== ${unique.length} 个武器箱/胶囊 ===`);
  unique.slice(0, 20).forEach(c => {
    console.log(`  ${c.name} | ¥${c.youpin_price} | Steam:$${c.steam_price} | 在售:${c.on_sale}`);
  });
  if (unique.length > 20) console.log(`  ... 还有 ${unique.length - 20} 个`);
  console.log(`\n已保存到 ${RESULT_FILE}`);
}

scrape().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
