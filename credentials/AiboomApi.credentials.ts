import type {
  Icon,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
} from 'n8n-workflow';

/**
 * Intentionally omits generic `authenticate` so the n8n HTTP Request node cannot reuse
 * this credential to forward the user's Bearer token to arbitrary workflow-specified hosts.
 * Authentication is attached strictly inside AiboomApiClient after trusted-host validation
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
      displayName: 'Personal API Token',
      name: 'apiToken',
      type: 'string',
      typeOptions: { password: true },
      required: true,
      default: '',
      placeholder: 'mcp_...',
      description:
        'Get your free personal API token at https://aiboom.ai (Account -> API/MCP tab -> create token with Read + Generate scope).',
    },
    {
      displayName: 'API Base URL',
      name: 'mcpUrl',
      type: 'options',
      options: [
        {
          name: 'https://aiboom.ai (Production)',
          value: 'https://aiboom.ai',
        },
        {
          name: 'https://getaireels.com (Legacy Alias)',
          value: 'https://getaireels.com',
        },
      ],
      default: 'https://aiboom.ai',
      description: 'Official aiboom REST API v1 host (validated against trusted aiboom hosts).',
    },
  ];

  // Hardcoded trusted production host + redirects disabled so imported credentials cannot redirect tokens.
  test: ICredentialTestRequest = {
    request: {
      baseURL: 'https://aiboom.ai',
      url: '/api/v1/ping',
      method: 'GET',
      disableFollowRedirect: true,
      headers: {
        Authorization: '=Bearer {{$credentials.apiToken}}',
        Accept: 'application/json',
      },
    },
  };
}
