import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const { Aiboom } = require(resolve(root, 'dist/nodes/Aiboom/Aiboom.node.js'));
const { AiboomApi } = require(resolve(root, 'dist/credentials/AiboomApi.credentials.js'));
const {
  AiboomApiClient,
  AiboomMcpClient,
  AiboomApiError,
  KNOWN_MODEL_CONSTRAINTS,
  normalizeApiBaseUrl,
  validateHttpsUrl,
  extractMediaUrls,
  sanitizeStatusPayload,
} = require(resolve(root, 'dist/nodes/Aiboom/aiboomClient.js'));

function makeQuoteToken(modelId, credits, refCount = 0, extra = {}) {
  const b64 = Buffer.from(
    JSON.stringify({
      quoteId: 'q_0123456789abcdef',
      modelId,
      credits,
      refCount,
      exp: 9999999999999,
      ...extra,
    }),
    'utf8',
  ).toString('base64url');
  return `${b64}.mock_hmac_sig`;
}

function makeExecuteContext({
  params,
  items = [{ json: {} }],
  credentials = { apiToken: 'mcp_test1234567890abcdef', mcpUrl: 'https://aiboom.ai' },
  httpRequest,
  continueOnFail = false,
  cancelSignal = undefined,
}) {
  return {
    getInputData: () => items,
    getCredentials: async () => credentials,
    getNodeParameter: (name, _itemIndex, fallback) => (name in params ? params[name] : fallback),
    getNode: () => ({ name: 'aiboom AI Studio', type: 'n8n-nodes-aiboom.aiboom', typeVersion: 1 }),
    getExecutionCancelSignal: () => cancelSignal,
    continueOnFail: () => continueOnFail,
    helpers: {
      httpRequest,
    },
  };
}

test('build artifacts, REC Lens SVG, themed icons, REST test host, and legacy baseUrl normalization', () => {
  assert.equal(existsSync(resolve(root, 'dist/nodes/Aiboom/aiboom.svg')), true);
  assert.equal(existsSync(resolve(root, 'dist/nodes/Aiboom/Aiboom.node.js')), true);
  assert.equal(existsSync(resolve(root, 'dist/credentials/AiboomApi.credentials.js')), true);

  const creds = new AiboomApi();
  assert.equal(creds.name, 'aiboomApi');
  assert.equal(creds.displayName, 'Aiboom AI Studio API');
  assert.deepEqual(creds.icon, {
    light: 'file:../nodes/Aiboom/aiboom.svg',
    dark: 'file:../nodes/Aiboom/aiboom.svg',
  });
  assert.equal('authenticate' in creds, false);
  assert.equal(creds.test.request.baseURL, 'https://aiboom.ai');
  assert.equal(creds.test.request.url, '/api/v1/ping');
  assert.equal(creds.test.request.method, 'GET');
  assert.equal(creds.test.request.disableFollowRedirect, true);

  const node = new Aiboom();
  assert.equal(node.description.name, 'aiboom');
  assert.equal(node.description.usableAsTool, true);
  assert.deepEqual(node.description.inputs, ['main']);
  assert.deepEqual(node.description.outputs, ['main']);

  // Legacy /mcp and /api/v1 base URLs normalize cleanly to trusted origin; untrusted hosts/paths fail closed
  assert.equal(AiboomApiClient, AiboomMcpClient);
  assert.equal(normalizeApiBaseUrl('https://aiboom.ai'), 'https://aiboom.ai');
  assert.equal(normalizeApiBaseUrl('https://aiboom.ai/mcp'), 'https://aiboom.ai');
  assert.equal(normalizeApiBaseUrl('https://aiboom.ai/api/v1/'), 'https://aiboom.ai');
  assert.equal(normalizeApiBaseUrl('https://getaireels.com/mcp'), 'https://getaireels.com');
  assert.throws(() => normalizeApiBaseUrl('https://evil.example/api/v1'), AiboomApiError);
  assert.throws(() => normalizeApiBaseUrl('https://aiboom.ai/other'), AiboomApiError);
  assert.throws(() => normalizeApiBaseUrl('https://aiboom.ai?x=1'), AiboomApiError);
});

