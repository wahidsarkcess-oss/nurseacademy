/**
 * Wraps occurrences of text inside a container in <mark> elements, without
 * touching markup. Used for saved highlights and for find-in-lesson.
 */
export function clearMarks(root: HTMLElement, attr: string) {
  root.querySelectorAll(`mark[${attr}]`).forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  });
}

export function markText(root: HTMLElement, needle: string, attr: string, value: string, opts: { all?: boolean } = {}): HTMLElement[] {
  const q = needle.trim().toLowerCase();
  if (q.length < 2) return [];
  const found: HTMLElement[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
  for (const node of nodes) {
    let current: Text | null = node;
    while (current) {
      const idx: number = current.data.toLowerCase().indexOf(q);
      if (idx < 0) break;
      const match: Text = current.splitText(idx);
      const rest: Text = match.splitText(q.length);
      const mark = document.createElement("mark");
      mark.setAttribute(attr, value);
      match.parentNode?.insertBefore(mark, match);
      mark.appendChild(match);
      found.push(mark);
      if (!opts.all) return found;
      current = rest;
    }
  }
  return found;
}
