import { connectHost } from '@openchamber/sdk';
import { applyHostReady } from '@openchamber/sdk/ui';
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import { taskMarker, updateTask } from '../service/task-list.js';
import projectsIcon from '../icon.svg';
import { groupTimeline } from './timeline-groups.js';

const host = connectHost();
const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true }).use(taskLists);
const imageRule = markdown.renderer.rules.image;
markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  tokens[index].attrSet('loading', 'lazy');
  tokens[index].attrSet('referrerpolicy', 'no-referrer');
  return imageRule(tokens, index, options, env, renderer);
};
const $ = (id) => document.getElementById(id);
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const nodes = (connection) => connection?.nodes?.filter(Boolean) ?? [];
const next = (connection) => connection?.pageInfo?.hasNextPage ? connection.pageInfo.endCursor : null;
const appendUnique = (previous, incoming) => [...new Map([...previous, ...incoming].map((item) => [item.id, item])).values()];
const icons = {
  project: projectsIcon.slice(projectsIcon.indexOf('>') + 1, projectsIcon.lastIndexOf('</svg>')),
  table: '<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M2 6.5h12m-8-3v9"/>',
  roadmap: '<path d="M3 4h6m-3 4h7m-10 4h5"/>',
  back: '<path d="M10 3.5 5.5 8l4.5 4.5"/>',
  refresh: '<path d="M13.5 7a5.6 5.6 0 0 0-9.3-3.1L2.5 5.5m0-3v3h3m-3 3.5a5.6 5.6 0 0 0 9.3 3.1l1.7-1.6m0 3v-3h-3"/>',
  external: '<path d="M9 2.5h4.5V7m0-4.5-6 6M7 4H4a1.5 1.5 0 0 0-1.5 1.5V12A1.5 1.5 0 0 0 4 13.5h6.5A1.5 1.5 0 0 0 12 12V9"/>',
  search: '<circle cx="6.8" cy="6.8" r="4"/><path d="m10 10 3.5 3.5"/>',
  quote: '<path d="M2 3h12M5 7h9M5 11h9M2 7v5"/>',
  code: '<path d="m5.5 4-4 4 4 4m5-8 4 4-4 4"/>',
  link: '<path d="m6 10 4-4M5.5 8 3 10.5a2 2 0 0 0 2.8 2.8L8 11m0-6 2.2-2.3A2 2 0 0 1 13 5.5L10.5 8"/>',
  list: '<path d="M5 3h9M5 8h9M5 13h9M2 3h.1M2 8h.1M2 13h.1"/>',
  numbered: '<path d="M6 3h8M6 8h8M6 13h8M2 2h.5v3m-1 3h2v1l-2 2v1h2"/>',
  task: '<path d="M8 4h6M8 11h6M2 2h3v3H2zm0 9 1 1 2-3"/>',
  reference: '<path d="M7 3H2v8h3v3l3-3h5V7M9 2h5v5M14 2 8 8"/>',
  command: '<rect x="2" y="2" width="12" height="12" rx="1.5"/><path d="m5 11 6-6"/>',
  reply: '<path d="m6 3-4 4 4 4M2 7h7a5 5 0 0 1 5 5"/>',
  paperclip: '<path d="m5 9 5-5a1.4 1.4 0 0 1 2 2l-6 6a2.5 2.5 0 0 1-3.5-3.5l6-6a3.5 3.5 0 0 1 5 5L8 13"/>',
  sliders: '<path d="M2 4.5h4m3 0h5M2 11.5h7m3 0h2"/><circle cx="7.5" cy="4.5" r="1.5"/><circle cx="10.5" cy="11.5" r="1.5"/>',
  gear: '<path d="m6.5 2-.4 1.6-1.3.8-1.6-.5-1.4 2.4 1.2 1.2v1l-1.2 1.2 1.4 2.4 1.6-.5 1.3.8.4 1.6h3l.4-1.6 1.3-.8 1.6.5 1.4-2.4-1.2-1.2v-1l1.2-1.2-1.4-2.4-1.6.5-1.3-.8-.4-1.6z"/><circle cx="8" cy="8" r="2"/>',
  pin: '<path d="m9.5 2 4.5 4.5-2.5 1-1.6 2 .1 2.5-1 1-2.9-2.9L2 14l3.9-4.1L3 7l1-1 2.5.1 2-1.6z"/>',
  more: '<circle cx="3.5" cy="8" r=".65"/><circle cx="8" cy="8" r=".65"/><circle cx="12.5" cy="8" r=".65"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  close: '<path d="m4 4 8 8m0-8-8 8"/>',
  planned: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5a3 3 0 0 1 3 3"/>',
  started: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5a3 3 0 1 1-3 3"/>',
  review: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5a3 3 0 1 1-2.6 1.5"/>',
  completed: '<circle cx="8" cy="8" r="5.5"/><path d="m6 8 1.4 1.4L10 6.7"/>',
  skipped: '<circle cx="8" cy="8" r="5.5"/><path d="m6 10 4-4"/>',
  draft: '<circle cx="8" cy="8" r="5.5" stroke-dasharray="2 2"/>',
  issue: '<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r=".8" fill="currentColor"/>',
  repo: '<path d="M3.5 12V3a1 1 0 0 1 1-1H13v10H4.5a1 1 0 1 1 0-2H13M6 12v3l1.5-1 1.5 1v-3"/>',
  chevronDown: '<path d="m4 6 4 4 4-4"/>',
  chevronRight: '<path d="m6 4 4 4-4 4"/>',
  check: '<path d="m3 8 3 3 7-7"/>',
  pencil: '<path d="m10 3 3 3M3 10l-1 4 4-1 8-8-3-3z"/>',
  pull: '<circle cx="4" cy="3.5" r="1.5"/><circle cx="4" cy="12.5" r="1.5"/><circle cx="12" cy="12.5" r="1.5"/><path d="M4 5v6m8 0V7a2 2 0 0 0-2-2H8m0 0 2-2M8 5l2 2"/>',
};
const colorNames = new Set(['blue', 'gray', 'green', 'orange', 'pink', 'purple', 'red', 'yellow']);

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', name === 'project' ? 'currentColor' : 'none');
  svg.setAttribute('stroke', name === 'project' ? 'none' : 'currentColor');
  svg.setAttribute('stroke-width', '1.35');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.innerHTML = icons[name];
  return svg;
}

function color(node, value) {
  const name = typeof value === 'string' ? value.toLowerCase() : '';
  node.dataset.color = colorNames.has(name) ? name : 'gray';
}

function setOptions(control, options, value) {
  control.replaceChildren(...options.map(([key, label]) => new Option(label, key)));
  if (options.some(([key]) => key === value)) control.value = value;
}

function bindForm(form, submit, button = form.querySelector('button:last-of-type')) {
  // OpenChamber's sandbox blocks native form submission before the submit event.
  button.type = 'button';
  const run = (event) => {
    event.preventDefault();
    if (form.reportValidity()) void submit();
  };
  button.onclick = run;
  form.onsubmit = run;
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing && event.target instanceof HTMLInputElement && !button.disabled) run(event);
  });
}

function notice(message = '', error = false) {
  $('feedback').textContent = message;
  $('feedback').dataset.error = String(error);
}

function spinner() {
  const ring = element('span', null, 'spinner');
  ring.setAttribute('aria-hidden', 'true');
  return ring;
}

function loading(id, message) {
  const node = $(id);
  node.hidden = !message;
  node.replaceChildren(...(message ? [spinner(), element('span', message)] : []));
}

function report(error) {
  notice(error.code === 'NO_SERVICE' ? 'Enable this extension and approve its local gh service in Settings → Extensions.' : error.message, true);
}

async function get(path, params = {}) {
  const query = Object.fromEntries(Object.entries(params).filter(([, value]) => value != null));
  const result = await host.serviceRequest({ method: 'GET', path, query });
  const data = JSON.parse(result.body);
  if (result.status >= 400) {
    throw Object.assign(new Error(data.error || `Request failed (${result.status}).`), { status: result.status });
  }
  return data;
}

let editRevision = 0;

async function showCached(read, apply, isCurrent, { refresh = false } = {}) {
  const revision = editRevision;
  let snapshot;
  if (!refresh) {
    try {
      snapshot = await read('true');
    } catch {
      // Cache misses and hosts without a cache use the normal live read.
    }
    if (!isCurrent()) return;
    if (snapshot && revision === editRevision) apply(snapshot);
    else snapshot = null;
  }
  try {
    const fresh = await read();
    if (fresh && isCurrent() && revision === editRevision && (!snapshot || JSON.stringify(snapshot) !== JSON.stringify(fresh))) {
      apply(fresh);
    }
  } catch (error) {
    if (isCurrent() && (!snapshot || [401, 403, 404].includes(error.status))) throw error;
    // A temporary connection failure does not replace data already on screen.
  }
}

async function write(action, params) {
  const body = JSON.stringify({ projectId: project.id, action, ...params });
  if (body.length > 64000) throw new Error('This edit is too large to send.');
  ++editRevision;
  try {
    const result = await host.serviceRequest({ method: 'POST', path: '/edit', body });
    const data = JSON.parse(result.body);
    if (result.status >= 400 || data.ok !== true) throw new Error(data.error || 'GitHub did not confirm the edit. Refresh before retrying.');
    return data;
  } finally {
    ++editRevision;
  }
}

function openOnGitHub(url) {
  host.openUrl(url).catch(report);
}

const detailTrail = [];
let detailLinkRequest = 0;

