import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { updateTask } from './task-list.js';

const exec = promisify(execFile);

export async function cacheAccount() {
  if (process.env.GH_TOKEN || process.env.GITHUB_TOKEN) return null;
  try {
    const { stdout } = await exec('gh', ['config', 'get', 'user', '--host', 'github.com'], { timeout: 2000 });
    const login = stdout.trim().toLowerCase();
    return ownerPattern.test(login) ? login : null;
  } catch {
    return null;
  }
}
const projectSummary = 'id number title url closed shortDescription updatedAt';
const actor = '{ login avatarUrl(size: 48) }';
const issueComment = `id author ${actor} createdAt body url`;
const editedContent = `id title body lastEditedAt editor ${actor}`;
const issueStatus = 'id name category { key state stateReason }';
const issueStateFields = `issueState: state stateReason status { ${issueStatus} } viewerCanClose viewerCanReopen`;
const pageInfo = 'pageInfo { endCursor hasNextPage }';
const fieldIdentity = 'field { ... on ProjectV2FieldCommon { id name } }';
const fieldFragments = `
  ... on ProjectV2ItemFieldSingleSelectValue { ${fieldIdentity} name optionId color }
  ... on ProjectV2ItemFieldMultiSelectValue { ${fieldIdentity} options { id name } }
  ... on ProjectV2ItemFieldIterationValue { ${fieldIdentity} title startDate duration iterationId }
  ... on ProjectV2ItemFieldTextValue { ${fieldIdentity} text }
  ... on ProjectV2ItemFieldNumberValue { ${fieldIdentity} number }
  ... on ProjectV2ItemFieldDateValue { ${fieldIdentity} date }
  ... on ProjectV2ItemFieldMilestoneValue { ${fieldIdentity} milestone { title } }
  ... on ProjectV2ItemFieldRepositoryValue { ${fieldIdentity} repository { nameWithOwner } }
  ... on ProjectV2ItemFieldLabelValue { ${fieldIdentity} labels(first: 15) { nodes { name } } }
  ... on ProjectV2ItemFieldUserValue { ${fieldIdentity} users(first: 15) { nodes { login } } }
  ... on ProjectV2ItemFieldPullRequestValue { ${fieldIdentity} pullRequests(first: 10) { nodes { title number } } }
  ... on ProjectV2ItemFieldReviewerValue {
    ${fieldIdentity}
    reviewers(first: 15) { nodes { ... on User { login } ... on Team { name } } }
  }
`;

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const ownerPattern = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;

export function projectReference(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new RequestError(400, 'Enter a GitHub Projects URL.');
  }
  const match = /^\/(orgs|users)\/([^/]+)\/projects\/([1-9]\d*)(?:\/views\/[1-9]\d*)?\/?$/.exec(url.pathname);
  if (url.origin !== 'https://github.com' || url.username || url.password || !match ||
      !ownerPattern.test(match[2]) || Number(match[3]) > 2147483647) {
    throw new RequestError(400, 'Use a github.com personal or organization project URL.');
  }
  return { owner: match[2], kind: match[1] === 'orgs' ? 'organization' : 'user', number: Number(match[3]) };
}

async function graphql(query, variables) {
  const args = ['api', 'graphql', '--hostname', 'github.com', '-f', `query=${query}`];
  for (const [key, value] of Object.entries(variables)) {
    if (value !== null && value !== undefined) {
      args.push(typeof value === 'number' ? '-F' : '-f', `${key}=${value}`);
    }
  }
  let result;
  try {
    if (variables.input) {
      const pending = exec('gh', ['api', 'graphql', '--hostname', 'github.com', '--input', '-'], {
        timeout: 15_000, maxBuffer: 8_000_000,
      });
      pending.child.stdin.on('error', () => {});
      pending.child.stdin.end(JSON.stringify({ query, variables }));
      result = await pending;
    } else {
      result = await exec('gh', args, { timeout: 15_000, maxBuffer: 8_000_000 });
    }
  } catch (error) {
    const diagnostic = `${error.stderr ?? ''}\n${error.stdout?.slice(0, 4000) ?? ''}`;
    if (error.code === 'ENOENT') {
      throw new RequestError(503, 'GitHub CLI (gh) is missing from the OpenChamber server PATH.');
    }
    if (/\['project'\]|requires.*(?:scope|permission).*project/i.test(diagnostic) && query.startsWith('mutation')) {
      throw new RequestError(403, 'The server’s gh login needs Projects write access (gh auth refresh -h github.com -s project).');
    }
    if (query.includes('savedReplies(') && /INSUFFICIENT_SCOPES|read:user/i.test(diagnostic)) {
      throw new RequestError(403, 'The server’s GitHub login needs read:user access to load saved replies.');
    }
    if (/read:project|insufficient.scope|resource not accessible by (?:personal access|integration)/i.test(diagnostic)) {
      throw new RequestError(403, 'The server’s gh login needs Projects read access. For an OAuth login, run gh auth refresh -h github.com -s read:project on the server.');
    }
    if (/gh auth login|bad credentials|HTTP 401/i.test(diagnostic)) {
      throw new RequestError(401, 'Sign in to GitHub CLI on the OpenChamber server with gh auth login.');
    }
    if (/could not resolve|not found|saml|sso/i.test(diagnostic)) {
      throw new RequestError(404, 'GitHub could not open this item with the server’s current account. Check the URL, account access, and organization SSO.');
    }
    if (query.startsWith('mutation') && /FORBIDDEN|not authorized|cannot update/i.test(diagnostic)) {
      throw new RequestError(403, 'GitHub refused this change. Check your edit access or organization policy.');
    }
    if (error.killed) throw new RequestError(504, 'GitHub took too long to respond. Try again.');
    throw new RequestError(502, 'GitHub did not accept the request. Check gh project list on the OpenChamber server.');
  }
  const response = JSON.parse(result.stdout);
  if (!response.data || response.errors?.length) throw new RequestError(502, 'GitHub returned an incomplete response.');
  return response.data;
}