test('catalog and quote operations use REST v1 endpoints, enforce 58 model constraints, signed credits match, and aliases', async () => {
  assert.equal(Object.keys(KNOWN_MODEL_CONSTRAINTS).length, 58);
  const node = new Aiboom();

  // Quote rejects photo model nano_banana_3 with video seconds before hitting network!
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: { operation: 'quote', modelId: 'nano_banana_3', seconds: 5, aspect: '1:1', resolution: 'default', refCount: 0 },
          httpRequest: async () => {
            throw new Error('Must not call network');
          },
        }),
      ),
    /does not accept a video duration/,
  );

  // Quote rejects tampered outer credits != signed quoteToken credits!
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: { operation: 'quote', modelId: 'kling-4.5', seconds: 5, aspect: '16:9', resolution: '480p', refCount: 0 },
          httpRequest: async (opts) => {
            assert.equal(opts.method, 'POST');
            assert.equal(opts.url, 'https://aiboom.ai/api/v1/quotes');
            return {
              statusCode: 200,
              headers: {},
              body: { credits: 10, modelId: 'kling45', refCount: 0, quoteToken: makeQuoteToken('kling45', 800, 0) },
            };
          },
        }),
      ),
    /did not match signed quoteToken credits/,
  );

  // Quote rejects ideogram_v3 with >4 refs (catalog maxRefs=4) and fractional seconds before hitting network!
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: { operation: 'quote', modelId: 'ideogram_v3', seconds: 0, aspect: '1:1', resolution: 'default', refCount: 5 },
          httpRequest: async () => {
            throw new Error('Must not call network');
          },
        }),
      ),
    /at most 4/,
  );
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: { operation: 'quote', modelId: 'KLING45', seconds: 5.5, aspect: '16:9', resolution: '480p', refCount: 0 },
          httpRequest: async () => {
            throw new Error('Must not call network');
          },
        }),
      ),
    /whole non-negative integer/,
  );

  // Uppercase canonical ID (KLING45 -> kling45) succeeds cleanly even with legacy credential mcpUrl!
  const [upperQuote] = await node.execute.call(
    makeExecuteContext({
      credentials: { apiToken: 'mcp_test1234567890abcdef', mcpUrl: 'https://aiboom.ai/mcp' },
      params: { operation: 'quote', modelId: 'KLING45', seconds: 5, aspect: '16:9', resolution: '480p', refCount: 0 },
      httpRequest: async (opts) => {
        assert.equal(opts.method, 'POST');
        assert.equal(opts.url, 'https://aiboom.ai/api/v1/quotes');
        assert.equal(opts.body.modelId, 'kling45');
        return {
          statusCode: 200,
          headers: {},
          body: {
            credits: 80,
            modelId: 'kling45',
            refCount: 0,
            seconds: 5,
            aspect: '16:9',
            resolution: '480p',
            quoteToken: makeQuoteToken('kling45', 80, 0, { seconds: 5, aspect: '16:9', resolution: '480p' }),
          },
        };
      },
    }),
  );
  assert.equal(upperQuote[0].json.credits, 80);

  // Quote rejects outer modelId or refCount mismatch against signed quoteToken!
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: { operation: 'quote', modelId: 'kling45', seconds: 5, aspect: '16:9', resolution: '480p', refCount: 0 },
          httpRequest: async () => ({
            statusCode: 200,
            headers: {},
            body: {
              credits: 80,
              modelId: 'other_model',
              refCount: 0,
              quoteToken: makeQuoteToken('kling45', 80, 0, { seconds: 5, aspect: '16:9', resolution: '480p' }),
            },
          }),
        }),
      ),
    /does not match/,
  );

  // Non-BMP emoji prompt length: standard/Suno count UTF-16 code units, falOnly/aiwingsOnly count code points!
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: {
            operation: 'generate',
            mediaType: 'image',
            photoModelId: 'nano_banana_3',
            prompt: '\u{1F680}'.repeat(1251), // 1251 code points, 2502 UTF-16 chars > 2500!
            aspect: '1:1',
            maxCredits: 25,
          },
          httpRequest: async () => {
            throw new Error('Must not call network');
          },
        }),
      ),
    /UTF-16 chars/,
  );

  // Quote rejects missing/non-integer credits from server!
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: { operation: 'quote', modelId: 'kling45', seconds: 5, aspect: '16:9', resolution: '480p', refCount: 0 },
          httpRequest: async () => ({
            statusCode: 200,
            headers: {},
            body: { quoteToken: makeQuoteToken('kling45', 80, 0) },
          }),
        }),
      ),
    /valid integer credits/,
  );

  // Catalog calls GET /api/v1/models?category=video and filters by video cleanly
  const [catOut] = await node.execute.call(
    makeExecuteContext({
      params: { operation: 'catalog', catalogCategory: 'video' },
      httpRequest: async (opts) => {
        assert.equal(opts.method, 'GET');
        assert.equal(opts.url, 'https://aiboom.ai/api/v1/models?category=video');
        return {
          statusCode: 200,
          headers: {},
          body: {
            models: {
              all: [
                { id: 'kling45', name: 'Kling 4.5 Preview', kind: 'video', creditsPer5s: 80, available: true },
                { id: 'nano_banana_3', name: 'Nano Banana 3', kind: 'image', credits: 20, available: true },
              ],
              tools: [{ id: 'image_upscale', name: '4K Upscale', kind: 'image', credits: 5, available: true }],
            },
          },
        };
      },
    }),
  );
  assert.equal(catOut[0].json.count, 1);
  assert.equal(catOut[0].json.models[0].id, 'kling45');
});

