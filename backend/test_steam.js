const { execSync } = require('child_process');

const url = 'https://steamcommunity.com/market/priceoverview/?appid=730&currency=1&market_hash_name=Clutch%20Case';

// 直接用shell命令，不做字符串拼接
const result = execSync(`curl -s -x http://172.18.224.1:7890 '${url}'`, { timeout: 15000 });
console.log(result.toString());