export async function listProjects(owner, cursor) {
  if (owner && !ownerPattern.test(owner)) throw new RequestError(400, 'Enter a GitHub user or organization login.');
  const connection = `projectsV2(first: 30, after: $cursor, orderBy: {field: UPDATED_AT, direction: DESC}) {
    nodes { ${projectSummary} } ${pageInfo}
  }`;
  if (!owner) {
    const { viewer } = await graphql(`query($cursor: String) { viewer { login projects: ${connection} } }`, { cursor });
    return { owner: viewer.login, ...viewer.projects };
  }
  const data = await graphql(`query($owner: String!, $cursor: String) {
    owner: repositoryOwner(login: $owner) {
      login
      ... on ProjectV2Owner { projects: ${connection} }
    }
  }`, { owner, cursor });
  if (!data.owner?.projects) throw new RequestError(404, 'GitHub user or organization not found.');
  return { owner: data.owner.login, ...data.owner.projects };
}

export async function listOrganizations(cursor) {
  const { viewer } = await graphql(`query($cursor: String) {
    viewer {
      organizations(first: 30, after: $cursor, orderBy: {field: LOGIN, direction: ASC}) {
        nodes { login name }
        ${pageInfo}
      }
    }
  }`, { cursor });
  return viewer.organizations;
}

export async function readProject(url, cursor, fieldsAfter, viewsAfter, filter, archive) {
  const { kind, owner, number } = projectReference(url);
  const archiveStates = { active: 'NOT_ARCHIVED', archived: 'ARCHIVED', all: 'NOT_ARCHIVED, ARCHIVED' };
  const states = Object.hasOwn(archiveStates, archive) ? archiveStates[archive] : archiveStates.active;
  const fields = `
    fields(first: 50, after: $fieldsAfter) {
      nodes {
        ... on ProjectV2FieldCommon { id name dataType isIssueField }
        ... on ProjectV2SingleSelectField { options { id name color description } }
        ... on ProjectV2MultiSelectField { multiSelectOptions { id name color description } }
        ... on ProjectV2IterationField { configuration {
          iterations { id title startDate }
          completedIterations { id title startDate }
        } }
      }
      ${pageInfo}
    }
  `;
  const assignees = 'assignees(first: 6) { totalCount nodes { login avatarUrl(size: 48) } }';
  const items = `
    items(first: 20, after: $cursor, query: $filter, archivedStates: [${states}]) {
      totalCount ${pageInfo}
      nodes {
        id type isArchived updatedAt
        content {
          ... on DraftIssue { id title ${assignees} }
          ... on Issue { title number url issueState: state stateReason status { ${issueStatus} } repository { nameWithOwner } ${assignees} }
          ... on PullRequest { title number url pullState: state isDraft repository { nameWithOwner } ${assignees} }
        }
        fieldValues(first: 30) { nodes { ${fieldFragments} } }
      }
    }
  `;
  const views = `
    views(first: 30, after: $viewsAfter) {
      nodes {
        id name number layout filter
        fields(first: 50) { nodes { ... on ProjectV2FieldCommon { id } } ${pageInfo} }
        groupByFields(first: 1) { nodes { ... on ProjectV2FieldCommon { id } } }
        verticalGroupByFields(first: 1) { nodes { ... on ProjectV2FieldCommon { id } } }
      }
      ${pageInfo}
    }
  `;
  const variables = { owner, number };
  let extraVariables;
  let selection;
  if (fieldsAfter !== null) {
    variables.fieldsAfter = fieldsAfter;
    extraVariables = ', $fieldsAfter: String!';
    selection = fields;
  } else if (viewsAfter !== null) {
    variables.viewsAfter = viewsAfter;
    extraVariables = ', $viewsAfter: String!';
    selection = views;
  } else if (cursor !== null || filter !== null || archive !== null) {
    Object.assign(variables, { cursor, filter: filter ?? '' });
    extraVariables = ', $cursor: String, $filter: String!';
    selection = items;
  } else {
    variables.filter = '';
    extraVariables = ', $cursor: String, $fieldsAfter: String, $viewsAfter: String, $filter: String!';
    selection = `${projectSummary} viewerCanUpdate public createdAt creator ${actor} ${fields} ${items} ${views}`;
  }
  const data = await graphql(`query($owner: String!, $number: Int!${extraVariables}) {
    ${kind}(login: $owner) { projectV2(number: $number) { ${selection} } }
  }`, variables);
  const project = data[kind]?.projectV2;
  if (!project) throw new RequestError(404, 'Project not found or not visible to the server’s GitHub account.');
  return project;
}

export async function readItem(id, cursor) {
  if (!/^[A-Za-z0-9_+=/-]{1,180}$/.test(id ?? '')) throw new RequestError(400, 'Invalid project item ID.');
  const assignees = 'assignees(first: 50) { totalCount nodes { id login avatarUrl(size: 48) } }';
  const thread = `id title body url locked viewerCanUpdate viewerCanAssign viewerCanLabel createdAt lastEditedAt author ${actor} editor ${actor}
    labels(first: 100) { totalCount nodes { id name color } }
    milestone { id title }`;
  const content = cursor ? '' : `type content {
    ... on DraftIssue { id title body createdAt creator ${actor} ${assignees} }
    ... on Issue {
      ${thread} issueType { id name } viewerCanType viewerCanSetMilestone ${issueStateFields} viewerCanSetStatus ${assignees}
      repository { nameWithOwner isPrivate viewerPermission planningStatuses(first: 100) { nodes { ${issueStatus} } } }
    }
    ... on PullRequest { ${thread} repository { nameWithOwner isPrivate viewerPermission } ${assignees} }
  }`;
  const { node } = await graphql(`query($id: ID!, $cursor: String) {
    node(id: $id) { ... on ProjectV2Item {
      id ${content}
      fieldValues(first: 50, after: $cursor) { nodes { ${fieldFragments} } ${pageInfo} }
    } }
  }`, { id, cursor });
  if (!node?.id) throw new RequestError(404, 'Project item not found or not visible.');
  return node;
}