test('generate enforces spend guard, cancel-after-quote, refCount binding, and polls REST v1 until done', async () => {
  let startCalls = 0;
  let pollCount = 0;
  const node = new Aiboom();
  const validTok = makeQuoteToken('kling45', 630, 1, { seconds: 10, aspect: '9:16', resolution: '1080p' });

  const mockHttp = async (opts) => {
    if (opts.method === 'POST' && opts.url === 'https://aiboom.ai/api/v1/quotes') {
      return {
        statusCode: 200,
        headers: {},
        body: { credits: 630, modelId: 'kling45', seconds: 10, aspect: '9:16', resolution: '1080p', quoteToken: validTok, refCount: 1 },
      };
    }
    if (opts.method === 'POST' && opts.url === 'https://aiboom.ai/api/v1/generations') {
      startCalls += 1;
      assert.equal(opts.body.maxCredits, 700);
      return {
        statusCode: 200,
        headers: {},
        body: { jobId: 'job_v_99', status: 'running', creditsSpent: 630 },
      };
    }
    if (opts.method === 'GET' && opts.url === 'https://aiboom.ai/api/v1/generations/job_v_99') {
      pollCount += 1;
      if (pollCount === 1) {
        return { statusCode: 200, headers: {}, body: { jobId: 'job_v_99', status: 'running' } };
      }
      return {
        statusCode: 200,
        headers: {},
        body: {
          jobId: 'job_v_99',
          status: 'done',
          kind: 'video',
          modelId: 'kling45',
          credits: 630,
          refunded: false,
          urls: ['https://media.getaireels.com/out/video99.mp4'],
        },
      };
    }
    throw new Error(`Unexpected REST request ${opts.method} ${opts.url}`);
  };

  // 1. Cancel triggered DURING quote MUST prevent paid start!
  const acDuringQuote = new AbortController();
  const [cancelledRes] = await node.execute.call(
    makeExecuteContext({
      params: {
        operation: 'generate',
        mediaType: 'video',
        videoModelId: 'kling45',
        prompt: 'Neon city',
        videoSeconds: 10,
        aspect: '9:16',
        resolution: '1080p',
        imageUrls: 'https://media.getaireels.com/frame1.png',
        maxCredits: 700,
      },
      cancelSignal: acDuringQuote.signal,
      httpRequest: async (opts) => {
        if (opts.url === 'https://aiboom.ai/api/v1/quotes') {
          acDuringQuote.abort();
          return mockHttp(opts);
        }
        throw new Error('start MUST NOT run after cancel during quote!');
      },
    }),
  );
  assert.equal(cancelledRes.length, 0);
  assert.equal(startCalls, 0);

  // 2. Approved quoteToken MUST enforce maxCredits > 0, valid integer exp, AND match refCount, seconds, aspect, and resolution!
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: {
            operation: 'generate',
            mediaType: 'video',
            videoModelId: 'kling45',
            prompt: 'Neon city',
            videoSeconds: 10,
            aspect: '9:16',
            resolution: '1080p',
            approvedQuoteToken: validTok, // 630 credits!
            maxCredits: 0, // 0 = fail-closed dry run -> MUST reject!
            imageUrls: 'https://media.getaireels.com/frame1.png',
          },
          httpRequest: mockHttp,
        }),
      ),
    /Spend cap maxCredits is 0/,
  );
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: {
            operation: 'generate',
            mediaType: 'video',
            videoModelId: 'kling45',
            prompt: 'Neon city',
            videoSeconds: 10,
            aspect: '9:16',
            resolution: '1080p',
            approvedQuoteToken: makeQuoteToken('kling45', 630, 1, { seconds: 10, aspect: '9:16', resolution: '1080p', exp: '9999999999999' }),
            maxCredits: 700,
            imageUrls: 'https://media.getaireels.com/frame1.png',
          },
          httpRequest: mockHttp,
        }),
      ),
    /valid integer exp/,
  );
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: {
            operation: 'generate',
            mediaType: 'video',
            videoModelId: 'kling45',
            prompt: 'Neon city',
            videoSeconds: 10,
            aspect: '9:16',
            resolution: '1080p',
            approvedQuoteToken: validTok, // 630 credits!
            maxCredits: 200, // Lower than 630 -> MUST reject!
            imageUrls: 'https://media.getaireels.com/frame1.png',
          },
          httpRequest: mockHttp,
        }),
      ),
    /exceeds maxCredits cap/,
  );

  // NaN or non-integer maxCredits fails closed!
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: {
            operation: 'generate',
            mediaType: 'video',
            videoModelId: 'kling45',
            prompt: 'Neon city',
            videoSeconds: 10,
            aspect: '9:16',
            resolution: '1080p',
            approvedQuoteToken: validTok,
            maxCredits: Number.NaN,
            imageUrls: 'https://media.getaireels.com/frame1.png',
          },
          httpRequest: mockHttp,
        }),
      ),
    /whole non-negative integer/,
  );

  // continueOnFail preserves structured code even on NodeOperationError spend guard rejections!
  const [guardFailOut] = await node.execute.call(
    makeExecuteContext({
      params: {
        operation: 'generate',
        mediaType: 'video',
        videoModelId: 'kling45',
        prompt: 'Neon city',
        videoSeconds: 10,
        aspect: '9:16',
        resolution: '1080p',
        approvedQuoteToken: validTok,
        maxCredits: 200,
        imageUrls: 'https://media.getaireels.com/frame1.png',
      },
      continueOnFail: true,
      httpRequest: mockHttp,
    }),
  );
  assert.equal(guardFailOut[0].json.code, 'exceeds_max_credits');

  // Direct SDK start() MUST enforce prompt length (UTF-16 for Suno/standard)!
  const directClient = new AiboomApiClient({ apiToken: 'mcp_test1234567890abcdef', httpExecutor: async () => { throw new Error('Must not call network'); } });
  await assert.rejects(
    () => directClient.start({ quoteToken: makeQuoteToken('suno-v6', 20, 0), prompt: '\u{1F3B5}'.repeat(251), expectedModelId: 'suno-v6' }),
    /UTF-16 chars/,
  );
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: {
            operation: 'generate',
            mediaType: 'video',
            videoModelId: 'kling45',
            prompt: 'Neon city',
            videoSeconds: 5, // Token is for 10s!
            aspect: '9:16',
            resolution: '1080p',
            approvedQuoteToken: validTok,
            imageUrls: 'https://media.getaireels.com/frame1.png',
          },
          httpRequest: mockHttp,
        }),
      ),
    /duration.*does not match/,
  );
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: {
            operation: 'generate',
            mediaType: 'video',
            videoModelId: 'kling45',
            prompt: 'Neon city',
            videoSeconds: 10,
            approvedQuoteToken: validTok, // refCount=1
            imageUrls: '', // 0 images!
          },
          httpRequest: mockHttp,
        }),
      ),
    /refCount.*does not match/,
  );
  assert.equal(startCalls, 0);

  // 3. Normal authorized run completes
  const [out] = await node.execute.call(
    makeExecuteContext({
      params: {
        operation: 'generate',
        mediaType: 'video',
        videoModelId: 'kling45',
        prompt: 'Neon cyberpunk alley in rain',
        videoSeconds: 10,
        aspect: '9:16',
        resolution: '1080p',
        imageUrls: 'https://media.getaireels.com/frame1.png',
        maxCredits: 700,
        waitForCompletion: true,
        pollIntervalSeconds: 1,
        timeoutSeconds: 30,
      },
      httpRequest: mockHttp,
    }),
  );
  assert.equal(out[0].json.status, 'done');
  assert.equal(out[0].json.primaryUrl, 'https://media.getaireels.com/out/video99.mp4');
  assert.equal(out[0].json.creditsSpent, 630);
});