function issueLinkKey(url) {
  if (!url) return null;
  try {
    const address = new URL(url);
    const path = address.pathname.replace(/\/$/, '');
    if (address.origin === 'https://github.com' && !address.username && !address.password &&
        /^\/[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+\/(?:issues|pull)\/[1-9]\d*$/.test(path)) {
      return path.toLowerCase();
    }
  } catch {
    return null;
  }
  return null;
}

async function followDetailLink(event, href) {
  event.preventDefault();
  const detail = $('detail');
  const request = ++detailLinkRequest;
  const url = new URL(href);
  const currentProject = project;
  if (!detail.open || !currentProject || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || url.hash || url.search) {
    openOnGitHub(href);
    return;
  }
  if (href.replace(/\/$/, '').toLowerCase() === currentProject.url.replace(/\/$/, '').toLowerCase()) {
    if (!detailMutation && !contentEdit) detail.close();
    return;
  }
  const key = issueLinkKey(href);
  if (!key) {
    openOnGitHub(href);
    return;
  }
  if (detailMutation || contentEdit) return;
  const current = commentItem;
  if (issueLinkKey(current?.content.url) === key) {
    detail.scrollTop = 0;
    return;
  }
  const generation = detailGeneration;
  let target = itemRows.find((item) => issueLinkKey(item.content?.url) === key);
  if (!target) {
    try {
      target = await get('/project-item-link', { projectId: currentProject.id, url: href });
    } catch {
      // An unavailable lookup should not leave the link unusable.
    }
  }
  if (!detail.open || detailGeneration !== generation || request !== detailLinkRequest || detailMutation || contentEdit) return;
  if (target?.id && target.content) {
    if (target.id === current?.id) return;
    if (current) detailTrail.push(current);
    void showDetail(target);
  } else {
    openOnGitHub(href);
  }
}

function showDescription(body, sourceUrl, toggleTask, description = $('detail-body')) {
  description.classList.toggle('muted', !body);
  if (!body) {
    description.textContent = 'No description.';
    return;
  }
  const tokens = markdown.parse(body, {});
  description.innerHTML = markdown.renderer.render(tokens, markdown.options, {});
  if (toggleTask) {
    const tasks = tokens.filter((token) => token.type === 'inline' &&
      token.children?.[0]?.content.startsWith('<input class="task-list-item-checkbox"'));
    const lines = body.split(/\r\n|\r|\n/);
    const checkboxes = [...description.querySelectorAll('input.task-list-item-checkbox')];
    if (checkboxes.length === tasks.length) {
      for (const [index, checkbox] of checkboxes.entries()) {
        const line = tasks[index].map?.[0];
        const marker = taskMarker(lines[line] ?? '');
        if (!marker || marker.checked !== checkbox.checked) continue;
        checkbox.disabled = false;
        checkbox.setAttribute('aria-label', lines[line].slice(marker.offset + 2).trim());
        checkbox.onchange = async () => {
          const checked = checkbox.checked;
          if (!await toggleTask(line, checked)) checkbox.checked = !checked;
        };
      }
    }
  }
  for (const link of description.querySelectorAll('a[href]')) {
    let url;
    try {
      url = new URL(link.getAttribute('href'), sourceUrl);
    } catch {
      link.removeAttribute('href');
      continue;
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
      link.removeAttribute('href');
      continue;
    }
    link.href = url.href;
    link.onclick = (event) => void followDetailLink(event, url.href);
  }
  for (const image of description.querySelectorAll('img[src]')) {
    try {
      const url = new URL(image.getAttribute('src'), sourceUrl);
      if (url.protocol === 'https:') image.src = url.href;
      else image.replaceWith(image.alt);
    } catch {
      image.replaceWith(image.alt);
    }
  }
}

let projectGeneration = 0;
let itemsGeneration = 0;
let detailGeneration = 0;
const projectGroups = new Map();
const projectGroupQueue = [];
let activeProjectGroups = 0;
let organizationsCursor = null;
const pinPrefix = 'project-pin:';
const pinnedProjects = new Set();
const pendingPins = new Set();
let pinsReady = false;
let openingControl;
let project;
let itemRows = [];
let itemCursor;
let totalCount;
let selectedView;
let openUrl;
let boardDrag;
let boardRenderDeferred = false;
const pendingBoardMoves = new Map();
let boardMoveRevision = 0;

function stopOpeningProject() {
  if (!openingControl) return;
  openingControl.removeAttribute('aria-busy');
  openingControl.querySelector('.opening-spinner')?.remove();
  openingControl = null;
}

function placeProjectRows(list, rows) {
  const wanted = new Set(rows);
  for (const row of [...list.children]) {
    if (!wanted.has(row)) row.remove();
  }
  for (const [index, row] of rows.entries()) {
    if (list.children[index] !== row) list.insertBefore(row, list.children[index] ?? null);
  }
}

function renderDirectory() {
  const pinned = [];
  for (const group of projectGroups.values()) {
    const rows = [];
    for (const [id, { row, pin, title }] of group.projects) {
      const isPinned = pinnedProjects.has(id);
      pin.title = isPinned ? 'Unpin project' : 'Pin project';
      pin.setAttribute('aria-label', `${pin.title}: ${title}`);
      pin.setAttribute('aria-pressed', String(isPinned));
      pin.disabled = !pinsReady || pendingPins.has(id);
      (isPinned ? pinned : rows).push(row);
    }
    placeProjectRows(group.list, rows);
    group.section.hidden = !rows.length && group.status.hidden;
  }
  placeProjectRows($('pinned-list'), pinned);
  $('pinned-projects').hidden = !pinned.length;
}

async function toggleProjectPin(id) {
  if (!pinsReady || pendingPins.has(id)) return;
  const focused = document.activeElement;
  const wasPinned = pinnedProjects.has(id);
  pendingPins.add(id);
  renderDirectory();
  try {
    if (wasPinned) {
      await host.storage.delete(pinPrefix + id);
      pinnedProjects.delete(id);
    } else {
      await host.storage.set(pinPrefix + id, true);
      pinnedProjects.add(id);
    }
    notice(wasPinned ? 'Project unpinned.' : 'Project pinned.');
  } catch (error) {
    notice(`Could not save pinned projects: ${error.message}`, true);
  } finally {
    pendingPins.delete(id);
    renderDirectory();
    if (document.activeElement === document.body) focused?.focus({ preventScroll: true });
  }
}

function projectDirectoryRow(project, owner) {
  const row = element('div', null, 'project-row');
  const button = element('button', null, 'quiet project-open');
  const copy = element('span', null, 'project-row-copy');
  copy.append(element('strong', project.title));
  copy.append(element('span', `${owner} / #${project.number}${project.closed ? ' · Closed' : ''}`, 'metadata'));
  if (project.shortDescription) copy.append(element('span', project.shortDescription, 'project-row-description'));
  const arrow = element('span', null, 'project-row-arrow opening-label');
  arrow.append(icon('chevronRight'));
  button.append(icon('project'), copy, arrow);
  button.onclick = () => void loadProject(project.url, false, button);
  const github = element('button', null, 'quiet icon-button project-native');
  github.title = 'Open on GitHub';
  github.setAttribute('aria-label', `Open on GitHub: ${project.title}`);
  github.append(icon('external'));
  github.onclick = () => openOnGitHub(project.url);
  const pin = element('button', null, 'quiet icon-button project-pin');
  pin.append(icon('pin'));
  pin.onclick = () => void toggleProjectPin(project.id);
  row.append(button, github, pin);
  return { row, pin, title: project.title, data: project, owner };
}

function enqueueProjectGroup(group) {
  projectGroupQueue.push(group);
  group.status.hidden = false;
  group.status.replaceChildren(spinner(), ' Loading projects…');
  group.section.hidden = false;
  if (activeProjectGroups >= 4) return;
  ++activeProjectGroups;
  void (async () => {
    try {
      while (projectGroupQueue.length) await loadProjectGroup(projectGroupQueue.shift());
    } finally {
      --activeProjectGroups;
    }
  })();
}

function addProjectGroup(owner, name) {
  if (projectGroups.has(owner)) return;
  const section = element('section', null, 'project-group');
  const heading = element('h2', name);
  if (owner) heading.title = owner;
  const list = element('div', null, 'project-list');
  const status = element('div', null, 'muted project-group-status');
  status.setAttribute('role', 'status');
  section.append(heading, list, status);
  $('project-groups').append(section);
  const group = { owner, section, list, status, projects: new Map(), cursor: null };
  projectGroups.set(owner, group);
  enqueueProjectGroup(group);
}

async function loadProjectGroup(group) {
  try {
    do {
      const cursor = group.cursor;
      await showCached((snapshot) => get('/projects', { owner: group.owner, cursor, snapshot }), (data) => {
        const previous = group.projects;
        if (!cursor) group.projects = new Map();
        for (const project of nodes(data)) {
          const old = previous.get(project.id);
          const unchanged = old?.owner === data.owner && JSON.stringify(old.data) === JSON.stringify(project);
          group.projects.set(project.id, unchanged ? old : projectDirectoryRow(project, data.owner));
        }
        group.cursor = next(data);
        if (group.projects.size) group.status.hidden = true;
        renderDirectory();
      }, () => true, { refresh: Boolean(cursor) });
    } while (group.cursor);
    group.status.textContent = 'No visible projects.';
    group.status.hidden = Boolean(group.owner || group.projects.size);
  } catch (error) {
    if ([401, 403, 404].includes(error.status)) {
      group.projects.clear();
      group.cursor = null;
    }
    const retry = element('button', 'Retry');
    retry.onclick = () => enqueueProjectGroup(group);
    group.status.replaceChildren(element('span', error.message), retry);
    group.status.hidden = false;
  }
  renderDirectory();
}

async function loadOrganizations() {
  const retry = $('retry-organizations');
  const feedback = $('organizations-feedback');
  retry.hidden = true;
  feedback.hidden = true;
  loading('organizations-loading', 'Loading organizations…');
  try {
    do {
      const data = await get('/organizations', { cursor: organizationsCursor });
      for (const org of nodes(data)) addProjectGroup(org.login, org.name || org.login);
      organizationsCursor = next(data);
    } while (organizationsCursor);
  } catch (error) {
    feedback.textContent = `Could not list all organizations: ${error.message}`;
    feedback.hidden = false;
    retry.hidden = false;
  } finally {
    loading('organizations-loading');
  }
}

async function loadPinnedProjects() {
  try {
    const keys = await host.storage.keys();
    for (const key of keys) if (key.startsWith(pinPrefix)) pinnedProjects.add(key.slice(pinPrefix.length));
    pinsReady = true;
    renderDirectory();
  } catch (error) {
    notice(`Could not load pinned projects: ${error.message}`, true);
  }
}

const statusField = () => nodes(project.fields).find((field) => field.name.toLowerCase() === 'status');
const fieldMap = (item) => new Map(nodes(item.fieldValues).filter((value) => value.field?.id).map((value) => [value.field.id, value]));

function format(value) {
  if (!value) return '';
  return value.text ?? value.name ?? value.title ?? value.date ?? value.number ?? value.milestone?.title ??
    value.repository?.nameWithOwner ?? [
      ...(value.options ?? []).map((option) => option.name),
      ...nodes(value.labels).map((label) => label.name),
      ...nodes(value.users).map((user) => user.login),
      ...nodes(value.pullRequests).map((pull) => `#${pull.number} ${pull.title}`),
      ...nodes(value.reviewers).map((reviewer) => reviewer.login ?? reviewer.name),
    ].filter(Boolean).join(', ');
}

function itemMeta(item) {
  const content = item.content;
  const kind = { ISSUE: 'Issue', PULL_REQUEST: 'Pull request', DRAFT_ISSUE: 'Draft', REDACTED: 'Restricted' };
  const fullRepo = content?.repository?.nameWithOwner;
  const label = content?.number ? [fullRepo?.split('/').at(-1), `#${content.number}`].filter(Boolean).join(' ') : kind[item.type];
  const meta = element('div', null, 'metadata item-meta');
  const state = content?.issueState ?? content?.pullState;
  const stateLabel = content?.status?.name ?? (content?.isDraft ? 'Draft' :
    ({ COMPLETED: 'Completed', NOT_PLANNED: 'Not planned', DUPLICATE: 'Duplicate' })[content?.stateReason] ??
    ({ OPEN: 'Open', CLOSED: 'Closed', MERGED: 'Merged' })[state] ?? kind[item.type]);
  let glyph;
  if (item.type === 'ISSUE') {
    glyph = issueStatusMark(content?.status ?? { category: { state, stateReason: content?.stateReason } });
  } else {
    glyph = icon(item.type === 'PULL_REQUEST' && !content?.isDraft ? 'pull' : 'draft');
    color(glyph, content?.isDraft ? 'gray' : ({ OPEN: 'green', MERGED: 'purple', CLOSED: 'red' })[state]);
  }
  const mark = element('span', null, 'item-state-mark');
  mark.title = stateLabel;
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', stateLabel);
  mark.append(glyph);
  const name = element('span', label, 'item-repo-label');
  if (fullRepo) name.title = `${fullRepo} #${content.number}`;
  meta.append(mark, name);
  if (item.isArchived) meta.append(element('span', 'Archived', 'badge'));
  return meta;
}

function itemHeading(item, avatars = null) {
  const title = item.content?.title ?? 'Restricted or unavailable item';
  const button = element('button', title, 'item-title quiet');
  button.disabled = !item.content;
  button.onclick = () => void showDetail(item);
  const cell = element('div', null, 'item-heading');
  const meta = itemMeta(item);
  if (avatars) {
    meta.append(avatars);
    avatars.onclick = () => button.click();
  }
  cell.append(meta, button);
  return cell;
}

const avatarRequests = new Map();
function resolveAvatar(url) {
  if (!avatarRequests.has(url)) {
    if (avatarRequests.size >= 96) avatarRequests.delete(avatarRequests.keys().next().value);
    const request = get('/avatar', { url }).then(({ src }) => src, () => {
      if (avatarRequests.get(url) === request) avatarRequests.delete(url);
      return null;
    });
    avatarRequests.set(url, request);
  }
  return avatarRequests.get(url);
}

function avatarChip(user) {
  const chip = element('span', user.login.slice(0, 1).toUpperCase(), 'assignee-avatar');
  chip.setAttribute('aria-hidden', 'true');
  if (user.avatarUrl?.startsWith('https://')) {
    const image = element('img');
    image.alt = '';
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.draggable = false;
    image.onerror = () => image.remove();
    void resolveAvatar(user.avatarUrl).then((src) => {
      if (!src || !chip.isConnected) return;
      image.src = src;
      chip.append(image);
    });
  }
  return chip;
}

function timeLabel(date) {
  if (!date) return null;
  const value = new Date(date);
  if (!Number.isFinite(value.getTime())) return null;
  const seconds = (value.getTime() - Date.now()) / 1000;
  const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
  const [unit, size] = units.find(([, length]) => Math.abs(seconds) >= length) ?? ['second', 1];
  const time = element('time', new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(Math.round(seconds / size), unit));
  time.dateTime = date;
  time.title = value.toLocaleString();
  return time;
}

function actorLine(container, actor, date, verb) {
  container.replaceChildren();
  const time = timeLabel(date);
  container.hidden = !actor?.login && !time;
  if (actor?.login) container.append(avatarChip(actor), element('strong', actor.login));
  if (time) container.append(element('span', actor?.login ? verb : `${verb[0].toUpperCase()}${verb.slice(1)}`), time);
}

function assigneeAvatars(item, values, field) {
  const connection = item.content?.assignees ?? values.get(field?.id)?.users;
  const users = nodes(connection);
  if (!users.length) return null;
  const stack = element('span', null, 'assignee-avatars');
  const visible = users.slice(0, 3);
  const remaining = Math.max(connection.totalCount ?? 0, users.length) - visible.length;
  const tooltip = [...users.map((user) => `@${user.login}`)];
  const unlisted = (connection.totalCount ?? users.length) - users.length;
  if (unlisted > 0) tooltip.push(`+${unlisted} more`);
  stack.title = `Assigned to ${tooltip.join(', ')}`;
  stack.setAttribute('role', 'img');
  stack.setAttribute('aria-label', stack.title);
  for (const user of visible) stack.append(avatarChip(user));
  if (remaining > 0) stack.append(element('span', `+${remaining}`, 'assignee-avatar assignee-overflow'));
  return stack;
}

function fieldDisplay(value, field, showLabel = false) {
  const text = format(value);
  if (text === '') return null;
  const display = element('span', String(text), value.optionId || showLabel ? 'field-badge' : 'field-text');
  if (value.optionId) color(display, value.color ?? field.options?.find((option) => option.id === value.optionId)?.color);
  display.title = `${field.name}: ${text}`;
  if (showLabel) display.setAttribute('aria-label', display.title);
  return display;
}

function emptyState(title, description) {
  const box = element('div', null, 'empty-state');
  box.append(icon('project'), element('strong', title), element('span', description, 'muted'));
  return box;
}

function canAddProjectItem() {
  return project.viewerCanUpdate === true && $('archive').value !== 'archived';
}

function addItemRow(label, column = null) {
  const key = JSON.stringify([project.id, selectedView?.id, $('layout').value, column?.fieldId, label]);
  const existing = $('items').querySelector(`[data-add-row="${CSS.escape(key)}"]`);
  if (existing) return existing;

  const form = element('form', null, 'add-item-row');
  form.dataset.addRow = key;
  const controls = element('div', null, 'add-item-controls');
  const input = element('input');
  input.required = true;
  input.maxLength = 2048;
  input.placeholder = 'Type a title or paste a link';
  input.setAttribute('aria-label', label);
  const add = element('button', null, 'quiet icon-button');
  add.title = label;
  add.setAttribute('aria-label', label);
  add.append(icon('plus'));
  const feedback = element('p', null, 'muted add-item-feedback');
  feedback.setAttribute('role', 'status');
  controls.append(add, input);
  form.append(controls, feedback);
  bindForm(form, async () => {
    const text = input.value.trim();
    if (!text || add.disabled) return;
    const link = /^https?:\/\//i.test(text);
    if (link && !issueLinkKey(text)) {
      feedback.textContent = 'Paste a GitHub issue or pull request URL.';
      return;
    }
    if (!link && text.length > 256) {
      feedback.textContent = 'Use a title of 256 characters or fewer.';
      return;
    }
    const activeProjectId = project.id;
    input.disabled = add.disabled = true;
    feedback.textContent = 'Adding…';
    try {
      const result = await write(link ? 'add-item' : 'draft', link ? { url: text } : { title: text, body: '' });
      let warning = '';
      if (column && result.item?.id) {
        try {
          await write('field', { projectId: activeProjectId, itemId: result.item.id, ...column });
        } catch (error) {
          warning = `Draft created, but its column couldn’t be set: ${error.message}`;
        }
      }
      input.value = '';
      feedback.textContent = link ? 'Added to the project.' : 'Draft created.';
      if (project?.id !== activeProjectId || $('project').hidden) return;
      void loadItems();
      if (result.item?.content && !$('detail').open) {
        void showDetail(result.item);
        if (warning) $('detail-feedback').textContent = warning;
      } else if (warning) feedback.textContent = warning;
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      input.disabled = add.disabled = false;
    }
  }, add);
  return form;
}

let draftMenuItem;

function draftMenuButton(item, board = false) {
  const button = element('button', null, 'quiet icon-button draft-menu-button');
  button.setAttribute('aria-label', `Actions for ${item.content.title}`);
  button.setAttribute('aria-controls', 'draft-item-menu');
  button.append(icon(board ? 'more' : 'chevronDown'));
  button.onclick = () => {
    const menu = $('draft-item-menu');
    draftMenuItem = item;
    menu.showPopover();
    const anchor = button.getBoundingClientRect();
    menu.style.left = `${Math.max(4, Math.min(anchor.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 4))}px`;
    menu.style.top = `${anchor.bottom + menu.offsetHeight + 8 <= window.innerHeight
      ? anchor.bottom + 4 : Math.max(4, anchor.top - menu.offsetHeight - 4)}px`;
  };
  return button;
}

function canConvertDraft(item) {
  return project.viewerCanUpdate === true && item.type === 'DRAFT_ISSUE' && !item.isArchived && Boolean(item.content);
}

function renderTable(fields, rows) {
  const wrap = element('div', null, 'table-wrap');
  const table = element('table');
  const headings = table.createTHead().insertRow();
  for (const name of ['Title', ...fields.map((field) => field.name)]) {
    const heading = element('th', name);
    heading.scope = 'col';
    headings.append(heading);
  }
  const body = table.createTBody();
  for (const item of rows) {
    const row = body.insertRow();
    const heading = itemHeading(item);
    if (canConvertDraft(item)) {
      const title = element('div', null, 'table-item-cell');
      title.append(draftMenuButton(item), heading);
      row.insertCell().append(title);
    } else {
      row.insertCell().append(heading);
    }
    const values = fieldMap(item);
    for (const field of fields) {
      const cell = row.insertCell();
      cell.append(fieldDisplay(values.get(field.id), field) ?? element('span', '—', 'muted'));
    }
  }
  if (canAddProjectItem()) {
    if (!rows.length && appliedFilter?.text) {
      const empty = body.insertRow().insertCell();
      empty.colSpan = fields.length + 1;
      empty.append(element('span', 'No matching items', 'muted'));
    }
    const cell = table.createTFoot().insertRow().insertCell();
    cell.colSpan = fields.length + 1;
    cell.append(addItemRow('Add item to table'));
  }
  wrap.append(table);
  return wrap;
}

function withBoardMove(item, move) {
  const previous = nodes(item.fieldValues).filter((value) => value.field?.id !== move.field.id);
  const option = move.option;
  if (option) previous.push({ field: move.field, name: option.name, optionId: option.id, color: option.color });
  return { ...item, fieldValues: { ...item.fieldValues, nodes: previous } };
}

function applyBoardMove(rows, itemId, move) {
  if (move.field) return rows.map((item) => item.id === itemId ? withBoardMove(item, move) : item);
  const index = rows.findIndex((item) => item.id === itemId);
  if (index < 0) return rows;
  const rest = rows.filter((item) => item.id !== itemId);
  const after = move.afterId === null ? -1 : rest.findIndex((item) => item.id === move.afterId);
  if (move.afterId !== null && after < 0) return rows;
  rest.splice(after + 1, 0, rows[index]);
  return rest;
}

async function moveBoardItem(itemId, move) {
  const projectId = project.id;
  const moves = pendingBoardMoves.get(projectId) ?? new Map();
  if (moves.has(itemId)) return;

  moves.set(itemId, move);
  pendingBoardMoves.set(projectId, moves);
  ++boardMoveRevision;
  renderItems();
  let saved = false;
  try {
    if (move.field) {
      await write('field', { itemId, fieldId: move.field.id, value: move.option ? { singleSelectOptionId: move.option.id } : null });
    } else {
      await write('position', { itemId, afterId: move.afterId });
    }
    saved = true;
  } catch (error) {
    if (project?.id === projectId && !$('project').hidden) {
      notice(`The move was not confirmed: ${error.message}`, true);
    }
  } finally {
    ++boardMoveRevision;
    moves.delete(itemId);
    if (!moves.size) pendingBoardMoves.delete(projectId);
    if (project?.id === projectId && !$('project').hidden) {
      if (saved) itemRows = applyBoardMove(itemRows, itemId, move);
      if (boardDrag) boardRenderDeferred = true;
      else renderItems();
      // Recheck filter membership against GitHub without clearing the board.
      if (!moves.size && appliedFilter?.text) void reconcileFilteredItems();
    }
  }
}

function boardInsertion(cards, group, itemId, pointerY, rows) {
  const otherCards = [...cards.children].filter((card) => card.dataset.itemId && card.dataset.itemId !== itemId);
  if (!otherCards.length) return null;
  const before = otherCards.find((card) => {
    const rect = card.getBoundingClientRect();
    return pointerY < rect.top + rect.height / 2;
  });
  const current = group.items.findIndex((item) => item.id === itemId);
  const destination = before ? otherCards.indexOf(before) : otherCards.length;
  if (current === destination) return null;

  // GitHub's position mutation takes a predecessor in the project, not in this column.
  const remaining = rows.filter((item) => item.id !== itemId);
  const target = before ?? otherCards.at(-1);
  const index = remaining.findIndex((item) => item.id === target.dataset.itemId);
  return { target, before: Boolean(before), afterId: remaining[before ? index - 1 : index]?.id ?? null };
}

function renderBoard(fields, rows, pending) {
  const allFields = nodes(project.fields);
  const groupField = allFields.find((field) => field.id === $('group').value);
  const assigneesField = allFields.find((field) => field.dataType === 'ASSIGNEES');
  const groups = new Map((groupField?.options ?? []).map((option) => [option.id, { ...option, items: [] }]));
  for (const item of rows) {
    const value = groupField ? fieldMap(item).get(groupField.id) : null;
    const text = String(format(value));
    const key = value?.optionId || `group:${text}`;
    const name = groupField ? text || `No ${groupField.name}` : 'Items';
    if (!groups.has(key)) groups.set(key, { name, color: value?.color, items: [] });
    groups.get(key).items.push(item);
  }
  if (!groups.size && canAddProjectItem()) groups.set('group:', { name: 'Items', items: [] });
  const board = element('div', null, 'board');
  const canReorder = project.viewerCanUpdate === true && appliedFilter?.archive === 'active' &&
    ![...(pending?.values() ?? [])].some((move) => !move.field);
  const canMove = project.viewerCanUpdate === true && groupField?.dataType === 'SINGLE_SELECT';
  const clearDrop = () => {
    for (const target of board.querySelectorAll('.drop-target, .drop-before, .drop-after')) {
      target.classList.remove('drop-target', 'drop-before', 'drop-after');
    }
  };
  for (const [groupKey, group] of groups) {
    const column = element('section', null, 'column');
    const cards = element('div', null, 'column-cards');
    color(column, group.color);
    const acceptsStatus = canMove && (group.id || group.name === `No ${groupField.name}`);
    if (acceptsStatus || canReorder) {
      column.ondragover = (event) => {
        if (!boardDrag) return;
        clearDrop();
        if (boardDrag.groupKey === groupKey) {
          if (!canReorder) return;
          const insertion = boardInsertion(cards, group, boardDrag.itemId, event.clientY, rows);
          if (!insertion) return;
          insertion.target.classList.add(insertion.before ? 'drop-before' : 'drop-after');
        } else {
          if (!acceptsStatus) return;
          column.classList.add('drop-target');
        }
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      };
      column.ondragleave = (event) => {
        if (!column.contains(event.relatedTarget)) clearDrop();
      };
      column.ondrop = (event) => {
        clearDrop();
        if (!boardDrag) return;
        const { itemId, groupKey: source } = boardDrag;
        let move;
        if (source === groupKey && canReorder) {
          const insertion = boardInsertion(cards, group, itemId, event.clientY, rows);
          if (insertion) move = { afterId: insertion.afterId };
        } else if (source !== groupKey && acceptsStatus) {
          move = { field: groupField, option: group.id ? group : null };
        }
        if (!move) return;
        event.preventDefault();
        boardDrag = null;
        void moveBoardItem(itemId, move);
      };
    }
    const header = element('header', null, 'column-header');
    const heading = element('div', null, 'column-heading');
    const dot = element('span', null, 'status-dot');
    dot.setAttribute('aria-hidden', 'true');
    heading.append(dot, element('h3', group.name), element('span', String(group.items.length), 'column-count'));
    header.append(heading);
    if (group.description) header.append(element('p', group.description, 'column-description'));
    for (const item of group.items) {
      const card = element('article', null, 'card');
      card.dataset.itemId = item.id;
      if (item.content) card.classList.add('interactive-card');
      const values = fieldMap(item);
      const avatars = assigneeAvatars(item, values, assigneesField);
      card.append(itemHeading(item, avatars));
      if (canConvertDraft(item) && !pending?.has(item.id)) card.querySelector('.item-meta').append(draftMenuButton(item, true));
      if (pending?.has(item.id)) {
        card.querySelector('.item-title').disabled = true;
        const syncing = element('span', null, 'card-sync loading');
        syncing.append(spinner(), element('span', 'Syncing…'));
        card.querySelector('.item-meta').append(syncing);
      } else if ((canMove || canReorder) && item.content && !item.isArchived) {
        card.draggable = true;
        card.ondragstart = (event) => {
          boardDrag = { itemId: item.id, groupKey };
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', item.content.title);
          card.classList.add('dragging');
        };
        card.ondragend = () => {
          boardDrag = null;
          card.classList.remove('dragging');
          clearDrop();
          if (boardRenderDeferred && board.isConnected) renderItems();
        };
      }
      const properties = element('div', null, 'card-fields');
      for (const field of fields) {
        if (field.id === groupField?.id || (avatars && field.id === assigneesField?.id)) continue;
        const display = fieldDisplay(values.get(field.id), field, true);
        if (display) {
          display.prepend(element('span', `${field.name} `, 'field-label'));
          properties.append(display);
        }
      }
      if (properties.childElementCount) card.append(properties);
      cards.append(card);
    }
    if (!group.items.length) cards.append(element('p', 'No items', 'column-empty'));
    column.append(header, cards);
    if (canAddProjectItem()) {
      const field = groupField?.dataType === 'SINGLE_SELECT' && (group.id || groupKey === 'group:');
      const assignment = field ? {
        fieldId: groupField.id, value: group.id ? { singleSelectOptionId: group.id } : null,
      } : null;
      column.append(addItemRow(`Add item to ${group.name}`, assignment));
    }
    board.append(column);
  }
  return board;
}

function renderItems() {
  $('draft-item-menu').hidePopover();
  boardRenderDeferred = false;
  const allFields = nodes(project.fields).filter((field) => field.name !== 'Title');
  const chosenFields = new Set(nodes(selectedView?.fields).map((field) => field.id));
  let fields = chosenFields.size ? allFields.filter((field) => chosenFields.has(field.id)) : allFields;
  if (chosenFields.size && !next(selectedView.fields)) {
    fields = [...chosenFields].map((id) => fields.find((field) => field.id === id)).filter(Boolean);
  }
  const isBoard = $('layout').value === 'board';
  const pending = pendingBoardMoves.get(project.id);
  let rows = itemRows;
  if (pending) for (const [itemId, move] of pending) rows = applyBoardMove(rows, itemId, move);
  const items = $('items');
  const previousBoard = items.querySelector('.board');
  const horizontalPosition = previousBoard?.scrollLeft ?? 0;
  const verticalPosition = window.scrollY;
  const focusedItemId = document.activeElement?.closest('.card')?.dataset.itemId;
  const focusedAddInput = document.activeElement?.closest('.add-item-row') ? document.activeElement : null;
  $('group-control').hidden = !isBoard;
  const hasGroups = isBoard && nodes(project.fields).find((field) => field.id === $('group').value)?.options?.length;
  items.replaceChildren(rows.length || hasGroups || canAddProjectItem()
    ? isBoard ? renderBoard(fields, rows, pending) : renderTable(fields, rows)
    : emptyState('No matching items', 'Try another view or change your filter.'));
  const board = items.querySelector('.board');
  if (focusedAddInput?.isConnected) focusedAddInput.focus({ preventScroll: true });
  if (board && previousBoard) {
    board.scrollLeft = horizontalPosition;
    window.scrollTo(window.scrollX, verticalPosition);
    if (focusedItemId) {
      const card = [...board.querySelectorAll('.card')].find((entry) => entry.dataset.itemId === focusedItemId);
      card?.querySelector('.item-title')?.focus({ preventScroll: true });
    }
  }
  const layoutNote = selectedView?.layout === 'ROADMAP_LAYOUT' ? ' · Roadmap dates shown in the selected layout' : '';
  const count = itemRows.length === totalCount ? totalCount : `${itemRows.length} of ${totalCount}`;
  $('count').textContent = `${count} ${totalCount === 1 ? 'item' : 'items'}${layoutNote}`;
  $('more-items').hidden = !itemCursor;
}

function showViews() {
  const views = nodes(project.views);
  $('view').hidden = !views.length;
  $('view').replaceChildren(...views.map((view) => {
    const button = element('button', null, 'view-tab');
    const layoutIcon = { TABLE_LAYOUT: 'table', BOARD_LAYOUT: 'project', ROADMAP_LAYOUT: 'roadmap' };
    button.dataset.viewId = view.id;
    button.append(icon(layoutIcon[view.layout] ?? 'table'), element('span', view.name));
    button.onclick = () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      useView(view);
      clearViewItems();
      void loadItems();
    };
    return button;
  }));
  markSelectedView();
  $('more-views').hidden = !next(project.views);
}