export async function readEdits(id, cursor) {
  const edits = `includesCreatedEdit userContentEdits(first: 20, after: $cursor) {
    totalCount ${pageInfo} nodes { id editedAt deletedAt editor ${actor} }
  }`;
  const { node } = await graphql(`query($id: ID!, $cursor: String) {
    node(id: $id) { ... on ProjectV2Item { content {
      ... on Issue { ${edits} } ... on PullRequest { ${edits} }
    } } }
  }`, { id: requiredId(id), cursor });
  if (!node?.content?.userContentEdits) throw new RequestError(404, 'Edit history is not available.');
  return node.content;
}

const timelineEvents = {
  AssignedEvent: ['ASSIGNED_EVENT', 'assignee { ... on User { login } ... on Bot { login } ... on Organization { login } }'],
  UnassignedEvent: ['UNASSIGNED_EVENT', 'assignee { ... on User { login } ... on Bot { login } ... on Organization { login } }'],
  AddedToProjectV2Event: ['ADDED_TO_PROJECT_V2_EVENT', 'project { title url }'],
  RemovedFromProjectV2Event: ['REMOVED_FROM_PROJECT_V2_EVENT', 'project { title url }'],
  ProjectV2ItemStatusChangedEvent: ['PROJECT_V2_ITEM_STATUS_CHANGED_EVENT', 'project { title url } previousStatus status'],
  CrossReferencedEvent: ['CROSS_REFERENCED_EVENT', `source {
    __typename
    ... on Issue { title number url issueState: state stateReason status { ${issueStatus} } }
    ... on PullRequest { title number url pullState: state isDraft }
  }`],
  LabeledEvent: ['LABELED_EVENT', 'label { name }'],
  UnlabeledEvent: ['UNLABELED_EVENT', 'label { name }'],
  MilestonedEvent: ['MILESTONED_EVENT', 'milestoneTitle'],
  DemilestonedEvent: ['DEMILESTONED_EVENT', 'milestoneTitle'],
  RenamedTitleEvent: ['RENAMED_TITLE_EVENT', 'previousTitle currentTitle'],
  ClosedEvent: ['CLOSED_EVENT', 'stateReason'],
  ReopenedEvent: ['REOPENED_EVENT', ''],
  MarkedAsDuplicateEvent: ['MARKED_AS_DUPLICATE_EVENT', 'canonical { ... on Issue { title number url } ... on PullRequest { title number url } }'],
  UnmarkedAsDuplicateEvent: ['UNMARKED_AS_DUPLICATE_EVENT', ''],
  SubIssueAddedEvent: ['SUB_ISSUE_ADDED_EVENT', 'subIssue { title number url }'],
  SubIssueRemovedEvent: ['SUB_ISSUE_REMOVED_EVENT', 'subIssue { title number url }'],
  LockedEvent: ['LOCKED_EVENT', ''],
  UnlockedEvent: ['UNLOCKED_EVENT', ''],
};

function timelineSelection(pull = false) {
  const events = pull ? { ...timelineEvents, MergedEvent: ['MERGED_EVENT', 'url'] } : timelineEvents;
  const types = ['ISSUE_COMMENT', ...Object.values(events).map(([type]) => type)];
  if (pull) types.push('PULL_REQUEST_REVIEW', 'PULL_REQUEST_COMMIT');
  return `timelineItems(first: 30, after: $cursor, itemTypes: [${types.join(',')}]) {
    ${pageInfo}
    nodes {
      __typename
      ... on IssueComment { ${issueComment} }
      ${Object.entries(events).map(([name, [, fields]]) => `... on ${name} { id actor ${actor} createdAt ${fields} }`).join('\n')}
      ${pull ? `... on PullRequestReview { id author ${actor} createdAt submittedAt state body url }
      ... on PullRequestCommit { id url commit { abbreviatedOid messageHeadline committedDate author { user ${actor} name } } }` : ''}
    }
  }`;
}

export async function readTimeline(id, cursor) {
  const { node } = await graphql(`query($id: ID!, $cursor: String) {
    node(id: $id) {
      ... on ProjectV2Item {
        content {
          ... on Issue { ${timelineSelection()} }
          ... on PullRequest { ${timelineSelection(true)} }
        }
      }
    }
  }`, { id: requiredId(id), cursor });
  if (!node?.content?.timelineItems) throw new RequestError(404, 'The GitHub activity is not available.');
  return node.content.timelineItems;
}

