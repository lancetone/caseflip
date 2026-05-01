/**
 * 测试优优有品 - 尝试不同策略
 */
const { chromium } = require('playwright');

async function testYoupin() {
  console.log('启动 Chromium (stealth模式)...');
  const browser = await chromium.launch({ 
    headless: true, 
    args: [
      '--no-sandbox', 
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-web-security',
      '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
    ] 
  });
  
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    extraHTTPHeaders: {
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
    }
  });
  const page = await context.newPage();
  
  // Stealth: remove webdriver property
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
  });
  
  try {
    // 先清cookie
    await context.clearCookies();
    
    console.log('访问优优有品...');
    await page.goto('https://www.youpin898.com/market', { 
      waitUntil: 'load', 
      timeout: 30000 
    });
    
    console.log('等待5秒...');
    await page.waitForTimeout(5000);
    
    // 检查是否有滑块验证码
    const bodyText = await page.innerText('body');
    console.log('=== 页面文本 ===');
    console.log(bodyText.substring(0, 1500));
    console.log('=== END ===');
    
    // 截图看看
    await page.screenshot({ path: 'youpin_test.png' });
    console.log('截图保存到 youpin_test.png');
    
  } catch (e) {
    console.error('错误:', e.message);
    await page.screenshot({ path: 'youpin_error.png' }).catch(() => {});
    console.log('错误截图保存');
  } finally {
    await browser.close();
  }
}

testYoupin();
