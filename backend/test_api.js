const { execSync } = require('child_process');

// 从浏览器复制的完整请求测试
const cmd = `curl -s -x http://172.18.224.1:7890 \
  -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36" \
  -H "Accept: application/json, text/plain, */*" \
  -H "Accept-Language: zh-CN,zh;q=0.9,en;q=0.8" \
  -H "Referer: https://www.youpin898.com/market" \
  -H "Origin: https://www.youpin898.com" \
  -H "Content-Type: application/json" \
  -H "X-Requested-With: XMLHttpRequest" \
  -H "sec-ch-ua: \\"Chromium\\";v=\\"122\\", \\"Not(A:Brand\\";v=\\"24\\", \\"Google Chrome\\";v=\\"122\\"" \
  -H "sec-ch-ua-mobile: ?0" \
  -H "sec-ch-ua-platform: \\"Windows\\"" \
  -H "Sec-Fetch-Site: same-site" \
  -H "Sec-Fetch-Mode: cors" \
  -H "Sec-Fetch-Dest: empty" \
  "https://api.youpin898.com/api/homepage/pc/goods/market/querySaleTemplate"`;

const result = execSync(cmd, { timeout: 15000 });
console.log(result.toString().substring(0, 500));