const writes = {
  addComment: ['AddCommentInput', `commentEdge { node { __typename ${issueComment} } }`],
  closeIssue: ['CloseIssueInput', `issue { ${issueStateFields} }`],
  reopenIssue: ['ReopenIssueInput', `issue { ${issueStateFields} }`],
  updateProjectV2ItemFieldValue: ['UpdateProjectV2ItemFieldValueInput', 'projectV2Item { id }'],
  clearProjectV2ItemFieldValue: ['ClearProjectV2ItemFieldValueInput', 'projectV2Item { id }'],
  addProjectV2DraftIssue: ['AddProjectV2DraftIssueInput', 'projectItem { id type isArchived content { ... on DraftIssue { id title } } }'],
  updateProjectV2DraftIssue: ['UpdateProjectV2DraftIssueInput', 'draftIssue { id title body }'],
  convertProjectV2DraftIssueItemToIssue: ['ConvertProjectV2DraftIssueItemToIssueInput', `item {
    id type isArchived content { ... on Issue {
      id title url number issueState: state stateReason status { ${issueStatus} } repository { nameWithOwner }
    } }
  }`],
  updateIssue: ['UpdateIssueInput', `issue { ${editedContent} }`],
  updateIssueIssueType: ['UpdateIssueIssueTypeInput', 'issue { id }'],
  addLabelsToLabelable: ['AddLabelsToLabelableInput', 'labelable { __typename }'],
  removeLabelsFromLabelable: ['RemoveLabelsFromLabelableInput', 'labelable { __typename }'],
  setIssueStatus: ['SetIssueStatusInput', `issue { id issueState: state status { ${issueStatus} } }`],
  updatePullRequest: ['UpdatePullRequestInput', `pullRequest { ${editedContent} }`],
  addProjectV2ItemById: ['AddProjectV2ItemByIdInput', 'item { id }'],
  archiveProjectV2Item: ['ArchiveProjectV2ItemInput', 'item { id }'],
  unarchiveProjectV2Item: ['UnarchiveProjectV2ItemInput', 'item { id }'],
  deleteProjectV2Item: ['DeleteProjectV2ItemInput', 'deletedItemId'],
  updateProjectV2ItemPosition: ['UpdateProjectV2ItemPositionInput', 'items(first: 1) { nodes { id } }'],
};

function requiredId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_+=/-]{1,180}$/.test(value)) {
    throw new RequestError(400, 'Invalid GitHub ID.');
  }
  return value;
}

function projectValue(value) {
  const keys = value && typeof value === 'object' ? Object.keys(value) : [];
  const key = keys[0];
  const entry = value?.[key];
  if (keys.length !== 1) throw new RequestError(400, 'Provide one field value.');
  switch (key) {
    case 'number':
      if (typeof entry === 'number' && Number.isFinite(entry)) return { number: entry };
      break;
    case 'text':
      if (typeof entry === 'string' && entry.length <= 10000) return { text: entry };
      break;
    case 'date':
      if (typeof entry === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry)) return { date: entry };
      break;
    case 'singleSelectOptionId':
    case 'iterationId': return { [key]: requiredId(entry) };
    case 'multiSelectOptionIds':
      if (Array.isArray(entry) && entry.length <= 100) return { [key]: entry.map(requiredId) };
      break;
  }
  throw new RequestError(400, 'Invalid field value.');
}

function draftText(body) {
  if (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 256 ||
      typeof body.body !== 'string' || body.body.length > 60000) {
    throw new RequestError(400, 'Enter a title (up to 256 characters) and a description (up to 60,000 characters).');
  }
  return { title: body.title.trim(), body: body.body };
}

function issueReference(link, issuesOnly = false) {
  let url;
  try { url = new URL(link); } catch { throw new RequestError(400, 'Enter a GitHub Issue or Pull Request URL.'); }
  const match = /^\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)\/(issues|pull)\/([1-9]\d*)\/?$/.exec(url.pathname);
  if (url.origin !== 'https://github.com' || url.username || url.password || !match || Number(match[4]) > 2147483647 ||
      (issuesOnly && match[3] !== 'issues')) {
    throw new RequestError(400, issuesOnly ? 'Enter the original GitHub issue URL.' : 'Enter a GitHub Issue or Pull Request URL.');
  }
  return { owner: match[1], repo: match[2], number: Number(match[4]), kind: match[3] === 'issues' ? 'issue' : 'pullRequest' };
}

async function contentId(link, issuesOnly = false) {
  const { kind, ...variables } = issueReference(link, issuesOnly);
  const { repository } = await graphql(`query($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) { entry: ${kind}(number: $number) { id } }
  }`, variables);
  if (!repository?.entry?.id) throw new RequestError(404, 'The GitHub item was not found or is not visible.');
  return repository.entry.id;
}

export async function findProjectItem(projectId, link) {
  const id = requiredId(projectId);
  const { kind, ...variables } = issueReference(link);
  const fields = `title number url repository { nameWithOwner }
    ${kind === 'issue' ? `issueState: state stateReason status { ${issueStatus} }` : 'pullState: state isDraft'}`;
  let cursor = null;
  do {
    const { repository } = await graphql(`query($owner: String!, $repo: String!, $number: Int!, $cursor: String) {
      repository(owner: $owner, name: $repo) { entry: ${kind}(number: $number) {
        ${fields}
        projectItems(first: 50, after: $cursor, includeArchived: true) {
          nodes { id type isArchived project { id } } ${pageInfo}
        }
      } }
    }`, { ...variables, cursor });
    const entry = repository?.entry;
    if (!entry?.projectItems) return null;
    const { projectItems, ...content } = entry;
    const item = projectItems.nodes?.find((candidate) => candidate?.project?.id === id);
    if (item) return { id: item.id, type: item.type, isArchived: item.isArchived, content };
    cursor = projectItems.pageInfo.hasNextPage ? projectItems.pageInfo.endCursor : null;
  } while (cursor);
  return null;
}

const taskEdits = new Set();
const draftConversions = new Set();
const repositoryChoice = 'id nameWithOwner isArchived hasIssuesEnabled viewerCanCreateIssues';
const canCreateRepositoryIssue = (repo) => repo?.viewerCanCreateIssues && repo.hasIssuesEnabled && !repo.isArchived;

async function searchConversionRepositories(terms, cursor) {
  const { search } = await graphql(`query($terms: String!, $cursor: String) {
    search(type: REPOSITORY, query: $terms, first: 30, after: $cursor) {
      nodes { ... on Repository { ${repositoryChoice} } } ${pageInfo}
    }
  }`, { terms, cursor });
  return { ...search, nodes: search.nodes.filter(canCreateRepositoryIssue) };
}

