import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupTimeline } from '../src/timeline-groups.js';

test('timeline groups adjacent actions from the same actor across page boundaries', () => {
  const event = (id, type, minute, login = 'alex') => ({
    id, __typename: type, actor: { login }, createdAt: new Date(Date.UTC(2026, 10, 26, 10, minute)).toISOString(),
  });
  const firstPage = [
    event('ref1', 'CrossReferencedEvent', 0),
    event('ref2', 'CrossReferencedEvent', 1),
    event('assign1', 'AssignedEvent', 2),
  ];
  const secondPage = [
    event('assign2', 'AssignedEvent', 3),
    event('assign3', 'AssignedEvent', 9),
    event('assign4', 'AssignedEvent', 10, 'sam'),
    event('comment', 'IssueComment', 11),
    event('assign5', 'AssignedEvent', 11, 'sam'),
    event('move1', 'ProjectV2ItemStatusChangedEvent', 12),
    event('move2', 'ProjectV2ItemStatusChangedEvent', 13),
  ];
  assert.deepEqual(groupTimeline([...firstPage, ...secondPage]).map((group) => group.map(({ id }) => id)), [
    ['ref1', 'ref2'], ['assign1', 'assign2'], ['assign3'], ['assign4'], ['comment'], ['assign5'], ['move1'], ['move2'],
  ]);
});