function markSelectedView() {
  for (const button of $('view').children) {
    button.setAttribute('aria-pressed', String(button.dataset.viewId === selectedView?.id));
  }
}

function viewLayout(view) {
  return view?.layout === 'BOARD_LAYOUT' ? 'board' : 'table';
}

function viewColumn(view, projectData) {
  if (view?.layout === 'BOARD_LAYOUT' && view.verticalGroupByFields) {
    return nodes(view.verticalGroupByFields)[0]?.id ?? '';
  }
  return nodes(view?.groupByFields)[0]?.id ??
    nodes(projectData.fields).find((field) => field.name.toLowerCase() === 'status')?.id ?? '';
}

function useView(view) {
  clearTimeout(filterTimer);
  selectedView = view;
  markSelectedView();
  $('view-options').open = false;
  $('layout').value = viewLayout(view);
  $('filter').value = view?.filter ?? '';
  updateClearFilter();
  const fields = nodes(project.fields).filter((field) => field.name !== 'Title');
  const groupId = viewColumn(view, project);
  setOptions($('group'), [['', 'None'], ...fields.map((field) => [field.id, field.name])], groupId);
}

async function fetchViews(projectData, targetNumber = null, snapshot) {
  let viewsAfter = next(projectData.views);
  while (viewsAfter) {
    const page = await get('/project', { url: projectData.url, viewsAfter, snapshot });
    if (!page) return false;
    const { views } = page;
    projectData.views = { ...views, nodes: appendUnique(nodes(projectData.views), nodes(views)) };
    if (!targetNumber || nodes(views).some((view) => view.number === targetNumber)) return true;
    viewsAfter = next(views);
  }
  return true;
}