async function searchProjectRepositories(id, term, cursor) {
  const { node: project, viewer } = await graphql(`query($id: ID!) {
    node(id: $id) { ... on ProjectV2 {
      owner { ... on Organization { login } ... on User { login } }
      ${cursor ? '' : `repositories(first: 100) { nodes { ${repositoryChoice} } ${pageInfo} }`}
    } }
    viewer { login organizations(first: 30, orderBy: {field: LOGIN, direction: ASC}) { nodes { login } ${pageInfo} } }
  }`, { id });
  if (!project?.owner?.login) throw new RequestError(404, 'GitHub project not found.');

  const owner = project.owner.login.toLowerCase();
  const accounts = new Set([viewer.login.toLowerCase()]);
  for (let organizations = viewer.organizations; organizations;) {
    for (const org of organizations.nodes) accounts.add(org.login.toLowerCase());
    organizations = organizations.pageInfo.hasNextPage ? await listOrganizations(organizations.pageInfo.endCursor) : null;
  }
  accounts.delete(owner);
  const groups = [[owner]];
  const otherAccounts = [...accounts];
  for (let start = 0; start < otherAccounts.length; start += 10) groups.push(otherAccounts.slice(start, start + 10));

  const matches = new Map();
  if (!cursor) {
    const words = term.toLowerCase().split(/\s+/);
    for (let linked = project.repositories; linked;) {
      for (const repo of linked.nodes) {
        if (canCreateRepositoryIssue(repo) && words.every((word) => repo.nameWithOwner.toLowerCase().includes(word))) {
          matches.set(repo.id, repo);
        }
      }
      if (!linked.pageInfo.hasNextPage) break;
      const { node } = await graphql(`query($id: ID!, $after: String!) {
        node(id: $id) { ... on ProjectV2 {
          repositories(first: 100, after: $after) { nodes { ${repositoryChoice} } ${pageInfo} }
        } }
      }`, { id, after: linked.pageInfo.endCursor });
      linked = node?.repositories;
    }
  }

  const position = cursor && /^(\d+):(.*)$/.exec(cursor);
  if (cursor && !position) throw new RequestError(400, 'Invalid repository search cursor.');
  let index = position ? Number(position[1]) : 0;
  let after = position?.[2] || null;
  while (index < groups.length) {
    const qualifiers = groups[index].map((login) => `user:${login}`).join(' ');
    const page = await searchConversionRepositories(`${term} in:name archived:false ${qualifiers}`, after);
    for (const repo of page.nodes) matches.set(repo.id, repo);
    if (page.pageInfo.hasNextPage) {
      if (matches.size) return { nodes: [...matches.values()], pageInfo: { hasNextPage: true, endCursor: `${index}:${page.pageInfo.endCursor}` } };
      after = page.pageInfo.endCursor;
      continue;
    }
    after = null;
    index++;
    if (matches.size >= 30 && index < groups.length) {
      return { nodes: [...matches.values()], pageInfo: { hasNextPage: true, endCursor: `${index}:` } };
    }
  }
  return { nodes: [...matches.values()] };
}

