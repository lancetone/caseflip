#!/bin/bash
curl -s -x http://172.18.224.1:7890 \
  -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" \
  -H "Referer: https://www.youpin898.com/market" \
  "https://www.youpin898.com/umi.4e34bc01.js" \
  -o youpin_bundle.js
echo "Done"
