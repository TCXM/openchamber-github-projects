const groupable = new Set(['CrossReferencedEvent', 'AssignedEvent', 'UnassignedEvent']);
const groupWindowMs = 5 * 60_000;

export function groupTimeline(events) {
  const groups = [];
  for (const event of events) {
    const previous = groups.at(-1);
    const first = previous?.[0];
    const actor = event.actor?.login;
    const gap = Date.parse(event.createdAt) - Date.parse(first?.createdAt);
    if (groupable.has(event.__typename) && first?.__typename === event.__typename &&
        actor && actor === first.actor?.login && gap >= 0 && gap <= groupWindowMs) {
      previous.push(event);
    } else {
      groups.push([event]);
    }
  }
  return groups;
}
