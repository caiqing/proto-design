# proto-design

课前复盘工作台的可点击草稿。教练导入 PGN，看少量关键局面，确认或改写要教的着法，给技能打标记，再看跟踪图。

## 运行

静态草稿（不登录、不调用模型）：

```bash
npm install
npm test
npm run dev
```

浏览器打开本地地址后，从学员列表进入。界面是简体中文。数据是样例，写在这台浏览器里，可在「教学约定」页恢复。

本机后端（登录、模型、编译页）听在 **4371**，默认只绑 `127.0.0.1`。不要绑 `0.0.0.0`。

```bash
npm install
npm test
npm run build
cp .env.example .env
# 在 Mini 的 .env 里填 SESSION_SECRET、LOGTO_APP_ID、LOGTO_APP_SECRET、MODELHUB_API_KEY
npm run serve
```

浏览器打开 `http://127.0.0.1:4371/`。未登录只看到登录页。Mini 上若要让同一台 NetBird 网络里的设备打开，把 `HOST` 写成 `127.0.0.1,100.121.149.22`，来源写成 `http://127.0.0.1:4371` 和 `http://100.121.149.22:4371`。建议目录是 `/Users/aki/projects/chess-coach-preclass`，保活示例在 `deploy/mini/com.mindvector.chess-coach-preclass.plist`。用 Mini 上的 nvm Node `v22.23.3`，不要用默认的 node alpha。

Logto 仍是已有的 `https://auth.mindvector.cn`。须另行登记课前复盘这个应用，回调 `http://127.0.0.1:4371/auth/callback` 与 `http://100.121.149.22:4371/auth/callback`，退出后回到对应的 `/`。应用编号和密钥只放 Mini 的 `.env`。还没登记时，登录页会说明不能登录。

模型是 `https://modelhub.wuhancloud.cn/v1` 的 `gpt-6.2-sol`。钥匙只放 `MODELHUB_API_KEY`。编译页文件夹只读；没有 Drive 凭据时，模型只能引用仓库里已核对的三条要点。

## 这期没有做的

运行时不调用引擎，也不连接 Lichess 或其他棋谱网站。样例局面的偏好是事先写好的，可以和模型另写的一版并存。新贴上的 PGN 只显示棋盘和着法，并标明待教练补充；可以请模型写建议。给孩子的纸面不放文献、引擎评分和名次。公开试用页不在这次更新里。
