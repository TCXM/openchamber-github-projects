import assert from 'node:assert/strict';
import { test } from 'node:test';
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import { updateTask } from '../service/task-list.js';

test('Markdown source lines identify the correct task without touching other markers', () => {
  const markdown = new MarkdownIt({ html: false, breaks: true }).use(taskLists);
  const body = ['# Tasks', '', '```', '- [ ] Example', '```', '', '- [ ] Repeat', '  - [X] Repeat', '', '> 2. [ ] Repeat', ''].join('\r\n');
  const tasks = markdown.parse(body, {}).filter((token) => token.type === 'inline' &&
    token.children?.[0]?.content.startsWith('<input class="task-list-item-checkbox"'));
  assert.deepEqual(tasks.map((token) => token.map[0]), [6, 7, 9]);
  const checked = updateTask(body, tasks[2].map[0], true);
  assert.equal(checked, body.replace('> 2. [ ]', '> 2. [x]'));
  assert.equal(updateTask(checked, tasks[1].map[0], false), checked.replace('  - [X]', '  - [ ]'));
  assert.equal(updateTask(body, 0, true), null);
  assert.equal(updateTask(body, 6, false), body);
});
