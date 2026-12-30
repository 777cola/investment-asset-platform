import { describe, expect, it } from 'vitest';
import { createOrRewrapVaultEnrollment } from './crypto';
import {
  syncReportSubscriptionsToGitHub,
  testGitHubConnection,
  type GitHubSyncProgress,
} from './githubSync';
import type { PlatformDataV2 } from './schema';

async function makeSampleAdminData(enrolled = true): Promise<PlatformDataV2> {
  const adminVault = enrolled
    ? await createOrRewrapVaultEnrollment('adm-test001', 'test-admin-pass')
    : null;
  const invVault = enrolled
    ? await createOrRewrapVaultEnrollment('inv-test001', 'test-inv-pass')
    : null;

  return {
    schemaVersion: 2,
    platformName: '恺皓资本资产平台',
    snapshotDate: '2026-12-30',
    settings: {
      defaultManagerName: 'Manager A',
      managers: ['Manager A'],
      interestBasisDays: 365,
      manifestSalt: '00112233445566778899aabbccddeeff',
      reportSubscriptions: {
        dailyInvestorIds: ['007', '001'],
        includeFridayWeekly: true,
        sendTime: '19:00',
        language: 'zh',
      },
    },
    adminUsers: [
      {
        id: 'ADM-1',
        username: 'admin',
        usernames: ['admin'],
        name: '管理员',
        legacyPasswordHash: '',
        vault: adminVault,
      },
    ],
    investors: [
      {
        id: '007',
        name: '总览',
        usernames: ['overview'],
        legacyPasswordHash: '',
        vault: invVault,
        joinedAt: '2026-01-05',
        lastReview: '2026-12-30',
        fixedRate: null,
        rateUpdatedAt: null,
        investorRole: 'aggregate',
        principalProtected: false,
        demo: false,
        fundFlow: [],
        positionLots: [],
        notices: [],
      },
      {
        id: '001',
        name: '测试敏感姓名甲',
        usernames: ['secretA'],
        legacyPasswordHash: '',
        vault: invVault,
        joinedAt: '2026-01-05',
        lastReview: '2026-12-30',
        fixedRate: 0.12,
        rateUpdatedAt: '2026-01-05',
        investorRole: 'fixed_protected',
        principalProtected: true,
        demo: false,
        fundFlow: [],
        positionLots: [],
        notices: [],
      },
    ],
    products: [],
    interestRecords: [],
    commissionRecords: [],
    profitRecords: [],
    benchmarks: {
      csi1000: [],
      cta: [],
      citicComposite: [],
      zhongtaiComposite: [],
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('githubSync direct encrypted push & live progress', () => {
  it('encrypts admin vault with zero plaintext, commits atomically, and tracks CI workflows to success', async () => {
    const data = await makeSampleAdminData(true);
    const uploadedBlobs: string[] = [];
    let pollCalls = 0;

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = (init?.method || 'GET').toUpperCase();
      if (url.endsWith('/git/ref/heads/main') && method === 'GET') {
        return jsonResponse({ object: { sha: 'aaaa1111bbbb2222' } });
      }
      if (url.endsWith('/git/commits/aaaa1111bbbb2222') && method === 'GET') {
        return jsonResponse({ tree: { sha: 'tree0000base' } });
      }
      if (url.endsWith('/git/blobs') && method === 'POST') {
        const payload = JSON.parse(String(init?.body || '{}')) as { content: string };
        uploadedBlobs.push(payload.content);
        return jsonResponse({ sha: `blob-${uploadedBlobs.length}` }, 201);
      }
      if (url.endsWith('/git/trees') && method === 'POST') {
        const payload = JSON.parse(String(init?.body || '{}')) as {
          tree: Array<{ path: string }>;
        };
        const paths = payload.tree.map((t) => t.path).sort();
        expect(paths).toEqual(['data/vault/admin_adm-test001.enc.json', 'data/vault/manifest.json']);
        return jsonResponse({ sha: 'tree1111new' }, 201);
      }
      if (url.endsWith('/git/commits') && method === 'POST') {
        return jsonResponse({ sha: 'cccc3333dddd4444' }, 201);
      }
      if (url.endsWith('/git/refs/heads/main') && method === 'PATCH') {
        return jsonResponse({ object: { sha: 'cccc3333dddd4444' } });
      }
      if (url.includes('/actions/runs?head_sha=cccc3333dddd4444')) {
        pollCalls++;
        if (pollCalls === 1) {
          return jsonResponse({
            workflow_runs: [
              { id: 1, name: 'Deploy GitHub Pages', status: 'in_progress', conclusion: null, html_url: 'https://github.com/777cola/investment-asset-platform/actions/runs/1' },
              { id: 2, name: 'Sync to Gitee', status: 'queued', conclusion: null, html_url: 'https://github.com/777cola/investment-asset-platform/actions/runs/2' },
            ],
          });
        }
        return jsonResponse({
          workflow_runs: [
            { id: 1, name: 'Deploy GitHub Pages', status: 'completed', conclusion: 'success', html_url: 'https://github.com/777cola/investment-asset-platform/actions/runs/1' },
            { id: 2, name: 'Sync to Gitee', status: 'completed', conclusion: 'success', html_url: 'https://github.com/777cola/investment-asset-platform/actions/runs/2' },
          ],
        });
      }
      return jsonResponse({ message: `Unexpected ${method} ${url}` }, 404);
    };

    const events: GitHubSyncProgress[] = [];
    const result = await syncReportSubscriptionsToGitHub({
      data,
      config: { owner: '777cola', repo: 'investment-asset-platform', branch: 'main', token: 'ghp_test_token' },
      lang: 'zh',
      onProgress: (st) => events.push(st),
      fetchImpl: mockFetch,
      pollIntervalMs: 5,
      maxPollAttempts: 5,
    });

    expect(result.overall).toBe('success');
    expect(result.percent).toBe(100);
    expect(result.commitSha).toBe('cccc3333dddd4444');
    expect(result.workflows).toHaveLength(2);
    expect(result.steps.every((s) => s.status === 'success')).toBe(true);
    expect(events.length).toBeGreaterThanOrEqual(6);

    // Zero-plaintext security guarantee: investor real name & local path must NEVER appear in uploaded blobs
    for (const blobText of uploadedBlobs) {
      expect(blobText).not.toContain('测试敏感姓名甲');
      expect(blobText).not.toContain('/Users/');
      expect(blobText).not.toContain('ghp_test_token');
    }
  });

  it('retries once on HTTP 422 non-fast-forward conflict and succeeds', async () => {
    const data = await makeSampleAdminData(true);
    let patchCount = 0;

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = (init?.method || 'GET').toUpperCase();
      if (url.endsWith('/git/ref/heads/main')) return jsonResponse({ object: { sha: `head-${patchCount}` } });
      if (url.includes('/git/commits/head-')) return jsonResponse({ tree: { sha: 'tree-base' } });
      if (url.endsWith('/git/blobs')) return jsonResponse({ sha: 'blob-x' }, 201);
      if (url.endsWith('/git/trees')) return jsonResponse({ sha: 'tree-new' }, 201);
      if (url.endsWith('/git/commits')) return jsonResponse({ sha: `commit-${patchCount}` }, 201);
      if (url.endsWith('/git/refs/heads/main') && method === 'PATCH') {
        patchCount++;
        if (patchCount === 1) return jsonResponse({ message: 'Update is not a fast forward' }, 422);
        return jsonResponse({ object: { sha: 'commit-1' } });
      }
      if (url.includes('/actions/runs')) {
        return jsonResponse({ message: 'Forbidden' }, 403);
      }
      return jsonResponse({}, 404);
    };

    const result = await syncReportSubscriptionsToGitHub({
      data,
      config: { owner: '777cola', repo: 'investment-asset-platform', branch: 'main', token: 'ghp_test' },
      lang: 'en',
      onProgress: () => {},
      fetchImpl: mockFetch,
      pollIntervalMs: 5,
      maxPollAttempts: 2,
    });

    expect(patchCount).toBe(2);
    expect(result.overall).toBe('success');
    expect(result.steps.find((s) => s.id === 'commit_push')?.status).toBe('success');
    expect(result.steps.find((s) => s.id === 'track_ci')?.status).toBe('warning');
  });

  it('surfaces clear error states on 401/403 and unenrolled admin vault', async () => {
    const unenrolled = await makeSampleAdminData(false);
    const rUnenrolled = await syncReportSubscriptionsToGitHub({
      data: unenrolled,
      config: { owner: '777cola', repo: 'investment-asset-platform', branch: 'main', token: 'ghp_test' },
      lang: 'zh',
      onProgress: () => {},
      fetchImpl: async () => jsonResponse({}, 200),
    });
    expect(rUnenrolled.overall).toBe('error');
    expect(rUnenrolled.steps[0].status).toBe('error');

    const enrolled = await makeSampleAdminData(true);
    const r401 = await syncReportSubscriptionsToGitHub({
      data: enrolled,
      config: { owner: '777cola', repo: 'investment-asset-platform', branch: 'main', token: 'bad' },
      lang: 'zh',
      onProgress: () => {},
      fetchImpl: async () => jsonResponse({ message: 'Bad credentials' }, 401),
    });
    expect(r401.overall).toBe('error');
    expect(r401.errorMessage).toContain('Token 无效或已过期');

    const connReadOnly = await testGitHubConnection(
      { owner: '777cola', repo: 'investment-asset-platform', branch: 'main', token: 'readonly' },
      'zh',
      async () => jsonResponse({ full_name: '777cola/investment-asset-platform', permissions: { push: false } })
    );
    expect(connReadOnly.ok).toBe(false);
    expect(connReadOnly.canPush).toBe(false);

    const connOk = await testGitHubConnection(
      { owner: '777cola', repo: 'investment-asset-platform', branch: 'main', token: 'ghp_rw' },
      'en',
      async () =>
        new Response(
          JSON.stringify({ full_name: '777cola/investment-asset-platform', private: false, permissions: { push: true } }),
          { status: 200, headers: { 'Content-Type': 'application/json', 'x-oauth-scopes': 'public_repo' } }
        )
    );
    expect(connOk.ok).toBe(true);
    expect(connOk.canPush).toBe(true);

    const connClassicNoScope = await testGitHubConnection(
      { owner: '777cola', repo: 'investment-asset-platform', branch: 'main', token: 'ghp_noscope' },
      'zh',
      async () =>
        new Response(
          JSON.stringify({ full_name: '777cola/investment-asset-platform', private: false, permissions: { push: true } }),
          { status: 200, headers: { 'Content-Type': 'application/json', 'x-oauth-scopes': 'read:user' } }
        )
    );
    expect(connClassicNoScope.ok).toBe(false);
    expect(connClassicNoScope.canPush).toBe(false);
    expect(connClassicNoScope.message).toContain('缺少写入权限');

    const connFineGrained = await testGitHubConnection(
      { owner: '777cola', repo: 'investment-asset-platform', branch: 'main', token: 'github_pat_example' },
      'zh',
      async () => jsonResponse({ full_name: '777cola/investment-asset-platform', private: false, permissions: { push: true } })
    );
    expect(connFineGrained.ok).toBe(true);
    expect(connFineGrained.canPush).toBeUndefined();
    expect(connFineGrained.message).toContain('Only select repositories');
  });
});
