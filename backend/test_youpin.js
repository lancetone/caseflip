/**
 * 测试优优有品爬虫
 */
const { chromium } = require('playwright');

async function testYoupin() {
  console.log('启动 Chromium...');
  const browser = await chromium.launch({ 
    headless: true, 
    args: ['--no-sandbox', '--disable-setuid-sandbox'] 
  });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    viewport: { width: 1920, height: 1080 }
  });
  const page = await context.newPage();
  
  try {
    console.log('访问优优有品...');
    await page.goto('https://www.youpin898.com/market', { 
      waitUntil: 'domcontentloaded', 
      timeout: 20000 
    });
    
    console.log('等待3秒让页面渲染...');
    await page.waitForTimeout(3000);
    
    // 提取页面文本
    const bodyText = await page.innerText('body');
    console.log('页面内容前1000字:');
    console.log(bodyText.substring(0, 1000));
    
    console.log('\n--- 尝试搜索 ---');
    const input = page.locator('input[placeholder*="物品名称"]');
    await input.fill('武器箱');
    await page.locator('button:has-text("搜 索")').click();
    await page.waitForTimeout(3000);
    
    const searchText = await page.innerText('body');
    console.log('搜索结果前1000字:');
    console.log(searchText.substring(0, 1000));
    
  } catch (e) {
    console.error('错误:', e.message);
  } finally {
    await browser.close();
  }
}

testYoupin();
