import type {
  Icon,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
} from 'n8n-workflow';

/**
 * Intentionally omits generic `authenticate` so the n8n HTTP Request node cannot reuse
 * this credential to forward the user's Bearer token to arbitrary workflow-specified hosts.
 * Authentication is attached strictly inside AiboomMcpClient after trusted-host validation
 * and with redirects disabled.
 */
export class AiboomApi implements ICredentialType {
  name = 'aiboomApi';

  displayName = 'Aiboom AI Studio API';

  icon: Icon = {
    light: 'file:../nodes/Aiboom/aiboom.svg',
    dark: 'file:../nodes/Aiboom/aiboom.svg',
  };

  documentationUrl = 'https://aiboom.ai';

  properties: INodeProperties[] = [
    {
      displayName: 'Personal MCP Token',
      name: 'apiToken',
      type: 'string',
      typeOptions: { password: true },
      required: true,
      default: '',
      placeholder: 'mcp_...',
      description:
        'Get your free personal MCP token at https://aiboom.ai (Account -> MCP tab -> create token with Read + Generate scope).',
    },
    {
      displayName: 'MCP Endpoint URL',
      name: 'mcpUrl',
      type: 'options',
      options: [
        {
          name: 'https://aiboom.ai/mcp (Production)',
          value: 'https://aiboom.ai/mcp',
        },
        {
          name: 'https://getaireels.com/mcp (Legacy Alias)',
          value: 'https://getaireels.com/mcp',
        },
      ],
      default: 'https://aiboom.ai/mcp',
      description: 'Official aiboom MCP JSON-RPC 2.0 endpoint (validated against trusted aiboom hosts).',
    },
  ];

  // Hardcoded trusted production host + redirects disabled so imported credentials cannot redirect tokens.
  test: ICredentialTestRequest = {
    request: {
      baseURL: 'https://aiboom.ai',
      url: '/mcp',
      method: 'POST',
      disableFollowRedirect: true,
      headers: {
        Authorization: '=Bearer {{$credentials.apiToken}}',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: {
        jsonrpc: '2.0',
        id: 1,
        method: 'ping',
      },
    },
  };
}
