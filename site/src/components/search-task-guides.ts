// Put an authored troubleshooting link above generated full-text matches for
// common symptoms. Pagefind still handles the query and other search results.
export function showTaskGuides(host: HTMLElement, dialog: HTMLDialogElement): () => void {
  const root = dialog.querySelector('#starlight__search');
  const template = host.querySelector<HTMLTemplateElement>('template[data-task-guides]');
  const region = template?.content.firstElementChild?.cloneNode(true);
  if (!root || !(region instanceof HTMLElement)) return () => {};

  const entries = [...region.querySelectorAll<HTMLElement>('li[data-queries]')]
    .map(element => ({ element, queries: element.dataset.queries?.split('|') ?? [] }));
  const normalize = (query: string) => query.toLowerCase().replace(/\s+/g, ' ').trim();
  const update = () => {
    const term = normalize(root.querySelector('input')?.value ?? '');
    const drawer = root.querySelector('.pagefind-ui__drawer');
    if (drawer && region.nextElementSibling !== drawer) drawer.before(region);
    for (const { element, queries } of entries) {
      element.hidden = !dialog.open || !queries.includes(term);
    }
    region.hidden = entries.every(({ element }) => element.hidden);
  };
  const observer = new MutationObserver(update);
  observer.observe(root, { childList: true, subtree: true });
  observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  root.addEventListener('input', update);
  update();
  return () => {
    observer.disconnect();
    root.removeEventListener('input', update);
    region.remove();
  };
}
