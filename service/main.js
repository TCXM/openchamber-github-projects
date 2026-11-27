import { createServer } from 'node:http';
import { cacheAccount, editProject, findProjectItem, listAssignees, listCommentChoices, listConversionRepositories, listMetadata, listOrganizations, listProjects, readEdits, readItem, readProject, readTimeline, RequestError } from './github.js';
import { createReadCache } from './read-cache.js';
import { readAvatar } from './avatar.js';

const port = Number(process.env.OPENCHAMBER_SERVICE_PORT);
const token = process.env.OPENCHAMBER_SERVICE_TOKEN;
if (!port || !token) throw new Error('Run this service through OpenChamber.');
const reads = createReadCache();
let writes = 0;

async function cachedRead(path, params, fetch) {
  const account = await cacheAccount();
  const snapshot = params.get('snapshot') === 'true';
  if (!account || writes) return snapshot ? null : fetch();
  const query = new URLSearchParams(params);
  query.delete('snapshot');
  query.sort();
  const key = JSON.stringify([account, path, query.toString()]);
  return snapshot ? reads.snapshot(key) : reads.read(key, fetch);
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

createServer(async (req, res) => {
  if (req.headers.authorization !== `Bearer ${token}`) {
    return json(res, 401, { error: 'Unauthorized.' });
  }
  try {
    const { pathname, searchParams: params } = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'POST' && pathname === '/edit') {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size <= 256_000) chunks.push(chunk);
      }
      if (size > 256_000) throw new RequestError(413, 'The edit is too large.');
      let edit;
      try { edit = JSON.parse(Buffer.concat(chunks)); } catch { throw new RequestError(400, 'Invalid edit request.'); }
      ++writes;
      reads.clear();
      try {
        return json(res, 200, await editProject(edit));
      } finally {
        --writes;
        reads.clear();
      }
    }
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
    const cursor = params.get('cursor');
    if ([cursor, params.get('fieldsAfter'), params.get('viewsAfter'), params.get('filter')].some((value) => value?.length > 1024)) {
      throw new RequestError(400, 'The filter or paging cursor is too long.');
    }
    switch (pathname) {
      case '/health': return json(res, 200, { ok: true });
      case '/avatar': return json(res, 200, await readAvatar(params.get('url')));
      case '/assignees': return json(res, 200, await listAssignees(
        params.get('projectId'), params.get('itemId'), (params.get('search') ?? '').trim().slice(0, 100), cursor,
      ));
      case '/metadata': return json(res, 200, await listMetadata(
        params.get('projectId'), params.get('itemId'), params.get('field'), (params.get('search') ?? '').trim().slice(0, 100), cursor,
      ));
      case '/conversion-repositories': return json(res, 200, await listConversionRepositories(
        params.get('projectId'), (params.get('search') ?? '').trim().slice(0, 100), cursor, params.get('scope') === 'all',
      ));
      case '/comment-choices': return json(res, 200, await listCommentChoices(
        params.get('kind'), params.get('repository'), (params.get('search') ?? '').trim().slice(0, 100), cursor,
      ));
      case '/organizations': return json(res, 200, await cachedRead(pathname, params, () => listOrganizations(cursor)));
      case '/projects': return json(res, 200, await cachedRead(pathname, params, () => listProjects(params.get('owner'), cursor)));
      case '/project': return json(res, 200, await cachedRead(pathname, params, () => readProject(
        params.get('url'), cursor, params.get('fieldsAfter'), params.get('viewsAfter'), params.get('filter'), params.get('archive'),
      )));
      case '/item': return json(res, 200, await cachedRead(pathname, params, () => readItem(params.get('id'), cursor)));
      case '/project-item-link': return json(res, 200, await findProjectItem(params.get('projectId'), params.get('url')));
      case '/edits': return json(res, 200, await cachedRead(pathname, params, () => readEdits(params.get('id'), cursor)));
      case '/timeline': return json(res, 200, await cachedRead(pathname, params, () => readTimeline(params.get('id'), cursor)));
      default: return json(res, 404, { error: 'Unknown endpoint.' });
    }
  } catch (error) {
    const known = error instanceof RequestError;
    return json(res, known ? error.status : 502, { error: known ? error.message : 'Unable to read GitHub Projects.' });
  }
}).listen(port, '127.0.0.1');
