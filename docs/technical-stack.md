# Technical Stack

本文描述 `yuque-mcp` 当前使用的技术栈和工程工具链。项目本质是一个 Node.js CLI package，同时也是一个 MCP server。

## Runtime and Language

- Runtime: Node.js `>=18.0.0`。
- Language: TypeScript，`strict` 模式，编译目标为 `ES2022`。
- Module system: ESM（`package.json` 中 `type: "module"`）。
- Package entry: `dist/cli.js`，命令名为 `yuque-mcp`。

## Core Dependencies

- `@modelcontextprotocol/sdk`: MCP SDK，用来创建 server、注册 `tools/list` 和 `tools/call` handler，并提供 stdio / streamable HTTP transport（传输层）。
- `axios`: 语雀 HTTP API client。
- `zod`: tool 入参 validation（参数校验）。
- `zod-to-json-schema`: 将 Zod schema 转成 MCP client 可理解的 JSON Schema。

## Configuration and Authentication

当前运行时配置由 `src/config.ts` 统一解析（CLI 和 HTTP 入口共用），然后传给 server 和 `YuqueClient`：

- Token 读取优先级：`YUQUE_TOKEN` -> `--token`。
- Host 读取优先级：`YUQUE_HOST` -> `--host`。
- Markdown 引擎开关读取优先级：`YUQUE_MD_ENGINE` -> `--md-engine`，支持 `ymd`（默认）和 `legacy`。设为 `legacy` 时文档读/建/更与历史版本读取回退传统 OpenAPI v2 Markdown 接口。
- `YUQUE_HOST` / `--host` 传站点或空间地址（如 `https://your-space.yuque.com`），会自动补全 `/api/v2`；已带路径的完整 API base URL 原样使用。
- 2.0 起移除了 `YUQUE_PERSONAL_TOKEN`、`YUQUE_BASE_URL`、`--base-url`：运行时不再读取，检测到时仅打印迁移警告（`findRemovedSettingWarnings`）；`install` 遇到 `--base-url` 直接报错。
- 默认语雀 API base URL 由 `YuqueClient` 提供：`https://www.yuque.com/api/v2`。
- 请求认证 header 为 `X-Auth-Token`。
- HTTP 入口（`src/index.ts`）监听 `PORT`，默认 `3000`。
- 所有环境变量直接从进程环境读取，项目不加载 `.env` 文件。

HTTP 入口（`src/index.ts`）额外支持：

- `PORT`: 监听端口，默认 `3000`。
- `HOST`: 绑定地址，默认 `127.0.0.1`（回环）。默认开启 DNS rebinding 防护（校验 Host header）；显式设置为非回环地址时防护关闭，网络暴露需自行加认证层。

## Development Tooling

- `tsx`: 本地开发运行 TypeScript 入口，`npm run dev` 会 watch `src/cli.ts`。
- `typescript`: `npm run build` 负责编译到 `dist/`，并给 `dist/cli.js` 加执行权限。
- `vitest`: 单元测试、contract tests 和 real API smoke tests。`npm test` 单次运行全量测试，`npm run test:watch` 进入 watch 模式。
- `@vitest/coverage-v8`: 测试覆盖率。
- `eslint`: TypeScript lint。
- `prettier`: 代码格式化。
- `conventional-changelog-cli`: 生成 changelog。
- `scripts/new-tool.js`: `npm run new:tool -- <domain> <yuque_tool_name>` 生成新 tool 骨架和步骤清单。

## Test Layers

- Tool tests: 覆盖各 domain tool handler 的行为。
- Service tests: 覆盖 `YuqueClient` API wrapper。
- MCP contract tests: 固定 MCP tool surface、JSON Schema 和 OpenAPI 映射。`tests/mcp/tool-call-contract.test.ts` 还会把每个 tool 实际发出的 HTTP 请求（path、query、body）交给 `tests/mcp/api-request-spec.ts` 对照 API 规格校验：未声明的字段、缺失的必填字段、类型不符和 enum 以外的值都会失败。
- Real API smoke tests: 通过环境变量显式开启（见下节），用真实语雀 API 验证读路径和可选写回读回路径。

## API Specs

请求校验使用仓库内的两份 OpenAPI 规格文件：

- `scripts/yuque-openapi.json`: 语雀公开 v2 OpenAPI 文档快照。
- `scripts/yuque-openapi-extensions.json`: 本项目使用、但尚未收录进主 OpenAPI 快照的语雀 v2 接口补充规格（小记 `/notes`、YMD `/yfm/docs` 含新建与章节分段读写、历史版本 `format=ymd`、画板 `/yfm/boards`）。

更新步骤：同步最新语雀 OpenAPI 文档至 `scripts/yuque-openapi.json`，同步核对 `scripts/yuque-openapi-extensions.json`（若主文档已覆盖对应接口，可移除重复条目），然后运行 `npm run check` 验证。

## Test Environment Variables

Real API smoke tests（`tests/real-api/smoke.test.ts`）默认跳过，通过以下环境变量显式开启：

- `YUQUE_REAL_API=1`: 开启 real API smoke tests，未设置时整个 describe 跳过。
- `YUQUE_TOKEN` 或 `YUQUE_MCP_TEST_TOKEN`: 真实 API 认证 token，必须提供其一（前者优先）。
- `YUQUE_HOST`: 可选，指向空间或私有部署实例。
- `YUQUE_REAL_REPO_ID`: 可选，指定被测知识库；未设置时自动发现当前用户的第一个知识库。
- `YUQUE_REAL_WRITE=1` 且 `YUQUE_REAL_WRITE_NOTE_ID=<note id>`: 可选，开启写路径测试；会更新指定小记并在测试结束时恢复原内容，请使用专门的 scratch 小记。

示例：

```bash
YUQUE_REAL_API=1 YUQUE_TOKEN=<token> npx vitest run tests/real-api/smoke.test.ts
```

另外，packed install smoke（`npm run smoke:pack-install`）可用 `YUQUE_MCP_SMOKE_NPM_CACHE` 覆盖 npm cache 路径，CI workflow 已设置该变量。

## Continuous Integration

- 主 CI（`.github/workflows/ci.yml`）在 Node.js 18/20/22/24 矩阵上运行 `npm run check`（lint、format:check、typecheck、test、build，与本地质量门同一条命令）和两个 dist smoke tests，另有独立 job 收集测试覆盖率。
- Real API smoke（`.github/workflows/real-api-smoke.yml`）只跑读路径，使用 repo secret `YUQUE_MCP_TEST_TOKEN`（专用测试账号）和可选 repo variable `YUQUE_REAL_REPO_ID`。触发方式：手动 workflow_dispatch、每周定时、或给 PR 打 `real-api` label（label 权限即授权门槛）。写路径测试永不在 CI 开启。

## Release Shape

项目通过 npm package 发布，`package.json` 的 `files` 只包含 `dist`、README、LICENSE 和 CHANGELOG。`prepublishOnly` 会先执行 `npm run build`。
