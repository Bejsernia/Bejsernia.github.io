# Bejsernia 的个人网站

Python 在构建时把 Markdown 转成静态 HTML。GitHub Pages 托管 `dist/`，读者浏览时只需要浏览器。所有文章都可在 `content/` 中编辑。

## 本地预览

在项目根目录使用 Python 3.11 或 3.12 运行以下命令。Windows 也可用 `py -3.12` 代替 `python`。

```powershell
python -m pip install -r requirements.txt
python build.py
python -m http.server 8066 --bind 127.0.0.1 --directory dist
```

打开 [首页](http://127.0.0.1:8066/) 或 [文章管理](http://127.0.0.1:8066/admin/) 。预览服务器只提供静态文件。每次修改内容后重新运行 `python build.py`。构建会重新生成整个 `dist/`，请在源码目录修改内容。

## 日常维护

- `content/<slug>.md` 存放文章。文件名决定 `/posts/<slug>/`，发布后保持文件名稳定。开头两个分隔线之间是 JSON 元数据，之后是 Markdown 正文。
- `static/posts/<slug>/` 放文章图片，既支持相对地址，也支持以 `/posts/` 开头的地址。
- `profile.json` 管理首页的中英文简介、联系信息和学术主页。
- `research/` 独立存放论文。每篇论文用同名的 `.json` 保存出处、摘要和链接，用 `.zh.md` 和 `.en.md` 保存介绍。两种语言的介绍都可以用 `<!--results-->` 指定图表位置。
- 中文沿用原地址，英文使用 `/en/` 前缀。切换语言会打开对应页面。博客正文保留原文，英文标题和分类可在 `translations.json` 中维护。
- `templates/` 存放页面模板，`static/site.css` 管理颜色、字体和布局。正文代码高亮由 Pygments 生成。
- `migrate.py` 是一次性迁移工具。当前目录已完成迁移。若从空目录重新导入，使用 `python migrate.py ../Hugo_page/bejsernia-blog/content`。同名文件会拒绝覆盖。迁移后应检查外部链接和图片。

## 首次切换到 GitHub Pages

1. 从 [Bejsernia.github.io](https://github.com/Bejsernia/Bejsernia.github.io) 的 main 分支建立独立工作副本，保留旧提交以便回退。把本项目的源码放在该仓库根目录，包含隐藏目录 `.github` 和 `.gitignore`。确认仓库里有 `content/`、`static/`、`templates/` 和 `build.py`。
2. 先在独立分支构建并检查 `dist/`。上线时在仓库的 Settings → Pages → Build and deployment 将 Source 改成 GitHub Actions，再把新版合入 main。工作流只发布构建输出，旧版静态文件不会被复制到新站。
3. 查看 Actions 的 Publish blog 工作流，确认发布成功，再检查首页、文章、图片、RSS 和 `/admin/`。如需回退，恢复原发布源对应的旧提交。升级后使用新工作流发布，停用旧项目的 `deploy.sh`。

## 在线写作

访问 [文章管理](https://bejsernia.github.io/admin/) 。第一次使用时，在 [GitHub 创建细粒度令牌](https://github.com/settings/personal-access-tokens/new)，仅选择 `Bejsernia.github.io` 仓库并授予 Contents 读写权限。令牌只保留在当前页面内存，刷新或退出后需重新输入。

- 选择「写文章」或点开旧文章。文章地址由小写字母、数字和连字符组成，发布后固定。
- 文章管理默认按年份倒序展示。切换到「分类」或「标签」后可点选名称筛选，也可以继续搜索标题。草稿以本机标记区分。
- 在「分类」或「标签」页点击右侧的管理按钮，选择原名称和操作。重命名使用新名称，合并选择已有名称，删除只移除该分类或标签。确认前可查看完整的受影响文章清单，搜索筛选不会缩小批量修改的范围。所有文章在同一个提交中更新，当前浏览器中的相关草稿也会同步。
- 在编辑器中展开分类或标签，点选已有条目，或者输入新名称并按回车添加。可多选，点击已选条目可移除。新名称随文章发布。
- 「保存草稿」只写入本机浏览器。草稿包含插入的图片，浏览器存储空间有限，清除站点数据会删除草稿。图片单张上限 2 MB。
- 「预览正文」会把 Markdown 发送给 GitHub 的渲染接口，采用 GitHub 风格预览。公开页面使用本站排版。
- 「提交发布」将正文和图片作为一个 Git 提交写到 main。并发提交会触发冲突提示，先保存草稿，再登录核对更改。提交成功后，等待 GitHub Actions 构建。
- 「个人资料」可修改中英文简介、邮箱和 GitHub 主页。点击「添加链接」即可新增学术或社交主页。名称使用 Google Scholar、ORCID、ResearchGate 或 LinkedIn 时自动匹配图标。
- 管理后台是静态页面。GitHub 负责校验写入权限，无需额外服务器或数据库。请勿把令牌放进源码、截图或聊天消息。

## 第三方资源

- Public Sans 由 Fontsource 提供，使用 SIL OFL 1.1。许可证见 `static/fonts/OFL.txt`。
- 图标来自 Lucide，许可证见 `static/icons/Lucide-LICENSE.txt`。
- Google Scholar、ORCID、ResearchGate 和 GitHub 图标来自 Simple Icons，许可见 `static/icons/Simple-Icons-LICENSE.md`。
- 首页为小鼠脑冠状切片的空间配准示意。底层为生成的 H&E 插画，中层模拟 Visium 的空间聚类图，顶层模拟质谱成像的离子强度图。参考 [SpaMTP 小鼠脑实例](https://genomicsmachinelearning.github.io/SpaMTP/articles/Multi-Omic_Mouse_Brain.html) 和 [Vicari 等人的研究](https://www.nature.com/articles/s41587-023-01937-y/figures/2)。三层共享轮廓和对应位置，颜色及分布均为示意。论文图表来自论文图 3a，正文插图来自旧站。
- 鼠标移入脑图后，三层沿配准线合拢，移开时展开。触屏和开启减少动态效果的设备保留分层图。点击配准线可锁定对应位置。
