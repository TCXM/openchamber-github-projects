import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { editProject, listConversionRepositories, listProjects, projectReference, readItem, readProject } from '../service/github.js';

test('project URLs distinguish organization and personal projects and accept saved view links', () => {
  assert.deepEqual(projectReference('https://github.com/orgs/example-org/projects/17/views/2?filter=foo'), {
    owner: 'example-org', kind: 'organization', number: 17,
  });
  assert.deepEqual(projectReference('https://github.com/users/example/projects/4'), {
    owner: 'example', kind: 'user', number: 4,
  });
  for (const invalid of [
    'https://example.org/orgs/my-org/projects/2',
    'https://user@github.com/orgs/my-org/projects/2',
    'https://github.com/my-org/repo/projects/2',
    'https://github.com/orgs/my-org/projects/2147483648',
  ]) assert.throws(() => projectReference(invalid), { status: 400 });
});

test('write commands use fixed mutations and send validated variables through stdin', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'oc-gh-project-edits-'));
  const originalPath = process.env.PATH;
  t.after(async () => {
    process.env.PATH = originalPath;
    await rm(directory, { recursive: true });
  });
  const log = join(directory, 'writes.jsonl');
  await writeFile(join(directory, 'gh'), `#!${process.execPath}
const { appendFileSync, readFileSync } = require('node:fs');
if (!process.argv.includes('--input')) {
  if (process.argv.some((arg) => arg.startsWith('itemId='))) {
    const item = { project: { id: 'project', viewerCanUpdate: true }, content: {
      __typename: process.argv.includes('itemId=issue') ? 'Issue' : 'DraftIssue',
    } };
    const repository = { viewerCanCreateIssues: !process.argv.includes('repositoryId=readonly'), hasIssuesEnabled: true };
    console.log(JSON.stringify({ data: { item, repository } }));
    process.exit(0);
  }
  const item = process.argv.find((arg) => arg.startsWith('id='))?.slice(3);
  const type = { item: 'DraftIssue', issue: 'Issue', closed: 'Issue', pull: 'PullRequest' }[item];
  const node = { project: { id: 'project', viewerCanUpdate: true }, content: { id: 'content', title: 'Original', body: '', __typename: type, viewerCanUpdate: true, viewerCanAssign: true, viewerCanLabel: true } };
  if (type === 'DraftIssue' && !process.argv.find((arg) => arg.startsWith('query=') && arg.includes('on DraftIssue'))) {
    node.content = {};
  }
  if (type === 'Issue') {
    node.content.issueState = item === 'closed' ? 'CLOSED' : 'OPEN';
    node.content.viewerCanClose = true;
    node.content.viewerCanReopen = true;
    node.content.viewerCanSetStatus = true;
    node.content.viewerCanType = true;
    node.content.viewerCanSetMilestone = true;
    node.content.repository = { planningStatuses: { nodes: [
      { id: 'todo', category: { stateReason: null } },
      { id: 'duplicate', category: { stateReason: 'DUPLICATE' } },
    ] } };
  }
  if (type !== 'Issue' && process.argv.some((arg) => arg.startsWith('query=') && arg.includes('viewerCanReopen'))) node.content = {};
  const duplicateTarget = process.argv.includes('number=9') ? 'original' : 'content';
  console.log(JSON.stringify({ data: { node, repository: { entry: { id: duplicateTarget } } } }));
  process.exit(0);
}
const request = JSON.parse(readFileSync(0, 'utf8'));
const operation = /\\{ (\\w+)\\(input/.exec(request.query)[1];
appendFileSync(${JSON.stringify(log)}, JSON.stringify(request) + '\\n');
const result = operation === 'setIssueStatus' ? { issue: { id: 'content' } }
  : operation === 'closeIssue' ? { issue: { issueState: 'CLOSED' } }
  : operation === 'reopenIssue' ? { issue: { issueState: 'OPEN' } }
  : operation === 'addProjectV2DraftIssue' ? { projectItem: { id: 'new-item', type: 'DRAFT_ISSUE', isArchived: false, content: { id: 'draft', title: request.variables.input.title } } }
  : operation === 'updateProjectV2DraftIssue' ? { draftIssue: { id: 'content', ...request.variables.input } }
  : operation === 'convertProjectV2DraftIssueItemToIssue' ? { item: { id: 'item', type: 'ISSUE', content: { url: 'https://github.com/me/repo/issues/1' } } }
  : operation === 'addComment' ? { commentEdge: { node: { id: 'comment', __typename: 'IssueComment', body: request.variables.input.body } } }
  : { id: 'result' };
console.log(JSON.stringify({ data: { [operation]: result } }));
`, { mode: 0o755 });
  process.env.PATH = [directory, originalPath].join(delimiter);
  const projectId = 'project';
  const itemId = 'item';
  const fieldId = 'field';
  for (const edit of [
    { action: 'field', itemId, fieldId, value: { text: '@file remains literal' } },
    { action: 'field', itemId, fieldId, value: null },
    { action: 'draft', title: ' Draft ', body: 'Body' },
    { action: 'edit-draft', draftIssueId: 'draft', title: 'Draft', body: 'New body' },
    { action: 'add-item', url: 'https://github.com/me/repo/pull/17' },
    { action: 'archive', itemId },
    { action: 'restore', itemId },
    { action: 'position', itemId, afterId: null },
    { action: 'remove', itemId, confirm: true },
  ]) {
    const result = await editProject({ projectId, ...edit });
    assert.equal(result.ok, true);
    if (edit.action === 'draft') {
      assert.deepEqual(result.item, {
        id: 'new-item', type: 'DRAFT_ISSUE', isArchived: false, content: { id: 'draft', title: 'Draft' },
      });
    }
  }
  for (const action of ['project-settings', 'create-view', 'edit-view']) {
    await assert.rejects(editProject({ projectId, action }), { status: 400, message: 'Unknown project edit.' });
  }
  await editProject({ projectId, action: 'assignees', itemId, assigneeIds: ['user', 'user'] });
  await editProject({ projectId, action: 'assignees', itemId: 'issue', assigneeIds: [] });
  await editProject({ projectId, action: 'assignees', itemId: 'pull', assigneeIds: ['user'] });
  await assert.rejects(editProject({ projectId: 'other', action: 'assignees', itemId, assigneeIds: [] }), { status: 403 });
  assert.ok((await editProject({ projectId, action: 'issue-status', itemId: 'issue', statusId: 'todo' })).ok);
  await assert.rejects(editProject({ projectId, action: 'issue-status', itemId: 'issue', statusId: 'other' }), { status: 400 });
  await assert.rejects(editProject({ projectId, action: 'issue-status', itemId: 'pull', statusId: 'todo' }), { status: 403 });
  await assert.rejects(editProject({ projectId, action: 'issue-status', itemId: 'issue', statusId: 'duplicate' }), { status: 400 });
  await editProject({ projectId, action: 'issue-status', itemId: 'issue', statusId: 'duplicate', duplicateUrl: 'https://github.com/me/repo/issues/9' });
  await editProject({ projectId, action: 'labels', itemId: 'pull', addIds: ['add', 'add'], removeIds: ['remove'] });
  await editProject({ projectId, action: 'issue-type', itemId: 'issue', value: null });
  await editProject({ projectId, action: 'milestone', itemId: 'issue', value: 'milestone' });
  await assert.rejects(editProject({ projectId, action: 'issue-type', itemId: 'pull', value: 'type' }), { status: 403 });
  const comment = await editProject({ projectId, action: 'comment', itemId: 'pull', body: '**Markdown**\n\n@mentions' });
  assert.equal(comment.comment.id, 'comment');
  assert.equal((await editProject({ projectId, action: 'issue-state', itemId: 'issue', state: 'CLOSED', reason: 'NOT_PLANNED' })).issue.issueState, 'CLOSED');
  assert.equal((await editProject({ projectId, action: 'issue-state', itemId: 'closed', state: 'OPEN' })).issue.issueState, 'OPEN');
  await assert.rejects(editProject({ projectId, action: 'issue-state', itemId: 'pull', state: 'OPEN' }), { status: 403 });
  await assert.rejects(editProject({ projectId, action: 'issue-state', itemId: 'issue', state: 'CLOSED', reason: 'invalid' }), { status: 400 });
  await assert.rejects(editProject({ projectId, action: 'comment', itemId: 'issue', body: '  ' }), { status: 400 });
  await assert.rejects(editProject({ projectId, action: 'comment', itemId, body: 'Drafts cannot receive comments' }), { status: 403 });
  await assert.rejects(editProject({ projectId: 'other', action: 'comment', itemId: 'issue', body: 'Wrong project' }), { status: 403 });
  await assert.rejects(editProject({ projectId, itemId, fieldId, action: 'field', value: { number: 3, date: 'x' } }), { status: 400 });
  await assert.rejects(editProject({ projectId, action: 'add-item', url: 'https://example.com/me/repo/pull/17' }), { status: 400 });
  await assert.rejects(editProject({ projectId, action: 'remove', itemId }), { status: 400 });
  const change = { projectId, action: 'edit-content', itemId, field: 'title', expected: 'Original', value: 'Edited' };
  assert.equal((await editProject(change)).content.title, 'Edited');
  await assert.rejects(editProject({ ...change, expected: 'Stale' }), { status: 409 });
  const convert = { projectId, action: 'convert-draft', itemId, repositoryId: 'repo' };
  assert.equal((await editProject(convert)).item.type, 'ISSUE');
  await assert.rejects(editProject({ ...convert, itemId: 'issue' }), { status: 409 });
  await assert.rejects(editProject({ ...convert, repositoryId: 'readonly' }), { status: 403 });
  await assert.rejects(editProject({ ...convert, projectId: 'other' }), { status: 403 });
  const calls = (await readFile(log, 'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(calls.length, 23);
  assert.deepEqual(calls[0].variables.input, { projectId, itemId, fieldId, value: { text: '@file remains literal' } });
  assert.match(calls[1].query, /clearProjectV2ItemFieldValue/);
  assert.deepEqual(calls[4].variables.input, { projectId, contentId: 'content' });
  assert.deepEqual(calls[7].variables.input, { projectId, itemId, afterId: null });
  assert.deepEqual(calls.slice(-14).map(({ variables }) => variables.input), [
    { draftIssueId: 'content', assigneeIds: ['user'] },
    { id: 'content', assigneeIds: [] },
    { pullRequestId: 'content', assigneeIds: ['user'] },
    { issueId: 'content', statusId: 'todo' },
    { issueId: 'content', statusId: 'duplicate', duplicateIssueId: 'original' },
    { labelableId: 'content', labelIds: ['add'] },
    { labelableId: 'content', labelIds: ['remove'] },
    { issueId: 'content', issueTypeId: null },
    { id: 'content', milestoneId: 'milestone' },
    { subjectId: 'content', body: '**Markdown**\n\n@mentions' },
    { issueId: 'content', stateReason: 'NOT_PLANNED' },
    { issueId: 'content' },
    { draftIssueId: 'content', title: 'Edited' },
    { itemId, repositoryId: 'repo' },
  ]);
});

