<div align="center">

<a href="https://www.yuque.com/"><img src="https://avatars.githubusercontent.com/u/34602419?s=200&v=4" width="96" alt="语雀 logo"></a>

<h1>Yuque MCP Server</h1>

让 Claude、Cursor 等 AI 助手通过 [Model Context Protocol](https://modelcontextprotocol.io/)<br>直接读写你的[语雀](https://www.yuque.com/)知识库。

[![CI][ci-image]][ci-url] [![npm version][npm-image]][npm-url] [![npm downloads][download-image]][download-url] [![License][license-image]][license-url]

[快速开始](#快速开始) · [工具列表](#工具列表21-个) · [常见问题](#常见问题) · [文档](./docs/README.md) · [English](./README.md)

</div>

接入之后，你可以直接对 AI 助手说：

> 「搜一下我语雀里所有关于灰度发布的文档，给我一页总结」
>
> 「把今天的会议记录整理成文档，存到『技术调研』知识库」
>
> 「给这篇设计文档加一张部署流程图」

## 快速开始

**第一步：获取 Token** —— 前往[语雀开发者设置](https://www.yuque.com/settings/tokens)创建个人访问令牌。如果使用绑定空间的团队 Token，记下空间地址（例如 `https://your-space.yuque.com`），稍后作为 `--host` 传入。

**第二步：一键安装** —— 一条命令自动定位当前操作系统下的配置文件，把 `yuque` 条目合并进去，不影响已有的其他 server：

```bash
npx yuque-mcp install --token=YOUR_TOKEN --client=cursor
```

支持的客户端：`claude-desktop` · `vscode` · `cursor` · `windsurf` · `cline` · `trae` · `qoder` · `opencode`。想要问答式引导？运行 `npx yuque-mcp setup`。

<details>
<summary><b>Claude Code</b></summary>

直接注册 server：

```bash
claude mcp add yuque -- npx -y yuque-mcp --token=YOUR_TOKEN
```

</details>

<details>
<summary><b>其他 MCP 客户端（通用配置）</b></summary>

任何支持 stdio 传输的 MCP 客户端都可以接入——各客户端的配置文件路径见 [docs/clients.md](./docs/clients.md)。

```json
{
  "mcpServers": {
    "yuque": {
      "command": "npx",
      "args": ["-y", "yuque-mcp"],
      "env": { "YUQUE_TOKEN": "YOUR_TOKEN" }
    }
  }
}
```

</details>

**第三步：重启客户端**，开始使用。

## 配置

| 配置项            | 环境变量 / CLI 参数       | 说明                                                                                       |
| ----------------- | ------------------------- | ------------------------------------------------------------------------------------------ |
| Token **（必填）** | `YUQUE_TOKEN` / `--token` | 个人或团队语雀 API Token                                                                   |
| Host（可选）      | `YUQUE_HOST` / `--host`   | 语雀站点或空间地址，例如 `https://your-space.yuque.com`——绑定空间的团队 Token 和私有化部署必须设置 |

站点根地址会自动规范化为 `/api/v2`，不设置时默认 `https://www.yuque.com/api/v2`。

```bash
# 团队 Token / 私有化部署
npx yuque-mcp install --token=YOUR_TOKEN --client=cursor --host=https://your-space.yuque.com
```

<details>
<summary>从旧配置迁移？</summary>

从 2.0 起，`YUQUE_PERSONAL_TOKEN`、`YUQUE_BASE_URL` 和 `--base-url` 不再生效，Server 启动时会打印警告并忽略它们。请在客户端配置中改名：

| 已移除                 | 改用          |
| ---------------------- | ------------- |
| `YUQUE_PERSONAL_TOKEN` | `YUQUE_TOKEN` |
| `YUQUE_BASE_URL`       | `YUQUE_HOST`  |
| `--base-url`           | `--host`      |

`YUQUE_HOST` 同样接受以 `/api/v2` 结尾的完整 API 地址，原有值可以直接搬过去。重新执行 `npx yuque-mcp install` 也会用新变量名重写配置。

</details>

## 工具列表（24 个）

每次调用只走一条语雀 API 链路。

| 分类       | 工具                    | 说明                                          |
| ---------- | ----------------------- | ---------------------------------------------- |
| **用户**   | `yuque_get_user`        | 获取当前 Token 对应的认证用户                 |
| **搜索**   | `yuque_search`          | 搜索文档或知识库，支持分页                    |
| **知识库** | `yuque_list_books`      | 列出用户的知识库，默认当前用户                |
|            | `yuque_get_book`        | 按 ID 或 namespace 获取知识库                 |
|            | `yuque_create_book`     | 创建知识库                                    |
|            | `yuque_update_book`     | 更新名称、slug、描述或公开状态                |
| **文档**   | `yuque_list_docs`       | 列出知识库下的文档，支持分页                  |
|            | `yuque_get_doc`         | 读取完整内容——默认 markdown，可选 `lake` / `html` |
|            | `yuque_create_doc`      | 在知识库中创建文档                            |
|            | `yuque_update_doc`      | 更新文档正文或元数据                          |
|            | `yuque_get_doc_outline` | 获取文档标题章节大纲与章节引用                |
|            | `yuque_get_doc_section` | 读取单个章节正文及并发校验哈希                |
|            | `yuque_update_doc_section` | 按章节引用与哈希乐观锁替换单个章节正文     |
|            | `yuque_list_doc_versions` | 列出文档已发布的版本                        |
|            | `yuque_get_doc_version` | 读取某个版本的正文和 diff                     |
| **目录**   | `yuque_get_toc`         | 读取知识库目录                                |
|            | `yuque_update_toc`      | 追加或移动单个目录节点                        |
| **小记**   | `yuque_list_notes`      | 分页列出小记，可按状态过滤                    |
|            | `yuque_get_note`        | 读取小记完整内容                              |
|            | `yuque_create_note`     | 创建小记                                      |
|            | `yuque_update_note`     | 更新小记                                      |
| **画板**   | `yuque_get_resource`    | 从文档中读取画板（思维导图 / 流程图 / 架构图）|
|            | `yuque_create_resource` | 在文档中创建画板                              |
|            | `yuque_update_resource` | 更新文档中的画板                              |

特别地，`yuque_update_doc` 不能在同一次调用里同时更新 markdown 正文和 `title` / `slug` / `public` 元数据，需要分两次调用。完整契约（包括 YMD markdown API 与 legacy document API 的路由规则）见 [docs/capability-scope.md](./docs/capability-scope.md)。

**当前不支持：**评论读写、附件上传与文件管理、权限与成员管理、文档分段编辑，以及画板之外的结构化资源类型。

## 写操作提示

create / update 类工具会真实修改你知识库里的内容，server 的权限边界就是 Token 的权限边界。请妥善保管 Token；如果只操作某一个空间，建议使用绑定该空间的团队 Token（配合 `YUQUE_HOST`）。发现安全问题请查看 [SECURITY.md](./SECURITY.md)。

## 常见问题

| 错误                          | 解决方案                                                              |
| ----------------------------- | ---------------------------------------------------------------------- |
| `YUQUE_TOKEN ... is required` | 设置 `YUQUE_TOKEN=YOUR_TOKEN` 或传入 `--token=YOUR_TOKEN`             |
| `401 Unauthorized`            | Token 无效或已过期——到[语雀设置](https://www.yuque.com/settings/tokens)重新生成 |
| `429 Rate Limited`            | 请求过于频繁，稍等后重试                                              |
| `410 Gone`                    | 资源已被永久删除或 API 端点已废弃——确认目标文档 / 知识库仍然存在      |
| 找不到工具                    | 更新到最新版本：`npx -y yuque-mcp@latest`                             |
| 找不到 `npx` 命令             | 安装 [Node.js](https://nodejs.org/)（v18 或更高版本）                 |

## 开发

```bash
git clone https://github.com/yuque/yuque-mcp-server.git
cd yuque-mcp-server
npm install
npm test              # 运行测试
npm run build         # 编译 TypeScript
npm run dev           # 开发模式（热重载）
```

架构、技术栈和完整工具契约见 [docs/](./docs/README.md)。欢迎贡献——见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 链接

- [语雀 API 文档](https://www.yuque.com/yuque/developer/api)
- [Model Context Protocol](https://modelcontextprotocol.io/)
- [Yuque AI Ecosystem](https://yuque.github.io/yuque-ecosystem/)——基于本 server 构建的 Skills 与 Plugin

## 许可证

[MIT](./LICENSE)

[ci-image]: https://img.shields.io/github/actions/workflow/status/yuque/yuque-mcp-server/ci.yml?style=flat-square&label=CI
[ci-url]: https://github.com/yuque/yuque-mcp-server/actions/workflows/ci.yml
[npm-image]: https://img.shields.io/npm/v/yuque-mcp?style=flat-square
[npm-url]: https://www.npmjs.com/package/yuque-mcp
[download-image]: https://img.shields.io/npm/dm/yuque-mcp?style=flat-square
[download-url]: https://www.npmjs.com/package/yuque-mcp
[license-image]: https://img.shields.io/github/license/yuque/yuque-mcp-server?style=flat-square
[license-url]: ./LICENSE
