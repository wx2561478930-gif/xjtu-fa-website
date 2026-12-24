# GitHub + Altare 免费服务器完整部署与运维指南

本指南面向**西安交通大学学生足球协会官方网站**，从零带你把代码上传到 GitHub、部署到 Altare 免费 Node.js 服务器，并覆盖换届交接、防丢备份和未来升级独立域名 + HTTPS 的全流程。

---

## 第一步：把项目代码托管到 GitHub

> **安全提醒**：本项目已在 `.gitignore` 中排除了 `data/`、`uploads/`、`node_modules/` 和 `.env`，所以上传代码时不会泄露数据库和密钥。

### 方式 A：使用 Git 命令行上传（推荐）
1. 登录 [GitHub](https://github.com)，点击右上角 **`+` → `New repository`**，创建一个仓库（例如命名为 `xjtu-fa-website`，**Public 或 Private 均可**，不勾选自动生成 README）。
2. 在本机打开终端，进入项目目录并推送代码：
   ```bash
   cd C:\Users\Rinka\.gemini\antigravity\scratch\xjtu-fa-website
   git init
   git add .
   git commit -m "init: 西安交通大学学生足球协会官方网站"
   git branch -M main
   git remote add origin https://github.com/<你的GitHub用户名>/xjtu-fa-website.git
   git push -u origin main
   ```

### 方式 B：如果电脑尚未安装 Git（零命令行上传）
1. 在 GitHub 上新建一个空仓库 `xjtu-fa-website`。
2. 可以安装图形化工具 [GitHub Desktop](https://desktop.github.com/) 直接选择本文件夹发布；或者在新建仓库页面点击 **`uploading an existing file`**，直接把项目里的所有文件和子文件夹（`src/`、`public/`、`package.json`、`.gitignore`、`.env.example` 等）拖入上传并点击 **Commit changes**。

---

## 第二步：在 Altare 创建并部署 Node.js 实例

1. 登录 Altare 控制台（`altare.gg` / `altr.cc`）。
2. 新建一个 **Application / Node.js** 服务器实例：
   - **运行环境（Runtime / Egg）**：选择 **Node.js**（推荐 **Node.js 20** 或 **Node.js 22**，最低要求 Node 18）。
   - **代码来源（GitHub / Git Repository）**：填入你的 GitHub 仓库地址 `https://github.com/<你的GitHub用户名>/xjtu-fa-website.git`，分支填写 `main`。（如果是私有仓库，请按 Altare 面板提示绑定 GitHub 账号或填写 Personal Access Token）。
3. 检查启动配置（Startup / Variables）：
   - **安装依赖命令**：`npm install --omit=dev`（或 `npm install`）
   - **启动命令（Start Command）**：`npm start`（等价于 `node src/server.js`）
   - **端口配置**：程序已自动读取 Altare 注入的 `PORT` 或 `SERVER_PORT` 环境变量，并绑定 `0.0.0.0`，**无需手动修改代码里的端口**。
4. **强烈建议配置的环境变量（Environment Variables）**：
   | 变量名 | 建议值 | 说明 |
   | --- | --- | --- |
   | `SESSION_SECRET` | 随便生成一串 32 位以上随机英文数字 | 用于加密管理员登录 Cookie，防止重启或泄密 |
   | `INIT_ADMIN_USERNAME` | `admin`（或自定义如 `xjtufa_admin`） | 首次建库时的超级管理员用户名 |
   | `INIT_ADMIN_PASSWORD` | 设置一个强密码（例如 `Xjtu@2026#Soccer`） | 首次建库时的初始超管密码（仅首次空库生效） |
   | `SEED_DEMO_DATA` | `true`（想要空白库则填 `false`） | 是否预置西交大足协示范公告、资料与存档 |
5. 点击 **Start / Deploy** 启动服务器。观察控制台日志，看到如下输出即说明启动成功：
   ```text
   ======================================================
    西安交通大学学生足球协会官方网站 (XJTUFA) 已启动
    监听地址: http://0.0.0.0:xxxx
   ======================================================
   ```

---

## 第三步：上线后 5 分钟必做安全与初始化清单

打开 Altare 分配给你的访问地址（例如 `http://xxx.altr.cc:端口` 或平台子域名）：

1. **检查官网前台**：浏览首页、协会介绍、通知公告、资料下载、记录存档，顺手用手机微信打开测试排版。
2. **登录管理后台**：在地址末尾加上 `/admin` 进入后台。
   - 若未设置自定义环境变量，默认初始超管账号为：`admin`，密码为：`XjtuFA@2026`。
3. **第一时间修改默认密码**：进入后台后，点击左侧底部的 **「改密码」**（或顶部红色安全条）将密码改为强密码。
4. **替换正式品牌素材**：在左侧进入 **「协会与站点设置」**：
   - 上传正式的**西交大足协会徽 Logo**；
   - 上传一张交大绿茵场横幅作为**首页头图**（系统会自动压缩，不占大空间）；
   - 上传**官方微信公众号二维码**和**招新/赛事交流群二维码**；
   - 按实际情况修改协会简介、各部门架构与联系邮箱，点击 **「保存全部设置」**。
5. **整理或删除示范数据**：在「通知公告」「资料下载」「记录存档」中将带 `【示范】` 的内容改为协会真实公告/规程/历届战绩，或直接删除。

---

## 第四步：日常运维、换届交接与数据防丢（非常重要！）

### 1. 怎么合理节省免费服务器空间？
- 后台上传图片（正文插图、存档照片、封面、二维码）时，前端会自动将大图缩放到合理清晰度并压缩体积，普通照片直接传本地即可。
- 常规办公文档（PDF、Word、Excel、≤25MB 压缩包）直接选 **「本地直接上传」**，师生点击一步直下。
- 高清摄影原图包（几百 MB）或整场比赛录像，请在资料下载或记录存档中使用 **「外链模式」**（如贴入百度网盘/夸克网盘链接 + 提取码，或 B 站视频链接），既流畅又不爆免费服磁盘。

### 2. 定期防丢备份与 3 分钟服务器搬家
免费服务器随时可能遇到节点维护、规则调整或忘记续期被回收。**请务必养成备份习惯！**
- **备份**：超级管理员登录 `/admin` → **「整站备份与恢复」** → 点击 **「立即下载整站备份包 (.zip)」**，将其保存到协会公共网盘或会长电脑中（建议每月一次，或每次大赛结束后立刻备份一次）。
- **搬家恢复**：如果以后要换到新服务器（其他免费平台、云服务器或校内服务器），只需在新服务器部署本代码并启动，登录后台 → **「整站备份与恢复」** → 上传刚才下载的 `.zip` 文件并点击恢复，3 分钟内所有公告、资料、历史存档、图片、干事账号原样复活！

### 3. 社团每年换届怎么平滑交接？
1. 老会长登录 `/admin` → **「干事账号与换届」** → 点击 **「+ 新增管理员/干事」**，给新会长建一个 **超级管理员** 账号。
2. 新会长登录自己的超管账号，修改密码，并导出一次整站备份留底。
3. 新会长在账号列表中，对已离任的学长学姐点击 **「编辑 → 取消勾选启用状态」**。账号停用后对方将立刻失去后台权限，但历史上他们发布的公告和存档署名都会永久保留。
4. 为新一届竞赛部、秘书处、宣传部干事分别创建独立的 **普通干事** 账号。

---

## 第五步：以后升级独立域名 + Cloudflare 免费 HTTPS（微信群友好）

当你后续准备买一个几十元/年的独立域名（如 `xjtufa.org` / `xjtufa.club` / `xjtufa.site`）让官网更正式、微信里打开不报不安全提示时：

1. 将域名托管到免费的 **Cloudflare**（修改域名注册商的 NS 服务器为 Cloudflare 提供的 NS）。
2. 按 Altare 面板的 Custom Domain 指南添加你的域名，并在 Cloudflare DNS 中添加对应的 `A` 记录或 `CNAME` 记录（开启小黄云代理 Proxied）。
3. 如果 Altare 给的是非 80/443 端口（例如 `25565`），可使用 Cloudflare 的 **Origin Rules** 将域名 443 端口流量转发到你的 Altare 端口（或者直接使用 Altare 自带的 Custom Domain 反向代理功能）。
4. 在 Cloudflare 的 **SSL/TLS** 中选择 **Flexible**（若 Altare 后端未配证书）或 **Full**（若 Altare 后端已配证书），并开启 **Always Use HTTPS**。
5. **无需修改本站任何代码**！本网站已默认开启 `trust proxy` 且全站采用相对路径，接入 HTTPS 后会自动适配安全 Cookie 与静态资源访问。
