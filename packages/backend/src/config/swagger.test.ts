// 票 #51:Swagger 文档测试(unit——swagger 端点自身不碰库,server.ts 的 NODE_ENV=test guard
// 保证 import 不触发 bootstrap/seed/cleaner,先例与 probeRoutes.test.ts 同源纪律)。
// 对账口径:路由表 64 个操作(multiline grep 盘点,含跨行定义端点;批 16 #57 +4:
// Auth mfa enable-setup/enable-confirm/disable + Monitoring admin mfa-reset;#67 砍挑战流
// setup/confirm -2)——精确相等,不是 ≥。
import '../test/helpers/env.js'; // 环境前置:必须第一个 import(拉起 server.ts→config/env.ts 的 requireEnv 快照)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { app } from '../server.js';
import { isSwaggerEnabled } from './swagger.js';

/** OpenAPI 操作 method 全集(OpenAPI 3.0 路径项合法操作键) */
const METHODS = ['get', 'post', 'patch', 'put', 'delete'] as const;
type Method = (typeof METHODS)[number];

interface OperationObject {
  tags?: string[];
  responses?: Record<string, unknown>;
}
interface PathItem extends Partial<Record<Method, OperationObject>> {}
interface OpenApiSpec {
  openapi?: string;
  info?: { title?: string; version?: string };
  paths?: Record<string, PathItem>;
}

/** 12 个 route 文件 × 端点数的路由表对账基准(2026-11-12 盘点,multiline grep 全量) */
const EXPECTED_OPERATIONS_BY_TAG: Record<string, number> = {
  Probe: 2, // GET /healthz + /readyz(挂 app 根)
  Health: 1, // GET /api/v1/health
  Auth: 15, // 含 forgot/reset-password(跨行定义)、mfa/verify(挑战流 setup/confirm 已砍 #67)与批16 自助三端点
  Users: 5,
  Projects: 12, // 含 batch-archive/batch-restore(批 13b-A3)与归档四操作
  Members: 4, // 嵌套前缀 /api/v1/projects/{id}/members
  Connections: 9, // 含 decrypt-password/launch/clone + 全局 stats(批 13b-A4)
  Audit: 2, // 含 /export CSV
  Monitoring: 6, // dashboard + stats×3 + users/{id}/reset-link + users/{id}/mfa-reset(批 16)
  Backups: 3, // POST /(手动触发,跨行定义)+ GET 列表 + download
  Admin: 4, // /export + /import(422 VAL_001 / 413 SYS_003) + 凭据文件上限 GET/PUT(批次 A)
  Notifications: 3, // #54 read-all
  Credentials: 9, // 凭据保管库批次 A:list/create/get/patch/delete/reveal/files×3(嵌套前缀 /api/v1/projects/{id}/credentials)
};
const EXPECTED_TOTAL_OPERATIONS = Object.values(EXPECTED_OPERATIONS_BY_TAG).reduce((a, b) => a + b, 0); // = 64(批16 +4 后 #67 砍挑战流 setup/confirm -2)

async function fetchSpec(): Promise<OpenApiSpec> {
  const res = await request(app).get('/api-docs/swagger.json');
  expect(res.status).toBe(200);
  return res.body as OpenApiSpec;
}

function countOperations(spec: OpenApiSpec): { total: number; byTag: Record<string, number> } {
  let total = 0;
  const byTag: Record<string, number> = {};
  for (const pathItem of Object.values(spec.paths ?? {})) {
    for (const method of METHODS) {
      const op = pathItem[method];
      if (!op) continue;
      total += 1;
      for (const tag of op.tags ?? []) {
        byTag[tag] = (byTag[tag] ?? 0) + 1;
      }
    }
  }
  return { total, byTag };
}