export async function listConversionRepositories(projectId, search, cursor, global = false) {
  const id = requiredId(projectId);
  const term = search.replace(/[^-\p{L}\p{N}_.\s]/gu, ' ').trim();
  const exact = /^([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)$/.exec(search);
  let connection;
  if (exact) {
    const { repository } = await graphql(`query($owner: String!, $name: String!) {
      repository(owner: $owner, name: $name) { ${repositoryChoice} }
    }`, { owner: exact[1], name: exact[2] });
    connection = { nodes: [repository] };
  } else if (term) {
    return global
      ? searchConversionRepositories(`${term} in:name archived:false`, cursor)
      : searchProjectRepositories(id, term, cursor);
  } else {
    const { node } = await graphql(`query($id: ID!, $cursor: String) {
      node(id: $id) { ... on ProjectV2 {
        repositories(first: 30, after: $cursor) { nodes { ${repositoryChoice} } ${pageInfo} }
        ${cursor ? '' : `owner {
          ... on Organization { repositories(first: 30, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { ${repositoryChoice} } } }
          ... on User { repositories(first: 30, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { ${repositoryChoice} } } }
        }`}
      } }
    }`, { id, cursor });
    connection = node?.repositories;
    if (!cursor && !connection?.nodes?.length) connection = node?.owner?.repositories;
  }
  return { ...connection, nodes: (connection?.nodes ?? []).filter(canCreateRepositoryIssue) };
}

const metadataPermissions = {
  assignees: 'viewerCanAssign',
  labels: 'viewerCanLabel',
  'issue-type': 'viewerCanType',
  milestone: 'viewerCanSetMilestone',
};

async function metadataContext(projectId, itemId, field) {
  const { node } = await graphql(`query($id: ID!) {
    node(id: $id) { ... on ProjectV2Item {
      isArchived
      project { id url viewerCanUpdate }
      content {
        __typename
        ... on DraftIssue { id }
        ... on Issue { id viewerCanAssign viewerCanLabel viewerCanType viewerCanSetMilestone repository { name owner { login } } }
        ... on PullRequest { id viewerCanAssign viewerCanLabel repository { name owner { login } } }
      }
    } }
  }`, { id: requiredId(itemId) });
  const content = node?.content;
  const draft = content?.__typename === 'DraftIssue';
  const canEdit = draft ? field === 'assignees' && node.project?.viewerCanUpdate
    : field === 'milestone' && content?.__typename === 'PullRequest' ? content.viewerCanLabel
    : content?.[metadataPermissions[field]];
  if (node?.project?.id !== projectId || !content?.id || node.isArchived ||
      !canEdit) {
    throw new RequestError(403, 'You do not have permission to change this property.');
  }
  return { content, project: node.project, draft };
}

export async function listAssignees(projectId, itemId, search, cursor) {
  const { content, project, draft } = await metadataContext(requiredId(projectId), itemId, 'assignees');
  if (!draft && content.repository) {
    const { repository } = await graphql(`query($owner: String!, $repo: String!, $query: String, $cursor: String) {
      repository(owner: $owner, name: $repo) {
        assignableUsers(first: 25, query: $query, after: $cursor) { nodes { id login name avatarUrl(size: 48) } ${pageInfo} }
      }
    }`, { owner: content.repository.owner.login, repo: content.repository.name, query: search || null, cursor });
    return repository.assignableUsers;
  }
  if (search) {
    const login = search.trim().replace(/^@/, '');
    if (!ownerPattern.test(login)) return { nodes: [] };
    const { user } = await graphql(`query($login: String!) { user(login: $login) { id login name avatarUrl(size: 48) } }`, { login })
      .catch((error) => { if (error.status === 404) return {}; throw error; });
    return { nodes: user ? [user] : [] };
  }
  const { kind, owner } = projectReference(project.url);
  if (kind === 'organization') {
    const { organization } = await graphql(`query($login: String!, $cursor: String) {
      organization(login: $login) { membersWithRole(first: 25, after: $cursor) { nodes { id login name avatarUrl(size: 48) } ${pageInfo} } }
    }`, { login: owner, cursor });
    return organization.membersWithRole;
  }
  const { viewer, user } = await graphql(`query($login: String!) {
    viewer { id login name avatarUrl(size: 48) } user(login: $login) { id login name avatarUrl(size: 48) }
  }`, { login: owner });
  return { nodes: [...new Map([viewer, user].filter(Boolean).map((candidate) => [candidate.id, candidate])).values()] };
}

export async function listMetadata(projectId, itemId, field, search, cursor) {
  if (!['labels', 'issue-type', 'milestone'].includes(field)) throw new RequestError(400, 'Unknown GitHub property.');
  const { content } = await metadataContext(requiredId(projectId), itemId, field);
  const { owner, name } = content.repository;
  const searchArgs = field === 'labels' ? ', $search: String' : '';
  const selection = {
    labels: 'labels(first: 30, after: $cursor, query: $search) { nodes { id name color }',
    'issue-type': 'issueTypes(first: 30, after: $cursor) { nodes { id name isEnabled }',
    milestone: 'milestones(first: 30, after: $cursor) { nodes { id title }',
  }[field];
  const { repository } = await graphql(`query($owner: String!, $repo: String!, $cursor: String${searchArgs}) {
    repository(owner: $owner, name: $repo) { choices: ${selection} ${pageInfo} } }
  }`, { owner: owner.login, repo: name, cursor, ...(field === 'labels' ? { search: search || null } : {}) });
  const choices = repository?.choices;
  if (!choices) return { nodes: [] };
  return { ...choices, nodes: choices.nodes.filter((choice) => choice && choice.isEnabled !== false) };
}

export async function listCommentChoices(kind, repository, search, cursor) {
  if (kind === 'replies') {
    const { viewer } = await graphql(`query($cursor: String) {
      viewer { savedReplies(first: 30, after: $cursor) { nodes { id title body } ${pageInfo} } }
    }`, { cursor });
    return viewer.savedReplies;
  }
  const match = /^([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)$/.exec(repository ?? '');
  if (!match) throw new RequestError(400, 'Invalid GitHub repository.');
  const [, owner, name] = match;
  if (kind === 'mention') {
    const data = await graphql(`query($owner: String!, $name: String!, $search: String, $limit: Int!) {
      repository(owner: $owner, name: $name) {
        mentionableUsers(first: $limit, query: $search) { nodes { login name avatarUrl(size: 48) } ${pageInfo} }
      }
    }`, { owner, name, search: search.replace(/^@/, '') || null, limit: search ? 15 : 100 });
    return data.repository?.mentionableUsers;
  }
  if (kind !== 'reference') throw new RequestError(400, 'Unknown comment tool.');
  const term = search.replace(/[^a-zA-Z0-9_\p{L}\p{N}\s-]/gu, ' ').trim();
  const number = /^#?([1-9]\d{0,9})$/.exec(search)?.[1];
  if (number && Number(number) <= 2147483647) {
    const data = await graphql(`query($owner: String!, $name: String!, $number: Int!) {
      repository(owner: $owner, name: $name) { issueOrPullRequest(number: $number) {
        ... on Issue { number title } ... on PullRequest { number title }
      } }
    }`, { owner, name, number: Number(number) });
    return { nodes: [data.repository?.issueOrPullRequest].filter(Boolean) };
  }
  const data = await graphql(`query($terms: String!) {
    search(first: 15, type: ISSUE, query: $terms) {
      nodes { ... on Issue { number title } ... on PullRequest { number title } }
    }
  }`, { terms: `repo:${owner}/${name} ${term || 'sort:updated-desc'}` });
  return data.search;
}

async function editTask(projectId, edit) {
  const id = requiredId(edit.itemId);
  if (typeof edit.expectedBody !== 'string' || edit.expectedBody.length > 64000) {
    throw new RequestError(400, 'The task description is too large to edit here.');
  }
  const updated = updateTask(edit.expectedBody, edit.line, edit.checked);
  if (updated === null) throw new RequestError(400, 'The selected task could not be found in the description.');
  if (taskEdits.has(id)) throw new RequestError(409, 'Another task is being saved. Try again in a moment.');
  taskEdits.add(id);
  try {
    const { node } = await graphql(`query($id: ID!) {
      node(id: $id) { ... on ProjectV2Item {
        isArchived project { id viewerCanUpdate }
        content {
          __typename
          ... on DraftIssue { id body }
          ... on Issue { id body viewerCanUpdate }
          ... on PullRequest { id body viewerCanUpdate }
        }
      } }
    }`, { id });
    const content = node?.content;
    const kind = content?.__typename;
    const target = {
      DraftIssue: ['updateProjectV2DraftIssue', 'draftIssueId'],
      Issue: ['updateIssue', 'id'],
      PullRequest: ['updatePullRequest', 'pullRequestId'],
    }[kind];
    if (node?.project?.id !== projectId || !target || node.isArchived ||
        (kind === 'DraftIssue' ? node.project.viewerCanUpdate !== true : content.viewerCanUpdate !== true)) {
      throw new RequestError(403, 'You do not have permission to edit this description.');
    }
    if (content.body !== edit.expectedBody) {
      throw new RequestError(409, 'The description changed on GitHub. Reopen the card before editing it again.');
    }
    if (updated !== content.body) {
      const [operation, idKey] = target;
      await runEdit(operation, { [idKey]: content.id, body: updated });
    }
    return { ok: true };
  } finally {
    taskEdits.delete(id);
  }
}

async function runEdit(operation, input) {
  const [inputType, payload] = writes[operation];
  const result = await graphql(`mutation($input: ${inputType}!) { ${operation}(input: $input) { ${payload} } }`, { input });
  if (!result[operation] || !Object.values(result[operation]).some(Boolean)) {
    throw new RequestError(502, 'GitHub did not confirm the edit. Refresh before retrying.');
  }
  return result[operation];
}

export async function editProject(body) {
  if (!body || typeof body !== 'object') throw new RequestError(400, 'Invalid edit.');
  const projectId = requiredId(body.projectId);
  let operation;
  let input;
  switch (body.action) {
    case 'task': return editTask(projectId, body);
    case 'convert-draft': {
      const itemId = requiredId(body.itemId);
      const repositoryId = requiredId(body.repositoryId);
      if (draftConversions.has(itemId)) throw new RequestError(409, 'This draft is already being converted.');
      draftConversions.add(itemId);
      try {
        const { item, repository } = await graphql(`query($itemId: ID!, $repositoryId: ID!) {
          item: node(id: $itemId) { ... on ProjectV2Item {
            isArchived project { id viewerCanUpdate } content { __typename }
          } }
          repository: node(id: $repositoryId) { ... on Repository { ${repositoryChoice} } }
        }`, { itemId, repositoryId });
        if (item?.project?.id !== projectId || !item.project.viewerCanUpdate || item.isArchived) {
          throw new RequestError(403, 'You do not have permission to convert this project item.');
        }
        if (item.content?.__typename !== 'DraftIssue') throw new RequestError(409, 'This item is no longer a draft.');
        if (!canCreateRepositoryIssue(repository)) throw new RequestError(403, 'You cannot create issues in this repository.');
        const result = await runEdit('convertProjectV2DraftIssueItemToIssue', { itemId, repositoryId });
        if (!result.item?.content?.url) throw new RequestError(502, 'GitHub did not confirm the conversion. Refresh before retrying.');
        return { ok: true, item: result.item };
      } finally {
        draftConversions.delete(itemId);
      }
    }
    case 'edit-content': {
      const field = body.field;
      if (!['title', 'body'].includes(field) || typeof body.expected !== 'string' || typeof body.value !== 'string' ||
          body.value.length > (field === 'title' ? 256 : 60000) || (field === 'title' && !body.value.trim())) {
        throw new RequestError(400, 'Enter a valid title or description.');
      }
      const { node } = await graphql(`query($id: ID!) {
        node(id: $id) { ... on ProjectV2Item {
          isArchived project { id viewerCanUpdate } content { __typename
            ... on DraftIssue { id ${field} }
            ... on Issue { id ${field} viewerCanUpdate }
            ... on PullRequest { id ${field} viewerCanUpdate }
          }
        } }
      }`, { id: requiredId(body.itemId) });
      const content = node?.content;
      const draft = content?.__typename === 'DraftIssue';
      if (node?.project?.id !== projectId || !content?.id ||
          !(draft ? node.project.viewerCanUpdate && !node.isArchived : content.viewerCanUpdate)) {
        throw new RequestError(403, 'You do not have permission to edit this item.');
      }
      if (content[field] !== body.expected) {
        throw new RequestError(409, 'This content changed on GitHub. Copy your changes and reopen the card before trying again.');
      }
      const pull = content.__typename === 'PullRequest';
      if (draft) {
        const result = await runEdit('updateProjectV2DraftIssue', {
          draftIssueId: content.id, [field]: field === 'title' ? body.value.trim() : body.value,
        });
        return { ok: true, content: result.draftIssue };
      }
      const result = await runEdit(pull ? 'updatePullRequest' : 'updateIssue', {
        [pull ? 'pullRequestId' : 'id']: content.id, [field]: field === 'title' ? body.value.trim() : body.value,
      });
      return { ok: true, content: pull ? result.pullRequest : result.issue };
    }
    case 'issue-state': {
      const reopen = body.state === 'OPEN';
      if (!reopen && (body.state !== 'CLOSED' || !['COMPLETED', 'NOT_PLANNED'].includes(body.reason))) {
        throw new RequestError(400, 'Choose a valid issue state and reason.');
      }
      const { node } = await graphql(`query($id: ID!) {
        node(id: $id) { ... on ProjectV2Item {
          project { id }
          content { ... on Issue { id ${issueStateFields} } }
        } }
      }`, { id: requiredId(body.itemId) });
      const issue = node?.content;
      if (node?.project?.id !== projectId || !issue?.id) {
        throw new RequestError(403, 'This issue is not in the project.');
      }
      if (issue.issueState === body.state) return { ok: true, issue };
      if (!(reopen ? issue.viewerCanReopen : issue.viewerCanClose)) {
        throw new RequestError(403, 'You do not have permission to change this issue’s state.');
      }
      const result = reopen ? await runEdit('reopenIssue', { issueId: issue.id })
        : await runEdit('closeIssue', { issueId: issue.id, stateReason: body.reason });
      return { ok: true, issue: result.issue };
    }
    case 'comment': {
      if (typeof body.body !== 'string' || !body.body.trim() || body.body.length > 60000) {
        throw new RequestError(400, 'Enter a comment (up to 60,000 characters).');
      }
      const { node } = await graphql(`query($id: ID!) {
        node(id: $id) { ... on ProjectV2Item {
          project { id }
          content { ... on Issue { id } ... on PullRequest { id } }
        } }
      }`, { id: requiredId(body.itemId) });
      if (node?.project?.id !== projectId || !node.content?.id) {
        throw new RequestError(403, 'You can only comment on an issue or pull request in this project.');
      }
      const result = await runEdit('addComment', { subjectId: node.content.id, body: body.body });
      const comment = result.commentEdge?.node;
      if (!comment?.id) throw new RequestError(502, 'GitHub did not confirm the comment. Check the conversation before retrying.');
      return { ok: true, comment };
    }
    case 'issue-status': {
      const statusId = requiredId(body.statusId);
      const { node } = await graphql(`query($id: ID!) {
        node(id: $id) { ... on ProjectV2Item {
          project { id }
          content { ... on Issue {
            id viewerCanSetStatus
            repository { planningStatuses(first: 100) { nodes { ${issueStatus} } } }
          } }
        } }
      }`, { id: requiredId(body.itemId) });
      const issue = node?.content;
      if (node?.project?.id !== projectId || !issue?.viewerCanSetStatus) {
        throw new RequestError(403, 'You do not have permission to set this issue status.');
      }
      const status = issue.repository?.planningStatuses?.nodes?.find((candidate) => candidate?.id === statusId);
      if (!status) throw new RequestError(400, 'That status is not available in this repository.');
      input = { issueId: issue.id, statusId };
      if (status.category.stateReason === 'DUPLICATE') {
        input.duplicateIssueId = await contentId(body.duplicateUrl, true);
        if (input.duplicateIssueId === issue.id) throw new RequestError(400, 'An issue cannot be a duplicate of itself.');
      }
      const result = await runEdit('setIssueStatus', input);
      return { ok: true, issue: result.issue };
    }
    case 'assignees': {
      if (!Array.isArray(body.assigneeIds) || body.assigneeIds.length > 50) throw new RequestError(400, 'Invalid assignee list.');
      const assigneeIds = [...new Set(body.assigneeIds.map(requiredId))];
      const { content, draft } = await metadataContext(projectId, body.itemId, 'assignees');
      if (draft) {
        operation = 'updateProjectV2DraftIssue';
        input = { draftIssueId: content.id, assigneeIds };
      } else if (content.__typename === 'Issue') {
        operation = 'updateIssue';
        input = { id: content.id, assigneeIds };
      } else {
        operation = 'updatePullRequest';
        input = { pullRequestId: content.id, assigneeIds };
      }
      break;
    }
    case 'labels': {
      const changes = [body.addIds, body.removeIds].map((ids) => {
        if (!Array.isArray(ids) || ids.length > 100) throw new RequestError(400, 'Invalid label list.');
        return [...new Set(ids.map(requiredId))];
      });
      const [add, remove] = changes;
      if (add.some((id) => remove.includes(id))) throw new RequestError(400, 'Conflicting label changes.');
      const { content } = await metadataContext(projectId, body.itemId, 'labels');
      const labelableId = content.id;
      if (add.length) await runEdit('addLabelsToLabelable', { labelableId, labelIds: add });
      if (remove.length) await runEdit('removeLabelsFromLabelable', { labelableId, labelIds: remove });
      return { ok: true };
    }
    case 'issue-type':
    case 'milestone': {
      const { content } = await metadataContext(projectId, body.itemId, body.action);
      const pull = content.__typename === 'PullRequest';
      operation = pull ? 'updatePullRequest' : 'updateIssue';
      input = pull ? { pullRequestId: content.id } : { id: content.id };
      if (body.action === 'issue-type') {
        operation = 'updateIssueIssueType';
        input = { issueId: content.id, issueTypeId: body.value === null ? null : requiredId(body.value) };
      } else {
        input.milestoneId = body.value === null ? null : requiredId(body.value);
      }
      break;
    }
    case 'field':
      input = { projectId, itemId: requiredId(body.itemId), fieldId: requiredId(body.fieldId) };
      operation = body.value === null ? 'clearProjectV2ItemFieldValue' : 'updateProjectV2ItemFieldValue';
      if (body.value !== null) input.value = projectValue(body.value);
      break;
    case 'draft':
      operation = 'addProjectV2DraftIssue';
      input = { projectId, ...draftText(body) };
      break;
    case 'edit-draft':
      operation = 'updateProjectV2DraftIssue';
      input = { draftIssueId: requiredId(body.draftIssueId), ...draftText(body) };
      break;
    case 'add-item':
      operation = 'addProjectV2ItemById';
      input = { projectId, contentId: await contentId(body.url) };
      break;
    case 'archive':
    case 'restore':
      operation = body.action === 'archive' ? 'archiveProjectV2Item' : 'unarchiveProjectV2Item';
      input = { projectId, itemId: requiredId(body.itemId) };
      break;
    case 'remove':
      if (body.confirm !== true) throw new RequestError(400, 'Confirm before removing an item.');
      operation = 'deleteProjectV2Item';
      input = { projectId, itemId: requiredId(body.itemId) };
      break;
    case 'position':
      operation = 'updateProjectV2ItemPosition';
      input = { projectId, itemId: requiredId(body.itemId), afterId: body.afterId == null ? null : requiredId(body.afterId) };
      break;
    default: throw new RequestError(400, 'Unknown project edit.');
  }
  const result = await runEdit(operation, input);
  if (operation === 'addProjectV2DraftIssue') return { ok: true, item: result.projectItem };
  return { ok: true };
}
