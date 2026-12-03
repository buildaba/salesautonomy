import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pkgRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const VALID_API_KEY = 'sa_test_live_key';

function createMockServer() {
	const receivedRequests = [];

	const accountsCatalog = [
		{
			account_id: 'acc_hc_001',
			vertical: 'HEALTHCARE',
			parent_company: 'Acme Health Group',
			domain: 'acmehealth.com',
			hq_city: 'Austin',
			hq_state: 'TX',
			operating_states: ['TX', 'OK'],
			location_count: 14,
			enrichment_ready: {
				domain: 'acmehealth.com',
				team_page_url: 'https://acmehealth.com/leadership',
				target_buyer_titles: ['Practice Administrator', 'Director of Operations'],
			},
			custom_fit_fields: {
				source_registry: 'CMS_NPPES',
				active_status: 'active',
			},
			identifiers: { npi: '1234567890', ein: '74-1234567' },
			raw_fact: 'Added 3 outpatient clinics in Austin metro during Q4.',
			fit_rule_passed: 'Multi-site independent clinic group (10+ sites).',
			source_url: 'https://npiregistry.cms.hhs.gov/',
			confidence_status: 'verified',
			record_status: 'active',
			priority_score: 94,
			last_checked_at: '2026-12-01T08:00:00.000Z',
		},
		{
			account_id: 'acc_fr_002',
			vertical: 'FREIGHT',
			parent_company: 'Lone Star Freight Lines',
			domain: 'lonestarfreight.com',
			hq_city: 'Dallas',
			hq_state: 'TX',
			operating_states: ['TX', 'LA', 'NM'],
			location_count: 6,
			enrichment_ready: {
				domain: 'lonestarfreight.com',
				team_page_url: 'https://lonestarfreight.com/about',
				target_buyer_titles: ['Director of Fleet Operations', 'Safety Director'],
			},
			custom_fit_fields: {
				source_registry: 'FMCSA_SAFER',
				active_status: 'active',
			},
			identifiers: { usdot: '2468135' },
			raw_fact: 'Expanded tractor count from 85 to 112 active units.',
			fit_rule_passed: 'Active commercial fleet over 50 power units.',
			source_url: 'https://safer.fmcsa.dot.gov/',
			confidence_status: 'verified',
			record_status: 'active',
			priority_score: 86,
			last_checked_at: '2026-12-01T08:00:00.000Z',
		},
	];

	const syncEvents = [
		{
			cursor_id: 1001,
			event_id: 'evt_1001',
			run_id: 'run_2026_w48',
			external_account_id: 'acc_hc_001',
			event_type: 'account.created',
			idempotency_key: 'acc_hc_001:2026-12-01:created',
			payload: accountsCatalog[0],
			changed_fields: { location_count: 14 },
			created_at: '2026-12-01T08:05:00.000Z',
		},
		{
			cursor_id: 1002,
			event_id: 'evt_1002',
			run_id: 'run_2026_w48',
			external_account_id: 'acc_fr_002',
			event_type: 'signal.detected',
			idempotency_key: 'acc_fr_002:2026-12-01:signal',
			payload: accountsCatalog[1],
			changed_fields: { priority_score: 86 },
			created_at: '2026-12-01T08:10:00.000Z',
		},
	];

	function sendJson(res, status, payload) {
		const raw = JSON.stringify(payload);
		res.writeHead(status, {
			'Content-Type': 'application/json',
			'Content-Length': Buffer.byteLength(raw),
		});
		res.end(raw);
	}

	const server = http.createServer(async (req, res) => {
		const url = new URL(req.url || '/', 'http://127.0.0.1');
		const chunks = [];
		for await (const chunk of req) chunks.push(chunk);
		const rawBody = Buffer.concat(chunks).toString('utf8');
		let parsedBody = null;
		if (rawBody) {
			try {
				parsedBody = JSON.parse(rawBody);
			} catch {
				return sendJson(res, 400, { status: 'error', error: 'Invalid JSON request body.' });
			}
		}

		receivedRequests.push({
			method: req.method,
			pathname: url.pathname,
			query: Object.fromEntries(url.searchParams.entries()),
			headers: req.headers,
			body: parsedBody,
		});

		if (req.headers['x-api-key'] !== VALID_API_KEY) {
			return sendJson(res, 401, { status: 'error', error: 'Invalid or missing X-API-Key.' });
		}

		if (req.method === 'GET' && url.pathname === '/api/v1/usage') {
			return sendJson(res, 200, {
				tenant_id: 'ten_test_01',
				tier: 'weekly_sync',
				is_sandbox: false,
				monthly_limit: 5000,
				used_this_month: 120,
				credits_remaining: 4880,
				reset_at: '2027-01-01T00:00:00.000Z',
			});
		}

		if (req.method === 'POST' && url.pathname === '/api/v1/accounts/enrich') {
			const { domain, company_name, npi, usdot, ein } = parsedBody || {};
			if (!domain && !company_name && !npi && !usdot && !ein) {
				return sendJson(res, 400, {
					status: 'error',
					error: 'Provide at least one lookup key: domain, company_name, npi, usdot, or ein.',
				});
			}

			let matched = null;
			let matchType = 'none';

			if (domain) {
				const cleanDomain = String(domain).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '');
				matched = accountsCatalog.find((a) => a.domain === cleanDomain) || null;
				if (matched) matchType = 'domain';
			}
			if (!matched && (npi || usdot || ein)) {
				matched =
					accountsCatalog.find(
						(a) =>
							(npi && a.identifiers?.npi === String(npi)) ||
							(usdot && a.identifiers?.usdot === String(usdot)) ||
							(ein && a.identifiers?.ein === String(ein)),
					) || null;
				if (matched) matchType = 'registry_id';
			}
			if (!matched && company_name) {
				const needle = String(company_name).toLowerCase();
				matched =
					accountsCatalog.find((a) => a.parent_company.toLowerCase().includes(needle)) || null;
				if (matched) matchType = 'company_name';
			}

			if (!matched) {
				return sendJson(res, 200, {
					matched: false,
					match_type: 'none',
					credits_charged: 0,
					source: 'supabase_live',
					account_id: null,
					parent_company: null,
					domain: null,
					vertical: null,
					hq_city: null,
					hq_state: null,
					operating_states: [],
					location_count: null,
					team_page_url: null,
					target_buyer_titles: [],
					raw_fact: null,
					fit_rule_passed: null,
					source_url: null,
					confidence_status: null,
					record_status: null,
					priority_score: null,
					last_checked_at: null,
					custom_fit_fields: {},
				});
			}

			return sendJson(res, 200, {
				matched: true,
				match_type: matchType,
				credits_charged: 1,
				source: 'supabase_live',
				account_id: matched.account_id,
				parent_company: matched.parent_company,
				domain: matched.domain,
				vertical: matched.vertical,
				hq_city: matched.hq_city,
				hq_state: matched.hq_state,
				operating_states: matched.operating_states,
				location_count: matched.location_count,
				team_page_url: matched.enrichment_ready.team_page_url,
				target_buyer_titles: matched.enrichment_ready.target_buyer_titles,
				raw_fact: matched.raw_fact,
				fit_rule_passed: matched.fit_rule_passed,
				source_url: matched.source_url,
				confidence_status: matched.confidence_status,
				record_status: matched.record_status,
				priority_score: matched.priority_score,
				last_checked_at: matched.last_checked_at,
				custom_fit_fields: matched.custom_fit_fields,
			});
		}

		if (req.method === 'GET' && url.pathname === '/api/v1/accounts') {
			const vertical = url.searchParams.get('vertical')?.toUpperCase() || null;
			const state = url.searchParams.get('state')?.toUpperCase() || null;
			const q = url.searchParams.get('q')?.toLowerCase() || null;
			const domain = url.searchParams.get('domain')?.toLowerCase() || null;
			const minScore = Number(url.searchParams.get('min_score') || 0);
			const limit = Math.max(1, Number(url.searchParams.get('limit') || 25));
			const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));

			let filtered = accountsCatalog.filter((a) => {
				if (vertical && vertical !== 'ALL' && !a.vertical.includes(vertical)) return false;
				if (state && state !== 'ALL' && a.hq_state !== state) return false;
				if (domain && a.domain !== domain) return false;
				if (minScore && a.priority_score < minScore) return false;
				if (q && !`${a.parent_company} ${a.domain} ${a.raw_fact}`.toLowerCase().includes(q)) {
					return false;
				}
				return true;
			});

			const sliced = filtered.slice(offset, offset + limit);
			const hasMore = offset + sliced.length < filtered.length;
			return sendJson(res, 200, {
				status: 'ok',
				api_version: '2026.12-v1',
				data_posture: 'pure_corporate_entity_only',
				pagination: {
					total: filtered.length,
					offset,
					limit,
					next_offset: hasMore ? offset + sliced.length : null,
					next_cursor: null,
					has_more: hasMore,
				},
				total_returned: sliced.length,
				next_cursor: null,
				has_more: hasMore,
				accounts: sliced,
				signals: sliced,
			});
		}

		if (req.method === 'GET' && url.pathname === '/api/v1/sync/changes') {
			const afterCursorRaw = url.searchParams.get('after_cursor');
			const eventType = url.searchParams.get('event_type');
			const state = url.searchParams.get('state')?.toUpperCase() || null;
			const since = url.searchParams.get('since');
			const limit = Math.max(1, Number(url.searchParams.get('limit') || 50));

			let afterCursor = null;
			if (afterCursorRaw !== null) {
				if (!/^\d+$/.test(afterCursorRaw)) {
					return sendJson(res, 400, {
						status: 'error',
						error: 'after_cursor must be a non-negative integer cursor_id.',
					});
				}
				afterCursor = Number(afterCursorRaw);
			}

			const useAsc = afterCursor !== null;
			let filtered = [...syncEvents];
			if (eventType) filtered = filtered.filter((e) => e.event_type === eventType);
			if (state && state !== 'ALL') {
				filtered = filtered.filter((e) => e.payload?.hq_state === state);
			}
			if (since) filtered = filtered.filter((e) => e.created_at >= since);

			if (useAsc) {
				filtered = filtered
					.filter((e) => e.cursor_id > afterCursor)
					.sort((a, b) => a.cursor_id - b.cursor_id);
			} else {
				filtered = filtered.sort((a, b) => b.cursor_id - a.cursor_id);
			}

			const sliced = filtered.slice(0, limit);
			const hasMore = filtered.length > limit;
			const nextCursor =
				sliced.length > 0
					? String(useAsc ? sliced[sliced.length - 1].cursor_id : sliced[0].cursor_id)
					: useAsc
						? String(afterCursor)
						: null;

			return sendJson(res, 200, {
				status: 'ok',
				api_version: '2026.12-v1',
				data_posture: 'pure_corporate_entity_only',
				cursor_direction: useAsc ? 'asc' : 'desc',
				total_returned: sliced.length,
				next_cursor: nextCursor,
				has_more: hasMore,
				events: sliced,
			});
		}

		return sendJson(res, 404, { status: 'error', error: 'Not found' });
	});

	return {
		server,
		receivedRequests,
		pushSyncEvent(event) {
			syncEvents.push(event);
		},
	};
}