test('gh requests keep user input in variables, paginate, and explain missing permissions', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'oc-gh-projects-'));
  const originalPath = process.env.PATH;
  t.after(async () => {
    process.env.PATH = originalPath;
    await rm(directory, { recursive: true });
  });
  const log = join(directory, 'arguments.jsonl');
  await writeFile(join(directory, 'gh'), `#!${process.execPath}
const { appendFileSync } = require('node:fs');
const args = process.argv.slice(2);
appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n');
if (args.includes('owner=insufficient')) {
  console.error('gh: required scopes: [read:project]');
  process.exit(1);
}
console.log(JSON.stringify({ data: {
  viewer: { login: 'me', projects: { nodes: [] } },
  owner: { login: 'test-org', projects: { nodes: [] } },
  organization: { projectV2: { id: 'project' } },
  node: { id: 'project_item' }
} }));
`, { mode: 0o755 });
  process.env.PATH = [directory, originalPath].join(delimiter);
  const url = 'https://github.com/orgs/test-org/projects/4';
  const filter = 'status:"In Progress" repo:test-org/repo';
  assert.equal((await listProjects(null, null)).owner, 'me');
  assert.equal((await listProjects('test-org', 'cursor')).owner, 'test-org');
  assert.equal((await readProject(url, null, null, null, null, null)).id, 'project');
  assert.equal((await readProject(url, 'item-cursor', null, null, filter, 'archived')).id, 'project');
  await readProject(url, null, 'fields-cursor', null, null, null);
  await readProject(url, null, null, 'views-cursor', null, null);
  assert.equal((await readItem('project_item', null)).id, 'project_item');
  await readItem('project_item', 'item-field-cursor');
  await assert.rejects(listProjects('insufficient', null), { status: 403 });
  const calls = (await readFile(log, 'utf8')).trim().split('\n').map(JSON.parse);
  assert.deepEqual(calls[3].slice(-8), ['-f', 'owner=test-org', '-F', 'number=4', '-f', 'cursor=item-cursor', '-f', `filter=${filter}`]);
  assert.match(calls[3][5], /archivedStates: \[ARCHIVED\]/);
  assert.ok(!calls[3][5].includes(filter));
  assert.ok(calls[4].includes('fieldsAfter=fields-cursor'));
  assert.match(calls[2][5], /ProjectV2FieldCommon \{ id name dataType isIssueField \}/);
  assert.match(calls[4][5], /ProjectV2FieldCommon \{ id name dataType isIssueField \}/);
  assert.ok(calls[5].includes('viewsAfter=views-cursor'));
  assert.match(calls[2][5], /verticalGroupByFields\(first: 1\)/);
  assert.match(calls[5][5], /verticalGroupByFields\(first: 1\)/);
  assert.ok(calls[7].includes('cursor=item-field-cursor'));
});

