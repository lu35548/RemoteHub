// 凭据保管库 spec §4.3：二进制加密变体单测——BLOB 存储形态锁死（v1 四段 base64 串的 UTF-8 字节）
// env 是 import 期快照（config/env.ts）——本文件动态 import + beforeEach resetModules，
// 保证每个用例的 encryption.js 快照与当前 process.env 一致。
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import '../test/helpers/env.js';
import crypto from 'node:crypto';

const origKey = process.env.ENCRYPTION_KEY;
const origOldKey = process.env.ENCRYPTION_KEY_OLD;

beforeEach(() => {
  // 干净双 key 环境（测试自管 env，动态 import 前设好快照输入）
  process.env.ENCRYPTION_KEY = Buffer.alloc(32, 0xab).toString('base64');
  delete process.env.ENCRYPTION_KEY_OLD;
  vi.resetModules();
});

afterEach(() => {
  process.env.ENCRYPTION_KEY = origKey!;
  if (origOldKey) process.env.ENCRYPTION_KEY_OLD = origOldKey;
  else delete process.env.ENCRYPTION_KEY_OLD;
});

describe('encryptBuffer / decryptBuffer（spec §4.3）', () => {
  it('二进制往返等价（随机字节 + 零长度）', async () => {
    const { encryptBuffer, decryptBuffer } = await import('./encryption.js');
    const random = crypto.randomBytes(4096);
    expect(decryptBuffer(encryptBuffer(random))).toEqual(random);
    expect(decryptBuffer(encryptBuffer(Buffer.alloc(0)))).toEqual(Buffer.alloc(0));
  });

  it('输出形态锁死：v1 四段 base64 串的 UTF-8 字节（AC8 字节级断言依赖）', async () => {
    const { encryptBuffer, decrypt } = await import('./encryption.js');
    const blob = encryptBuffer(Buffer.from('binary-secret'));
    // 整体是合法 UTF-8 的 v1:iv:ct:tag 四段串
    const s = blob.toString('utf8');
    const parts = s.split(':');
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe('v1');
    // iv/tag 段均合法 base64 且长度正确（16B）
    const iv = Buffer.from(parts[1]!, 'base64');
    const tag = Buffer.from(parts[3]!, 'base64');
    expect(iv).toHaveLength(16);
    expect(tag).toHaveLength(16);
    // 真值断言：与 encrypt() 文本版同构（GCM 有效——文本 decrypt 能解出原文）
    expect(decrypt(s)).toBe('binary-secret');
  });

  it('KEY_OLD 降级读：当前 KEY 不匹配时旧 key 解密成功', async () => {
    // ① 用「旧 key」加密（模拟轮换前落库的旧 BLOB）
    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 0x11).toString('base64');
    vi.resetModules();
    const { encryptBuffer } = await import('./encryption.js');
    const cipher = encryptBuffer(Buffer.from('legacy-bytes'));
    // ② 轮换：新 KEY + 配 KEY_OLD → 降级读成功（重新快照 env）
    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 0x22).toString('base64');
    process.env.ENCRYPTION_KEY_OLD = Buffer.alloc(32, 0x11).toString('base64');
    vi.resetModules();
    const { decryptBuffer } = await import('./encryption.js');
    expect(decryptBuffer(cipher)).toEqual(Buffer.from('legacy-bytes'));
  });

  it('损坏密文报错（无 KEY_OLD 时 GCM tag 校验失败抛错）', async () => {
    const { encryptBuffer, decryptBuffer } = await import('./encryption.js');
    const cipher = encryptBuffer(Buffer.from('intact'));
    // 篡改密文体段（第 3 段）的中点字符——base64 尾部是 padding '='，翻转 '=' 会被
    // Buffer.from 宽容解析忽略、tag 值不变（实测），故锚定密文体中点
    const s = cipher.toString('utf8');
    const parts = s.split(':');
    const ct = parts[2]!;
    const mid = Math.floor(ct.length / 2);
    const corruptedCt = ct.slice(0, mid) + String.fromCharCode(ct.charCodeAt(mid) ^ 0xff) + ct.slice(mid + 1);
    const corrupted = Buffer.from([parts[0], parts[1], corruptedCt, parts[3]].join(':'), 'utf8');
    expect(() => decryptBuffer(corrupted)).toThrow();
  });

  it('非法版本前缀报错（与文本版同构解析路径）', async () => {
    const { decryptBuffer } = await import('./encryption.js');
    expect(() => decryptBuffer(Buffer.from('v2:aa:bb:cc', 'utf8'))).toThrow(/不支持的加密版本/);
    expect(() => decryptBuffer(Buffer.from('garbage', 'utf8'))).toThrow();
  });
});