function applyCredentialAuth(credInstance, credentials, requestOptions) {
	const headers = { ...(requestOptions.headers || {}) };
	const authProps = credInstance.authenticate?.properties?.headers || {};
	for (const [headerName, expr] of Object.entries(authProps)) {
		if (expr === '={{$credentials.apiKey}}') {
			headers[headerName] = credentials.apiKey;
		}
	}
	return { ...requestOptions, headers };
}

async function performHttpRequest(requestOptions) {
	const base = requestOptions.baseURL
		? requestOptions.baseURL.replace(/\/+$/, '')
		: '';
	const fullUrl = new URL(
		base ? `${base}${requestOptions.url}` : requestOptions.url,
	);
	if (requestOptions.qs) {
		for (const [k, v] of Object.entries(requestOptions.qs)) {
			if (v !== undefined && v !== null && v !== '') {
				fullUrl.searchParams.set(k, String(v));
			}
		}
	}

	const headers = { ...(requestOptions.headers || {}) };
	let body;
	if (requestOptions.body !== undefined) {
		headers['Content-Type'] = 'application/json';
		body = JSON.stringify(requestOptions.body);
	}

	const response = await fetch(fullUrl, {
		method: requestOptions.method || 'GET',
		headers,
		body,
	});
	const text = await response.text();
	const data = text ? JSON.parse(text) : null;
	if (!response.ok) {
		const err = new Error(data?.error || `HTTP ${response.status}`);
		err.statusCode = response.status;
		err.response = { status: response.status, data };
		throw err;
	}
	return data;
}