test('conversion searches project and account repositories before offering a global search', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'project-repository-search-'));
  const originalPath = process.env.PATH;
  t.after(async () => {
    process.env.PATH = originalPath;
    await rm(directory, { recursive: true });
  });
  await writeFile(join(directory, 'gh'), `#!${process.execPath}
const args = process.argv.slice(2);
const terms = args.find(arg => arg.startsWith('terms='));
const repo = (nameWithOwner, writable = true) => ({
  id: nameWithOwner, nameWithOwner, hasIssuesEnabled: true, viewerCanCreateIssues: writable,
});
const page = (nodes, endCursor = null) => ({ nodes, pageInfo: { hasNextPage: Boolean(endCursor), endCursor } });
let data;
if (!terms) {
  data = {
    node: { owner: { login: 'Project-Org' }, repositories: page([repo('linked/demo')]) },
    viewer: { login: 'Me', organizations: page([{ login: 'Project-Org' }, { login: 'Team' }]) },
  };
} else if (terms === 'terms=demo in:name archived:false user:project-org') {
  data = { search: args.includes('cursor=project-page')
    ? page([repo('project-org/demo-next')])
    : page([repo('project-org/demo'), repo('project-org/demo-read-only', false)], 'project-page') };
} else if (terms === 'terms=demo in:name archived:false user:me user:team') {
  data = { search: page([repo('me/demo'), repo('team/demo')]) };
} else if (terms === 'terms=demo in:name archived:false') {
  data = { search: page([repo('public/demo')]) };
} else {
  process.exit(1);
}
console.log(JSON.stringify({ data }));
`, { mode: 0o755 });
  process.env.PATH = [directory, originalPath].join(delimiter);
  const names = (result) => result.nodes.map((repo) => repo.nameWithOwner);
  const first = await listConversionRepositories('project', 'demo');
  assert.deepEqual(names(first), ['linked/demo', 'project-org/demo']);
  const second = await listConversionRepositories('project', 'demo', first.pageInfo.endCursor);
  assert.deepEqual(names(second), ['project-org/demo-next', 'me/demo', 'team/demo']);
  assert.deepEqual(names(await listConversionRepositories('project', 'demo', null, true)), ['public/demo']);
});
