// Change only the marker on the Markdown line reported by the parser.
// Preserve the original separators and surrounding text byte for byte.
const marker = /^[\t >]*(?:(?:[-+*]|\d{1,9}[.)])[\t >]+)+\[([ xX])\](?=[ \t])/;

export function taskMarker(line) {
  const match = marker.exec(line);
  return match ? { offset: match[0].length - 2, checked: match[1] !== ' ' } : null;
}

export function updateTask(body, line, checked) {
  if (!Number.isSafeInteger(line) || line < 0 || typeof checked !== 'boolean') return null;
  const parts = body.split(/(\r\n|\r|\n)/);
  const index = line * 2;
  const source = parts[index];
  const task = source === undefined ? null : taskMarker(source);
  if (!task) return null;
  if (task.checked === checked) return body;
  parts[index] = `${source.slice(0, task.offset)}${checked ? 'x' : ' '}${source.slice(task.offset + 1)}`;
  return parts.join('');
}