async function loadProject(url, refresh = false, trigger = null) {
  clearTimeout(filterTimer);
  const generation = ++projectGeneration;
  ++itemsGeneration;
  itemsLoading = false;
  loading('items-loading');
  stopOpeningProject();
  const sameProject = openUrl === url && !$('project').hidden;
  const previousView = sameProject ? selectedView : undefined;
  const previousColumn = sameProject ? viewColumn(previousView, project) : '';
  const previousOptions = sameProject ? {
    layout: $('layout').value, group: $('group').value, archive: $('archive').value, filter: $('filter').value,
  } : null;
  const targetView = previousView?.number ?? Number(/\/views\/(\d+)/.exec(url)?.[1]);
  $('refresh').disabled = true;
  notice();
  if (trigger) {
    openingControl = trigger;
    trigger.setAttribute('aria-busy', 'true');
    const feedback = spinner();
    feedback.classList.add('opening-spinner');
    trigger.append(feedback);
  } else {
    loading('project-loading', 'Loading project…');
  }
  let viewGeneration = itemsGeneration;
  const isCurrent = () => generation === projectGeneration && viewGeneration === itemsGeneration;
  let displayedQuery;
  try {
    await showCached(async (snapshot) => {
    const data = await get('/project', { url, snapshot });
    if (!data) return null;
    while (next(data.fields)) {
      const page = await get('/project', { url, fieldsAfter: next(data.fields), snapshot });
      if (!page || !isCurrent()) return null;
      const { fields } = page;
      data.fields = { ...fields, nodes: appendUnique(nodes(data.fields), nodes(fields)) };
    }
    if (targetView && !nodes(data.views).some((view) => view.number === targetView) &&
        !await fetchViews(data, targetView, snapshot)) return null;
    return data;
    }, (data) => {
    project = data;
    openUrl = url;
    const source = new URL(data.url).pathname.split('/');
    $('project-ref').textContent = `${source[2]} / #${data.number}`;
    $('title').textContent = data.title;
    $('project-closed').hidden = !data.closed;
    $('access-badge').hidden = data.viewerCanUpdate === true;
    $('description').textContent = data.shortDescription ?? '';
    $('description').hidden = !data.shortDescription;
    actorLine($('project-credit'), data.creator, data.createdAt, 'created');
    $('archive').value = 'active';
    $('more-items').disabled = false;
    $('more-views').disabled = false;
    $('directory').hidden = true;
    $('project').hidden = false;
    const views = nodes(project.views);
    const requestedView = views.find((view) => view.number === targetView);
    selectedView = requestedView ?? views[0];
    showViews();
    useView(selectedView);
    if (previousOptions && previousView?.id === selectedView?.id) {
      if (previousOptions.layout !== viewLayout(previousView)) $('layout').value = previousOptions.layout;
      if (previousOptions.group !== previousColumn &&
          [...$('group').options].some((option) => option.value === previousOptions.group)) {
        $('group').value = previousOptions.group;
      }
      $('archive').value = previousOptions.archive;
      if (previousOptions.filter !== (previousView?.filter ?? '')) $('filter').value = previousOptions.filter;
    }
    updateClearFilter();
    const query = { text: $('filter').value.trim(), archive: $('archive').value };
    const filtered = query.text || query.archive !== 'active';
    if (!filtered) {
      appliedFilter = { text: '', archive: 'active' };
      setItems(data.items, false, true);
    } else if (displayedQuery?.text !== query.text || displayedQuery?.archive !== query.archive) {
      if (!sameProject || appliedFilter?.text !== query.text || appliedFilter?.archive !== query.archive) clearViewItems();
      void loadItems(null, refresh);
      viewGeneration = itemsGeneration;
    } else if (boardDrag) {
      boardRenderDeferred = true;
    } else {
      renderItems();
    }
    displayedQuery = query;
    if (!filtered) notice(targetView && !requestedView ? 'The requested saved view is unavailable.' : '');
    stopOpeningProject();
    loading('project-loading');
    }, isCurrent, { refresh });
  } catch (error) {
    if (isCurrent()) {
      if ([401, 403, 404].includes(error.status) && openUrl === url) {
        $('project').hidden = true;
        $('directory').hidden = false;
        project = undefined;
        ++itemsGeneration;
        itemsLoading = false;
        loading('items-loading');
      }
      report(error);
    }
  } finally {
    if (generation === projectGeneration) {
      $('refresh').disabled = false;
      stopOpeningProject();
      loading('project-loading');
    }
  }
}

function clearViewItems() {
  itemRows = [];
  itemCursor = null;
  totalCount = 0;
  appliedFilter = null;
  $('items').replaceChildren();
  $('count').textContent = '';
  $('more-items').hidden = true;
  $('group-control').hidden = $('layout').value !== 'board';
}

function setItems(items, append = false, deferForDrag = false) {
  itemRows = append ? appendUnique(itemRows, nodes(items)) : nodes(items);
  itemCursor = next(items);
  totalCount = items.totalCount;
  if (deferForDrag && boardDrag) boardRenderDeferred = true;
  else renderItems();
}

let appliedFilter = null;
let itemsLoading = false;
let filterTimer;

function updateClearFilter() {
  $('clear-filter').hidden = !$('filter').value;
}

function applyProjectFilter() {
  clearTimeout(filterTimer);
  if (itemsLoading || appliedFilter?.text !== $('filter').value.trim()) void loadItems();
}
async function reconcileFilteredItems() {
  if (itemsLoading) return;
  const activeProject = project;
  const query = appliedFilter;
  const generation = itemsGeneration;
  const revision = boardMoveRevision;
  const loadedCount = itemRows.length;
  const isCurrent = () => generation === itemsGeneration && revision === boardMoveRevision &&
    activeProject === project && !$('project').hidden;
  try {
    let rows = [];
    let cursor = null;
    let result;
    do {
      const data = await get('/project', { url: activeProject.url, cursor, filter: query.text, archive: query.archive });
      if (!isCurrent()) return;
      result = data.items;
      rows = appendUnique(rows, nodes(result));
      cursor = next(result);
    } while (cursor && rows.length < loadedCount);
    setItems({ ...result, nodes: rows }, false, true);
  } catch (error) {
    if (isCurrent() && $('feedback').dataset.error !== 'true') {
      notice(`The board couldn't refresh its filter: ${error.message}`, true);
    }
  }
}

async function loadItems(cursor = null, refresh = false) {
  const generation = ++itemsGeneration;
  itemsLoading = true;
  $('more-items').disabled = true;
  const filter = cursor ? appliedFilter?.text ?? '' : $('filter').value.trim();
  const archive = cursor ? appliedFilter?.archive ?? 'active' : $('archive').value;
  notice();
  loading('items-loading', 'Loading items…');
  try {
    const url = project.url;
    await showCached((snapshot) => get('/project', { url, cursor, filter, archive, snapshot }), (data) => {
      appliedFilter = { text: filter, archive };
      setItems(data.items, Boolean(cursor), true);
      loading('items-loading');
      notice();
    }, () => generation === itemsGeneration, { refresh: refresh || Boolean(cursor) });
  } catch (error) {
    if (generation === itemsGeneration) {
      if ([401, 403, 404].includes(error.status)) setItems({ nodes: [], totalCount: 0 });
      report(error);
    }
  } finally {
    if (generation === itemsGeneration) {
      itemsLoading = false;
      $('more-items').disabled = false;
      loading('items-loading');
    }
  }
}

const fieldEditors = {
  TEXT: ['text', 'text'], NUMBER: ['number', 'number'], DATE: ['date', 'date'],
  SINGLE_SELECT: ['singleSelectOptionId'], MULTI_SELECT: ['multiSelectOptionIds'], ITERATION: ['iterationId'],
};

function editField(field, value, item) {
  const [key, type] = fieldEditors[field.dataType];
  const control = element(type ? 'input' : 'select');
  control.setAttribute('aria-label', field.name);
  if (type) {
    control.type = type;
    if (type === 'number') control.step = 'any';
    if (type === 'text') control.maxLength = 10000;
    control.value = value?.[key] ?? '';
  } else {
    const options = field.options ?? field.multiSelectOptions ??
      [...(field.configuration?.iterations ?? []), ...(field.configuration?.completedIterations ?? [])];
    const multiple = key === 'multiSelectOptionIds';
    control.multiple = multiple;
    setOptions(control, [...(multiple ? [] : [['', 'No value']]), ...options.map((option) => [option.id, option.name ?? option.title])],
      multiple ? undefined : value?.optionId ?? value?.iterationId ?? '');
    if (multiple) {
      const selected = new Set((value?.options ?? []).map((option) => option.id));
      for (const option of control.options) option.selected = selected.has(option.value);
    }
  }
  const form = element('form', null, 'field-editor');
  const save = element('button', 'Save');
  if (control instanceof HTMLSelectElement && !control.multiple) {
    const wrapper = element('span', null, 'field-select');
    wrapper.append(control);
    form.append(wrapper, save);
  } else {
    form.append(control, save);
  }
  bindForm(form, async () => {
    if (control.validity.badInput) return;
    const input = control.multiple
      ? [...control.selectedOptions].map((option) => option.value)
      : control.value === '' ? null : type === 'number' ? control.valueAsNumber : control.value;
    const nextValue = input === null || (Array.isArray(input) && !input.length) ? null : { [key]: input };
    await detailWrite('field', { itemId: item.id, fieldId: field.id, value: nextValue });
  });
  return form;
}

let detailMutation = false;
function propertyValue(field, values, total = values.length) {
  const display = element('div', null, field === 'assignees' ? 'issue-people' : field === 'labels' ? 'issue-labels' : '');
  for (const value of values) {
    if (field === 'assignees') {
      const person = element('span', null, 'actor-line');
      person.append(avatarChip(value), element('strong', value.login));
      display.append(person);
    } else if (field === 'labels') {
      const chip = element('span', value.name, 'issue-label badge');
      if (/^[a-f0-9]{6}$/i.test(value.color ?? '')) chip.style.setProperty('--label-color', `#${value.color}`);
      display.append(chip);
    } else {
      display.append(element('span', value.name ?? value.title));
    }
  }
  const empty = { assignees: 'No assignees', labels: 'No labels', 'issue-type': 'No type', milestone: 'No milestone' }[field];
  if (!values.length) display.append(element('span', empty, 'muted'));
  if (total > values.length) display.append(element('span', `+${total - values.length} more`, 'muted'));
  return display;
}

function editProperty(item, field, title, current, total) {
  const editor = element('details', null, 'issue-property-editor');
  const summary = element('summary');
  const heading = element('h3', title);
  heading.append(icon('gear'));
  summary.append(heading);
  summary.setAttribute('aria-label', `Edit ${title}`);
  const panel = element('div', null, 'issue-property-picker');
  const display = propertyValue(field, current, total);
  const form = element('form', null, 'property-search');
  const search = element('input');
  search.type = 'search';
  search.placeholder = field === 'assignees' ? 'GitHub username' : 'Filter labels';
  search.setAttribute('aria-label', `Find ${title.toLowerCase()}`);
  form.append(search, element('button', 'Search'));
  const choices = element('div', null, 'property-choices');
  const status = element('p', null, 'muted');
  status.setAttribute('role', 'status');
  const more = element('button', 'Load more');
  more.hidden = true;
  const save = element('button', `Save ${title.toLowerCase()}`);
  const multiple = field === 'assignees' || field === 'labels';
  const confirmed = new Map(current.map((value) => [value.id, value]));
  let selected = new Map(confirmed);
  let candidates = [];
  let cursor = null;
  let query = '';
  let request = 0;
  let loaded = false;
  const render = () => {
    const values = appendUnique([...confirmed.values(), ...selected.values()], candidates);
    if (!multiple) values.unshift({ id: null, name: `No ${title.toLowerCase()}` });
    choices.replaceChildren(...values.map((value) => {
      const label = element('label', null, 'property-choice');
      const input = element('input');
      input.type = multiple ? 'checkbox' : 'radio';
      input.name = field;
      input.checked = value.id === null ? !selected.size : selected.has(value.id);
      input.onchange = () => {
        if (!multiple) selected.clear();
        if (input.checked && value.id !== null) selected.set(value.id, value);
        else selected.delete(value.id);
      };
      label.append(input);
      if (field === 'assignees') label.append(avatarChip(value));
      const name = value.login && value.name && value.name !== value.login ? `${value.login} · ${value.name}`
        : value.login ?? value.name ?? value.title;
      label.append(element('span', name));
      return label;
    }));
  };
  async function load(append = false) {
    const generation = ++request;
    if (!append) query = search.value.trim();
    status.textContent = 'Loading options…';
    more.disabled = true;
    save.disabled = true;
    try {
      const data = await get(field === 'assignees' ? '/assignees' : '/metadata', {
        projectId: project.id, itemId: item.id, field, search: query, cursor: append ? cursor : null,
      });
      if (generation !== request) return;
      candidates = append ? appendUnique(candidates, nodes(data)) : nodes(data);
      cursor = next(data);
      more.hidden = !cursor;
      render();
      status.textContent = candidates.length ? '' : 'No matching options.';
      loaded = true;
    } catch (error) {
      if (generation === request) status.textContent = error.message;
    } finally {
      if (generation === request) {
        more.disabled = false;
        save.disabled = false;
      }
    }
  }
  render();
  bindForm(form, () => load());
  more.onclick = () => void load(true);
  save.onclick = async () => {
    const submitted = new Map(selected);
    const ids = [...submitted.keys()];
    const params = field === 'assignees' ? { assigneeIds: ids } : field === 'labels' ? {
      addIds: ids.filter((id) => !confirmed.has(id)),
      removeIds: [...confirmed.keys()].filter((id) => !submitted.has(id)),
    } : { value: ids[0] ?? null };
    if (!await detailWrite(field, { itemId: item.id, ...params }, false, status)) return;
    total += submitted.size - confirmed.size;
    confirmed.clear();
    for (const [id, value] of submitted) confirmed.set(id, value);
    display.replaceChildren(propertyValue(field, [...confirmed.values()], total));
    editor.open = false;
    summary.focus();
  };
  editor.ontoggle = () => {
    if (!editor.open) return;
    selected = new Map(confirmed);
    status.textContent = '';
    render();
    if (!loaded) void load();
  };
  if (multiple) panel.append(form);
  panel.append(choices, more, save, status);
  editor.append(summary, panel);
  const section = element('section', null, 'issue-side-section');
  section.append(editor, display);
  return section;
}