function createExecuteContext({
	credInstance,
	credentials,
	items,
	paramsByItem,
	continueOnFail = false,
	nodeName = 'Sales Autonomy',
}) {
	return {
		getInputData: () => items,
		getCredentials: async (name) => {
			assert.equal(name, 'salesAutonomyApi');
			return credentials;
		},
		getNodeParameter: (name, itemIndex, fallback) => {
			const map = Array.isArray(paramsByItem) ? paramsByItem[itemIndex] || {} : paramsByItem;
			return name in map ? map[name] : fallback;
		},
		getNode: () => ({ id: 'node_1', name: nodeName, type: 'salesAutonomy', typeVersion: 1 }),
		continueOnFail: () => continueOnFail,
		helpers: {
			httpRequestWithAuthentication: async function (credName, opts) {
				assert.equal(credName, 'salesAutonomyApi');
				const authed = applyCredentialAuth(credInstance, credentials, opts);
				return performHttpRequest(authed);
			},
			returnJsonArray: (arr) => arr.map((json) => ({ json })),
		},
	};
}

function createPollContext({
	credInstance,
	credentials,
	params,
	mode,
	staticData,
}) {
	return {
		getCredentials: async (name) => {
			assert.equal(name, 'salesAutonomyApi');
			return credentials;
		},
		getNodeParameter: (name, fallback) => (name in params ? params[name] : fallback),
		getMode: () => mode,
		getWorkflowStaticData: (scope) => {
			assert.equal(scope, 'node');
			return staticData;
		},
		getNode: () => ({
			id: 'trigger_1',
			name: 'Sales Autonomy Trigger',
			type: 'salesAutonomyTrigger',
			typeVersion: 1,
		}),
		helpers: {
			httpRequestWithAuthentication: async function (credName, opts) {
				assert.equal(credName, 'salesAutonomyApi');
				const authed = applyCredentialAuth(credInstance, credentials, opts);
				return performHttpRequest(authed);
			},
			returnJsonArray: (arr) => arr.map((json) => ({ json })),
		},
	};
}

