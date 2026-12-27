# OpenBlog

**[繁體中文](README.md) | [English](README.en.md)**

OpenBlog 把你的 AI 對話記錄變成可發佈的 blog，支援任何想像得到的語言。建基於 Dawn 共用 library @dawn-studio/blog：編輯、發文、審閱、發佈，一條龍完成。

網站：https://openblog.dawnstudio.app/

創始 landing page，Dawn Studio 產品。單一靜態頁面，沒有 tracker。

App icon：`node scripts/build-icons.mjs` 負責繪製；`node --test test/icons.test.mjs`（每次 push 由 CI 執行）檢查已 commit 的像素：同一底色鋪滿至邊緣，標誌位於裁切圓形之內。