async function detailWrite(action, params, close = false, message) {
  if (detailMutation) return false;
  detailMutation = true;
  const feedback = $('detail-feedback');
  if (message) message.textContent = '';
  const controls = [...$('detail').querySelectorAll('button, input, select')].filter((control) => !control.disabled);
  for (const control of controls) control.disabled = true;
  feedback.textContent = 'Saving…';
  try {
    await write(action, params);
    feedback.textContent = 'Saved on GitHub.';
    if (close) $('detail').close();
    if (action !== 'task') await loadItems();
    return true;
  } catch (error) {
    (message ?? feedback).textContent = error.message;
    if (message) feedback.textContent = '';
    return false;
  } finally {
    detailMutation = false;
    for (const control of controls) control.disabled = false;
  }
}

let draftConversion;

function updateConversionScope(conversion, search) {
  if (!search) conversion.searchAll = false;
  const button = $('convert-scope');
  button.hidden = !search || /^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(search);
  button.textContent = conversion.searchAll ? 'Search my repositories' : 'Search all GitHub';
}

async function loadConversionRepositories(conversion, cursor = null) {
  const search = $('convert-search').value.trim();
  updateConversionScope(conversion, search);
  const request = ++conversion.request;
  const choices = $('convert-repositories');
  const more = $('convert-more');
  const feedback = $('convert-feedback');
  if (!cursor) {
    conversion.repositoryId = null;
    conversion.shown.clear();
    $('submit-conversion').disabled = true;
    choices.replaceChildren();
  }
  more.hidden = true;
  feedback.textContent = 'Loading repositories…';
  try {
    const data = await get('/conversion-repositories', {
      projectId: conversion.projectId, search, cursor, scope: conversion.searchAll ? 'all' : undefined,
    });
    if (draftConversion !== conversion || request !== conversion.request) return;
    for (const repo of nodes(data)) {
      if (conversion.shown.has(repo.id)) continue;
      conversion.shown.add(repo.id);
      const row = element('label', null, 'convert-repository');
      const radio = element('input');
      radio.type = 'radio';
      radio.name = 'repository';
      radio.onchange = () => {
        conversion.repositoryId = repo.id;
        $('submit-conversion').disabled = false;
      };
      row.append(radio, icon('repo'), element('span', repo.nameWithOwner));
      choices.append(row);
    }
    const after = next(data);
    more.hidden = !after;
    more.onclick = () => void loadConversionRepositories(conversion, after);
    feedback.textContent = choices.childElementCount ? '' : !$('convert-scope').hidden && !conversion.searchAll
      ? 'No matches in the project, your account, or your organizations.'
      : search ? 'No matching repositories where you can create issues.' : 'Search for a repository where you can create issues.';
  } catch (error) {
    if (draftConversion === conversion && request === conversion.request) feedback.textContent = error.message;
  }
}

function openDraftConversion(item) {
  if (!canConvertDraft(item) || detailMutation || contentEdit || draftConversion) return;
  $('draft-item-menu').hidePopover();
  $('item-actions').open = false;
  const conversion = { itemId: item.id, projectId: project.id, repositoryId: null, request: 0, shown: new Set(), searchAll: false };
  draftConversion = conversion;
  $('convert-description').textContent = `Choose a repository for “${item.content.title}”. The issue will stay in this project.`;
  $('convert-search').value = '';
  $('convert-draft-dialog').showModal();
  void loadConversionRepositories(conversion);
}

async function submitDraftConversion() {
  if (!draftConversion?.repositoryId || detailMutation) return;
  const { itemId, projectId, repositoryId } = draftConversion;
  detailMutation = true;
  const controls = [...$('convert-form').querySelectorAll('input, button')].filter((control) => !control.disabled);
  for (const control of controls) control.disabled = true;
  const feedback = $('convert-feedback');
  feedback.textContent = 'Converting…';
  try {
    const { item } = await write('convert-draft', { itemId, projectId, repositoryId });
    $('convert-draft-dialog').close();
    void loadItems();
    void showDetail(item);
    $('detail-feedback').textContent = `Converted to issue #${item.content.number}.`;
  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    detailMutation = false;
    for (const control of controls) control.disabled = false;
  }
}

function issueTitle(item, title = item.content.title) {
  const heading = $('detail-title');
  heading.textContent = title;
  if (item.content.number) {
    heading.append(' ', timelineLink(`#${item.content.number}`, item.content.url));
    heading.lastElementChild.className = 'issue-number';
  }
}

function issueStatusMark(status) {
  const key = status.category?.key;
  const reason = status.category?.stateReason;
  const glyph = reason === 'DUPLICATE' || reason === 'NOT_PLANNED' ? 'skipped'
    : key === 'started' && /^in review$/i.test(status.name ?? '') ? 'review'
    : ({ planned: 'planned', started: 'started', completed: 'completed' })[key] ??
      (status.category?.state === 'CLOSED' ? 'completed' : 'issue');
  const mark = icon(glyph);
  color(mark, glyph === 'skipped' ? 'gray' : status.category?.state === 'CLOSED' ? 'purple' : 'green');
  return mark;
}

function issueStatusMenu(item, content, chip) {
  const options = nodes(content?.repository?.planningStatuses);
  if (!options.length || content.viewerCanSetStatus !== true) return chip;
  const menu = element('details', null, 'issue-status-menu');
  const summary = element('summary', null, chip.className);
  summary.dataset.color = chip.dataset.color;
  summary.setAttribute('aria-label', `Change issue status: ${chip.textContent}`);
  const chevron = icon('chevronDown');
  chevron.classList.add('issue-status-chevron');
  summary.append(...chip.childNodes, chevron);
  const picker = element('div', null, 'issue-status-options');
  const feedback = element('p', null, 'muted');
  feedback.setAttribute('role', 'status');
  const duplicate = element('form', null, 'issue-duplicate-form');
  duplicate.hidden = true;
  const original = element('input');
  original.type = 'url';
  original.required = true;
  original.placeholder = 'URL of the original issue';
  original.setAttribute('aria-label', 'Original GitHub issue URL');
  duplicate.append(original, element('button', 'Mark as duplicate'));
  let duplicateStatus;
  const save = async (status, duplicateUrl) => {
    if (detailMutation) return;
    detailMutation = true;
    feedback.textContent = 'Saving…';
    const controls = [...picker.querySelectorAll('button, input')];
    for (const control of controls) control.disabled = true;
    try {
      const result = await write('issue-status', { itemId: item.id, statusId: status.id, duplicateUrl });
      Object.assign(content, result.issue);
      Object.assign(item.content, { status: content.status, issueState: content.issueState });
      issueMeta(item, content);
      updateCommentButton();
      $('detail-meta').querySelector('summary')?.focus();
      await loadItems();
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      detailMutation = false;
      for (const control of controls) control.disabled = false;
    }
  };
  bindForm(duplicate, () => save(duplicateStatus, original.value.trim()));
  for (const status of options) {
    const selected = status.id === content.status?.id;
    const option = element('button', null, 'quiet issue-status-option');
    option.setAttribute('aria-pressed', String(selected));
    option.append(element('span', selected ? '✓' : '', 'issue-status-check'), issueStatusMark(status), element('span', status.name));
    option.onclick = () => {
      if (selected) {
        menu.open = false;
      } else if (status.category?.stateReason === 'DUPLICATE') {
        duplicateStatus = status;
        duplicate.hidden = false;
        original.focus();
      } else {
        duplicate.hidden = true;
        void save(status);
      }
    };
    picker.append(option);
  }
  picker.append(duplicate, feedback);
  menu.append(summary, picker);
  menu.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open || detailMutation) return;
    event.preventDefault();
    event.stopPropagation();
    menu.open = false;
    summary.focus();
  });
  return menu;
}

function issueMeta(item, content) {
  const meta = $('detail-meta');
  meta.replaceChildren();
  const draft = item.type === 'DRAFT_ISSUE' || item.content.isDraft;
  const state = content?.issueState ?? item.content.issueState ?? item.content.pullState;
  const planning = item.type === 'ISSUE' ? (content ? content.status : item.content.status) : null;
  const stateReason = content?.stateReason ?? item.content.stateReason;
  const label = planning?.name ?? (draft ? 'Draft' : state === 'CLOSED' && stateReason === 'NOT_PLANNED' ? 'Not planned'
    : ({ OPEN: 'Open', CLOSED: 'Closed', MERGED: 'Merged' })[state]);
  if (label) {
    const chip = element('span', null, 'issue-meta-pill issue-state');
    const reason = planning?.category?.stateReason ?? stateReason;
    color(chip, draft || reason === 'DUPLICATE' || reason === 'NOT_PLANNED' ? 'gray'
      : { OPEN: 'green', CLOSED: 'purple', MERGED: 'purple' }[state]);
    const mark = item.type === 'ISSUE' ? issueStatusMark(planning ?? { category: { state, stateReason } })
      : icon(draft ? 'draft' : 'pull');
    chip.append(mark, element('span', label));
    meta.append(item.type === 'ISSUE' && content ? issueStatusMenu(item, content, chip) : chip);
  }
  const repo = content?.repository ?? item.content.repository;
  if (repo?.nameWithOwner) {
    const chip = element('span', null, 'issue-meta-pill issue-repo');
    chip.title = repo.nameWithOwner;
    chip.append(icon('repo'), element('span', repo.nameWithOwner, 'issue-repo-name'));
    if (repo.isPrivate) chip.append(element('span', 'Private', 'issue-private'));
    meta.append(chip);
  }
  if (item.isArchived) meta.append(element('span', 'Archived', 'issue-meta-pill issue-repo'));
}

function sideSection(title, content) {
  const section = element('section', null, 'issue-side-section');
  section.append(element('h3', title), content);
  return section;
}

function timelineLink(text, url) {
  if (!url?.startsWith('https://github.com/')) return element('strong', text);
  const link = element('a', text, 'timeline-link');
  link.href = url;
  link.onclick = (event) => void followDetailLink(event, url);
  return link;
}

function postMenu(label, glyph) {
  const menu = element('details', null, 'item-actions post-menu');
  const trigger = element('summary', null, 'quiet');
  trigger.setAttribute('aria-label', label);
  trigger.title = label;
  trigger.append(icon(glyph));
  const panel = element('div', null, 'item-actions-menu');
  menu.append(trigger, panel);
  menu.onkeydown = (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    event.preventDefault();
    event.stopPropagation();
    menu.open = false;
    trigger.focus();
  };
  return { menu, trigger, panel };
}

function editHistory(item, content) {
  const label = content.editor?.login ? `Last edited by ${content.editor.login}` : 'Edited';
  const { menu, trigger, panel } = postMenu(label, 'chevronDown');
  menu.classList.add('post-history');
  trigger.prepend(element('span', label));
  panel.setAttribute('aria-label', 'Edit history');
  const count = element('strong', null, 'edit-history-count');
  const rows = element('div', null, 'edit-history-list');
  const created = element('div', null, 'actor-line');
  actorLine(created, content.author, content.createdAt, 'created');
  const feedback = element('p', null, 'muted');
  feedback.setAttribute('role', 'status');
  const more = element('button', 'Load more', 'quiet');
  more.hidden = true;
  panel.append(count, rows, created, feedback, more);
  let loaded = 0;
  let cursor = null;
  let ready = false;
  let busy = false;
  async function load() {
    if (busy) return;
    busy = true;
    more.hidden = true;
    feedback.textContent = 'Loading edit history…';
    try {
      const data = await get('/edits', { id: item.id, cursor });
      if (!menu.isConnected) return;
      const edits = data.userContentEdits;
      const total = Math.max(0, edits.totalCount - Number(data.includesCreatedEdit));
      count.textContent = `Edited ${total} ${total === 1 ? 'time' : 'times'}`;
      for (const edit of nodes(edits)) {
        const index = loaded++;
        if (data.includesCreatedEdit && index === edits.totalCount - 1) continue;
        const row = element('div', null, 'actor-line');
        actorLine(row, edit.editor, edit.editedAt, 'edited');
        if (index === 0) row.append(element('span', 'Most recent', 'badge'));
        if (edit.deletedAt) row.append(element('span', 'Deleted', 'badge'));
        rows.append(row);
      }
      cursor = next(edits);
      more.textContent = 'Load more';
      more.hidden = !cursor || loaded >= total;
      feedback.textContent = '';
      ready = true;
    } catch (error) {
      feedback.textContent = error.message;
      more.textContent = 'Retry';
      more.hidden = false;
    } finally {
      busy = false;
    }
  }
  menu.ontoggle = () => { if (menu.open && !ready) void load(); };
  more.onclick = () => void load();
  return menu;
}

function postActions(content, edit) {
  const { menu, trigger, panel } = postMenu('More content actions', 'more');
  const feedback = element('p', null, 'muted post-menu-feedback');
  feedback.setAttribute('role', 'status');
  function action(label, glyph, perform, className = '') {
    const button = element('button', null, `quiet ${className}`);
    button.append(icon(glyph), element('span', label));
    button.onclick = async () => {
      if (detailMutation) return;
      try {
        await perform();
        menu.open = false;
        if (!document.activeElement || panel.contains(document.activeElement)) trigger.focus();
      } catch (error) {
        feedback.textContent = error.message;
      }
    };
    panel.append(button);
  }
  if (content.url) action('Copy link', 'link', () => host.writeClipboard(content.url));
  if (content.body) {
    action('Copy Markdown', 'code', () => host.writeClipboard(content.body));
    action('Quote reply', 'quote', () => quoteComment(content.body), 'comment-quote-action');
  }
  if (edit) action('Edit', 'pencil', edit, 'post-edit-action');
  panel.append(feedback);
  return menu;
}

let contentEdit;

