# CaseFlip Backend

## 环境依赖
- Python 3.9+
- Playwright (`pip install playwright && playwright install chromium`)
- requests
- Flask (轻量 API 服务)

## 启动
```
cd backend
pip install playwright requests flask
playwright install chromium
python server.py
```

服务默认运行在 http://localhost:5188

## API 端点

### GET /api/health
健康检查

### GET /api/cases
获取所有箱子列表（从优优有品抓取）
Response: [{name, youpin_price, steam_price, discount_ratio, volume}]

### GET /api/cases/<name>
获取单个箱子价格详情

### GET /api/steam_price/<hash_name>
从 Steam Market 获取单个箱子价格
hash_name 需要 URL encode（如 "Clutch%20Case"）

### GET /api/youpin_price/<keyword>
从优优有品搜索并获取箱子价格

### POST /api/records
添加买入记录
Body: {case_name, buy_price, buy_count, buy_date}

### GET /api/records
获取所有买入记录