async function main() {
	console.log('1. Checking package.json manifest and dist/ artifacts...');
	const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
	assert.equal(pkg.name, 'n8n-nodes-salesautonomy');
	assert.ok(pkg.keywords.includes('n8n-community-node-package'));
	assert.equal(pkg.n8n.n8nNodesApiVersion, 1);

	for (const relPath of [...pkg.n8n.credentials, ...pkg.n8n.nodes]) {
		const absPath = path.join(pkgRoot, relPath);
		assert.ok(fs.existsSync(absPath), `Missing compiled artifact: ${relPath}`);
	}
	assert.ok(
		fs.existsSync(path.join(pkgRoot, 'dist/nodes/SalesAutonomy/salesautonomy.svg')),
		'Missing copied SVG icon in dist/nodes/SalesAutonomy/salesautonomy.svg',
	);

	console.log('2. Importing and instantiating compiled classes...');
	const { SalesAutonomyApi } = require(path.join(
		pkgRoot,
		'dist/credentials/SalesAutonomyApi.credentials.js',
	));
	const { SalesAutonomy } = require(path.join(
		pkgRoot,
		'dist/nodes/SalesAutonomy/SalesAutonomy.node.js',
	));
	const { SalesAutonomyTrigger } = require(path.join(
		pkgRoot,
		'dist/nodes/SalesAutonomy/SalesAutonomyTrigger.node.js',
	));

	const cred = new SalesAutonomyApi();
	const actionNode = new SalesAutonomy();
	const triggerNode = new SalesAutonomyTrigger();

	assert.equal(cred.name, 'salesAutonomyApi');
	assert.equal(cred.authenticate.properties.headers['X-API-Key'], '={{$credentials.apiKey}}');
	assert.equal(cred.test.request.url, '/api/v1/usage');
	assert.equal(cred.test.request.method, 'GET');

	assert.equal(actionNode.description.name, 'salesAutonomy');
	assert.equal(actionNode.description.icon, 'file:salesautonomy.svg');
	assert.equal(triggerNode.description.name, 'salesAutonomyTrigger');
	assert.equal(triggerNode.description.icon, 'file:salesautonomy.svg');
	assert.equal(triggerNode.description.polling, true);

	console.log('3. Starting local mock Sales Autonomy API server...');
	const mock = createMockServer();
	await new Promise((resolve) => mock.server.listen(0, '127.0.0.1', resolve));
	const { port } = mock.server.address();
	const baseUrl = `http://127.0.0.1:${port}`;
	const credentials = { apiKey: VALID_API_KEY, baseUrl: `${baseUrl}/` };

	try {
		console.log('4. Testing credential Test Connection (GET /api/v1/usage)...');
		const testReq = {
			baseURL: credentials.baseUrl,
			url: cred.test.request.url,
			method: cred.test.request.method,
		};
		const validTestResp = await performHttpRequest(
			applyCredentialAuth(cred, credentials, testReq),
		);
		assert.equal(validTestResp.tenant_id, 'ten_test_01');
		assert.equal(validTestResp.credits_remaining, 4880);

		await assert.rejects(
			() =>
				performHttpRequest(
					applyCredentialAuth(cred, { apiKey: 'sa_bad_key', baseUrl }, testReq),
				),
			(err) => err.statusCode === 401,
		);

		console.log('5. Testing Enrich Company (match, 0-credit miss, registry ID, continueOnFail)...');
		const enrichRes = await actionNode.execute.call(
			createExecuteContext({
				credInstance: cred,
				credentials,
				items: [{ json: {} }, { json: {} }, { json: {} }],
				paramsByItem: [
					{ resource: 'account', operation: 'enrich', domain: 'https://www.acmehealth.com' },
					{ resource: 'account', operation: 'enrich', domain: 'notfound.example' },
					{ resource: 'account', operation: 'enrich', usdot: '2468135' },
				],
			}),
		);
		assert.equal(enrichRes[0].length, 3);
		assert.equal(enrichRes[0][0].json.matched, true);
		assert.equal(enrichRes[0][0].json.match_type, 'domain');
		assert.equal(enrichRes[0][0].json.credits_charged, 1);
		assert.equal(enrichRes[0][0].pairedItem.item, 0);

		assert.equal(enrichRes[0][1].json.matched, false);
		assert.equal(enrichRes[0][1].json.credits_charged, 0);
		assert.equal(enrichRes[0][1].pairedItem.item, 1);

		assert.equal(enrichRes[0][2].json.matched, true);
		assert.equal(enrichRes[0][2].json.match_type, 'registry_id');
		assert.equal(enrichRes[0][2].json.account_id, 'acc_fr_002');
		assert.equal(enrichRes[0][2].pairedItem.item, 2);

		// Empty keys without continueOnFail -> throws
		await assert.rejects(
			() =>
				actionNode.execute.call(
					createExecuteContext({
						credInstance: cred,
						credentials,
						items: [{ json: {} }],
						paramsByItem: [{ resource: 'account', operation: 'enrich' }],
						continueOnFail: false,
					}),
				),
			/at least one lookup key/i,
		);

		// Empty key + valid row with continueOnFail -> returns error row and continues
		const continueRes = await actionNode.execute.call(
			createExecuteContext({
				credInstance: cred,
				credentials,
				items: [{ json: {} }, { json: {} }],
				paramsByItem: [
					{ resource: 'account', operation: 'enrich' },
					{ resource: 'account', operation: 'enrich', company_name: 'Acme Health' },
				],
				continueOnFail: true,
			}),
		);
		assert.equal(continueRes[0].length, 2);
		assert.match(continueRes[0][0].json.error, /at least one lookup key/i);
		assert.equal(continueRes[0][1].json.matched, true);
		assert.equal(continueRes[0][1].json.match_type, 'company_name');

		console.log('6. Testing Search Vertical Accounts (split items + full response toggle)...');
		const searchItemsRes = await actionNode.execute.call(
			createExecuteContext({
				credInstance: cred,
				credentials,
				items: [{ json: {} }],
				paramsByItem: [
					{
						resource: 'account',
						operation: 'search',
						vertical: 'HEALTHCARE',
						state: 'tx',
						query: 'Austin',
						min_score: 90,
						limit: 10,
						offset: 0,
						returnFullResponse: false,
					},
				],
			}),
		);
		assert.equal(searchItemsRes[0].length, 1);
		assert.equal(searchItemsRes[0][0].json.account_id, 'acc_hc_001');
		const lastSearchReq = mock.receivedRequests[mock.receivedRequests.length - 1];
		assert.equal(lastSearchReq.pathname, '/api/v1/accounts');
		assert.equal(lastSearchReq.query.q, 'Austin');
		assert.equal(lastSearchReq.query.state, 'TX');
		assert.equal(lastSearchReq.query.vertical, 'HEALTHCARE');
		assert.equal(lastSearchReq.query.min_score, '90');

		const searchFullRes = await actionNode.execute.call(
			createExecuteContext({
				credInstance: cred,
				credentials,
				items: [{ json: {} }],
				paramsByItem: [
					{
						resource: 'account',
						operation: 'search',
						limit: 25,
						offset: 0,
						returnFullResponse: true,
					},
				],
			}),
		);
		assert.equal(searchFullRes[0].length, 1);
		assert.equal(searchFullRes[0][0].json.pagination.total, 2);
		assert.equal(searchFullRes[0][0].json.accounts.length, 2);

		console.log('7. Testing Pull Weekly Changes (items + full response + cursor validation)...');
		const pullItemsRes = await actionNode.execute.call(
			createExecuteContext({
				credInstance: cred,
				credentials,
				items: [{ json: {} }],
				paramsByItem: [
					{
						resource: 'sync',
						operation: 'pullChanges',
						after_cursor: '1001',
						state: 'tx',
						limit: 20,
						returnFullResponse: false,
					},
				],
			}),
		);
		assert.equal(pullItemsRes[0].length, 1);
		assert.equal(pullItemsRes[0][0].json.cursor_id, 1002);

		const pullFullRes = await actionNode.execute.call(
			createExecuteContext({
				credInstance: cred,
				credentials,
				items: [{ json: {} }],
				paramsByItem: [
					{
						resource: 'sync',
						operation: 'pullChanges',
						after_cursor: '0',
						returnFullResponse: true,
					},
				],
			}),
		);
		assert.equal(pullFullRes[0][0].json.next_cursor, '1002');
		assert.equal(pullFullRes[0][0].json.events.length, 2);

		await assert.rejects(
			() =>
				actionNode.execute.call(
					createExecuteContext({
						credInstance: cred,
						credentials,
						items: [{ json: {} }],
						paramsByItem: [
							{ resource: 'sync', operation: 'pullChanges', after_cursor: 'not-an-int' },
						],
					}),
				),
			/whole number/i,
		);

		console.log('8. Testing Check Credit Usage (GET /api/v1/usage)...');
		const usageRes = await actionNode.execute.call(
			createExecuteContext({
				credInstance: cred,
				credentials,
				items: [{ json: {} }],
				paramsByItem: [{ resource: 'usage', operation: 'getUsage' }],
			}),
		);
		assert.equal(usageRes[0].length, 1);
		assert.equal(usageRes[0][0].json.credits_remaining, 4880);
		assert.equal(usageRes[0][0].json.monthly_limit, 5000);

		console.log('9. Testing SalesAutonomyTrigger (manual mode + live cursor polling + empty null)...');
		const staticData = {};

		// 9a. Manual mode returns latest sample changes WITHOUT mutating staticData.lastCursor
		const manualPoll = await triggerNode.poll.call(
			createPollContext({
				credInstance: cred,
				credentials,
				params: { event_type: '', state: '', limit: 50 },
				mode: 'manual',
				staticData,
			}),
		);
		assert.ok(manualPoll && manualPoll[0].length === 2);
		assert.equal(manualPoll[0][0].json.cursor_id, 1002);
		assert.equal(staticData.lastCursor, undefined);

		// 9b. Live poll 1: emits initial batch chronologically (1001, 1002) and persists lastCursor = 1002
		const livePoll1 = await triggerNode.poll.call(
			createPollContext({
				credInstance: cred,
				credentials,
				params: { event_type: '', state: '', limit: 50 },
				mode: 'trigger',
				staticData,
			}),
		);
		assert.ok(livePoll1 && livePoll1[0].length === 2);
		assert.equal(livePoll1[0][0].json.cursor_id, 1001);
		assert.equal(livePoll1[0][1].json.cursor_id, 1002);
		assert.equal(staticData.lastCursor, 1002);

		// 9c. Manual test after live poll keeps staticData.lastCursor intact
		const manualPollAfter = await triggerNode.poll.call(
			createPollContext({
				credInstance: cred,
				credentials,
				params: { event_type: '', state: '', limit: 50 },
				mode: 'manual',
				staticData,
			}),
		);
		assert.ok(manualPollAfter && manualPollAfter[0].length === 2);
		assert.equal(staticData.lastCursor, 1002);

		// 9d. Live poll 2 with no new deltas -> returns null (never fires empty!)
		const livePoll2 = await triggerNode.poll.call(
			createPollContext({
				credInstance: cred,
				credentials,
				params: { event_type: '', state: '', limit: 50 },
				mode: 'trigger',
				staticData,
			}),
		);
		assert.equal(livePoll2, null);
		assert.equal(staticData.lastCursor, 1002);

		// 9e. New weekly delta arrives (cursor 1003) -> live poll 3 emits it and advances lastCursor = 1003
		mock.pushSyncEvent({
			cursor_id: 1003,
			event_id: 'evt_1003',
			run_id: 'run_2026_w49',
			external_account_id: 'acc_hc_001',
			event_type: 'account.updated',
			idempotency_key: 'acc_hc_001:2026-12-08:updated',
			payload: { parent_company: 'Acme Health Group', domain: 'acmehealth.com', hq_state: 'TX' },
			changed_fields: { location_count: 16 },
			created_at: '2026-12-08T08:00:00.000Z',
		});

		const livePoll3 = await triggerNode.poll.call(
			createPollContext({
				credInstance: cred,
				credentials,
				params: { event_type: 'account.updated', state: 'tx', limit: 10 },
				mode: 'trigger',
				staticData,
			}),
		);
		assert.ok(livePoll3 && livePoll3[0].length === 1);
		assert.equal(livePoll3[0][0].json.cursor_id, 1003);
		assert.equal(staticData.lastCursor, 1003);
		const lastPollReq = mock.receivedRequests[mock.receivedRequests.length - 1];
		assert.equal(lastPollReq.query.after_cursor, '1002');
		assert.equal(lastPollReq.query.event_type, 'account.updated');
		assert.equal(lastPollReq.query.state, 'TX');
		assert.equal(lastPollReq.query.limit, '10');

		// 9f. Live poll 4 with no new deltas after 1003 -> returns null
		const livePoll4 = await triggerNode.poll.call(
			createPollContext({
				credInstance: cred,
				credentials,
				params: { event_type: '', state: '', limit: 50 },
				mode: 'trigger',
				staticData,
			}),
		);
		assert.equal(livePoll4, null);
		assert.equal(staticData.lastCursor, 1003);

		console.log('10. Auditing Golden Voice compliance across README and UI copy...');
		const bannedPatterns = [
			/\bleverage\b/i,
			/\butilize\b/i,
			/\bsynergy\b/i,
			/\bexecute\b/i,
			/\bsuccessfully\b/i,
			/\bsolution\b/i,
			/\bonboarding\b/i,
			/\bempower\b/i,
			/\brobust\b/i,
			/\becosystem\b/i,
			/\boops\b/i,
			/\buh oh\b/i,
			/\bgame-changer\b/i,
			/\bbest-in-class\b/i,
			/\bcutting-edge\b/i,
		];
		const copyBundle = JSON.stringify({
			cred: cred.properties,
			action: actionNode.description,
			trigger: triggerNode.description,
			readme: fs.readFileSync(path.join(pkgRoot, 'README.md'), 'utf8'),
		});
		for (const pattern of bannedPatterns) {
			assert.ok(!pattern.test(copyBundle), `Golden Voice banned word matched: ${pattern}`);
		}

		console.log('\nALL VERIFICATION CHECKS PASSED (10/10).');
	} finally {
		await new Promise((resolve) => mock.server.close(resolve));
	}
}

main().catch((err) => {
	console.error('VERIFICATION FAILED:', err);
	process.exit(1);
});