function openContentEditor(item, content, field, render) {
  if (detailMutation || contentEdit) return;
  const title = field === 'title';
  const input = $(title ? 'content-edit-title' : 'comment-body');
  const form = $(title ? 'title-edit-form' : 'body-edit-form');
  const display = $(title ? 'issue-title-line' : 'detail-body');
  const expected = content[field] ?? '';
  contentEdit = { item, content, field, input, form, display, expected, render };
  if (!title) {
    contentEdit.commentDraft = {
      value: input.value, start: input.selectionStart, end: input.selectionEnd, preview: input.hidden,
    };
    form.prepend($('comment-editor'));
    $('comment-editor').hidden = false;
    input.setAttribute('aria-label', 'Markdown description');
    input.rows = 12;
    setCommentPreview(false);
  }
  form.querySelector('.inline-edit-feedback').textContent = '';
  input.value = expected;
  display.hidden = true;
  form.hidden = false;
  input.focus({ preventScroll: true });
}

function closeContentEditor(restoreFocus = true) {
  if (!contentEdit) return;
  const { field, input, form, display, commentDraft } = contentEdit;
  contentEdit = null;
  form.hidden = true;
  display.hidden = false;
  if (commentDraft) {
    $('comment-heading').after($('comment-editor'));
    input.setAttribute('aria-label', 'Comment');
    input.rows = 5;
    input.value = commentDraft.value;
    input.setSelectionRange(commentDraft.start, commentDraft.end);
    setCommentPreview(commentDraft.preview);
    updateCommentButton();
  }
  if (restoreFocus) {
    const trigger = field === 'title' ? $('edit-issue-title') : $('detail-author').querySelector('.post-menu:last-child > summary');
    trigger?.focus({ preventScroll: true });
  }
}

async function saveContentEditor() {
  if (!contentEdit || detailMutation) return;
  const { item, content, field, input, form, expected, render } = contentEdit;
  const value = input.value;
  if (value === expected) {
    closeContentEditor();
    return;
  }
  detailMutation = true;
  hideCommentPicker();
  const controls = [...form.querySelectorAll('input, textarea, button')].filter((control) => !control.disabled);
  for (const control of controls) control.disabled = true;
  const feedback = form.querySelector('.inline-edit-feedback');
  feedback.textContent = 'Saving…';
  try {
    const result = await write('edit-content', { itemId: item.id, field, expected, value });
    Object.assign(content, result.content);
    item.content.title = content.title;
    render();
    closeContentEditor();
    void loadItems();
  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    for (const control of controls) control.disabled = false;
    detailMutation = false;
  }
}

function timelineReference(issue) {
  const link = timelineLink(`${issue.title} #${issue.number}`, issue.url);
  const glyph = issue.__typename === 'PullRequest' ? icon(issue.isDraft ? 'draft' : 'pull')
    : issueStatusMark(issue.status ?? { category: { state: issue.issueState, stateReason: issue.stateReason } });
  if (issue.__typename === 'PullRequest') {
    color(glyph, issue.isDraft ? 'gray' : ({ OPEN: 'green', CLOSED: 'red', MERGED: 'purple' })[issue.pullState]);
  }
  const row = element('li', null, 'timeline-reference');
  row.append(glyph, link);
  return row;
}

function timelineEntry(events, sourceUrl) {
  const event = events[0];
  const entry = element('li', null, 'timeline-entry');
  const review = event.__typename === 'PullRequestReview';
  if (event.__typename === 'IssueComment' || (review && event.body)) {
    const post = element('article', null, 'issue-post timeline-comment');
    const header = element('header', null, 'issue-byline');
    const credit = element('div', null, 'actor-line');
    actorLine(credit, event.author, event.submittedAt ?? event.createdAt, review ? 'reviewed' : 'commented');
    header.append(credit, postActions(event));
    const body = element('div', null, 'description');
    showDescription(event.body, event.url ?? sourceUrl, null, body);
    post.append(header, body);
    entry.append(post);
    return entry;
  }
  const project = event.project?.title ? timelineLink(event.project.title, event.project.url) : 'a project';
  const reference = (issue) => issue?.title ? timelineLink(`${issue.title} #${issue.number}`, issue.url) : 'an issue';
  const users = [...new Set(events.map((entry) => entry.assignee?.login).filter(Boolean))];
  const assignees = users.flatMap((login, index) => [
    ...(index ? [index === users.length - 1 ? ' and ' : ', '] : []),
    timelineLink(login, `https://github.com/${encodeURIComponent(login)}`),
  ]);
  if (!assignees.length) assignees.push('an assignee');
  const references = new Map(events.filter((entry) => entry.source?.title)
    .map(({ source }) => [source.url ?? source.title, source]));
  const referenceCount = references.size;
  const groupedReferences = event.__typename === 'CrossReferencedEvent' && referenceCount > 1;
  const actions = {
    AssignedEvent: ['issue', 'assigned ', ...assignees],
    UnassignedEvent: ['issue', 'unassigned ', ...assignees],
    AddedToProjectV2Event: ['project', 'added this to ', project],
    RemovedFromProjectV2Event: ['project', 'removed this from ', project],
    ProjectV2ItemStatusChangedEvent: ['project', 'changed the project status from ', element('strong', event.previousStatus || 'No status'), ' to ', element('strong', event.status || 'No status'), ' in ', project],
    CrossReferencedEvent: groupedReferences ? ['external', `mentioned this in ${referenceCount} ${[...references.values()].every((source) => source.__typename === 'Issue') ? 'issues' : 'items'}`]
      : ['external', 'mentioned this in ', reference(references.values().next().value)],
    LabeledEvent: ['issue', 'added the label ', element('strong', event.label?.name ?? '')],
    UnlabeledEvent: ['issue', 'removed the label ', element('strong', event.label?.name ?? '')],
    MilestonedEvent: ['issue', 'added this to milestone ', element('strong', event.milestoneTitle)],
    DemilestonedEvent: ['issue', 'removed this from milestone ', element('strong', event.milestoneTitle)],
    RenamedTitleEvent: ['issue', 'changed the title from ', element('del', event.previousTitle), ' to ', element('strong', event.currentTitle)],
    ClosedEvent: ['completed', event.stateReason === 'NOT_PLANNED' ? 'closed this as not planned' : 'closed this'],
    ReopenedEvent: ['issue', 'reopened this'],
    MarkedAsDuplicateEvent: ['skipped', 'marked this as a duplicate of ', reference(event.canonical)],
    UnmarkedAsDuplicateEvent: ['issue', 'removed the duplicate link'],
    SubIssueAddedEvent: ['issue', 'added a sub-issue: ', reference(event.subIssue)],
    SubIssueRemovedEvent: ['issue', 'removed a sub-issue: ', reference(event.subIssue)],
    LockedEvent: ['issue', 'locked the conversation'],
    UnlockedEvent: ['issue', 'unlocked the conversation'],
    MergedEvent: ['pull', 'merged this'],
    PullRequestReview: ['pull', ({ APPROVED: 'approved these changes', CHANGES_REQUESTED: 'requested changes' })[event.state] ?? 'reviewed this pull request'],
    PullRequestCommit: ['pull', 'committed ', timelineLink(event.commit?.messageHeadline ?? event.commit?.abbreviatedOid ?? 'a change', event.url)],
  };
  const action = actions[event.__typename];
  if (!action) return null;
  const [glyph, ...message] = action;
  const actor = event.actor ?? event.author ?? event.commit?.author?.user;
  const mark = element('span', null, 'timeline-marker');
  mark.append(icon(glyph));
  const text = element('div', null, 'timeline-event-text');
  if (actor?.login) text.append(avatarChip(actor), ' ', element('strong', actor.login), ' ');
  else if (event.commit?.author?.name) text.append(element('strong', event.commit.author.name), ' ');
  text.append(...message);
  const time = timeLabel(event.submittedAt ?? event.createdAt ?? event.commit?.committedDate);
  if (time) text.append(' ', time);
  if (groupedReferences) {
    const list = element('ul', null, 'timeline-references');
    list.append(...[...references.values()].map(timelineReference));
    text.append(list);
  }
  entry.append(mark, text);
  return entry;
}

let detailTimeline = [];
let postedComments = [];

function renderTimeline(item) {
  const timeline = $('timeline');
  const loaded = new Set(detailTimeline.map((event) => event.id));
  const ordered = [...detailTimeline, ...postedComments.filter((comment) => !loaded.has(comment.id))];
  // Preserve GitHub's timeline order and show newly posted comments while later pages remain unloaded.
  const entries = groupTimeline(ordered)
    .map((group) => timelineEntry(group, item.content.url)).filter(Boolean);
  timeline.replaceChildren(...entries);
  $('detail-activity').hidden = !timeline.childElementCount && $('timeline-more').hidden && $('timeline-loading').hidden;
}

async function loadTimeline(item, generation, cursor = null, earlier = [], refresh = false) {
  const activity = $('detail-activity');
  const more = $('timeline-more');
  const errorMessage = $('timeline-error');
  const isCurrent = () => generation === detailGeneration && $('detail').open;
  if (!isCurrent()) return;
  activity.hidden = false;
  more.disabled = true;
  errorMessage.hidden = true;
  loading('timeline-loading', 'Loading activity…');
  try {
    await showCached((snapshot) => get('/timeline', { id: item.id, cursor, snapshot }), (data) => {
      const events = appendUnique(earlier, nodes(data));
      detailTimeline = events;
      const after = next(data);
      more.hidden = !after;
      more.textContent = 'Load more activity';
      more.onclick = () => void loadTimeline(item, generation, after, events);
      loading('timeline-loading');
      renderTimeline(item);
    }, isCurrent, { refresh: Boolean(cursor) || refresh });
  } catch (error) {
    if (isCurrent()) {
      if ([401, 403, 404].includes(error.status)) {
        detailTimeline = [];
        postedComments = [];
        $('timeline').replaceChildren();
      }
      errorMessage.textContent = error.message;
      errorMessage.hidden = false;
      more.hidden = false;
      more.textContent = 'Retry activity';
      more.onclick = () => void loadTimeline(item, generation, cursor, earlier);
    }
  } finally {
    if (isCurrent()) {
      loading('timeline-loading');
      more.disabled = false;
      activity.hidden = !$('timeline').childElementCount && more.hidden;
    }
  }
}

let commentItem;
let commentIssue;
let canWriteComment = false;
let closeReason;
let commentPicker;
let commentChoiceRequest = 0;
let commentSearchTimer;
let commentRepository;
let mentionCandidates;
const commentDrafts = new Map();
const commentCommands = [
  { title: 'Insert a table', body: '\n| Column | Column |\n| --- | --- |\n| Value | Value |\n' },
  { title: 'Insert a note', body: '\n> **Note:**\n> Your note here.\n' },
  { title: 'Insert a code block', body: '\n```\ncode\n```\n' },
];
const markdownFormats = {
  bold: ['**', '**', 'bold text'],
  italic: ['_', '_', 'italic text'],
  code: ['`', '`', 'code'],
  link: ['[', '](https://)', 'link text'],
};
const markdownPrefixes = { heading: '### ', quote: '> ', list: '- ', numbered: '1. ', task: '- [ ] ' };

function setCommentPreview(preview) {
  hideCommentPicker();
  $('comment-body').hidden = preview;
  $('comment-format').hidden = preview;
  $('comment-preview').hidden = !preview;
  $('comment-files').hidden = preview || !commentItem?.content.url;
  $('comment-write').setAttribute('aria-pressed', String(!preview));
  $('comment-preview-button').setAttribute('aria-pressed', String(preview));
  if (preview) {
    const body = $('comment-body').value;
    if (body.trim()) showDescription(body, commentItem.content.url, null, $('comment-preview'));
    else $('comment-preview').replaceChildren(element('p', 'Nothing to preview.', 'muted'));
  }
}

function updateCommentButton() {
  const draft = contentEdit?.commentDraft?.value ?? $('comment-body').value;
  const hasBody = canWriteComment && Boolean(draft.trim());
  $('post-comment').disabled = !hasBody;
  const reopen = commentIssue?.issueState === 'CLOSED';
  const allowState = reopen ? commentIssue?.viewerCanReopen : commentIssue?.viewerCanClose;
  $('issue-state-actions').hidden = !allowState;
  $('comment-form').hidden = !allowState && !canWriteComment;
  $('comment-editor').hidden = !canWriteComment && !contentEdit?.commentDraft;
  $('post-comment').hidden = !canWriteComment;
  $('comment-heading').textContent = canWriteComment ? 'Add a comment' : 'Issue actions';
  $('issue-close-reasons').hidden = reopen;
  const text = reopen ? 'Reopen issue' : closeReason === 'NOT_PLANNED' ? 'Close as not planned' : 'Close issue';
  $('change-issue-state').replaceChildren(icon(reopen ? 'issue' : closeReason === 'NOT_PLANNED' ? 'skipped' : 'completed'),
    element('span', hasBody ? `${text} with comment` : text));
  for (const choice of $('issue-close-reasons').querySelectorAll('[data-reason]')) {
    choice.setAttribute('aria-pressed', String(choice.dataset.reason === closeReason));
  }
}

function hideCommentPicker() {
  clearTimeout(commentSearchTimer);
  ++commentChoiceRequest;
  commentPicker?.trigger?.setAttribute('aria-expanded', 'false');
  $('comment-body').removeAttribute('aria-activedescendant');
  $('comment-body').removeAttribute('aria-autocomplete');
  $('comment-body').removeAttribute('aria-controls');
  $('comment-choices').removeAttribute('role');
  commentPicker = null;
  $('comment-picker').hidden = true;
}

function commentCaret(input) {
  const style = getComputedStyle(input);
  const mirror = element('div');
  Object.assign(mirror.style, {
    position: 'fixed', visibility: 'hidden', boxSizing: 'border-box',
    width: `${input.clientWidth}px`, padding: style.padding, font: style.font,
    lineHeight: style.lineHeight, letterSpacing: style.letterSpacing, whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  });
  const marker = element('span', '\u200b');
  mirror.append(input.value.slice(0, input.selectionEnd), marker);
  document.body.append(mirror);
  const point = marker.getBoundingClientRect();
  const origin = mirror.getBoundingClientRect();
  mirror.remove();
  const bounds = input.getBoundingClientRect();
  const top = Math.max(bounds.top, Math.min(bounds.bottom, bounds.top + point.top - origin.top - input.scrollTop));
  const bottom = Math.min(bounds.bottom, top + point.height);
  return { top, bottom, right: bounds.left + point.left - origin.left };
}

