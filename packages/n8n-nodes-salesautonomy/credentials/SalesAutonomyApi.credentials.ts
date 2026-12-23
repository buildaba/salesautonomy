import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class SalesAutonomyApi implements ICredentialType {
	name = 'salesAutonomyApi';

	displayName = 'Sales Autonomy API';

	documentationUrl = 'https://www.salesautonomy.com/dashboard';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			placeholder: 'sa_live_...',
			description:
				'Paste your Sales Autonomy API key from your dashboard. Use sa_demo_preview to test with sandbox data.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://www.salesautonomy.com',
			required: true,
			placeholder: 'https://www.salesautonomy.com',
			description:
				'Your Sales Autonomy API host. Keep the default unless you connect to a staging server.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/api/v1/usage',
			method: 'GET',
		},
	};
}
