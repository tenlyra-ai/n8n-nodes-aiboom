import type {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
  AiboomApiError,
  AiboomMcpClient,
  DEFAULT_MCP_URL,
  KNOWN_MODEL_CONSTRAINTS,
  canonicalizeModelId,
  inspectQuoteToken,
  parseHttpsUrlList,
  sanitizeStatusPayload,
  validateModelParams,
  type AiboomHttpExecutor,
} from './aiboomClient';

function createN8nHttpExecutor(ctx: IExecuteFunctions): AiboomHttpExecutor {
  return async (req) => {
    const response = (await ctx.helpers.httpRequest({
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: req.body,
      json: true,
      timeout: req.timeoutMs,
      returnFullResponse: true,
      ignoreHttpStatusErrors: true,
      disableFollowRedirect: true,
    })) as {
      statusCode?: number;
      headers?: Record<string, string | string[] | undefined>;
      body?: unknown;
    };

    return {
      statusCode: Number(response.statusCode ?? 200),
      headers: response.headers ?? {},
      body: response.body,
    };
  };
}

export class Aiboom implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'aiboom AI Studio',
    name: 'aiboom',
    icon: 'file:aiboom.svg',
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"]}}',
    description:
      'Generate AI video, 2K/4K photos, 4K upscales, and Suno V6 music across 58 MCP models via aiboom.ai.',
    defaults: {
      name: 'aiboom AI Studio',
    },
    inputs: ['main'],
    outputs: ['main'],
    usableAsTool: true,
    credentials: [
      {
        name: 'aiboomApi',
        required: true,
      },
    ],
    properties: [
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        options: [
          {
            name: 'List Models (Catalog)',
            value: 'catalog',
            description: 'Fetch all live MCP models, durations, formats, and credit prices',
            action: 'List live aiboom models',
          },
          {
            name: 'Quote Price',
            value: 'quote',
            description: 'Get exact server-side credit cost and a single-use quoteToken',
            action: 'Quote generation price',
          },
          {
            name: 'Generate Video / Photo / Music',
            value: 'generate',
            description: 'Start generation with an explicit credit cap or pre-approved quoteToken',
            action: 'Generate video, photo, or music',
          },
          {
            name: 'Check Job Status',
            value: 'status',
            description: 'Check generation status and get https:// MP4/PNG/MP3 URLs',
            action: 'Check job status',
          },
        ],
        default: 'generate',
      },
      {
        displayName: 'Category Filter',
        name: 'catalogCategory',
        type: 'options',
        displayOptions: { show: { operation: ['catalog'] } },
        options: [
          { name: 'All MCP Models (58)', value: 'all' },
          { name: 'Video (29)', value: 'video' },
          { name: 'Photo (27)', value: 'image' },
          { name: 'Audio (Suno V6)', value: 'audio' },
          { name: 'Tools (4K Upscale)', value: 'tools' },
        ],
        default: 'all',
      },
      {
        displayName: 'Media Type',
        name: 'mediaType',
        type: 'options',
        displayOptions: { show: { operation: ['generate'] } },
        options: [
          { name: 'Video (Kling 4.5, Vivix W1.2, HappyWan, MAGI-2, Seedance 2.5)', value: 'video' },
          { name: 'Photo (Nano Banana 3, Seedream 5.5, FLUX 3.1, Ideogram V3)', value: 'image' },
          { name: 'Music (Suno V6 — max 500 chars)', value: 'audio' },
          { name: 'Tool (4K Photo Upscale — requires 1 image URL)', value: 'tool' },
        ],
        default: 'video',
      },
      {
        displayName: 'Video Model',
        name: 'videoModelId',
        type: 'options',
        displayOptions: { show: { operation: ['generate'], mediaType: ['video'] } },
        options: [
          { name: 'Kling 4.5 Preview (kling45)', value: 'kling45' },
          { name: 'Vivix W1.2 (vivix_w12)', value: 'vivix_w12' },
          { name: 'HappyWan (happywan)', value: 'happywan' },
          { name: 'MAGI-2 (magi2)', value: 'magi2' },
          { name: 'Seedance 2.5 (seedance25)', value: 'seedance25' },
          { name: 'Kling 4.0 (kling4)', value: 'kling4' },
          { name: 'Seedance 2.0 (seedance20)', value: 'seedance20' },
          { name: 'Wan 3.0 (wan30)', value: 'wan30' },
          { name: 'PixVerse V6 (pixverse6)', value: 'pixverse6' },
          { name: 'Custom Model ID...', value: '__custom__' },
        ],
        default: 'kling45',
      },
      {
        displayName: 'Photo Model',
        name: 'photoModelId',
        type: 'options',
        displayOptions: { show: { operation: ['generate'], mediaType: ['image'] } },
        options: [
          { name: 'Nano Banana 3 (nano_banana_3)', value: 'nano_banana_3' },
          { name: 'Nano Banana Pro (nano_banana_pro)', value: 'nano_banana_pro' },
          { name: 'Seedream 5.5 (seedream_55)', value: 'seedream_55' },
          { name: 'FLUX 3.1 (flux31)', value: 'flux31' },
          { name: 'FLUX 3.1 Fast (flux31_fast)', value: 'flux31_fast' },
          { name: 'FLUX 2 Pro (flux2_pro)', value: 'flux2_pro' },
          { name: 'Ideogram V3 (ideogram_v3)', value: 'ideogram_v3' },
          { name: 'GPT Image 1.5 (gpt_image_15)', value: 'gpt_image_15' },
          { name: 'Google Imagen 4 Ultra (imagen4_ultra)', value: 'imagen4_ultra' },
          { name: 'Custom Model ID...', value: '__custom__' },
        ],
        default: 'nano_banana_3',
      },
      {
        displayName: 'Model ID',
        name: 'modelId',
        type: 'string',
        required: true,
        displayOptions: { show: { operation: ['quote'] } },
        default: 'kling45',
        description: 'Model ID from aiboom MCP catalog (e.g. kling45, vivix_w12, nano_banana_3, suno-v6, image_upscale).',
      },
      {
        displayName: 'Custom Model ID',
        name: 'customModelId',
        type: 'string',
        displayOptions: { show: { operation: ['generate'], mediaType: ['video', 'image'] } },
        default: '',
        description: 'Optional override (required when "Custom Model ID..." is selected above).',
      },
      {
        displayName: 'Prompt',
        name: 'prompt',
        type: 'string',
        typeOptions: { rows: 4 },
        required: false,
        displayOptions: { show: { operation: ['generate'] } },
        default: '',
        description:
          'Prompt text: up to 500 chars for Suno V6, 4000 for Vivix W1.2, 5000 for Kling 4.5 / FLUX 3.1, 2500 for other models (optional for 4K Photo Upscale).',
      },
      {
        displayName: 'Max Credits Cap (Spend Guard)',
        name: 'maxCredits',
        type: 'number',
        typeOptions: { minValue: 0, maxValue: 20000 },
        displayOptions: { show: { operation: ['generate'] } },
        default: 0,
        description:
          'Hard safety spend cap per item (0 = fail-closed dry run; must be >= quoted credits even when providing an Approved Quote Token).',
      },
      {
        displayName: 'Approved Quote Token (Optional)',
        name: 'approvedQuoteToken',
        type: 'string',
        displayOptions: { show: { operation: ['generate'] } },
        default: '',
        description:
          'Optional single-use quoteToken from the Quote Price operation for strict 2-step approval without re-quoting.',
      },
      {
        displayName: 'Duration (Seconds)',
        name: 'seconds',
        type: 'number',
        typeOptions: { minValue: 0, maxValue: 45 },
        displayOptions: { show: { operation: ['quote'] } },
        default: 5,
        description: 'Video duration in whole seconds (set 0 to omit for photo and Suno V6 models).',
      },
      {
        displayName: 'Duration (Seconds)',
        name: 'videoSeconds',
        type: 'number',
        typeOptions: { minValue: 1, maxValue: 45 },
        displayOptions: { show: { operation: ['generate'], mediaType: ['video'] } },
        default: 5,
        description: 'Video duration in whole seconds (must match the selected model duration range).',
      },
      {
        displayName: 'Aspect Ratio',
        name: 'aspect',
        type: 'options',
        displayOptions: {
          show: { operation: ['quote', 'generate'] },
          hide: { mediaType: ['audio', 'tool'] },
        },
        options: [
          { name: 'Default (Model Auto)', value: 'default' },
          { name: '16:9 (Landscape)', value: '16:9' },
          { name: '9:16 (Vertical Reels / TikTok)', value: '9:16' },
          { name: '1:1 (Square)', value: '1:1' },
          { name: '4:3', value: '4:3' },
          { name: '3:4', value: '3:4' },
          { name: '4:5 (Photo Only)', value: '4:5' },
          { name: '21:9 (Cinematic Video)', value: '21:9' },
        ],
        default: 'default',
      },
      {
        displayName: 'Resolution',
        name: 'resolution',
        type: 'options',
        displayOptions: {
          show: { operation: ['quote', 'generate'] },
          hide: { mediaType: ['image', 'audio', 'tool'] },
        },
        options: [
          { name: 'Default (Model Standard)', value: 'default' },
          { name: '480p', value: '480p' },
          { name: '720p', value: '720p' },
          { name: '768p', value: '768p' },
          { name: '1080p', value: '1080p' },
          { name: '2k', value: '2k' },
        ],
        default: 'default',
      },
      {
        displayName: 'Reference Image Count',
        name: 'refCount',
        type: 'number',
        typeOptions: { minValue: 0, maxValue: 10 },
        displayOptions: { show: { operation: ['quote'] } },
        default: 0,
        description: 'Number of reference imageUrls planned for start (must match imageUrls.length).',
      },
      {
        displayName: 'Reference Image URLs',
        name: 'imageUrls',
        type: 'string',
        typeOptions: { rows: 2 },
        displayOptions: { show: { operation: ['generate'], mediaType: ['video', 'image', 'tool'] } },
        default: '',
        description: 'Optional public https:// reference image URL(s), separated by commas or newlines (1–4 required for 4K Photo Upscale).',
      },
      {
        displayName: 'Audio Reference URL (Seedance 2.5 Only)',
        name: 'audioUrl',
        type: 'string',
        displayOptions: { show: { operation: ['generate'], mediaType: ['video'] } },
        default: '',
        description: 'Optional public https:// audio URL (supported exclusively by seedance25 and seedance25_flash).',
      },
      {
        displayName: 'Job ID',
        name: 'jobId',
        type: 'string',
        required: true,
        displayOptions: { show: { operation: ['status'] } },
        default: '',
        description: 'Job ID returned by the Generate operation.',
      },
      {
        displayName: 'Wait for Completion',
        name: 'waitForCompletion',
        type: 'boolean',
        displayOptions: { show: { operation: ['generate', 'status'] } },
        default: true,
        description: 'Whether to poll MCP status automatically until the asset is ready or fails',
      },
      {
        displayName: 'Poll Interval (Seconds)',
        name: 'pollIntervalSeconds',
        type: 'number',
        typeOptions: { minValue: 1, maxValue: 30 },
        displayOptions: { show: { operation: ['generate', 'status'], waitForCompletion: [true] } },
        default: 3,
      },
      {
        displayName: 'Timeout (Seconds)',
        name: 'timeoutSeconds',
        type: 'number',
        typeOptions: { minValue: 10, maxValue: 1800 },
        displayOptions: { show: { operation: ['generate', 'status'], waitForCompletion: [true] } },
        default: 300,
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];
    const creds = await this.getCredentials('aiboomApi');
    const apiToken = String(creds.apiToken ?? '');
    const mcpUrl = String(creds.mcpUrl ?? DEFAULT_MCP_URL).trim() || DEFAULT_MCP_URL;
    const cancelSignal =
      typeof this.getExecutionCancelSignal === 'function' ? this.getExecutionCancelSignal() : undefined;

    const client = new AiboomMcpClient({
      apiToken,
      mcpUrl,
      httpExecutor: createN8nHttpExecutor(this),
    });

    for (let i = 0; i < items.length; i += 1) {
      if (cancelSignal?.aborted) {
        break;
      }

      try {
        const operation = this.getNodeParameter('operation', i) as string;

        if (operation === 'catalog') {
          const category = this.getNodeParameter('catalogCategory', i, 'all') as string;
          const res = await client.catalog();
          const modelsObj = (res.models && typeof res.models === 'object'
            ? res.models
            : {}) as Record<string, unknown>;
          const allModels = Array.isArray(modelsObj.all) ? modelsObj.all : [];
          const tools = Array.isArray(modelsObj.tools) ? modelsObj.tools : [];
          let filtered: unknown[];
          if (category === 'tools') {
            filtered = tools;
          } else if (category === 'all') {
            filtered = [...allModels, ...tools];
          } else {
            filtered = allModels.filter(
              (m) => m && typeof m === 'object' && (m as Record<string, unknown>).kind === category,
            );
          }
          returnData.push({
            json: {
              category,
              count: filtered.length,
              counts: (modelsObj.counts ?? null) as IDataObject | null,
              models: filtered as IDataObject[],
              note: typeof res.note === 'string' ? res.note : undefined,
            },
            pairedItem: { item: i },
          });
          continue;
        }

        if (operation === 'quote') {
          const modelId = this.getNodeParameter('modelId', i) as string;
          const seconds = this.getNodeParameter('seconds', i, 0) as number;
          const aspect = this.getNodeParameter('aspect', i, 'default') as string;
          const resolution = this.getNodeParameter('resolution', i, 'default') as string;
          const refCount = this.getNodeParameter('refCount', i, 0) as number;

          const { canonicalModelId } = validateModelParams({
            modelId,
            seconds: seconds !== 0 ? seconds : undefined,
            aspect: aspect !== 'default' ? aspect : undefined,
            resolution: resolution !== 'default' ? resolution : undefined,
            refCount,
            checkPrompt: false,
          });

          const quoteRes = await client.quote({
            modelId: canonicalModelId,
            seconds: seconds !== 0 ? seconds : undefined,
            aspect: aspect !== 'default' ? aspect : undefined,
            resolution: resolution !== 'default' ? resolution : undefined,
            refCount,
          });
          returnData.push({
            json: quoteRes as IDataObject,
            pairedItem: { item: i },
          });
          continue;
        }

        if (operation === 'generate') {
          const mediaType = this.getNodeParameter('mediaType', i) as string;
          const prompt = this.getNodeParameter('prompt', i, '') as string;
          const maxCredits = Number(this.getNodeParameter('maxCredits', i, 0) as number) || 0;
          const approvedQuoteToken = (
            this.getNodeParameter('approvedQuoteToken', i, '') as string
          ).trim();
          const waitForCompletion = this.getNodeParameter('waitForCompletion', i, true) as boolean;
          // Evaluate polling parameters BEFORE paid start() so expression errors never strand an untracked job!
          const pollIntervalSeconds = waitForCompletion
            ? Number(this.getNodeParameter('pollIntervalSeconds', i, 3) as number) || 3
            : 3;
          const timeoutSeconds = waitForCompletion
            ? Number(this.getNodeParameter('timeoutSeconds', i, 300) as number) || 300
            : 300;

          let rawModelId: string;
          let expectedKind: 'video' | 'image' | 'audio';
          if (mediaType === 'audio') {
            rawModelId = 'suno-v6';
            expectedKind = 'audio';
          } else if (mediaType === 'tool') {
            rawModelId = 'image_upscale';
            expectedKind = 'image';
          } else if (mediaType === 'image') {
            const selected = this.getNodeParameter('photoModelId', i) as string;
            const custom = (this.getNodeParameter('customModelId', i, '') as string).trim();
            rawModelId = selected === '__custom__' ? custom : custom || selected;
            expectedKind = 'image';
          } else {
            const selected = this.getNodeParameter('videoModelId', i) as string;
            const custom = (this.getNodeParameter('customModelId', i, '') as string).trim();
            rawModelId = selected === '__custom__' ? custom : custom || selected;
            expectedKind = 'video';
          }

          const rawImages =
            mediaType === 'audio' ? '' : (this.getNodeParameter('imageUrls', i, '') as string);
          const imageUrls = parseHttpsUrlList(rawImages, 10);

          const rawAudio =
            mediaType === 'video' ? (this.getNodeParameter('audioUrl', i, '') as string) : '';
          const audioUrls = rawAudio.trim() ? parseHttpsUrlList(rawAudio, 1) : [];

          const seconds =
            mediaType === 'video'
              ? (this.getNodeParameter('videoSeconds', i, 5) as number)
              : undefined;
          const aspect =
            mediaType === 'video' || mediaType === 'image'
              ? (this.getNodeParameter('aspect', i, 'default') as string)
              : 'default';
          const resolution =
            mediaType === 'video'
              ? (this.getNodeParameter('resolution', i, 'default') as string)
              : 'default';

          const { canonicalModelId, cleanPrompt } = validateModelParams({
            modelId: rawModelId,
            expectedKind,
            seconds,
            aspect: aspect !== 'default' ? aspect : undefined,
            resolution: resolution !== 'default' ? resolution : undefined,
            refCount: imageUrls.length,
            audioCount: audioUrls.length,
            prompt,
            checkPrompt: true,
          });

          let quoteToken = approvedQuoteToken;
          let quoteRes: Record<string, unknown> | undefined;

          if (quoteToken) {
            const tokPayload = inspectQuoteToken(quoteToken);
            const signedCredits = tokPayload.credits;
            if (typeof signedCredits !== 'number' || !Number.isInteger(signedCredits) || signedCredits < 0) {
              throw new AiboomApiError('Approved quoteToken is missing valid integer credits. No credits were spent.', {
                code: 'bad_quote_token',
              });
            }
            if (typeof tokPayload.exp !== 'number' || !Number.isInteger(tokPayload.exp) || tokPayload.exp <= 0) {
              throw new AiboomApiError('Approved quoteToken is missing a valid integer exp timestamp. No credits were spent.', {
                code: 'bad_quote_token',
              });
            }
            if (Date.now() >= tokPayload.exp) {
              throw new AiboomApiError('Approved quoteToken has expired. Re-run Quote Price for a fresh token.', {
                code: 'quote_expired',
              });
            }
            if (typeof tokPayload.modelId !== 'string' || !tokPayload.modelId.trim() || canonicalizeModelId(tokPayload.modelId) !== canonicalModelId) {
              throw new AiboomApiError(
                `Approved quoteToken modelId ('${String(tokPayload.modelId ?? '')}') does not match node model ('${canonicalModelId}'). No credits were spent.`,
                { code: 'quote_mismatch' },
              );
            }
            if (typeof tokPayload.refCount !== 'number' || !Number.isInteger(tokPayload.refCount) || tokPayload.refCount !== imageUrls.length) {
              throw new AiboomApiError(
                `Approved quoteToken refCount (${String(tokPayload.refCount)}) does not match reference image count (${imageUrls.length}). No credits were spent.`,
                { code: 'quote_mismatch' },
              );
            }
            if (seconds !== undefined && seconds > 0 && tokPayload.seconds !== seconds) {
              throw new AiboomApiError(
                `Approved quoteToken duration (${String(tokPayload.seconds)}s) does not match node duration (${seconds}s). No credits were spent.`,
                { code: 'quote_mismatch' },
              );
            }
            const modelRule = KNOWN_MODEL_CONSTRAINTS[canonicalModelId];
            const effectiveAspect =
              aspect && aspect !== 'default'
                ? aspect
                : modelRule && modelRule.aspects.length > 0
                  ? modelRule.aspects[0]
                  : '';
            if (effectiveAspect && String(tokPayload.aspect ?? '').trim() !== effectiveAspect) {
              throw new AiboomApiError(
                `Approved quoteToken aspect ('${String(tokPayload.aspect ?? '')}') does not match node aspect ('${effectiveAspect}'). No credits were spent.`,
                { code: 'quote_mismatch' },
              );
            }
            const effectiveRes =
              resolution && resolution !== 'default'
                ? resolution
                : modelRule?.kind === 'video' && modelRule.defaultRes
                  ? modelRule.defaultRes
                  : '';
            if (
              effectiveRes &&
              String(tokPayload.resolution ?? '').trim().toLowerCase() !== effectiveRes.toLowerCase()
            ) {
              throw new AiboomApiError(
                `Approved quoteToken resolution ('${String(tokPayload.resolution ?? '')}') does not match node resolution ('${effectiveRes}'). No credits were spent.`,
                { code: 'quote_mismatch' },
              );
            }
            if (maxCredits <= 0) {
              const minAuth = Math.max(1, signedCredits);
              throw new AiboomApiError(
                `Spend cap maxCredits is 0 (dry-run). Set maxCredits >= ${minAuth} to authorize this approvedQuoteToken. No credits were spent.`,
                { code: 'confirmation_required' },
              );
            }
            if (signedCredits > maxCredits) {
              throw new AiboomApiError(
                `Approved quoteToken cost (${signedCredits} credits) exceeds maxCredits cap (${maxCredits}). No credits were spent.`,
                { code: 'exceeds_max_credits' },
              );
            }
          } else {
            quoteRes = await client.quote({
              modelId: canonicalModelId,
              seconds,
              aspect: aspect !== 'default' ? aspect : undefined,
              resolution: resolution !== 'default' ? resolution : undefined,
              refCount: imageUrls.length,
            });
            const tokPayload = inspectQuoteToken(String(quoteRes.quoteToken ?? ''));
            const signedCredits = tokPayload.credits;
            const outerCredits = quoteRes.credits;
            if (
              typeof signedCredits !== 'number' ||
              !Number.isInteger(signedCredits) ||
              signedCredits < 0 ||
              signedCredits !== outerCredits
            ) {
              throw new AiboomApiError(
                'Server quote credits did not match signed quoteToken credits. No credits were spent.',
                { code: 'quote_mismatch' },
              );
            }
            if (maxCredits <= 0) {
              const minAuth = Math.max(1, signedCredits);
              throw new AiboomApiError(
                `Confirmation required: this run costs ${signedCredits} credits. Set maxCredits >= ${minAuth} to authorize spend (with or without approvedQuoteToken). No credits were spent.`,
                { code: 'confirmation_required' },
              );
            }
            if (signedCredits > maxCredits) {
              throw new AiboomApiError(
                `Quoted cost (${signedCredits} credits) exceeds maxCredits cap (${maxCredits}). No credits were spent.`,
                { code: 'exceeds_max_credits' },
              );
            }
            quoteToken = String(quoteRes.quoteToken ?? '');
          }

          if (cancelSignal?.aborted) {
            break;
          }

          const startRes = await client.start({
            quoteToken,
            prompt: cleanPrompt,
            imageUrls: imageUrls.length ? imageUrls : undefined,
            audioUrls: audioUrls.length ? audioUrls : undefined,
            expectedModelId: canonicalModelId,
          });
          const jobId = String(startRes.jobId ?? '');

          try {
            if (!waitForCompletion) {
              returnData.push({
                json: {
                  ...startRes,
                  ...(quoteRes ? { quote: quoteRes } : {}),
                } as IDataObject,
                pairedItem: { item: i },
              });
              continue;
            }

            const finalStatus = await client.waitForJob(jobId, {
              pollIntervalMs: pollIntervalSeconds * 1000,
              timeoutMs: timeoutSeconds * 1000,
              signal: cancelSignal,
            });

            returnData.push({
              json: {
                ...finalStatus,
                creditsSpent: startRes.creditsSpent ?? quoteRes?.credits ?? finalStatus.credits,
              } as IDataObject,
              pairedItem: { item: i },
            });
            continue;
          } catch (postStartErr) {
            throw client.attachJobId(postStartErr, jobId);
          }
        }

        if (operation === 'status') {
          const jobId = this.getNodeParameter('jobId', i) as string;
          const waitForCompletion = this.getNodeParameter('waitForCompletion', i, false) as boolean;

          let statusRes: Record<string, unknown>;
          if (waitForCompletion) {
            const pollIntervalSeconds = this.getNodeParameter('pollIntervalSeconds', i, 3) as number;
            const timeoutSeconds = this.getNodeParameter('timeoutSeconds', i, 300) as number;
            statusRes = await client.waitForJob(jobId, {
              pollIntervalMs: pollIntervalSeconds * 1000,
              timeoutMs: timeoutSeconds * 1000,
              signal: cancelSignal,
            });
          } else {
            statusRes = sanitizeStatusPayload(await client.status(jobId));
          }
          returnData.push({
            json: statusRes as IDataObject,
            pairedItem: { item: i },
          });
          continue;
        }

        throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`, {
          itemIndex: i,
        });
      } catch (error) {
        if (this.continueOnFail()) {
          const structured: IDataObject = {
            error: error instanceof Error ? error.message : String(error),
          };
          if (error instanceof AiboomApiError) {
            if (error.code) structured.code = error.code;
            if (error.statusCode !== undefined) structured.statusCode = error.statusCode;
            if (error.jobId) structured.jobId = error.jobId;
            if (error.refunded !== undefined) structured.refunded = error.refunded;
            if (error.refundPending !== undefined) structured.refundPending = error.refundPending;
            if (error.retryAfterSec !== undefined) structured.retryAfterSec = error.retryAfterSec;
          }
          returnData.push({
            json: structured,
            pairedItem: { item: i },
          });
          continue;
        }
        if (error instanceof NodeOperationError) throw error;
        throw new NodeOperationError(
          this.getNode(),
          error instanceof Error ? error.message : String(error),
          { itemIndex: i },
        );
      }
    }

    return [returnData];
  }
}