function positionCommentPicker() {
  if (!commentPicker) return;
  const panel = $('comment-picker');
  const editor = panel.offsetParent?.getBoundingClientRect();
  if (!editor) return;
  const anchor = commentPicker.inline ? commentCaret($('comment-body')) : commentPicker.trigger.getBoundingClientRect();
  const dialog = $('detail').getBoundingClientRect();
  const toolbar = $('detail').querySelector('.detail-toolbar').getBoundingClientRect();
  const width = panel.offsetWidth;
  const left = Math.max(0, Math.min(editor.width - width, anchor.right - editor.left - (commentPicker.inline ? 0 : width)));
  const above = Math.max(0, anchor.top - toolbar.bottom - 12);
  const below = Math.max(0, dialog.bottom - anchor.bottom - 12);
  const opensUp = below < 240 && above > below;
  panel.style.left = `${left}px`;
  panel.style.maxHeight = `${Math.max(96, Math.min(340, opensUp ? above : below))}px`;
  panel.style.top = `${(opensUp ? anchor.top - panel.offsetHeight - 6 : anchor.bottom + 6) - editor.top}px`;
}

async function loadCommentChoices(append = false) {
  const picker = commentPicker;
  if (!picker) return;
  const request = ++commentChoiceRequest;
  const { kind, start, end } = picker;
  const search = picker.search ?? '';
  const results = $('comment-choices');
  const more = $('comment-choices-more');
  const feedback = $('comment-picker-feedback');
  if (!append) results.replaceChildren();
  more.hidden = true;
  feedback.textContent = 'Loading…';
  positionCommentPicker();
  try {
    let data;
    if (kind === 'commands') {
      data = { nodes: commentCommands };
    } else if (kind === 'mention' && mentionCandidates) {
      const candidates = await mentionCandidates;
      if (request !== commentChoiceRequest) return;
      const term = search.toLowerCase();
      const matching = nodes(candidates).filter(({ login, name }) =>
        login.toLowerCase().includes(term) || name?.toLowerCase().includes(term));
      if (candidates && (!search || (matching.length && !next(candidates)))) {
        data = { nodes: matching.slice(0, 15) };
      } else if (search) {
        await new Promise((resolve) => setTimeout(resolve, 180));
        if (request !== commentChoiceRequest) return;
      }
    }
    data ??= await get('/comment-choices', {
      kind, search, repository: commentRepository, cursor: append ? picker.cursor : null,
    });
    if (request !== commentChoiceRequest) return;
    for (const [index, choice] of nodes(data).entries()) {
      const token = choice.login ? `@${choice.login}` : choice.number ? `#${choice.number}` : null;
      const nextCharacter = $('comment-body').value[end];
      const text = token ? token + (nextCharacter && /[\s),.;!?]/u.test(nextCharacter) ? '' : ' ') : choice.body;
      const label = choice.login ? `@${choice.login}` : choice.title;
      const button = element('button', null, 'quiet');
      button.type = 'button';
      if (picker.inline) {
        button.id = `comment-option-${index}`;
        button.setAttribute('role', 'option');
        button.tabIndex = -1;
        button.onpointerdown = (event) => event.preventDefault();
      }
      if (choice.login) button.append(avatarChip(choice));
      else button.append(icon(kind === 'commands' ? 'code' : kind === 'replies' ? 'reply' : 'reference'));
      button.append(element('span', label, 'comment-choice-label'));
      if (choice.number) button.append(element('span', `#${choice.number}`, 'comment-choice-number'));
      button.onclick = () => {
        if (detailMutation) return;
        hideCommentPicker();
        insertCommentText(text, start, end, start + text.length, start + text.length);
      };
      results.append(button);
    }
    picker.cursor = next(data);
    more.hidden = !picker.cursor;
    feedback.textContent = results.childElementCount ? '' : 'No matching options.';
    if (picker.inline && results.childElementCount) selectCommentChoice(0);
  } catch (error) {
    if (request === commentChoiceRequest) feedback.textContent = error.message;
  } finally {
    if (request === commentChoiceRequest) positionCommentPicker();
  }
}

function selectCommentChoice(index) {
  const choices = [...$('comment-choices').children];
  const selected = choices[index];
  if (!selected) return;
  commentPicker.active = index;
  for (const choice of choices) choice.setAttribute('aria-selected', String(choice === selected));
  $('comment-body').setAttribute('aria-activedescendant', selected.id);
  const panel = $('comment-picker');
  const row = selected.getBoundingClientRect();
  const bounds = panel.getBoundingClientRect();
  if (row.bottom > bounds.bottom) panel.scrollTop += row.bottom - bounds.bottom;
  if (row.top < bounds.top) panel.scrollTop -= bounds.top - row.top;
}

