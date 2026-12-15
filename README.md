# 請記得我在哪

個人物品收納紀錄網站。收東西的時候記下放在哪裡，要找的時候搜尋一下就知道。

## 功能

- **物品紀錄**：名稱、收納地、收納日期、數量、備註
- **照片**：物品和收納地都可以拍照，張數不限（上傳前會自動壓縮）
- **收納地分層**：自己建立，層數不限，例如「臥室 › 衣櫃 › 第二層抽屜」
- **搬移**：可以換收納地、一次搬好幾件，也能整個收納地搬到別處；每次搬移都會留下紀錄，搬錯了可以復原
- **搜尋**：用名稱、標籤、分類、收納地名稱、備註都找得到，多個關鍵字用空白分開
- **分類與標籤**：附一組預設分類，可以自己新增、改名、刪除、排序；標籤有自己的清單，可以新增、改名、刪除，一件物品可以選很多個。收東西時也能直接在表單裡新增分類和標籤
- **提醒**：快到期（藥品、食品、保固）、借出中、很久沒動的東西，會顯示在首頁
- **借出紀錄**：記下借給誰、哪一天借的
- **QR 標籤**：替收納箱、抽屜印出 QR code，用手機相機一掃就能看到裡面有什麼
- **匯出**：Excel 可開啟的 CSV 清單，以及完整的 JSON 備份（可再匯入）
- **放到手機主畫面**：可以加到手機主畫面，用起來像 App

## 架構

- 網站：純 HTML / CSS / JavaScript，放在 GitHub Pages
- 資料與照片：Supabase（免費方案：資料庫 500 MB、照片 1 GB）
- 登入：Email + 密碼；每個帳號只看得到自己的資料（資料庫用 Row Level Security 保護）
- `config.js` 留空時是**示範模式**，資料只存在目前這個瀏覽器

## 設定步驟

### 1. 建立 Supabase 專案

1. 到 <https://supabase.com> 註冊並登入，按 **New project**
2. 填寫：
   - **GitHub (optional)**：不用連結，留空
   - **Project name**：例如 `remember-where`
   - **Database password**：按 Generate a password，自己存好（網站用不到，但之後管理資料庫可能要用）
   - **Region**：**Asia-Pacific**
   - **Data access**：三個選項都勾（就算沒勾，下一步的 SQL 也會補上權限）
3. 按 **Create new project**，等 1～2 分鐘建立完成

### 2. 建立資料表

1. 左側選單 **SQL Editor** → **New query**
2. 把 `supabase/schema.sql` 的內容整份貼上 → 按 **Run**
3. 看到 `Success. No rows returned` 就完成了

### 3. 設定登入網址

**Authentication → URL Configuration**：

- **Site URL**：填 GitHub Pages 的網址，例如 `https://你的帳號.github.io/remember-where/`
- **Redirect URLs**：加入同一個網址

這樣確認信和重設密碼信裡的連結，才會開回你的網站。

> 只有你自己用的話，也可以到 **Authentication → Sign In / Providers → Email**，把 **Confirm email** 關掉，註冊後就能直接登入，不用收確認信。

### 4. 填入連線設定

**Project Settings → API**（或 **Data API**）裡有兩個值，填進 `config.js`：

```js
window.APP_CONFIG = {
  SUPABASE_URL: 'https://xxxxxxxx.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOi...（anon public key）'
};
```

anon public key 本來就是給網頁用的公開金鑰，資料靠資料庫的權限規則保護，放在公開的 GitHub 上是安全的。**不要**填 `service_role` key。

### 5. 放上 GitHub Pages

1. 在 GitHub 建立新的 repository，例如 `remember-where`，設為 **Public**（免費帳號的 GitHub Pages 需要公開 repo）
2. 把這個資料夾裡的所有檔案上傳（網頁上按 **Add file → Upload files**，整批拖進去）
3. **Settings → Pages** → Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)` → Save
4. 等 1～2 分鐘，網址會是 `https://你的帳號.github.io/remember-where/`

### 6. 開始使用

打開網址 → 建立帳號 → 登入。之後在手機上：

- **iPhone**：Safari 打開網址 → 分享按鈕 → 「加入主畫面」
- **Android**：Chrome 打開網址 → 右上角 ⋮ →「安裝應用程式」或「加到主畫面」

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `index.html` | 頁面骨架 |
| `style.css` | 外觀 |
| `app.js` | 所有功能 |
| `config.js` | Supabase 連線設定 |
| `sw.js`、`manifest.webmanifest`、`icons/` | 加到主畫面用 |
| `supabase/schema.sql` | 資料表、權限與照片空間 |

## 怎麼更新網站

網站和資料是分開的：更新網站只會換掉程式和外觀，Supabase 裡的物品、收納地、照片都不受影響。

改好的檔案推上 GitHub 之後，GitHub Pages 會自動重新發布，約 1～2 分鐘生效。

- **在 GitHub 網頁上改**：打開 repo 裡要改的檔案 → 右上角鉛筆圖示 → 修改 → **Commit changes**
- **在電腦上用 git**：在專案資料夾執行

  ```powershell
  git add -A
  git commit -m "說明這次改了什麼"
  git push
  ```

  換電腦或資料夾不見時，先用 `git clone https://github.com/liamwakaita-pixel/remember-where` 下載一份

- 如果更新需要改資料表，會另外附一段 SQL，到 Supabase 的 SQL Editor 執行一次即可

手機上如果還看到舊版，把 App 關掉重開一次即可。
