import type {
	IDataObject,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
	JsonObject,
	NodeConnectionType,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

const DEFAULT_BASE_URL = 'https://www.salesautonomy.com';

function normalizeBaseUrl(rawUrl: unknown): string {
	const value = typeof rawUrl === 'string' ? rawUrl.trim() : '';
	return (value || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

function readTrimmedString(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

export class SalesAutonomyTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Sales Autonomy Trigger',
		name: 'salesAutonomyTrigger',
		icon: 'file:salesautonomy.svg',
		group: ['trigger'],
		version: 1,
		description: 'Start a workflow when Sales Autonomy records new weekly account changes.',
		defaults: {
			name: 'Sales Autonomy Trigger',
		},
		polling: true,
		inputs: [],
		outputs: ['main' as NodeConnectionType],
		credentials: [
			{
				name: 'salesAutonomyApi',
				required: true,
			},
		],
		properties: [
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
				description: 'Only trigger on this change type, or keep All.',
			},
			{
				displayName: 'State',
				name: 'state',
				type: 'string',
				default: '',
				placeholder: 'TX',
				description:
					'Only trigger on changes in this two-letter U.S. state. Leave blank for all states.',
			},
			{
				displayName: 'Max Events Per Poll',
				name: 'limit',
				type: 'number',
				typeOptions: {
					minValue: 1,
					maxValue: 250,
				},
				default: 50,
				description: 'Max change events fetched per poll check (1 to 250).',
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const credentials = await this.getCredentials('salesAutonomyApi');
		const baseUrl = normalizeBaseUrl(credentials.baseUrl);

		const eventType = readTrimmedString(this.getNodeParameter('event_type', ''));
		const state = readTrimmedString(this.getNodeParameter('state', '')).toUpperCase();
		const rawLimit = Number(this.getNodeParameter('limit', 50));
		const limit = Number.isFinite(rawLimit)
			? Math.max(1, Math.min(250, Math.floor(rawLimit)))
			: 50;

		const isManual = this.getMode() === 'manual';
		const staticData = this.getWorkflowStaticData('node');
		const storedCursor =
			typeof staticData.lastCursor === 'number' &&
			Number.isInteger(staticData.lastCursor) &&
			staticData.lastCursor >= 0
				? staticData.lastCursor
				: null;

		const qs: IDataObject = { limit };
		if (eventType) qs.event_type = eventType;
		if (state) qs.state = state;
		if (!isManual && storedCursor !== null) {
			qs.after_cursor = String(storedCursor);
		}

		const requestOptions: IHttpRequestOptions = {
			method: 'GET',
			url: `${baseUrl}/api/v1/sync/changes`,
			qs,
			json: true,
		};

		let response: IDataObject;
		try {
			response = (await this.helpers.httpRequestWithAuthentication.call(
				this,
				'salesAutonomyApi',
				requestOptions,
			)) as IDataObject;
		} catch (error) {
			throw new NodeApiError(this.getNode(), error as JsonObject);
		}

		const events = Array.isArray(response?.events)
			? (response.events as IDataObject[])
			: [];

		if (events.length === 0) {
			return null;
		}

		if (isManual) {
			return [this.helpers.returnJsonArray(events)];
		}

		let highestCursor = storedCursor ?? -1;
		for (const event of events) {
			const cursorId = Number(event.cursor_id);
			if (Number.isInteger(cursorId) && cursorId > highestCursor) {
				highestCursor = cursorId;
			}
		}

		if (typeof response.next_cursor === 'string' && /^\d+$/.test(response.next_cursor)) {
			const parsedNext = Number(response.next_cursor);
			if (Number.isInteger(parsedNext) && parsedNext > highestCursor) {
				highestCursor = parsedNext;
			}
		}

		if (highestCursor >= 0) {
			staticData.lastCursor = highestCursor;
		}

		const orderedEvents =
			response.cursor_direction === 'desc'
				? [...events].sort((a, b) => Number(a.cursor_id) - Number(b.cursor_id))
				: events;

		return [this.helpers.returnJsonArray(orderedEvents)];
	}
}
