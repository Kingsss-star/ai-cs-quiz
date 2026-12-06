# 人工智能与计算科学 A · 刷题网站

纯静态单页应用，**零依赖、零构建、不联网**。直接双击 `index.html` 就能刷题。

## 题库

319 题，全部来自本资料库的习题集（只收三种可自动判分的题型）：

| 题型 | 数量 | 判分方式 |
|---|---|---|
| 单选题 | 244 | 选中项 === 正确项 |
| 判断题 | 62 | 正确 / 错误 |
| 填空题 | 13 | 归一化后精确匹配（去空格、统一全半角、去首尾标点）；其中 1 道多空题改为「对照答案自判」 |

## 功能

- **刷题**：顺序 / 随机 / 智能（按错误率加权）/ 错题重刷 / 收藏练习 / **按章节练习**（对应 2026 考试大纲九章）
- **答完即揭晓**：无论答对答错，判定面板都会显示**正确答案**、**深度解析**（核心推理 + 逐项辨析 + 考点），并附该题**累计答错次数**
- **每题错误次数**：刷题页判定区、错题本、统计页「最常错的题」三处可见；累计次数只增不减，错题本移出也不清零
- **错题本**：答错自动进入，连续答对 2 次移出
- **统计**：累计对错、总正确率、分题型正确率、**分章节正确率**、最近 7 天、最常错的 10 题
- **章节归类**：每题标出所属章节，首页可按章汇总与进入练习（依据 2026 考试大纲）
- **模拟考**：30 单选×2 + 15 判断×2 + 5 填空×2 = 100 分，可设及格线与时长
- **外观**：四套皮肤（朱砂 / 琥珀 / 墨绿 / 终端）+ 字号 14–21px
- **数据**：进度存本机 localStorage，支持导出 / 恢复 JSON 备份
- **键盘**：A–D 或 1–4 选择，← 上一题，Enter 下一题

## 本地预览

双击 `index.html` 即可（数据用 `<script src>` 加载，`file://` 下也能跑）。

想用 HTTP 方式（更接近部署环境）：

```powershell
.\serve.ps1
# 浏览器打开 http://127.0.0.1:8080/
```

## 重新生成题库

题库由 `tools/build_data.py` 从 `_pkg\习题集构建\` 的源数据模块生成：

```powershell
python tools\build_data.py        # 写 data/questions.js
node   tools\selftest.mjs         # 数据与判分自检（4076 项）
```

## 部署到 GitHub Pages（三种方式）

1. **新建仓库**：把整个 `09_刷题网站` 目录内容推到一个新仓库的 `main` 分支 → 仓库 Settings → Pages → Source 选 `Deploy from a branch`，分支 `main` / 目录 `/ (root)` → 等 1 分钟，地址为 `https://<用户名>.github.io/<仓库名>/`。
2. **网页上传**：在 GitHub 新建仓库 → Add file → Upload files，把 `index.html`、`assets/`、`data/`、`.nojekyll` 一起拖进去 → 同样开 Pages。
3. **现有仓库子目录**：放进已有仓库的子目录，Pages 地址追加该子目录路径。

> `.nojekyll` 必须一起上传，否则 GitHub 的 Jekyll 会忽略部分文件。

## 目录

```
index.html            页面骨架
assets/style.css      设计系统与组件
assets/core.js        判分与计数（浏览器 / Node 共用）
assets/app.js         状态机、路由、渲染
data/questions.js     题库（生成物，勿手改）
tools/build_data.py   题库生成器
tools/explanations.json  每题解析（319 条，按 id 对应）
tools/chapters.py        九章分类规则（依据 2026 考试大纲）
tools/merge_exps.py      解析合并与一致性校验
tools/selftest.mjs    自检
serve.ps1             本地预览
```
