import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
	NodeConnectionType,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

const DEFAULT_BASE_URL = 'https://www.salesautonomy.com';

function normalizeBaseUrl(rawUrl: unknown): string {
	const value = typeof rawUrl === 'string' ? rawUrl.trim() : '';
	return (value || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

function readTrimmedString(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

export class SalesAutonomy implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Sales Autonomy',
		name: 'salesAutonomy',
		icon: 'file:salesautonomy.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description:
			'Enrich companies, search verified vertical accounts, and pull weekly account changes.',
		defaults: {
			name: 'Sales Autonomy',
		},
		inputs: ['main' as NodeConnectionType],
		outputs: ['main' as NodeConnectionType],
		usableAsTool: true,
		credentials: [
			{
				name: 'salesAutonomyApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Account',
						value: 'account',
						description: 'Enrich one company or search verified accounts in your vertical',
					},
					{
						name: 'Weekly Change',
						value: 'sync',
						description: 'Pull incremental Monday account changes by cursor',
					},
					{
						name: 'Credit Usage',
						value: 'usage',
						description: 'Check monthly credit balance at zero cost',
					},
				],
				default: 'account',
			},

			// ------------------------------------------------------------------
			// Account Operations
			// ------------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['account'],
					},
				},
				options: [
					{
						name: 'Enrich Company',
						value: 'enrich',
						description:
							'Match one company by domain, name, or registry ID. Misses cost 0 credits.',
						action: 'Enrich a company',
					},
					{
						name: 'Search Vertical Accounts',
						value: 'search',
						description:
							'Filter verified accounts by vertical, state, domain, score, or search text.',
						action: 'Search vertical accounts',
					},
				],
				default: 'enrich',
			},

			// ------------------------------------------------------------------
			// Sync Operations
			// ------------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['sync'],
					},
				},
				options: [
					{
						name: 'Pull Weekly Changes',
						value: 'pullChanges',
						description: 'Fetch new and updated account records since a cursor or date.',
						action: 'Pull weekly account changes',
					},
				],
				default: 'pullChanges',
			},

			// ------------------------------------------------------------------
			// Usage Operations
			// ------------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['usage'],
					},
				},
				options: [
					{
						name: 'Check Credit Usage',
						value: 'getUsage',
						description: 'Read your monthly credit limit, usage, and reset date for 0 credits.',
						action: 'Check credit balance',
					},
				],
				default: 'getUsage',
			},

			// ------------------------------------------------------------------
			// Account -> Enrich Company fields
			// ------------------------------------------------------------------
			{
				displayName: 'Domain',
				name: 'domain',
				type: 'string',
				default: '',
				placeholder: 'acmeclinic.com',
				description: 'Company website or root domain. Matches first when provided.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['enrich'],
					},
				},
			},
			{
				displayName: 'Company Name',
				name: 'company_name',
				type: 'string',
				default: '',
				placeholder: 'Acme Health Group',
				description: 'Legal or parent company name. Matches if domain and registry IDs miss.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['enrich'],
					},
				},
			},
			{
				displayName: 'NPI Number',
				name: 'npi',
				type: 'string',
				default: '',
				placeholder: '1234567890',
				description: '10-digit National Provider Identifier for healthcare groups.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['enrich'],
					},
				},
			},
			{
				displayName: 'USDOT Number',
				name: 'usdot',
				type: 'string',
				default: '',
				placeholder: '1234567',
				description: 'U.S. Department of Transportation number for fleets and carriers.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['enrich'],
					},
				},
			},
			{
				displayName: 'EIN',
				name: 'ein',
				type: 'string',
				default: '',
				placeholder: '12-3456789',
				description: 'Federal Employer Identification Number from public filings.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['enrich'],
					},
				},
			},

			// ------------------------------------------------------------------
			// Account -> Search Vertical Accounts fields
			// ------------------------------------------------------------------
			{
				displayName: 'Vertical',
				name: 'vertical',
				type: 'string',
				default: '',
				placeholder: 'HEALTHCARE',
				description:
					'Filter by vertical code, such as HEALTHCARE, FREIGHT, or OSHA. Leave blank for all.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['search'],
					},
				},
			},
			{
				displayName: 'State',
				name: 'state',
				type: 'string',
				default: '',
				placeholder: 'TX',
				description: 'Filter by two-letter U.S. state code, such as TX or CA.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['search'],
					},
				},
			},
			{
				displayName: 'Search Query',
				name: 'query',
				type: 'string',
				default: '',
				placeholder: 'multi-site dental',
				description: 'Search company name, domain, city, or verified fact text.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['search'],
					},
				},
			},
			{
				displayName: 'Domain',
				name: 'domain',
				type: 'string',
				default: '',
				placeholder: 'acmeclinic.com',
				description: 'Match one exact company domain.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['search'],
					},
				},
			},
			{
				displayName: 'Minimum Priority Score',
				name: 'min_score',
				type: 'number',
				typeOptions: {
					minValue: 0,
					maxValue: 100,
				},
				default: 0,
				description: 'Return only accounts at or above this priority score (0 to 100).',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['search'],
					},
				},
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: {
					minValue: 1,
					maxValue: 250,
				},
				default: 25,
				description: 'Max accounts to return per request (1 to 250).',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['search'],
					},
				},
			},
			{
				displayName: 'Offset',
				name: 'offset',
				type: 'number',
				typeOptions: {
					minValue: 0,
				},
				default: 0,
				description: 'Number of accounts to skip for page pagination.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['search'],
					},
				},
			},
			{
				displayName: 'Return Full Response',
				name: 'returnFullResponse',
				type: 'boolean',
				default: false,
				description:
					'Turn on to return pagination metadata instead of splitting accounts into items.',
				displayOptions: {
					show: {
						resource: ['account'],
						operation: ['search'],
					},
				},
			},

			// ------------------------------------------------------------------
			// Weekly Change -> Pull Weekly Changes fields
			// ------------------------------------------------------------------
			{
				displayName: 'After Cursor',
				name: 'after_cursor',
				type: 'string',
				default: '',
				placeholder: '1005',
				description:
					'Return changes with a cursor ID higher than this integer. Leave blank for latest changes.',
				displayOptions: {
					show: {
						resource: ['sync'],
						operation: ['pullChanges'],
					},
				},
			},
			{
				displayName: 'Since',
				name: 'since',
				type: 'string',
				default: '',
				placeholder: '2026-01-01T00:00:00Z',
				description: 'Return changes recorded on or after this ISO date or timestamp.',
				displayOptions: {
					show: {
						resource: ['sync'],
						operation: ['pullChanges'],
					},
				},
			},
			{
				displayName: 'Event Type',
				name: 'event_type',
				type: 'options',
				options: [
					{
						name: 'All Event Types',
						value: '',
					},
					{
						name: 'Account Created (account.created)',
						value: 'account.created',
					},
					{
						name: 'Account Updated (account.updated)',
						value: 'account.updated',
					},
					{
						name: 'Account Disqualified (account.disqualified)',
						value: 'account.disqualified',
					},
					{
						name: 'Signal Detected (signal.detected)',
						value: 'signal.detected',
					},
					{
						name: 'Weekly Digest (sync.weekly_digest)',
						value: 'sync.weekly_digest',
					},
				],
				default: '',
				description: 'Filter to one change type, or keep All.',
				displayOptions: {
					show: {
						resource: ['sync'],
						operation: ['pullChanges'],
					},
				},
			},
			{
				displayName: 'State',
				name: 'state',
				type: 'string',
				default: '',
				placeholder: 'TX',
				description: 'Filter changes by two-letter U.S. state code.',
				displayOptions: {
					show: {
						resource: ['sync'],
						operation: ['pullChanges'],
					},
				},
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: {
					minValue: 1,
					maxValue: 250,
				},
				default: 50,
				description: 'Max change events to return per request (1 to 250).',
				displayOptions: {
					show: {
						resource: ['sync'],
						operation: ['pullChanges'],
					},
				},
			},
			{
				displayName: 'Return Full Response',
				name: 'returnFullResponse',
				type: 'boolean',
				default: false,
				description:
					'Turn on to return next_cursor and has_more instead of individual change items.',
				displayOptions: {
					show: {
						resource: ['sync'],
						operation: ['pullChanges'],
					},
				},
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		const credentials = await this.getCredentials('salesAutonomyApi');
		const baseUrl = normalizeBaseUrl(credentials.baseUrl);

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;

				if (resource === 'account' && operation === 'enrich') {
					const domain = readTrimmedString(this.getNodeParameter('domain', i, ''));
					const companyName = readTrimmedString(this.getNodeParameter('company_name', i, ''));
					const npi = readTrimmedString(this.getNodeParameter('npi', i, ''));
					const usdot = readTrimmedString(this.getNodeParameter('usdot', i, ''));
					const ein = readTrimmedString(this.getNodeParameter('ein', i, ''));

					const body: IDataObject = {};
					if (domain) body.domain = domain;
					if (companyName) body.company_name = companyName;
					if (npi) body.npi = npi;
					if (usdot) body.usdot = usdot;
					if (ein) body.ein = ein;

					if (Object.keys(body).length === 0) {
						throw new NodeOperationError(
							this.getNode(),
							'Enter at least one lookup key: domain, company name, NPI, USDOT, or EIN.',
							{ itemIndex: i },
						);
					}

					const requestOptions: IHttpRequestOptions = {
						method: 'POST',
						url: `${baseUrl}/api/v1/accounts/enrich`,
						body,
						json: true,
					};

					const response = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'salesAutonomyApi',
						requestOptions,
					)) as IDataObject;

					returnData.push({
						json: response,
						pairedItem: { item: i },
					});
				} else if (resource === 'account' && operation === 'search') {
					const vertical = readTrimmedString(this.getNodeParameter('vertical', i, ''));
					const state = readTrimmedString(this.getNodeParameter('state', i, '')).toUpperCase();
					const query = readTrimmedString(this.getNodeParameter('query', i, ''));
					const domain = readTrimmedString(this.getNodeParameter('domain', i, ''));
					const minScore = Number(this.getNodeParameter('min_score', i, 0));
					const rawLimit = Number(this.getNodeParameter('limit', i, 25));
					const rawOffset = Number(this.getNodeParameter('offset', i, 0));
					const returnFullResponse = Boolean(
						this.getNodeParameter('returnFullResponse', i, false),
					);

					const limit = Number.isFinite(rawLimit)
						? Math.max(1, Math.min(250, Math.floor(rawLimit)))
						: 25;
					const offset =
						Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;

					const qs: IDataObject = {
						limit,
						offset,
					};
					if (vertical) qs.vertical = vertical;
					if (state) qs.state = state;
					if (query) qs.q = query;
					if (domain) qs.domain = domain;
					if (Number.isFinite(minScore) && minScore > 0) qs.min_score = minScore;

					const requestOptions: IHttpRequestOptions = {
						method: 'GET',
						url: `${baseUrl}/api/v1/accounts`,
						qs,
						json: true,
					};

					const response = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'salesAutonomyApi',
						requestOptions,
					)) as IDataObject;

					if (returnFullResponse) {
						returnData.push({
							json: response,
							pairedItem: { item: i },
						});
					} else {
						const accounts = Array.isArray(response?.accounts)
							? (response.accounts as IDataObject[])
							: [];
						for (const account of accounts) {
							returnData.push({
								json: account,
								pairedItem: { item: i },
							});
						}
					}
				} else if (resource === 'sync' && operation === 'pullChanges') {
					const afterCursor = readTrimmedString(this.getNodeParameter('after_cursor', i, ''));
					const since = readTrimmedString(this.getNodeParameter('since', i, ''));
					const eventType = readTrimmedString(this.getNodeParameter('event_type', i, ''));
					const state = readTrimmedString(this.getNodeParameter('state', i, '')).toUpperCase();
					const rawLimit = Number(this.getNodeParameter('limit', i, 50));
					const returnFullResponse = Boolean(
						this.getNodeParameter('returnFullResponse', i, false),
					);

					if (afterCursor && !/^\d+$/.test(afterCursor)) {
						throw new NodeOperationError(
							this.getNode(),
							'After Cursor must be a whole number zero or greater.',
							{ itemIndex: i },
						);
					}

					const limit = Number.isFinite(rawLimit)
						? Math.max(1, Math.min(250, Math.floor(rawLimit)))
						: 50;

					const qs: IDataObject = { limit };
					if (afterCursor) qs.after_cursor = afterCursor;
					if (since) qs.since = since;
					if (eventType) qs.event_type = eventType;
					if (state) qs.state = state;

					const requestOptions: IHttpRequestOptions = {
						method: 'GET',
						url: `${baseUrl}/api/v1/sync/changes`,
						qs,
						json: true,
					};

					const response = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'salesAutonomyApi',
						requestOptions,
					)) as IDataObject;

					if (returnFullResponse) {
						returnData.push({
							json: response,
							pairedItem: { item: i },
						});
					} else {
						const events = Array.isArray(response?.events)
							? (response.events as IDataObject[])
							: [];
						for (const event of events) {
							returnData.push({
								json: event,
								pairedItem: { item: i },
							});
						}
					}
				} else if (resource === 'usage' && operation === 'getUsage') {
					const requestOptions: IHttpRequestOptions = {
						method: 'GET',
						url: `${baseUrl}/api/v1/usage`,
						json: true,
					};

					const response = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'salesAutonomyApi',
						requestOptions,
					)) as IDataObject;

					returnData.push({
						json: response,
						pairedItem: { item: i },
					});
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`Unsupported resource or operation: ${resource} / ${operation}.`,
						{ itemIndex: i },
					);
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: error instanceof Error ? error.message : String(error),
						},
						pairedItem: { item: i },
					});
					continue;
				}

				if (error instanceof NodeOperationError) {
					throw error;
				}

				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
