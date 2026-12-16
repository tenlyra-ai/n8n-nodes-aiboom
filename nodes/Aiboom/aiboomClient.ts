import { sleepWithAbort } from 'n8n-workflow';

export const DEFAULT_API_BASE_URL = 'https://aiboom.ai';
export const DEFAULT_MCP_URL = DEFAULT_API_BASE_URL;
export const AIBOOM_SITE_URL = 'https://aiboom.ai';
export const TRUSTED_API_HOSTS = new Set(['aiboom.ai', 'getaireels.com']);
export const TRUSTED_MCP_HOSTS = TRUSTED_API_HOSTS;
export const AUDIO_REF_MODELS = new Set(['seedance25', 'seedance25_flash']);

const BLOCKED_HOSTS = new Set(['localhost', 'localhost.localdomain', 'metadata.google.internal']);
const BLOCKED_SUFFIXES = ['.local', '.internal', '.localhost', '.home.arpa'];

const TERMINAL_DONE = new Set(['done', 'completed', 'succeeded']);
const TERMINAL_FAILED = new Set(['failed', 'error', 'canceled', 'cancelled']);

export interface ModelConstraint {
  kind: 'video' | 'image' | 'audio';
  minSec?: number;
  maxSec?: number;
  durations?: number[];
  resolutions?: string[];
  defaultRes?: string;
  aspects: readonly string[];
  maxRefs: number;
  minRefs?: number;
  maxPromptChars: number;
  promptUnit?: 'codepoints' | 'utf16';
  optionalPrompt?: boolean;
}

const STD_VIDEO_ASPECTS = ['9:16', '16:9', '1:1', '4:3', '3:4'] as const;
const WIDE_VIDEO_ASPECTS = ['9:16', '16:9', '1:1', '4:3', '3:4', '21:9'] as const;
const STD_PHOTO_ASPECTS = ['9:16', '3:4', '1:1', '16:9', '4:5'] as const;

export const MODEL_ALIASES: Record<string, string> = {
  'vivix-w1.2': 'vivix_w12', 'vivix-1.2': 'vivix_w12', vivix: 'vivix_w12',
  'kling-4.5': 'kling45', 'kling-4.5-preview': 'kling45', 'kling4.5': 'kling45', 'kling45-preview': 'kling45',
  'happy-wan': 'happywan', 'wan-4.0': 'happywan', 'wan-4': 'happywan',
  'magi-2': 'magi2', 'seedance-2.5': 'seedance25',
  'kling-4.0': 'kling4', 'kling-4': 'kling4',
  'seedance-2.0': 'seedance20', 'seedance-2': 'seedance20',
  'seedance-2.5-flash': 'seedance25_flash', 'seedance-2.0-fast': 'seedance20_fast',
  'kling-4.0-flash': 'kling4_flash', 'wan-3.0': 'wan30', 'kling-3.0': 'kling30_omni',
  'seedance-2.0-mini': 'seedance20_mini', 'kling-2.6': 'kling26', 'kling-2.5-turbo': 'kling25_turbo',
  'grok-video': 'grok_vid', 'veo-3.1': 'veo31_lite', 'veo-3.1-lite': 'veo31_lite',
  'nano-banana-3': 'nano_banana_3', nanobanana3: 'nano_banana_3',
  'nano-banana-pro': 'nano_banana_pro', 'gpt-image-1.5': 'gpt_image_15',
  'seedream-5.5': 'seedream_55', 'flux-2-pro': 'flux2_pro',
  'flux-3.1': 'flux31', 'flux3.1': 'flux31', 'qwen-3-pro': 'qwen3_pro',
  'nano-banana-2.1': 'nano_banana_21', 'flux-3.1-fast': 'flux31_fast', 'flux3.1-fast': 'flux31_fast',
  'gpt-image-2.6': 'gpt_image_26', 'nano-banana-lite': 'nano_banana_lite',
  'flux-3-klein': 'flux3_klein', 'z-image': 'z_image',
  upscale: 'image_upscale', upscaler: 'image_upscale', 'image-upscale': 'image_upscale',
  suno_v6: 'suno-v6', suno: 'suno-v6', 'suno-v6-mini': 'suno-v6', 'suno-v6-wild': 'suno-v6', 'suno-v5': 'suno-v6',
};

export function canonicalizeModelId(modelId: string): string {
  const cleaned = String(modelId || '').trim().toLowerCase();
  if (!cleaned) return '';
  return MODEL_ALIASES[cleaned] ?? cleaned;
}