function suggestCommentToken(input) {
  hideCommentPicker();
  if (input.selectionStart !== input.selectionEnd || !commentRepository) return;
  const cursor = input.selectionEnd;
  const before = input.value.slice(0, cursor);
  const match = /(?:^|[\s(（，。；：、])([#@])([\p{L}\p{N}_-]*)$/u.exec(before);
  if (!match) return;
  const [, symbol, prefix] = match;
  const suffix = /^[\p{L}\p{N}_-]*/u.exec(input.value.slice(cursor))[0];
  const search = prefix + suffix;
  commentPicker = {
    inline: true, kind: symbol === '#' ? 'reference' : 'mention', search,
    start: cursor - prefix.length - 1, end: cursor + suffix.length, active: 0,
  };
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', 'comment-choices');
  $('comment-choices').setAttribute('role', 'listbox');
  $('comment-picker-title').textContent = symbol === '#' ? 'Reference an issue or pull request' : 'Mention a user';
  $('comment-picker-title').hidden = true;
  $('comment-choices').replaceChildren();
  $('comment-choices-more').hidden = true;
  $('comment-picker-feedback').textContent = 'Searching…';
  $('comment-picker').hidden = false;
  positionCommentPicker();
  if (symbol === '@' && mentionCandidates) void loadCommentChoices();
  else commentSearchTimer = setTimeout(() => void loadCommentChoices(), search ? 180 : 0);
}

function insertCommentToken(symbol) {
  const input = $('comment-body');
  const { value, selectionStart: start, selectionEnd: end } = input;
  const before = start && !/[\s(]/u.test(value[start - 1]) ? ' ' : '';
  const after = /^[\p{L}\p{N}_-]/u.test(value.slice(end)) ? ' ' : '';
  const cursor = start + before.length + 1;
  if (insertCommentText(`${before}${symbol}${after}`, start, end, cursor, cursor)) {
    suggestCommentToken(input);
  }
}

function openCommentPicker(trigger) {
  const wasOpen = commentPicker?.trigger === trigger;
  hideCommentPicker();
  if (wasOpen) return;
  const input = $('comment-body');
  const kind = trigger.dataset.choice;
  commentPicker = { trigger, kind, start: input.selectionStart, end: input.selectionEnd, cursor: null };
  trigger.setAttribute('aria-expanded', 'true');
  const title = $('comment-picker-title');
  title.textContent = trigger.getAttribute('aria-label');
  title.hidden = false;
  $('comment-picker').hidden = false;
  void loadCommentChoices();
  if (kind === 'commands') $('comment-choices').querySelector('button')?.focus();
}

function insertCommentText(text, start, end, selectionStart, selectionEnd) {
  const input = $('comment-body');
  if (input.value.length - (end - start) + text.length > input.maxLength) {
    const feedback = contentEdit?.commentDraft ? contentEdit.form.querySelector('.inline-edit-feedback') : $('comment-feedback');
    feedback.textContent = 'Text can contain up to 60,000 characters.';
    return false;
  }
  input.setRangeText(text, start, end);
  input.focus();
  input.setSelectionRange(selectionStart, selectionEnd);
  updateCommentButton();
  return true;
}

function formatComment(format) {
  const input = $('comment-body');
  const { selectionStart: start, selectionEnd: end, value } = input;
  const selected = value.slice(start, end);
  if (markdownFormats[format]) {
    const [prefix, suffix, placeholder] = markdownFormats[format];
    const text = selected || placeholder;
    const opening = format === 'code' && text.includes('\n') ? '```\n' : prefix;
    const closing = format === 'code' && text.includes('\n') ? '\n```' : suffix;
    insertCommentText(opening + text + closing, start, end, start + opening.length, start + opening.length + text.length);
  } else if (markdownPrefixes[format]) {
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const prefix = markdownPrefixes[format];
    const text = value.slice(lineStart, end).split('\n').map((line) => prefix + line).join('\n');
    insertCommentText(text, lineStart, end, lineStart + text.length, lineStart + text.length);
  }
}

function quoteComment(body) {
  if (!canWriteComment || detailMutation || contentEdit?.commentDraft) return;
  setCommentPreview(false);
  const end = $('comment-body').value.length;
  const quote = body.trim().split(/\r?\n/).map((line) => `> ${line}`).join('\n');
  const text = `${end ? '\n\n' : ''}${quote}\n\n`;
  insertCommentText(text, end, end, end + text.length, end + text.length);
}

async function submitComment(changeState = false) {
  if (contentEdit?.commentDraft) return;
  const item = commentItem;
  const input = $('comment-body');
  const body = canWriteComment ? input.value : '';
  if (!item || $('comment-form').hidden || detailMutation || (!changeState && !body.trim())) return;
  if (changeState && $('issue-state-actions').hidden) return;
  hideCommentPicker();
  detailMutation = true;
  const controls = [...$('comment-form').querySelectorAll('button, textarea')];
  for (const control of controls) control.disabled = true;
  $('comment-feedback').textContent = body.trim() ? 'Posting…' : 'Updating issue…';
  let posted = false;
  let issueChanged = false;
  try {
    if (body.trim()) {
      const { comment } = await write('comment', { itemId: item.id, body });
      postedComments.push(comment);
      renderTimeline(item);
      input.value = '';
      commentDrafts.delete(item.id);
      setCommentPreview(false);
      posted = true;
    }
    if (changeState) {
      const state = commentIssue.issueState === 'CLOSED' ? 'OPEN' : 'CLOSED';
      const { issue } = await write('issue-state', { itemId: item.id, state, reason: closeReason });
      Object.assign(commentIssue, issue);
      Object.assign(item.content, { issueState: issue.issueState, status: issue.status, stateReason: issue.stateReason });
      issueMeta(item, commentIssue);
      issueChanged = true;
    }
    $('comment-feedback').textContent = changeState
      ? `${posted ? 'Comment posted. ' : ''}Issue ${commentIssue.issueState === 'CLOSED' ? 'closed' : 'reopened'}.`
      : 'Comment posted.';
  } catch (error) {
    $('comment-feedback').textContent = `${posted ? 'Comment posted, but the issue state did not change. ' : ''}${error.message}`;
  } finally {
    detailMutation = false;
    for (const control of controls) control.disabled = false;
    updateCommentButton();
  }
  if (issueChanged) {
    if ($('timeline-more').hidden) void loadTimeline(item, detailGeneration, null, [], true);
    void loadItems();
  }
}

const wideIssueLayout = matchMedia('(min-width: 930px)');
function rememberCommentDraft() {
  if (!commentItem) return;
  const body = $('comment-body').value;
  if (body) commentDrafts.set(commentItem.id, body);
  else commentDrafts.delete(commentItem.id);
}

async function showDetail(item) {
  const detail = $('detail');
  if (detail.open) rememberCommentDraft();
  const generation = ++detailGeneration;
  $('close-detail').replaceChildren(icon('back'), detailTrail.length ? 'Back to previous item' : 'Back to project');
  issueTitle(item);
  $('edit-issue-title').hidden = true;
  issueMeta(item, null);
  $('detail-author').hidden = true;
  $('detail-sidebar').hidden = true;
  $('detail-activity').hidden = true;
  $('timeline').replaceChildren();
  $('timeline-more').hidden = true;
  detailTimeline = [];
  postedComments = [];
  commentItem = item;
  commentRepository = undefined;
  mentionCandidates = undefined;
  commentIssue = null;
  canWriteComment = false;
  closeReason = 'COMPLETED';
  $('issue-close-reasons').open = false;
  $('item-actions').open = false;
  $('item-actions').hidden = true;
  $('comment-form').hidden = true;
  $('comment-body').value = commentDrafts.get(item.id) ?? '';
  $('comment-feedback').textContent = '';
  setCommentPreview(false);
  updateCommentButton();
  $('detail-body').textContent = '';
  $('detail-body').classList.remove('muted');
  loading('detail-loading', 'Loading details…');
  $('detail-properties').open = wideIssueLayout.matches;
  $('detail-fields').replaceChildren();
  $('detail-feedback').textContent = '';
  $('convert-detail').hidden = true;
  $('archive-item').hidden = true;
  $('remove-item').hidden = true;
  $('item-github').hidden = !item.content.url;
  $('item-github').onclick = () => openOnGitHub(item.content.url);
  if (!detail.open) detail.showModal();
  else $('close-detail').focus({ preventScroll: true });
  detail.scrollTop = 0;
  if (item.type === 'ISSUE' || item.type === 'PULL_REQUEST') void loadTimeline(item, generation);
  try {
    const isCurrent = () => generation === detailGeneration && $('detail').open;
    await showCached(async (snapshot) => {
      const data = await get('/item', { id: item.id, snapshot });
      if (!data) return null;
      const fields = nodes(data.fieldValues);
      let cursor = next(data.fieldValues);
      while (cursor && isCurrent()) {
        const page = await get('/item', { id: item.id, cursor, snapshot });
        if (!page) return null;
        fields.push(...nodes(page.fieldValues));
        cursor = next(page.fieldValues);
      }
      return { data, fields };
    }, ({ data, fields }) => {
    const content = data.content;
    const supportsComments = item.type === 'ISSUE' || item.type === 'PULL_REQUEST';
    const canComment = !content?.locked || ['ADMIN', 'MAINTAIN', 'WRITE'].includes(content.repository?.viewerPermission);
    canWriteComment = Boolean(supportsComments && content?.id && canComment);
    const repository = content?.repository?.nameWithOwner ?? item.content.repository?.nameWithOwner;
    if (canWriteComment && repository && repository !== commentRepository) {
      commentRepository = repository;
      mentionCandidates = get('/comment-choices', { kind: 'mention', repository }).catch(() => null);
    }
    commentIssue = item.type === 'ISSUE' ? content : null;
    updateCommentButton();
    // Keep focus and pending selections during a background refresh.
    if ($('detail-sidebar').contains(document.activeElement) || $('detail-meta').querySelector('details[open]') ||
        $('detail-sidebar').querySelector('.issue-property-editor[open]') ||
        $('convert-draft-dialog').open || contentEdit || $('detail-author').querySelector('details[open]') ||
        $('remove-confirmation').open) return;
    const list = $('detail-fields');
    list.replaceChildren();
    const draft = item.type === 'DRAFT_ISSUE';
    const canEdit = project.viewerCanUpdate === true && !item.isArchived;
    const fieldValues = new Map(fields.map((value) => [value.field?.id, value]));
    issueMeta(item, content);
    const canEditContent = Boolean(content?.id && (draft ? canEdit : content.viewerCanUpdate === true));
    const canToggleTask = !item.isArchived && canEditContent;
    const renderContent = () => {
      issueTitle(item, content?.title ?? item.content.title);
      $('edit-issue-title').hidden = !canEditContent;
      $('edit-issue-title').onclick = () => openContentEditor(item, content, 'title', renderContent);
      const credit = element('div', null, 'actor-line');
      actorLine(credit, content?.author ?? content?.creator, content?.createdAt, draft ? 'created' : 'opened');
      const byline = $('detail-author');
      byline.replaceChildren(credit);
      if (content && (!draft || canEditContent || content.body)) {
        const actions = element('div', null, 'post-header-actions');
        if (content.lastEditedAt) actions.append(editHistory(item, content));
        actions.append(postActions(content, canEditContent ? () => openContentEditor(item, content, 'body', renderContent) : null));
        byline.append(actions);
      }
      byline.hidden = credit.hidden && byline.childElementCount === 1;
      showDescription(content?.body, content?.url ?? project.url, canToggleTask ? async (line, checked) => {
        const expectedBody = content.body;
        const updated = updateTask(expectedBody, line, checked);
        if (updated === null || !await detailWrite('task', { itemId: item.id, line, checked, expectedBody })) return false;
        content.body = updated;
        return true;
      } : null);
      if (draft && canEditContent && !content.body) {
        const addDescription = element('button', 'Add a description', 'quiet');
        addDescription.onclick = () => openContentEditor(item, content, 'body', renderContent);
        $('detail-body').replaceChildren(addDescription);
      }
    };
    renderContent();
    const assignees = content?.assignees;
    const users = nodes(assignees);
    const property = (field, title, values, allowed, total = values.length) =>
      !item.isArchived && allowed ? editProperty(item, field, title, values, total)
        : sideSection(title, propertyValue(field, values, total));
    $('detail-assignees').replaceChildren(property('assignees', 'Assignees', users,
      assignees && assignees.totalCount <= users.length && (draft ? canEdit : content?.viewerCanAssign === true),
      assignees?.totalCount));
    const repoFields = $('detail-repository-fields');
    repoFields.replaceChildren();
    if (!draft && content?.repository) {
      repoFields.append(property('labels', 'Labels', nodes(content.labels), content.viewerCanLabel, content.labels?.totalCount));
      if (item.type === 'ISSUE') {
        repoFields.append(property('issue-type', 'Type', content.issueType ? [content.issueType] : [], content.viewerCanType));
      }
      repoFields.append(property('milestone', 'Milestone', content.milestone ? [content.milestone] : [],
        item.type === 'ISSUE' ? content.viewerCanSetMilestone : content.viewerCanLabel));
    }
    for (const field of nodes(project.fields)) {
      // GitHub lists organization issue fields in the project schema, but displays them outside the project card.
      if (field.isIssueField || !Object.hasOwn(fieldEditors, field.dataType)) continue;
      const value = fieldValues.get(field.id);
      const display = format(value);
      if (!canEdit && display === '') continue;
      const entry = element('dd');
      entry.append(canEdit ? editField(field, value, item) : String(display));
      list.append(element('dt', field.name), entry);
    }
    $('detail-field-count').textContent = String(list.childElementCount / 2);
    $('detail-field-count').hidden = !list.childElementCount;
    $('detail-project-name').replaceChildren(icon('project'), element('strong', project.title));
    $('detail-project-fields').hidden = !list.childElementCount;
    $('detail-sidebar').hidden = false;
    $('convert-detail').hidden = !canConvertDraft(item) || !content?.id;
    $('convert-detail').onclick = () => openDraftConversion(item);
    $('archive-item').hidden = project.viewerCanUpdate !== true;
    $('archive-item').textContent = item.isArchived ? 'Restore to project' : 'Archive in project';
    $('archive-item').onclick = () => {
      $('item-actions').open = false;
      void detailWrite(item.isArchived ? 'restore' : 'archive', { itemId: item.id }, true);
    };
    $('remove-item').hidden = project.viewerCanUpdate !== true;
    $('item-actions').hidden = project.viewerCanUpdate !== true;
    $('remove-item').onclick = () => {
      $('item-actions').open = false;
      $('remove-description').textContent = item.type === 'DRAFT_ISSUE'
        ? `Remove “${item.content.title}”? This permanently deletes the project draft.`
        : `Remove “${item.content.title}” from this project? The original GitHub issue or pull request stays in its repository.`;
      $('confirm-remove').onclick = () => {
        $('remove-confirmation').close();
        void detailWrite('remove', { itemId: item.id, confirm: true }, true);
      };
      $('remove-confirmation').showModal();
    };
    loading('detail-loading');
    }, isCurrent);
  } catch (error) {
    if (generation === detailGeneration) {
      $('detail-body').textContent = error.message;
      $('detail-sidebar').hidden = true;
      $('comment-form').hidden = true;
      $('detail-author').hidden = true;
      $('edit-issue-title').hidden = true;
      $('convert-detail').hidden = true;
      $('archive-item').hidden = true;
      $('remove-item').hidden = true;
      $('item-actions').hidden = true;
    }
  } finally {
    if (generation === detailGeneration) loading('detail-loading');
  }
}

function init() {
  wideIssueLayout.addEventListener('change', ({ matches }) => { $('detail-properties').open = matches; });
  for (const node of document.querySelectorAll('[data-icon]')) {
    node.prepend(icon(node.dataset.icon));
  }
  bindForm($('open-form'), () => {
    void loadProject($('project-url').value.trim(), false, $('open-project-link'));
  });
  bindForm($('comment-form'), submitComment, $('post-comment'));
  for (const id of ['title-edit-form', 'body-edit-form']) {
    const form = $(id);
    bindForm(form, saveContentEditor, form.querySelector('.inline-save'));
    form.querySelector('[data-cancel-content]').onclick = () => closeContentEditor();
  }
  $('comment-write').onclick = () => setCommentPreview(false);
  $('comment-preview-button').onclick = () => setCommentPreview(true);
  $('comment-body').oninput = (event) => {
    updateCommentButton();
    if (event.isComposing) hideCommentPicker();
    else suggestCommentToken(event.target);
  };
  $('comment-body').oncompositionend = (event) => suggestCommentToken(event.target);
  $('comment-body').onscroll = positionCommentPicker;
  $('comment-files').onclick = () => openOnGitHub(commentItem.content.url);
  $('comment-format').onclick = (event) => {
    const token = event.target.closest('[data-token]')?.dataset.token;
    if (token) {
      insertCommentToken(token);
      return;
    }
    const trigger = event.target.closest('[data-choice]');
    if (trigger) {
      openCommentPicker(trigger);
      return;
    }
    hideCommentPicker();
    const format = event.target.closest('[data-format]')?.dataset.format;
    if (format) formatComment(format);
  };
  $('detail').addEventListener('scroll', positionCommentPicker, { passive: true });
  window.addEventListener('resize', positionCommentPicker);
  $('comment-choices-more').onclick = () => void loadCommentChoices(true);
  $('change-issue-state').onclick = () => void submitComment(true);
  $('issue-close-reasons').onclick = (event) => {
    const reason = event.target.closest('[data-reason]')?.dataset.reason;
    if (!reason) return;
    closeReason = reason;
    $('issue-close-reasons').open = false;
    updateCommentButton();
    $('change-issue-state').focus();
  };
  for (const id of ['item-actions', 'issue-close-reasons']) {
    const menu = $(id);
    menu.onkeydown = (event) => {
      if (event.key !== 'Escape' || !menu.open) return;
      event.preventDefault();
      event.stopPropagation();
      menu.open = false;
      menu.querySelector('summary').focus();
    };
  }
  $('comment-form').onkeydown = $('body-edit-form').onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && commentPicker) {
      event.preventDefault();
      event.stopPropagation();
      commentPicker.trigger?.focus();
      hideCommentPicker();
    } else if (commentPicker?.inline && event.target === $('comment-body') && !event.ctrlKey && !event.metaKey) {
      const choices = $('comment-choices').children;
      if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        if (choices.length) {
          const direction = event.key === 'ArrowDown' ? 1 : -1;
          selectCommentChoice((commentPicker.active + direction + choices.length) % choices.length);
        }
      } else if (event.key === 'Enter' && !event.shiftKey && choices.length) {
        event.preventDefault();
        choices[commentPicker.active]?.click();
      } else if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab', 'Enter'].includes(event.key)) {
        hideCommentPicker();
      }
    } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (event.currentTarget === $('body-edit-form')) void saveContentEditor();
      else void submitComment();
    }
  };
  $('title-edit-form').onkeydown = (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.target !== $('content-edit-title')) return;
    event.preventDefault();
    if ($('title-edit-form').reportValidity()) void saveContentEditor();
  };
  $('retry-organizations').onclick = () => void loadOrganizations();
  $('back').onclick = () => {
    clearTimeout(filterTimer);
    ++projectGeneration;
    ++itemsGeneration;
    itemsLoading = false;
    loading('items-loading');
    loading('project-loading');
    $('project').hidden = true;
    $('directory').hidden = false;
    $('view-options').open = false;
    notice();
  };
  $('refresh').onclick = () => void loadProject(openUrl, true);
  $('github').onclick = () => openOnGitHub(project.url);
  document.addEventListener('click', (event) => {
    for (const menu of $('detail').querySelectorAll('.post-menu[open]')) {
      if (!menu.contains(event.target)) menu.open = false;
    }
    const options = $('view-options');
    if (options.open && !options.contains(event.target)) options.open = false;
    const statusMenu = $('detail-meta').querySelector('.issue-status-menu[open]');
    if (statusMenu && !statusMenu.contains(event.target) && !detailMutation) statusMenu.open = false;
    for (const id of ['item-actions', 'issue-close-reasons']) {
      const menu = $(id);
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    }
    if (commentPicker && !$('comment-picker').contains(event.target) && !commentPicker.trigger?.contains(event.target) &&
        !event.target.closest('#comment-format [data-token]')) {
      hideCommentPicker();
    }
  });
  $('view-options').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      $('view-options').open = false;
      $('view-options').querySelector('summary').focus();
    }
  });
  $('layout').onchange = () => renderItems();
  $('group').onchange = () => renderItems();
  $('archive').onchange = () => void loadItems();
  $('filter-form').onsubmit = (event) => {
    event.preventDefault();
    applyProjectFilter();
  };
  $('filter').onkeydown = (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    applyProjectFilter();
  };
  $('filter').oninput = (event) => {
    clearTimeout(filterTimer);
    updateClearFilter();
    if (!event.isComposing) filterTimer = setTimeout(applyProjectFilter, 350);
  };
  $('filter').oncompositionend = () => {
    clearTimeout(filterTimer);
    filterTimer = setTimeout(applyProjectFilter, 350);
  };
  $('clear-filter').onclick = () => {
    $('filter').value = '';
    $('filter').focus();
    updateClearFilter();
    applyProjectFilter();
  };
  $('more-items').onclick = () => void loadItems(itemCursor);
  $('more-views').onclick = async () => {
    const active = project;
    $('more-views').disabled = true;
    try {
      await fetchViews(active);
      if (active === project) showViews();
    } catch (error) {
      if (active === project) report(error);
    } finally {
      if (active === project) $('more-views').disabled = false;
    }
  };
  const detail = $('detail');
  let pressedBackdrop = false;
  const isBackdrop = (event) => {
    if (event.target !== detail) return false;
    const { left, top, right, bottom } = detail.getBoundingClientRect();
    return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
  };
  detail.onpointerdown = (event) => { pressedBackdrop = event.button === 0 && isBackdrop(event); };
  detail.onclick = (event) => {
    if (pressedBackdrop && isBackdrop(event) && !detailMutation) detail.close();
    pressedBackdrop = false;
  };
  $('close-detail').onclick = () => {
    if (detailMutation) return;
    if (contentEdit) {
      closeContentEditor();
      return;
    }
    const previous = detailTrail.pop();
    if (previous) void showDetail(previous);
    else detail.close();
  };
  detail.onclose = () => {
    closeContentEditor(false);
    hideCommentPicker();
    rememberCommentDraft();
    detailTrail.length = 0;
    pressedBackdrop = false;
    ++detailGeneration;
  };
  detail.oncancel = (event) => {
    if (detailMutation || contentEdit) event.preventDefault();
    if (!detailMutation && contentEdit) closeContentEditor();
  };
  $('cancel-remove').onclick = () => $('remove-confirmation').close();
  $('convert-from-row').onclick = () => { if (draftMenuItem) openDraftConversion(draftMenuItem); };
  const conversionDialog = $('convert-draft-dialog');
  conversionDialog.oncancel = (event) => { if (detailMutation) event.preventDefault(); };
  conversionDialog.onclose = () => {
    clearTimeout(draftConversion?.timer);
    draftConversion = null;
  };
  $('cancel-conversion').onclick = () => conversionDialog.close();
  $('convert-scope').onclick = () => {
    const conversion = draftConversion;
    if (!conversion) return;
    clearTimeout(conversion.timer);
    conversion.searchAll = !conversion.searchAll;
    void loadConversionRepositories(conversion);
  };
  $('convert-search').oninput = () => {
    const conversion = draftConversion;
    if (!conversion) return;
    ++conversion.request;
    conversion.repositoryId = null;
    $('convert-repositories').replaceChildren();
    $('submit-conversion').disabled = true;
    $('convert-more').hidden = true;
    clearTimeout(conversion.timer);
    updateConversionScope(conversion, $('convert-search').value.trim());
    conversion.timer = setTimeout(() => void loadConversionRepositories(conversion), 300);
  };
  $('convert-search').onkeydown = (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    if (!draftConversion) return;
    clearTimeout(draftConversion.timer);
    void loadConversionRepositories(draftConversion);
  };
  bindForm($('convert-form'), submitDraftConversion, $('submit-conversion'));
  addProjectGroup('', 'Personal');
  void loadPinnedProjects();
  void loadOrganizations();
}

let mounted = false;
host.onReady((context) => {
  applyHostReady(context, document.documentElement);
  if (mounted) return;
  mounted = true;
  init();
});
