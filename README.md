
## 專案架構

```text
kantrpg/
├── public/
│   ├── index.html             # 總入口（建立房間與產生 PL-1 / PL-2 連結）
│   └── paranoia/
│       ├── index.html         # 2PL 三欄工具台介面
│       └── app.js             # 房間同步、1d20 檢定、機密欄隔離、呼叫 /api/gm
├── functions/
│   ├── _lib/
│   │   ├── gemini.js          # 統一封裝 Gemini API 呼叫
│   │   └── prompts/
│   │       └── paranoia.js    # 妄想症 2009 版 AI GM 系統提示詞
│   └── api/
│       ├── room.js            # 建立 / 初始化房間
│       ├── state.js           # 讀寫 D1 與隔離雙方機密欄位
│       └── gm.js              # 後端安全呼叫 Gemini API 並回寫數值
├── schema.sql                 # D1 資料表初始化腳本
├── wrangler.toml              # Cloudflare Pages 與 D1 binding 設定
├── .dev.vars                  # 本地測試環境變數（不進版控）
└── .gitignore