test('security: IANA IPv4/IPv6 blocking, unexpected status types rejected, 409 price_changed & poll error preserve metadata', async () => {
  const badUrls = [
    'http://aiboom.ai/file.mp4',
    'file:///etc/passwd',
    'https://localhost/x.png',
    'https://127.0.0.1/x.png',
    'https://169.254.169.254/latest/meta-data/',
    'https://198.51.100.10/doc.png',
    'https://203.0.113.5/doc.png',
    'https://192.88.99.1/relay.png',
    'https://192.31.196.1/as112.png',
    'https://192.52.193.1/amt.png',
    'https://192.175.48.1/as112.png',
    'https://[2620:4f:8000::1]/as112.png',
    'https://[2001:db8::1]/doc.png',
    'https://[3fff::1]/doc.png',
    'https://[::1]/x.png',
    'https://[::ffff:127.0.0.1]/x.png',
    'https://[::ffff:1.1.1.1]/x.png',
    'https://user:pass@media.getaireels.com/x.png',
    'https://media.getaireels.com:8443/x.png',
  ];
  for (const u of badUrls) {
    assert.throws(() => validateHttpsUrl(u), AiboomApiError, `Must reject ${u}`);
  }

  // Unexpected non-array resultUrls or string track entry MUST be rejected; explicit nulls stripped!
  assert.throws(() => sanitizeStatusPayload({ status: 'done', resultUrls: 'http://127.0.0.1/evil.mp4' }), AiboomApiError);
  assert.throws(() => sanitizeStatusPayload({ status: 'done', tracks: ['http://127.0.0.1/evil.mp3'] }), AiboomApiError);
  const stripped = sanitizeStatusPayload({ status: 'running', urls: null, resultUrls: null, tracks: null, signedUrl: null });
  assert.equal('urls' in stripped, false);
  assert.equal('resultUrls' in stripped, false);
  assert.equal('tracks' in stripped, false);
  assert.equal('signedUrl' in stripped, false);

  // Poll 4xx error during waitForJob MUST preserve jobId & code in continueOnFail output!
  const node = new Aiboom();
  const sunoTok = makeQuoteToken('suno-v6', 20, 0);
  const [failOut] = await node.execute.call(
    makeExecuteContext({
      params: {
        operation: 'generate',
        mediaType: 'audio',
        prompt: 'Synthwave battle theme',
        maxCredits: 25,
        approvedQuoteToken: sunoTok,
        waitForCompletion: true,
        pollIntervalSeconds: 1,
        timeoutSeconds: 10,
      },
      continueOnFail: true,
      httpRequest: async (opts) => {
        if (opts.method === 'POST' && opts.url === 'https://aiboom.ai/api/v1/generations') {
          return { statusCode: 200, headers: {}, body: { jobId: 'job_keep_id_77', status: 'running', creditsSpent: 20 } };
        }
        return { statusCode: 404, headers: {}, body: { error: { code: 'not_found', message: 'Not found' } } };
      },
    }),
  );
  assert.equal(failOut[0].json.jobId, 'job_keep_id_77');
  assert.equal(failOut[0].json.code, 'not_found');
  assert.equal(failOut[0].json.statusCode, 404);

  // 3xx redirect fails closed (never treated as 200 success), and non-continueOnFail preserves jobId in description!
  await assert.rejects(
    () =>
      node.execute.call(
        makeExecuteContext({
          params: {
            operation: 'generate',
            mediaType: 'audio',
            prompt: 'Synthwave battle theme',
            maxCredits: 25,
            approvedQuoteToken: sunoTok,
            waitForCompletion: true,
            pollIntervalSeconds: 1,
            timeoutSeconds: 10,
          },
          continueOnFail: false,
          httpRequest: async (opts) => {
            if (opts.method === 'POST' && opts.url === 'https://aiboom.ai/api/v1/generations') {
              return { statusCode: 200, headers: {}, body: { jobId: 'job_desc_88', status: 'running', creditsSpent: 20 } };
            }
            return { statusCode: 302, headers: { location: 'https://evil.example/' }, body: '' };
          },
        }),
      ),
    (err) => typeof err.description === 'string' && err.description.includes('jobId=job_desc_88'),
  );

  // 409 price_changed propagates cleanly with code & statusCode 409!
  const [conflictOut] = await node.execute.call(
    makeExecuteContext({
      params: {
        operation: 'generate',
        mediaType: 'audio',
        prompt: 'Synthwave battle theme',
        maxCredits: 25,
        approvedQuoteToken: sunoTok,
        waitForCompletion: false,
      },
      continueOnFail: true,
      httpRequest: async () => ({
        statusCode: 409,
        headers: {},
        body: { error: { code: 'price_changed', message: 'Model price changed. Re-quote required.' } },
      }),
    }),
  );
  assert.equal(conflictOut[0].json.code, 'price_changed');
  assert.equal(conflictOut[0].json.statusCode, 409);

  // Abortable sleep interrupts Retry-After immediately via n8n-workflow sleepWithAbort!
  const ac = new AbortController();
  const client = new AiboomApiClient({
    apiToken: 'mcp_test1234567890abcdef',
    httpExecutor: async (opts) => {
      assert.equal(opts.method, 'GET');
      assert.equal(opts.url, 'https://aiboom.ai/api/v1/generations/job_ra_1');
      setTimeout(() => ac.abort(), 30);
      return { statusCode: 429, headers: { 'retry-after': '120' }, body: { error: { code: 'rate_limit', message: 'Rate limited' } } };
    },
  });
  const t0 = Date.now();
  await assert.rejects(
    () => client.waitForJob('job_ra_1', { pollIntervalMs: 1000, timeoutMs: 60000, signal: ac.signal }),
    (err) => err.code === 'cancelled' && err.jobId === 'job_ra_1',
  );
  assert.ok(Date.now() - t0 < 2000, 'Retry-After sleep must abort immediately on cancel signal');

  const urls = extractMediaUrls({
    status: 'done',
    tracks: [{ id: 'a', audioUrl: 'https://media.getaireels.com/a.mp3' }],
  });
  assert.deepEqual(urls, ['https://media.getaireels.com/a.mp3']);
});