describe('Swagger /api-docs(票 #51,非生产环境挂载)', () => {
  it('GET /api-docs → 200 且返回 swagger-ui HTML', async () => {
    const res = await request(app).get('/api-docs/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
  });

  it('GET /api-docs/swagger.json → 200 OpenAPI 3.0 文档(单一真相源 config/swagger.ts)', async () => {
    const spec = await fetchSpec();
    expect(spec.openapi).toBe('3.0.0');
    expect(spec.info?.title).toBe('RemoteHub API');
  });

  it(`operations 总数与路由表精确对账 = ${EXPECTED_TOTAL_OPERATIONS}(不是 ≥)`, async () => {
    const spec = await fetchSpec();
    const { total } = countOperations(spec);
    expect(total).toBe(EXPECTED_TOTAL_OPERATIONS);
  });

  it('12 个 tag 分组数量逐一对账(每 route 文件全覆盖)', async () => {
    const spec = await fetchSpec();
    const { byTag } = countOperations(spec);
    for (const [tag, expected] of Object.entries(EXPECTED_OPERATIONS_BY_TAG)) {
      expect(byTag[tag], `tag ${tag} 应有 ${expected} 个操作`).toBe(expected);
    }
    // 注解不允许游离 tag:byTag 总和必须等于 operations 总数
    const tagged = Object.values(byTag).reduce((a, b) => a + b, 0);
    expect(tagged).toBe(EXPECTED_TOTAL_OPERATIONS);
  });

  it('抽查关键路径存在(嵌套前缀/探针/导出导入/重置链接/备份下载)', async () => {
    const spec = await fetchSpec();
    const paths = spec.paths ?? {};
    // probe 挂 app 根(K8s 惯例,无 /api/v1 前缀)
    expect(paths['/healthz']?.get).toBeDefined();
    expect(paths['/readyz']?.get).toBeDefined();
    // 嵌套前缀:members 二级资源
    expect(paths['/api/v1/projects/{id}/members']?.get).toBeDefined();
    expect(paths['/api/v1/projects/{id}/members/{uid}']?.patch).toBeDefined();
    // 批 12 相邻票的高危端点:导入(413 SYS_003)/审计 CSV/重置链接/备份下载
    expect(paths['/api/v1/admin/import']?.post).toBeDefined();
    expect(paths['/api/v1/admin/export']?.post).toBeDefined();
    expect(paths['/api/v1/audit-logs/export']?.get).toBeDefined();
    expect(paths['/api/v1/admin/users/{id}/reset-link']?.post).toBeDefined();
    expect(paths['/api/v1/admin/backups/{filename}/download']?.get).toBeDefined();
    // 认证核心 + mfa/verify(挑战流 setup/confirm 已砍 #67)+ 批16 自助三端点 + admin mfa-reset
    expect(paths['/api/v1/auth/login']?.post).toBeDefined();
    expect(paths['/api/v1/auth/mfa/verify']?.post).toBeDefined();
    expect(paths['/api/v1/auth/mfa/enable-setup']?.post).toBeDefined();
    expect(paths['/api/v1/auth/mfa/enable-confirm']?.post).toBeDefined();
    expect(paths['/api/v1/auth/mfa/disable']?.post).toBeDefined();
    expect(paths['/api/v1/admin/users/{id}/mfa-reset']?.post).toBeDefined();
  });

  it('ErrorResponse 壳与 v2 现行壳一致:v1 四字段(timestamp/path/method/requestId)不存在', async () => {
    // 文档不撒谎红线(快照 §6):v1 的错误壳多四个字段,照抄即文档说谎。
    // 注解 401 走 $ref 短语法(components.responses 复用),JSON 形状为 responses['401'].$ref;
    // 解引用目标 ErrorResponse 的形状由下一个用例在 components 层锁定。
    const spec = await fetchSpec();
    const res401 = spec.paths?.['/api/v1/auth/login']?.post?.responses?.['401'] as
      | { $ref?: string; content?: Record<string, unknown> }
      | undefined;
    expect(res401?.$ref).toBe('#/components/responses/Unauthorized');
    const unauthorized = (spec as unknown as {
      components?: { responses?: { Unauthorized?: { content?: { 'application/json'?: { schema?: { $ref?: string } } } } } };
    }).components?.responses?.Unauthorized;
    expect(unauthorized?.content?.['application/json']?.schema?.$ref).toBe('#/components/schemas/ErrorResponse');
  });

  it('components.schemas.ErrorResponse:顶层仅 success/error,error 内仅 code/message/details', async () => {
    const spec = await fetchSpec();
    const schema = (spec as unknown as {
      components?: {
        schemas?: {
          ErrorResponse?: {
            properties?: Record<string, unknown>;
            required?: string[];
            additionalProperties?: boolean;
          };
        };
      };
    }).components?.schemas?.ErrorResponse;
    expect(schema).toBeDefined();
    const topKeys = Object.keys(schema?.properties ?? {}).sort();
    expect(topKeys).toEqual(['error', 'success']);
    // review 修复(批 12 项 11):锁死 v1 四字段漂移防线两要素,防删定义行不红
    expect(schema?.additionalProperties).toBe(false);
    expect(schema?.required).toEqual(expect.arrayContaining(['success', 'error']));
    const errorKeys = Object.keys(
      (schema?.properties?.error as { properties?: Record<string, unknown> } | undefined)?.properties ?? {},
    ).sort();
    expect(errorKeys).toEqual(['code', 'details', 'message']);
  });

  it('components.schemas.SuccessResponse:统一 success+data wrapper(DTO 不裸用)', async () => {
    const spec = await fetchSpec();
    const schema = (spec as unknown as {
      components?: {
        schemas?: {
          SuccessResponse?: { properties?: Record<string, unknown>; required?: string[] };
        };
      };
    }).components?.schemas?.SuccessResponse;
    expect(schema).toBeDefined();
    expect(Object.keys(schema?.properties ?? {}).sort()).toEqual(['data', 'success']);
    expect(schema?.required).toEqual(expect.arrayContaining(['success', 'data']));
  });

  it('错误码枚举覆盖批 11 红线:VAL_001(422)/SYS_003(413)/SYS_001(500) 在 ErrorResponse.code 枚举内', async () => {
    const spec = await fetchSpec();
    const codeEnum = (spec as unknown as {
      components?: {
        schemas?: {
          ErrorResponse?: {
            properties?: { error?: { properties?: { code?: { enum?: string[] } } } };
          };
        };
      };
    }).components?.schemas?.ErrorResponse?.properties?.error?.properties?.code?.enum;
    expect(codeEnum).toEqual(expect.arrayContaining(['VAL_001', 'SYS_003', 'SYS_001']));
  });
});

describe('响应码快照(批 12 OQ 固化:注解响应块内部错位防线)', () => {
  // 值域=现行错误处理矩阵的合法响应码全集;新端点注解自动被覆盖,不随端点增减同步
  // (operations 总数对账归上方既有用例管,本块不硬编码总数——批 13a impl-B 并行 59→60 不影响本块)
  const LEGAL_RESPONSE_CODES = [200, 201, 400, 401, 403, 404, 409, 413, 422, 429, 500, 503] as const;

  it('全部 operations 的 responses 键 ⊂ 合法值域,且至少含一个 2xx/4xx(新端点自动覆盖)', async () => {
    const spec = await fetchSpec();
    const legal = LEGAL_RESPONSE_CODES as readonly number[];
    for (const [path, pathItem] of Object.entries(spec.paths ?? {})) {
      for (const method of METHODS) {
        const op = pathItem[method];
        if (!op) continue;
        const codes = Object.keys(op.responses ?? {}).map(Number);
        expect(
          codes.length,
          `${method.toUpperCase()} ${path} responses 为空(注解漏 responses 块)`,
        ).toBeGreaterThan(0);
        for (const code of codes) {
          expect(
            legal.includes(code),
            `${method.toUpperCase()} ${path} 响应码 ${code} 越出合法值域(注解笔误)`,
          ).toBe(true);
        }
        expect(
          codes.some((c) => (c >= 200 && c < 300) || (c >= 400 && c < 500)),
          `${method.toUpperCase()} ${path} 应至少含一个 2xx/4xx,实际 ${JSON.stringify(codes)}`,
        ).toBe(true);
      }
    }
  });

  it('关键端点精确快照(批 12 实录:注解 splice 插点错 7 处静默,现以期望表固化)', async () => {
    const spec = await fetchSpec();
    const responsesOf = (path: string, method: Method): string[] =>
      Object.keys(spec.paths?.[path]?.[method]?.responses ?? {}).sort();
    // 期望表以注解源码为据(2026-11-13 盘点);注解响应块增删响应码必须显式改此表——错误口径不再「静默对」
    expect(responsesOf('/api/v1/admin/import', 'post')).toEqual(['200', '401', '403', '413', '422']);
    expect(responsesOf('/api/v1/auth/register', 'post')).toEqual(['201', '401', '403', '409', '422', '429']);
    expect(responsesOf('/api/v1/users/{id}', 'patch')).toEqual(['200', '401', '403', '404', '422']);
  });
});

describe('生产环境不暴露 /api-docs(生产真机 404 由 lead compose 栈验收,此处锁分支逻辑)', () => {
  it("isSwaggerEnabled:仅 production=false(大小写不敏感),development/test/staging 均 true", () => {
    expect(isSwaggerEnabled('production')).toBe(false);
    expect(isSwaggerEnabled('Production')).toBe(false); // 项 9:toLowerCase 防 fail-open
    expect(isSwaggerEnabled('development')).toBe(true);
    expect(isSwaggerEnabled('test')).toBe(true);
    expect(isSwaggerEnabled('staging')).toBe(true);
  });

  it('server.ts 挂载段被 isSwaggerEnabled guard 包裹(源码文本断言,防删 guard 仍绿)', () => {
    // review 修复(批 12,双轴同发现):原用例用测试自写 if 副本,属 tautology——删 server.ts
    // 的 guard 依旧绿。改源码文本断言;server.ts 为 CRLF,只用单行 phrase includes,不做多行锚点。
    const serverSrc = readFileSync(fileURLToPath(new URL('../server.ts', import.meta.url)), 'utf8');
    const guardLine = 'if (isSwaggerEnabled(env.NODE_ENV)) {';
    const jsonRoute = "app.get('/api-docs/swagger.json'";
    const uiMount = "app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(";
    expect(serverSrc.includes(guardLine)).toBe(true);
    expect(serverSrc.includes(jsonRoute)).toBe(true);
    expect(serverSrc.includes(uiMount)).toBe(true);
    // 顺序锁死:guard 必须先于两处挂载出现(删 guard 则第一断言红;移出 guard 外则顺序断言红)
    const guardIdx = serverSrc.indexOf(guardLine);
    expect(guardIdx).toBeLessThan(serverSrc.indexOf(jsonRoute));
    expect(guardIdx).toBeLessThan(serverSrc.indexOf(uiMount));
  });
});