// Complete 58-model MCP constraints synced 1-to-1 with live src/v2/modelRegistry.js & src/mcp/server.js.
// maxRefs matches publicCatalog() maxRefsOf(m); promptUnit='codepoints' for falOnly/aiwingsOnly, UTF-16 otherwise.
export const KNOWN_MODEL_CONSTRAINTS: Record<string, ModelConstraint> = {
  // Video (29)
  vivix_w12: { kind: 'video', minSec: 5, maxSec: 15, resolutions: ['720p', '1080p', '2k'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 5, maxPromptChars: 4000, promptUnit: 'codepoints' },
  kling45: { kind: 'video', minSec: 3, maxSec: 45, resolutions: ['480p', '1080p'], defaultRes: '480p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 2, maxPromptChars: 5000, promptUnit: 'codepoints' },
  happywan: { kind: 'video', minSec: 2, maxSec: 45, resolutions: ['480p', '720p', '1080p'], defaultRes: '720p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  magi2: { kind: 'video', minSec: 4, maxSec: 30, resolutions: ['1080p'], defaultRes: '1080p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  seedance25: { kind: 'video', minSec: 4, maxSec: 30, resolutions: ['480p', '720p', '1080p'], defaultRes: '720p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  kling4: { kind: 'video', minSec: 3, maxSec: 30, resolutions: ['720p', '1080p'], defaultRes: '720p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  seedance20: { kind: 'video', minSec: 4, maxSec: 15, resolutions: ['480p', '720p', '1080p'], defaultRes: '720p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  seedance25_flash: { kind: 'video', minSec: 4, maxSec: 30, resolutions: ['480p', '720p'], defaultRes: '720p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  seedance20_fast: { kind: 'video', minSec: 4, maxSec: 15, resolutions: ['480p', '720p'], defaultRes: '720p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  happyhorse11: { kind: 'video', minSec: 3, maxSec: 15, resolutions: ['720p'], defaultRes: '720p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  kling30_turbo: { kind: 'video', minSec: 3, maxSec: 15, resolutions: ['720p'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  kling4_flash: { kind: 'video', minSec: 3, maxSec: 20, resolutions: ['720p'], defaultRes: '720p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  minimax_h3: { kind: 'video', minSec: 4, maxSec: 15, resolutions: ['768p'], defaultRes: '768p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  wan30: { kind: 'video', minSec: 2, maxSec: 30, resolutions: ['480p', '720p', '1080p'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  wan27: { kind: 'video', minSec: 2, maxSec: 15, resolutions: ['720p', '1080p'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  kling30_omni: { kind: 'video', minSec: 3, maxSec: 15, resolutions: ['720p', '1080p'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  pixverse6: { kind: 'video', minSec: 1, maxSec: 15, resolutions: ['720p', '1080p'], defaultRes: '720p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  seedance20_mini: { kind: 'video', minSec: 4, maxSec: 15, resolutions: ['480p', '720p'], defaultRes: '720p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  seedance10_pro: { kind: 'video', durations: [5, 10], resolutions: ['1080p'], defaultRes: '1080p', aspects: WIDE_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  wan26: { kind: 'video', durations: [5, 10, 15], resolutions: ['720p', '1080p'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  ltx25_pro: { kind: 'video', durations: [6, 10], resolutions: ['720p'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  kling26: { kind: 'video', durations: [5, 10], resolutions: ['1080p'], defaultRes: '1080p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  kling25_turbo: { kind: 'video', durations: [5, 10], resolutions: ['1080p'], defaultRes: '1080p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  wan25: { kind: 'video', durations: [5, 10], resolutions: ['720p'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  hailuo02_std: { kind: 'video', durations: [6, 10], resolutions: ['768p'], defaultRes: '768p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  hailuo02_pro: { kind: 'video', durations: [6], resolutions: ['1080p'], defaultRes: '1080p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  gemini_omni_flash: { kind: 'video', minSec: 3, maxSec: 15, resolutions: ['720p'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  grok_vid: { kind: 'video', minSec: 6, maxSec: 30, resolutions: ['720p'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  veo31_lite: { kind: 'video', durations: [8], resolutions: ['720p'], defaultRes: '720p', aspects: STD_VIDEO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  // Photo (27)
  nano_banana_3: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  nano_banana_pro: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  gpt_image_15: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  seedream_55: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  flux2_pro: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  flux31: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 10, maxPromptChars: 5000, promptUnit: 'codepoints' },
  flux_kontext_max: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  seedream_5_pro: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  qwen3_pro: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  flux2_flex: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  seedream_45: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  imagen4_ultra: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  nano_banana_21: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  kling4_image: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  flux31_fast: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 10, maxPromptChars: 5000, promptUnit: 'codepoints' },
  ideogram_v3: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  gpt_image_26: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  flux_kontext_pro: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  wan27_image: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  nano_banana_lite: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  nano_banana: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  imagen4_fast: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  grok_photo: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  seedream_50_flash: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  ideogram_v3_turbo: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  flux3_klein: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  z_image: { kind: 'image', aspects: STD_PHOTO_ASPECTS, maxRefs: 4, maxPromptChars: 2500 },
  // Tool (1) & Audio (1)
  image_upscale: { kind: 'image', aspects: STD_PHOTO_ASPECTS, minRefs: 1, maxRefs: 4, maxPromptChars: 2500, optionalPrompt: true },
  'suno-v6': { kind: 'audio', aspects: [], maxRefs: 0, maxPromptChars: 500 },
};

export interface AiboomHttpRequest {
  method: 'POST' | 'GET';
  url: string;
  headers: Record<string, string>;
  body?: Record<string, unknown>;
  timeoutMs: number;
}

export interface AiboomHttpResponse {
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  body: unknown;
}

export type AiboomHttpExecutor = (req: AiboomHttpRequest) => Promise<AiboomHttpResponse>;

export interface AiboomClientOptions {
  apiToken: string;
  apiBaseUrl?: string;
  mcpUrl?: string;
  requestTimeoutMs?: number;
  httpExecutor: AiboomHttpExecutor;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  now?: () => number;
}

export interface QuoteInput {
  modelId: string;
  seconds?: number;
  aspect?: string;
  resolution?: string;
  refCount?: number;
}

export interface StartInput {
  quoteToken: string;
  prompt: string;
  imageUrls?: string[];
  audioUrls?: string[];
  expectedModelId?: string;
  maxCredits?: number;
}

export class AiboomApiError extends Error {
  readonly code?: string;
  readonly statusCode?: number;
  readonly retryAfterSec?: number;
  readonly jobId?: string;
  readonly refunded?: boolean;
  readonly refundPending?: boolean;

  constructor(
    message: string,
    opts?: {
      code?: string;
      statusCode?: number;
      retryAfterSec?: number;
      jobId?: string;
      refunded?: boolean;
      refundPending?: boolean;
    },
  ) {
    super(message);
    this.name = 'AiboomApiError';
    this.code = opts?.code;
    this.statusCode = opts?.statusCode;
    this.retryAfterSec = opts?.retryAfterSec;
    this.jobId = opts?.jobId;
    this.refunded = opts?.refunded;
    this.refundPending = opts?.refundPending;
  }
}

function defaultAbortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new AiboomApiError('Execution cancelled.', { code: 'cancelled' }));
  }
  return sleepWithAbort(Math.max(0, ms), signal).then(undefined, () =>
    Promise.reject(new AiboomApiError('Execution cancelled.', { code: 'cancelled' })),
  );
}

function isNonPublicIpv4(host: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  const parts = match.slice(1).map((n) => Number(n));
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true; // RFC 1122, RFC 1918
  if (a === 100 && b >= 64 && b <= 127) return true; // RFC 6598 CGNAT
  if (a === 169 && b === 254) return true; // RFC 3927 link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC 1918
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF protocol / TEST-NET-1
  if (a === 192 && b === 31 && c === 196) return true; // RFC 7535 AS112-v4
  if (a === 192 && b === 52 && c === 193) return true; // RFC 7450 AMT
  if (a === 192 && b === 88 && c === 99) return true; // RFC 7526 6to4 relay
  if (a === 192 && b === 168) return true; // RFC 1918
  if (a === 192 && b === 175 && c === 48) return true; // RFC 7534 Direct Delegation AS112
  if (a === 198 && (b === 18 || b === 19)) return true; // RFC 2544 benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // RFC 5737 TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // RFC 5737 TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function expandIpv6Groups(raw: string): number[] | null {
  const clean = raw.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  if (!clean.includes(':')) return null;

  let work = clean;
  const lastColon = work.lastIndexOf(':');
  if (work.includes('.')) {
    const v4 = work.slice(lastColon + 1);
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v4);
    if (!m) return null;
    const oct = m.slice(1).map(Number);
    if (oct.some((x) => x < 0 || x > 255)) return null;
    const hi = ((oct[0] << 8) | oct[1]).toString(16);
    const lo = ((oct[2] << 8) | oct[3]).toString(16);
    work = `${work.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = work.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 0)) return null;
  const full = [...left, ...Array(Math.max(0, missing)).fill('0'), ...right];
  if (full.length !== 8) return null;

  const groups: number[] = [];
  for (const part of full) {
    if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
    groups.push(parseInt(part, 16));
  }
  return groups;
}

function isNonPublicIpv6(rawHost: string): boolean {
  const groups = expandIpv6Groups(rawHost);
  if (!groups) return false;
  const [g0, g1, g2] = groups;

  // Reject all non-2000::/3 special-purpose prefixes unconditionally (including ::/128, ::1/128,
  // entire IPv4-mapped ::ffff:0:0/96, 64:ff9b::/96, 100::/64, fc00::/7, fe80::/10, ff00::/8).
  if ((g0 & 0xe000) !== 0x2000) return true;
  if (g0 === 0x2001 && g1 === 0x0db8) return true; // RFC 3849 Documentation 2001:db8::/32
  if (g0 === 0x2001 && (g1 & 0xfe00) === 0x0000) return true; // 2001:0::/23 IETF/Teredo/Benchmarking
  if (g0 === 0x2002) return true; // 6to4 2002::/16
  if (g0 === 0x2620 && g1 === 0x004f && g2 === 0x8000) return true; // RFC 7534 Direct Delegation AS112 2620:4f:8000::/48
  if (g0 === 0x3fff && (g1 & 0xf000) === 0x0000) return true; // RFC 9637 Documentation 3fff::/20
  return false;
}

function tryParseUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

export function validateHttpsUrl(rawUrl: string, opts?: { allowedHosts?: Set<string> }): string {
  if (typeof rawUrl !== 'string') {
    throw new AiboomApiError('URL must be a string.', { code: 'invalid_url' });
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    throw new AiboomApiError('Invalid URL: contains whitespace or control characters.', {
      code: 'invalid_url',
    });
  }
  const parsed = tryParseUrl(trimmed);
  if (!parsed) {
    throw new AiboomApiError('Invalid URL format (expected a valid public https:// URL).', {
      code: 'invalid_url',
    });
  }
  if (parsed.protocol !== 'https:') {
    throw new AiboomApiError(`Only https:// URLs are allowed (received '${parsed.protocol}').`, {
      code: 'insecure_url',
    });
  }
  if (parsed.username || parsed.password) {
    throw new AiboomApiError('URLs with embedded credentials are not allowed.', {
      code: 'insecure_url',
    });
  }
  if (parsed.port && parsed.port !== '443') {
    throw new AiboomApiError(`Non-standard HTTPS port is not allowed: ${parsed.port}`, {
      code: 'insecure_url',
    });
  }
  const host = parsed.hostname.replace(/\.$/, '').toLowerCase();
  if (!host) {
    throw new AiboomApiError('URL is missing a hostname.', { code: 'invalid_url' });
  }
  if (opts?.allowedHosts && !opts.allowedHosts.has(host)) {
    throw new AiboomApiError(`Untrusted aiboom API host '${host}'. Use https://aiboom.ai.`, {
      code: 'untrusted_host',
    });
  }
  if (
    BLOCKED_HOSTS.has(host) ||
    BLOCKED_SUFFIXES.some((sfx) => host.endsWith(sfx)) ||
    isNonPublicIpv4(host) ||
    isNonPublicIpv6(host)
  ) {
    throw new AiboomApiError(`Blocked internal or non-public URL host: ${host}`, {
      code: 'blocked_host',
    });
  }
  return trimmed;
}

export function parseHttpsUrlList(raw?: string, maxUrls = 10): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const items = raw
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (items.length > maxUrls) {
    throw new AiboomApiError(`Too many reference URLs (${items.length}); max is ${maxUrls}.`, {
      code: 'too_many_urls',
    });
  }
  return items.map((u) => validateHttpsUrl(u));
}

function tryDecodeBase64JsonObject(b64: string): Record<string, unknown> | null {
  try {
    const json = Buffer.from(b64, 'base64url').toString('utf8');
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function inspectQuoteToken(quoteToken: string): Record<string, unknown> {
  const raw = String(quoteToken || '').trim();
  const dot = raw.indexOf('.');
  if (dot <= 0 || dot === raw.length - 1) {
    throw new AiboomApiError('Invalid quoteToken format.', { code: 'bad_quote_token' });
  }
  const parsed = tryDecodeBase64JsonObject(raw.slice(0, dot));
  if (!parsed) {
    throw new AiboomApiError('Malformed quoteToken payload.', { code: 'bad_quote_token' });
  }
  return parsed;
}

export function validateModelParams(params: {
  modelId: string;
  expectedKind?: 'video' | 'image' | 'audio';
  seconds?: number;
  aspect?: string;
  resolution?: string;
  refCount: number;
  audioCount?: number;
  prompt?: string;
  checkPrompt?: boolean;
}): { canonicalModelId: string; cleanPrompt: string } {
  const modelId = canonicalizeModelId(params.modelId);
  if (!modelId) {
    throw new AiboomApiError('modelId must not be empty.', { code: 'bad_input' });
  }
  if ((params.audioCount ?? 0) > 0 && !AUDIO_REF_MODELS.has(modelId)) {
    throw new AiboomApiError(
      'Audio reference URLs are only supported by seedance25 and seedance25_flash.',
      { code: 'audio_unsupported' },
    );
  }

  const rule = KNOWN_MODEL_CONSTRAINTS[modelId];
  if (rule && params.expectedKind && rule.kind !== params.expectedKind) {
    throw new AiboomApiError(
      `Model '${modelId}' is a '${rule.kind}' model and cannot be used under Media Type '${params.expectedKind}'.`,
      { code: 'bad_input' },
    );
  }

  const maxPrompt = rule?.maxPromptChars ?? 2500;
  const maxRefs = rule?.maxRefs ?? 4;
  const minRefs = rule?.minRefs ?? 0;

  if (params.seconds !== undefined && (!Number.isFinite(params.seconds) || !Number.isInteger(params.seconds) || params.seconds < 0)) {
    throw new AiboomApiError('seconds must be a whole non-negative integer.', { code: 'bad_duration' });
  }
  if (!Number.isInteger(params.refCount) || params.refCount < 0) {
    throw new AiboomApiError('refCount must be a whole non-negative integer.', { code: 'bad_input' });
  }

  if (params.refCount < minRefs) {
    throw new AiboomApiError(
      `Model '${modelId}' requires at least ${minRefs} reference image URL (got ${params.refCount}).`,
      { code: 'bad_input' },
    );
  }
  if (params.refCount > maxRefs) {
    throw new AiboomApiError(
      `Model '${modelId}' accepts at most ${maxRefs} reference image URL(s) (got ${params.refCount}).`,
      { code: 'bad_input' },
    );
  }

  if (rule) {
    if (params.aspect && params.aspect !== 'default') {
      if (rule.aspects.length === 0) {
        throw new AiboomApiError(
          `Model '${modelId}' (${rule.kind}) does not accept an aspect ratio.`,
          { code: 'bad_aspect' },
        );
      }
      if (!rule.aspects.includes(params.aspect)) {
        throw new AiboomApiError(
          `Model '${modelId}' supports aspect ratios [${rule.aspects.join(', ')}] (got '${params.aspect}').`,
          { code: 'bad_aspect' },
        );
      }
    }

    if (rule.kind === 'video') {
      if (params.seconds !== undefined && params.seconds > 0) {
        if (rule.durations && !rule.durations.includes(params.seconds)) {
          throw new AiboomApiError(
            `Model '${modelId}' only supports duration(s) ${rule.durations.join(', ')}s (got ${params.seconds}s).`,
            { code: 'bad_duration' },
          );
        }
        if (
          (rule.minSec !== undefined && params.seconds < rule.minSec) ||
          (rule.maxSec !== undefined && params.seconds > rule.maxSec)
        ) {
          throw new AiboomApiError(
            `Model '${modelId}' supports ${rule.minSec}–${rule.maxSec}s duration (got ${params.seconds}s).`,
            { code: 'bad_duration' },
          );
        }
      }
      if (
        params.resolution &&
        params.resolution !== 'default' &&
        rule.resolutions &&
        !rule.resolutions.includes(params.resolution)
      ) {
        throw new AiboomApiError(
          `Model '${modelId}' supports resolutions [${rule.resolutions.join(', ')}] (got '${params.resolution}').`,
          { code: 'bad_resolution' },
        );
      }
    } else if (rule.kind === 'image' || rule.kind === 'audio') {
      if (params.seconds !== undefined && params.seconds > 0) {
        throw new AiboomApiError(
          `Model '${modelId}' (${rule.kind}) does not accept a video duration (set seconds to 0).`,
          { code: 'bad_duration' },
        );
      }
      if (params.resolution && params.resolution !== 'default') {
        throw new AiboomApiError(
          `Model '${modelId}' (${rule.kind}) does not accept a video resolution.`,
          { code: 'bad_resolution' },
        );
      }
    }
  }

  let cleanPrompt = (params.prompt || '').trim();
  if (params.checkPrompt) {
    if (!cleanPrompt) {
      if (rule?.optionalPrompt) {
        cleanPrompt = 'upscale';
      } else {
        throw new AiboomApiError('Prompt must not be empty.', { code: 'empty_prompt' });
      }
    }
    const promptLen = rule?.promptUnit === 'codepoints' ? [...cleanPrompt].length : cleanPrompt.length;
    if (promptLen > maxPrompt) {
      const unit = rule?.promptUnit === 'codepoints' ? 'code points' : 'UTF-16 chars';
      throw new AiboomApiError(
        `Prompt length (${promptLen} ${unit}) exceeds limit for '${modelId}' (${maxPrompt} ${unit}).`,
        { code: 'prompt_too_long' },
      );
    }
  }
  return { canonicalModelId: modelId, cleanPrompt };
}

export function normalizeApiBaseUrl(rawUrl: string): string {
  const validated = validateHttpsUrl(rawUrl, { allowedHosts: TRUSTED_API_HOSTS });
  const parsed = new URL(validated);
  if (parsed.search || parsed.hash) {
    throw new AiboomApiError('API Base URL must not include query parameters or hash fragments.', {
      code: 'invalid_url',
    });
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (cleanPath !== '' && cleanPath !== '/mcp' && cleanPath !== '/api/v1') {
    throw new AiboomApiError(
      `Unsupported aiboom API base path '${parsed.pathname}'. Use https://aiboom.ai.`,
      { code: 'invalid_url' },
    );
  }
  return parsed.origin;
}

export function sanitizeSecret(text: string, token?: string): string {
  let out = String(text || '').trim();
  if (token) {
    out = out.split(token).join('[REDACTED]');
  }
  out = out.replace(/mcp_[0-9a-fA-F]{16,}/g, '[REDACTED_TOKEN]');
  out = out.replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]');
  return out;
}

export function extractMediaUrls(statusPayload: Record<string, unknown>): string[] {
  const rawUrls: string[] = [];

  for (const key of ['urls', 'resultUrls'] as const) {
    const val = statusPayload[key];
    if (Array.isArray(val) && val.length > 0) {
      for (const item of val) {
        if (typeof item === 'string' && item.trim()) rawUrls.push(item.trim());
      }
      if (rawUrls.length > 0) break;
    }
  }

  if (rawUrls.length === 0 && Array.isArray(statusPayload.tracks)) {
    for (const track of statusPayload.tracks) {
      if (track && typeof track === 'object') {
        const t = track as Record<string, unknown>;
        const audioUrl =
          typeof t.audioUrl === 'string' && t.audioUrl.trim()
            ? t.audioUrl.trim()
            : typeof t.streamAudioUrl === 'string' && t.streamAudioUrl.trim()
              ? t.streamAudioUrl.trim()
              : '';
        if (audioUrl) rawUrls.push(audioUrl);
      }
    }
  }

  if (rawUrls.length === 0) {
    for (const single of ['signedUrl', 'resultUrl', 'url'] as const) {
      const val = statusPayload[single];
      if (typeof val === 'string' && val.trim()) {
        rawUrls.push(val.trim());
        break;
      }
    }
  }

  return rawUrls.map((u) => validateHttpsUrl(u));
}

/**
 * Strictly validates every URL-bearing field, rejecting unexpected types and stripping explicit nulls
 * so no unvalidated raw value or null URL field leaks downstream.
 */
export function sanitizeStatusPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...payload };

  for (const listKey of ['urls', 'resultUrls'] as const) {
    if (listKey in payload) {
      const val = payload[listKey];
      if (val === undefined || val === null) {
        delete out[listKey];
      } else if (!Array.isArray(val)) {
        throw new AiboomApiError(`Unexpected non-array value in status field '${listKey}'.`, {
          code: 'bad_response',
        });
      } else {
        out[listKey] = val.map((item) => {
          if (typeof item !== 'string') {
            throw new AiboomApiError(`Unexpected non-string URL entry in status field '${listKey}'.`, {
              code: 'bad_response',
            });
          }
          return validateHttpsUrl(item);
        });
      }
    }
  }

  if ('tracks' in payload) {
    const val = payload.tracks;
    if (val === undefined || val === null) {
      delete out.tracks;
    } else if (!Array.isArray(val)) {
      throw new AiboomApiError("Unexpected non-array value in status field 'tracks'.", {
        code: 'bad_response',
      });
    } else {
      out.tracks = val.map((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          throw new AiboomApiError("Unexpected non-object entry in status field 'tracks'.", {
            code: 'bad_response',
          });
        }
        const tr = { ...(item as Record<string, unknown>) };
        for (const urlField of ['audioUrl', 'streamAudioUrl', 'imageUrl', 'url', 'signedUrl', 'resultUrl'] as const) {
          if (urlField in tr) {
            const v = tr[urlField];
            if (v === undefined || v === null || v === '') {
              delete tr[urlField];
            } else if (typeof v !== 'string') {
              throw new AiboomApiError(`Unexpected non-string track field '${urlField}'.`, {
                code: 'bad_response',
              });
            } else {
              tr[urlField] = validateHttpsUrl(v);
            }
          }
        }
        return tr;
      });
    }
  }

  for (const singleKey of ['signedUrl', 'resultUrl', 'url', 'sourceUrl'] as const) {
    if (singleKey in payload) {
      const val = payload[singleKey];
      if (val === undefined || val === null || val === '') {
        delete out[singleKey];
      } else if (typeof val !== 'string') {
        throw new AiboomApiError(`Unexpected non-string value in status field '${singleKey}'.`, {
          code: 'bad_response',
        });
      } else {
        out[singleKey] = validateHttpsUrl(val);
      }
    }
  }

  const mediaUrls = extractMediaUrls(out);
  out.mediaUrls = mediaUrls;
  out.primaryUrl = mediaUrls[0] ?? null;
  return out;
}

export class AiboomApiClient {
  private readonly token: string;
  readonly apiBaseUrl: string;
  private readonly timeoutMs: number;
  private readonly httpExecutor: AiboomHttpExecutor;
  private readonly sleepFn: (ms: number, signal?: AbortSignal) => Promise<void>;
  private readonly nowFn: () => number;

  constructor(options: AiboomClientOptions) {
    const cleanToken = String(options.apiToken ?? '').trim();
    if (!cleanToken) {
      throw new AiboomApiError(
        `Missing aiboom API token. Create your free personal token at ${AIBOOM_SITE_URL}.`,
        { code: 'missing_token', statusCode: 401 },
      );
    }
    if (/[\u0000-\u001f\u007f\s]/.test(cleanToken)) {
      throw new AiboomApiError(
        `Invalid aiboom API token format. Copy a fresh token from ${AIBOOM_SITE_URL}.`,
        { code: 'invalid_token_format', statusCode: 401 },
      );
    }
    this.token = cleanToken;
    this.apiBaseUrl = normalizeApiBaseUrl(
      options.apiBaseUrl || options.mcpUrl || DEFAULT_API_BASE_URL,
    );
    this.timeoutMs = options.requestTimeoutMs ?? 30_000;
    this.httpExecutor = options.httpExecutor;
    this.sleepFn = options.sleep ?? defaultAbortableSleep;
    this.nowFn = options.now ?? (() => Date.now());
  }

  get mcpUrl(): string {
    return this.apiBaseUrl;
  }

  private raiseApiError(
    statusCode: number,
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
  ): never {
    let rawMsg = `aiboom API error (HTTP ${statusCode})`;
    let code: string | undefined;

    if (body && typeof body === 'object') {
      const obj = body as Record<string, unknown>;
      const err = obj.error;
      if (err && typeof err === 'object') {
        const eObj = err as Record<string, unknown>;
        if (typeof eObj.message === 'string' && eObj.message) rawMsg = eObj.message;
        const data = eObj.data as Record<string, unknown> | undefined;
        if (data && typeof data.code === 'string') code = data.code;
        else if (eObj.code !== undefined) code = String(eObj.code);
      } else if (typeof err === 'string' && err) {
        rawMsg = err;
        if (typeof obj.code === 'string') code = obj.code;
      } else if (typeof obj.code === 'string') {
        code = obj.code;
      }
    } else if (typeof body === 'string' && body.trim()) {
      rawMsg = body.trim().slice(0, 300);
    }

    const safeMsg = sanitizeSecret(rawMsg, this.token);

    if (statusCode === 401 || code === 'unauthorized') {
      throw new AiboomApiError(
        `Authentication failed (${safeMsg}). Create a valid personal API token at ${AIBOOM_SITE_URL}.`,
        { code: code ?? 'unauthorized', statusCode: 401 },
      );
    }
    if (statusCode === 402 || code === 'insufficient_credits') {
      throw new AiboomApiError(
        `Insufficient aiboom credits (${safeMsg}). Top up or claim free credits at ${AIBOOM_SITE_URL}.`,
        { code: code ?? 'insufficient_credits', statusCode: 402 },
      );
    }
    if (statusCode === 403 || code === 'forbidden') {
      throw new AiboomApiError(
        `Permission denied (${safeMsg}). Use a token with Read + Generate scope from ${AIBOOM_SITE_URL}.`,
        { code: code ?? 'forbidden', statusCode: 403 },
      );
    }
    if (statusCode === 409) {
      throw new AiboomApiError(`${safeMsg} (${AIBOOM_SITE_URL})`, {
        code: code ?? 'conflict',
        statusCode: 409,
      });
    }
    if (statusCode === 429 || code === 'rate_limit') {
      const raHeader = headers['retry-after'] ?? headers['Retry-After'];
      const raStr = Array.isArray(raHeader) ? raHeader[0] : raHeader;
      const retryAfterSec = raStr && /^\d+$/.test(raStr.trim()) ? Number(raStr.trim()) : undefined;
      throw new AiboomApiError(`Rate limit reached (${safeMsg}). Please retry shortly.`, {
        code: code ?? 'rate_limit',
        statusCode: 429,
        retryAfterSec,
      });
    }

    throw new AiboomApiError(`${safeMsg} (${AIBOOM_SITE_URL})`, { code, statusCode });
  }

  async requestJson(
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    let resp: AiboomHttpResponse;
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        Authorization: `Bearer ${this.token}`,
        'User-Agent': 'n8n-nodes-aiboom/1.0.2',
      };
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      resp = await this.httpExecutor({
        method,
        url: `${this.apiBaseUrl}${path}`,
        headers,
        ...(body !== undefined ? { body } : {}),
        timeoutMs: this.timeoutMs,
      });
    } catch (err) {
      throw this.wrapNetworkError(err);
    }

    const parsedBody =
      typeof resp.body === 'string'
        ? (() => {
            try {
              return JSON.parse(resp.body);
            } catch {
              return resp.body;
            }
          })()
        : resp.body;

    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      this.raiseApiError(resp.statusCode, resp.headers, parsedBody);
    }

    if (!parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
      throw new AiboomApiError('Invalid JSON response from aiboom API.', { code: 'bad_response' });
    }
    return parsedBody as Record<string, unknown>;
  }

  async ping(): Promise<Record<string, unknown>> {
    return this.requestJson('GET', '/api/v1/ping');
  }

  async catalog(category?: string): Promise<Record<string, unknown>> {
    const cleanCat = String(category || '').trim().toLowerCase();
    const query = cleanCat && cleanCat !== 'all' ? `?category=${encodeURIComponent(cleanCat)}` : '';
    return this.requestJson('GET', `/api/v1/models${query}`);
  }

  async quote(input: QuoteInput): Promise<Record<string, unknown>> {
    const modelId = canonicalizeModelId(input.modelId);
    if (!modelId) {
      throw new AiboomApiError('modelId is required for quote.', { code: 'bad_input' });
    }
    const args: Record<string, unknown> = { modelId };
    if (input.seconds !== undefined) {
      if (!Number.isFinite(input.seconds) || !Number.isInteger(input.seconds) || input.seconds < 0) {
        throw new AiboomApiError('seconds must be a whole integer number of seconds.', { code: 'bad_duration' });
      }
      if (input.seconds > 0) {
        args.seconds = input.seconds;
      }
    }
    if (input.aspect && input.aspect.trim() && input.aspect.trim().toLowerCase() !== 'default') {
      args.aspect = input.aspect.trim();
    }
    if (input.resolution && input.resolution.trim() && input.resolution.trim().toLowerCase() !== 'default') {
      args.resolution = input.resolution.trim();
    }
    if (input.refCount !== undefined) {
      if (!Number.isFinite(input.refCount) || !Number.isInteger(input.refCount) || input.refCount < 0) {
        throw new AiboomApiError('refCount must be a whole non-negative integer.', { code: 'bad_input' });
      }
      args.refCount = input.refCount;
    }
    const res = await this.requestJson('POST', '/api/v1/quotes', args);
    if (typeof res.quoteToken !== 'string' || !res.quoteToken.trim()) {
      throw new AiboomApiError('Quote response did not include quoteToken.', { code: 'bad_response' });
    }
    if (typeof res.credits !== 'number' || !Number.isInteger(res.credits) || res.credits < 0) {
      throw new AiboomApiError('Quote response did not include a valid integer credits amount.', {
        code: 'bad_response',
      });
    }
    if (typeof res.modelId !== 'string' || !res.modelId.trim()) {
      throw new AiboomApiError('Quote response is missing modelId.', { code: 'bad_response' });
    }
    if (typeof res.refCount !== 'number' || !Number.isInteger(res.refCount) || res.refCount < 0) {
      throw new AiboomApiError('Quote response is missing a valid integer refCount.', { code: 'bad_response' });
    }

    // Verify outer quote fields AND inner signed quoteToken payload agree 100% on credits, modelId, refCount, and params!
    const tokPayload = inspectQuoteToken(res.quoteToken);
    if (typeof tokPayload.credits !== 'number' || !Number.isInteger(tokPayload.credits) || tokPayload.credits !== res.credits) {
      throw new AiboomApiError('Quote response credits did not match signed quoteToken credits.', {
        code: 'quote_mismatch',
      });
    }
    if (typeof tokPayload.modelId !== 'string' || !tokPayload.modelId.trim()) {
      throw new AiboomApiError('Signed quoteToken is missing modelId.', { code: 'bad_quote_token' });
    }
    const tokCanonModel = canonicalizeModelId(tokPayload.modelId);
    if (tokCanonModel !== modelId || canonicalizeModelId(res.modelId) !== tokCanonModel) {
      throw new AiboomApiError(
        `Quote modelId ('${res.modelId}' / token '${tokPayload.modelId}') does not match requested model ('${modelId}').`,
        { code: 'quote_mismatch' },
      );
    }
    if (typeof tokPayload.refCount !== 'number' || !Number.isInteger(tokPayload.refCount) || tokPayload.refCount < 0) {
      throw new AiboomApiError('Signed quoteToken is missing valid integer refCount.', { code: 'bad_quote_token' });
    }
    const expectedRefs = input.refCount !== undefined ? input.refCount : (modelId === 'image_upscale' ? 1 : 0);
    if (res.refCount !== tokPayload.refCount) {
      throw new AiboomApiError(
        `Quote response refCount (${res.refCount}) does not match signed quoteToken refCount (${tokPayload.refCount}).`,
        { code: 'quote_mismatch' },
      );
    }
    if (tokPayload.refCount !== expectedRefs) {
      throw new AiboomApiError(
        `Signed quoteToken refCount (${tokPayload.refCount}) does not match expected refCount (${expectedRefs}).`,
        { code: 'quote_mismatch' },
      );
    }
    if (typeof args.seconds === 'number' && tokPayload.seconds !== args.seconds) {
      throw new AiboomApiError(
        `Signed quoteToken seconds (${String(tokPayload.seconds)}) does not match requested seconds (${args.seconds}).`,
        { code: 'quote_mismatch' },
      );
    }
    if (typeof args.aspect === 'string' && String(tokPayload.aspect ?? '').trim() !== args.aspect) {
      throw new AiboomApiError(
        `Signed quoteToken aspect ('${String(tokPayload.aspect ?? '')}') does not match requested aspect ('${args.aspect}').`,
        { code: 'quote_mismatch' },
      );
    }
    if (
      typeof args.resolution === 'string' &&
      String(tokPayload.resolution ?? '').trim().toLowerCase() !== args.resolution.toLowerCase()
    ) {
      throw new AiboomApiError(
        `Signed quoteToken resolution ('${String(tokPayload.resolution ?? '')}') does not match requested resolution ('${args.resolution}').`,
        { code: 'quote_mismatch' },
      );
    }

    return res;
  }

  async start(input: StartInput): Promise<Record<string, unknown>> {
    const quoteToken = String(input.quoteToken || '').trim();
    const prompt = String(input.prompt || '').trim();
    if (!quoteToken) {
      throw new AiboomApiError('quoteToken is required before start (call quote first).', {
        code: 'missing_quote_token',
      });
    }
    if (!prompt) {
      throw new AiboomApiError('prompt must not be empty.', { code: 'empty_prompt' });
    }

    const actualRefs = input.imageUrls ? input.imageUrls.length : 0;
    const payload = inspectQuoteToken(quoteToken);
    if (typeof payload.refCount !== 'number' || !Number.isInteger(payload.refCount) || payload.refCount !== actualRefs) {
      throw new AiboomApiError(
        `quoteToken refCount (${String(payload.refCount)}) does not match actual imageUrls count (${actualRefs}). Re-run quote with exact refCount.`,
        { code: 'quote_refcount_mismatch' },
      );
    }
    if (typeof payload.modelId !== 'string' || !payload.modelId.trim()) {
      throw new AiboomApiError('quoteToken is missing modelId.', { code: 'bad_quote_token' });
    }
    if (input.expectedModelId !== undefined) {
      const wantCanonical = canonicalizeModelId(input.expectedModelId);
      if (canonicalizeModelId(payload.modelId) !== wantCanonical) {
        throw new AiboomApiError(
          `quoteToken modelId ('${payload.modelId}') does not match requested model ('${wantCanonical}').`,
          { code: 'quote_model_mismatch' },
        );
      }
    }
    if (typeof payload.credits !== 'number' || !Number.isInteger(payload.credits) || payload.credits < 0) {
      throw new AiboomApiError('quoteToken is missing valid integer credits.', { code: 'bad_quote_token' });
    }

    const tokCanonForPrompt = canonicalizeModelId(payload.modelId);
    const promptRule = KNOWN_MODEL_CONSTRAINTS[tokCanonForPrompt];
    const maxPrompt = promptRule?.maxPromptChars ?? 2500;
    const promptLen = promptRule?.promptUnit === 'codepoints' ? [...prompt].length : prompt.length;
    if (promptLen > maxPrompt) {
      const unit = promptRule?.promptUnit === 'codepoints' ? 'code points' : 'UTF-16 chars';
      throw new AiboomApiError(
        `Prompt length (${promptLen} ${unit}) exceeds limit for '${tokCanonForPrompt}' (${maxPrompt} ${unit}).`,
        { code: 'prompt_too_long' },
      );
    }

    const args: Record<string, unknown> = { quoteToken, prompt };
    if (input.maxCredits !== undefined) {
      if (
        typeof input.maxCredits !== 'number' ||
        !Number.isFinite(input.maxCredits) ||
        !Number.isInteger(input.maxCredits) ||
        input.maxCredits < 0
      ) {
        throw new AiboomApiError('maxCredits must be a whole non-negative integer. No credits were spent.', {
          code: 'bad_input',
        });
      }
      if (payload.credits > input.maxCredits) {
        throw new AiboomApiError(
          `Quoted cost (${payload.credits} credits) exceeds maxCredits cap (${input.maxCredits}). No credits were spent.`,
          { code: 'exceeds_max_credits' },
        );
      }
      args.maxCredits = input.maxCredits;
    }
    if (input.imageUrls && input.imageUrls.length > 0) {
      args.imageUrls = input.imageUrls.map((u) => validateHttpsUrl(u));
    }
    if (input.audioUrls && input.audioUrls.length > 0) {
      const tokCanon = canonicalizeModelId(payload.modelId);
      if (!AUDIO_REF_MODELS.has(tokCanon)) {
        throw new AiboomApiError(
          'Audio reference URLs are only supported by seedance25 and seedance25_flash.',
          { code: 'audio_unsupported' },
        );
      }
      if (input.audioUrls.length > 1) {
        throw new AiboomApiError('At most 1 audio reference URL is supported.', { code: 'bad_input' });
      }
      args.audioUrls = input.audioUrls.map((u) => validateHttpsUrl(u));
    }
    const res = await this.requestJson('POST', '/api/v1/generations', args);
    if (typeof res.jobId !== 'string' || !res.jobId.trim()) {
      throw new AiboomApiError('Generation start response did not include jobId.', { code: 'bad_response' });
    }
    return res;
  }

  async status(jobId: string): Promise<Record<string, unknown>> {
    const cleanId = String(jobId || '').trim();
    if (!cleanId) {
      throw new AiboomApiError('jobId is required to check job status.', { code: 'missing_job_id' });
    }
    const res = await this.requestJson('GET', `/api/v1/generations/${encodeURIComponent(cleanId)}`);
    if (typeof res.status !== 'string' || !res.status.trim()) {
      throw new AiboomApiError('Generation status response did not include status.', { code: 'bad_response' });
    }
    return res;
  }

  private wrapNetworkError(err: unknown): AiboomApiError {
    if (err instanceof AiboomApiError) return err;
    const msg = err instanceof Error ? err.message : String(err);
    return new AiboomApiError(
      `Network error calling aiboom API: ${sanitizeSecret(msg, this.token)}`,
      { code: 'network_error' },
    );
  }

  private createRateLimitTimeoutError(jobId: string, retryAfterSec?: number): AiboomApiError {
    return new AiboomApiError(
      `Timed out while rate-limited waiting for job ${jobId}. Check status at ${AIBOOM_SITE_URL}.`,
      { code: 'timeout', jobId, retryAfterSec },
    );
  }

  attachJobId(err: unknown, jobId: string): AiboomApiError {
    if (err instanceof AiboomApiError) {
      if (err.jobId) return err;
      return new AiboomApiError(err.message, {
        code: err.code,
        statusCode: err.statusCode,
        retryAfterSec: err.retryAfterSec,
        jobId,
        refunded: err.refunded,
        refundPending: err.refundPending,
      });
    }
    const msg = err instanceof Error ? err.message : String(err);
    return new AiboomApiError(sanitizeSecret(msg, this.token), { code: 'poll_error', jobId });
  }

  async waitForJob(
    jobId: string,
    opts?: { pollIntervalMs?: number; timeoutMs?: number; signal?: AbortSignal },
  ): Promise<Record<string, unknown>> {
    const pollIntervalMs = Math.max(1000, opts?.pollIntervalMs ?? 3000);
    const timeoutMs = Math.max(5000, opts?.timeoutMs ?? 300_000);
    const deadline = this.nowFn() + timeoutMs;
    const signal = opts?.signal;
    let transientErrors = 0;

    while (true) {
      if (signal?.aborted) {
        throw new AiboomApiError(
          `Execution cancelled while polling job ${jobId}. Check status later with jobId '${jobId}' at ${AIBOOM_SITE_URL}.`,
          { code: 'cancelled', jobId },
        );
      }

      let payload: Record<string, unknown>;
      try {
        payload = await this.status(jobId);
        transientErrors = 0;
      } catch (err) {
        if (err instanceof AiboomApiError && err.statusCode === 429) {
          const remaining = deadline - this.nowFn();
          if (remaining <= 0) {
            throw this.createRateLimitTimeoutError(jobId, err.retryAfterSec);
          }
          try {
            await this.sleepFn(Math.min((err.retryAfterSec ?? 10) * 1000, remaining), signal);
          } catch (sleepErr) {
            throw this.attachJobId(sleepErr, jobId);
          }
          continue;
        }
        if (
          err instanceof AiboomApiError &&
          err.statusCode !== undefined &&
          err.statusCode >= 300 &&
          err.statusCode < 500
        ) {
          throw this.attachJobId(err, jobId);
        }
        transientErrors += 1;
        const remaining = deadline - this.nowFn();
        if (transientErrors > 3 || remaining <= 0) {
          throw this.attachJobId(err, jobId);
        }
        try {
          await this.sleepFn(Math.min(pollIntervalMs * transientErrors, remaining), signal);
        } catch (sleepErr) {
          throw this.attachJobId(sleepErr, jobId);
        }
        continue;
      }

      const state = String(payload.status || '').trim().toLowerCase();
      if (TERMINAL_DONE.has(state)) {
        try {
          return sanitizeStatusPayload(payload);
        } catch (sanErr) {
          throw this.attachJobId(sanErr, jobId);
        }
      }
      if (TERMINAL_FAILED.has(state)) {
        const refunded = Boolean(payload.refunded);
        const refundPending = Boolean(payload.refundPending);
        const errText = sanitizeSecret(
          String(payload.error || payload.errorCode || 'Generation failed'),
          this.token,
        );
        const refundMsg = refunded
          ? ' Credits were automatically refunded.'
          : refundPending
            ? ' Automatic credit refund is pending.'
            : '';
        throw new AiboomApiError(`Job ${jobId} failed: ${errText}.${refundMsg}`, {
          code: String(payload.errorCode || 'job_failed'),
          jobId,
          refunded,
          refundPending,
        });
      }

      const remaining = deadline - this.nowFn();
      if (remaining <= 0) {
        throw new AiboomApiError(
          `Job ${jobId} is still '${state || 'running'}' after ${Math.round(timeoutMs / 1000)}s. Check status later with jobId '${jobId}' or at ${AIBOOM_SITE_URL}.`,
          { code: 'timeout', jobId },
        );
      }
      try {
        await this.sleepFn(Math.min(pollIntervalMs, remaining), signal);
      } catch (sleepErr) {
        throw this.attachJobId(sleepErr, jobId);
      }
    }
  }
}

export { AiboomApiClient as AiboomMcpClient };
