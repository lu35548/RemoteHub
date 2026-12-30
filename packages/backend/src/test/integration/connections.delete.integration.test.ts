// 票 #97 剩余半截：VPN 依赖计数语义的 HTTP 层锁定。CONN_004 保护语义定案（读真实行为）：
// 删除被依赖的 VPN 被拒绝（409）而非静默解除——schema onDelete: SetNull 仅 DB 兜底，service 层
// 前置保护使正常路径不可达。前端删除确认框预告「需先解除依赖」而非「将解除 N 条」（虚假预告）。
// 本文件锁：409 保护 + 解除依赖后可删 + HOST 无保护三语义；返回形状含 credentialCount（批次 C 既有）。
process.env.RATE_LIMIT_REGISTER_MAX = '1000';
process.env.RATE_LIMIT_LOGIN_MAX = '1000';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setupServerWithDb, teardownServerWithDb, type ServerBootstrap } from '../helpers/serverBootstrap.js';

let b: ServerBootstrap;
let projectId = '';

/** admin 建 VPN / HOST 连接（requiredVpnId 可选） */
async function apiCreate(body: Record<string, unknown>) {
  return request(b.app)
    .post('/api/v1/connections')
    .set('Authorization', `Bearer ${b.adminToken}`)
    .send(body);
}

async function apiDelete(id: string) {
  return request(b.app)
    .delete(`/api/v1/connections/${id}`)
    .set('Authorization', `Bearer ${b.adminToken}`)
    .send({});
}

beforeAll(async () => {
  b = await setupServerWithDb();
  const admin = await b.prisma.user.findUniqueOrThrow({ where: { username: 'admin' } });
  const project = await b.prisma.project.create({
    data: { name: `删除保护项目-${Date.now()}`, icon: 'folder', createdBy: admin.id, updatedBy: admin.id },
  });
  projectId = project.id;
}, 120_000);

afterAll(() => teardownServerWithDb(b));

describe('DELETE /connections/:id VPN 依赖保护（#97 语义定案）', () => {
  it('删除被依赖的 VPN → 409 CONN_004，dependent 的 requiredVpnId 保留（拒绝而非静默解除）', async () => {
    const vpn = await apiCreate({ projectId, name: '被依赖 VPN', host: 'vpn.example.com', protocol: 'VPN', vpnType: 'OTHER' });
    expect(vpn.status).toBe(201);
    const vpnId = vpn.body.data.id as string;
    const host = await apiCreate({ projectId, name: '依赖方', host: '10.0.0.1', protocol: 'SSH', requiredVpnId: vpnId });
    expect(host.status).toBe(201);
    const hostId = host.body.data.id as string;

    const res = await apiDelete(vpnId);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONN_004');
    expect(res.body.error.message).toBe('VPN 仍被其他连接依赖');

    // 保护语义 DB 复查：删除未发生，依赖关联原样保留（SetNull 未触发）
    expect(await b.prisma.connection.findUnique({ where: { id: vpnId } })).not.toBeNull();
    expect((await b.prisma.connection.findUniqueOrThrow({ where: { id: hostId } })).requiredVpnId).toBe(vpnId);
  });

  it('解除依赖（requiredVpnId 置 null）后删除 VPN → 200', async () => {
    const vpn = await apiCreate({ projectId, name: '待删 VPN', host: 'vpn2.example.com', protocol: 'VPN', vpnType: 'OTHER' });
    expect(vpn.status).toBe(201);
    const vpnId = vpn.body.data.id as string;
    const host = await apiCreate({ projectId, name: '依赖方二', host: '10.0.0.2', protocol: 'SSH', requiredVpnId: vpnId });
    expect(host.status).toBe(201);
    const hostId = host.body.data.id as string;

    // 用户先解除关联（编辑依赖方改直连）——前端 #90 过滤后的合法路径
    const detach = await request(b.app)
      .patch(`/api/v1/connections/${hostId}`)
      .set('Authorization', `Bearer ${b.adminToken}`)
      .send({ projectId, name: '依赖方二', host: '10.0.0.2', protocol: 'SSH', requiredVpnId: null });
    expect(detach.status).toBe(200);

    const res = await apiDelete(vpnId);
    expect(res.status).toBe(200);
    expect(await b.prisma.connection.findUnique({ where: { id: vpnId } })).toBeNull();
  });

  it('删除挂 VPN 的 HOST 连接 → 200（无依赖保护，返回形状含 credentialCount）', async () => {
    const vpn = await apiCreate({ projectId, name: 'HOST 的前置 VPN', host: 'vpn3.example.com', protocol: 'VPN', vpnType: 'OTHER' });
    expect(vpn.status).toBe(201);
    const vpnId = vpn.body.data.id as string;
    const host = await apiCreate({ projectId, name: '挂 VPN 的主机', host: '10.0.0.3', protocol: 'SSH', requiredVpnId: vpnId });
    expect(host.status).toBe(201);
    const hostId = host.body.data.id as string;

    const res = await apiDelete(hostId);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: hostId, credentialCount: 0 });
  });
});
