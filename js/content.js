// Render trusted lesson data through a small, explicit DOM vocabulary.
const tags = new Set('b span li p ul td div details summary label input figure figcaption th tr br h3 kbd table thead tbody caption h2 strong ol em'.split(' '));
const attrs = new Set(['class','data-i','type','data-check','scope','data-swatches','data-picker-host']);
export function renderContent(host, nodes) {
  function build(node) {
    if (typeof node === 'string') return document.createTextNode(node);
    if (!node || !tags.has(node.tag)) throw Error('Unsupported lesson element');
    const el = document.createElement(node.tag);
    for (const [key,value] of Object.entries(node.attrs ?? {})) if (attrs.has(key)) el.setAttribute(key,value);
    for (const child of node.children ?? []) el.append(build(child));
    return el;
  }
  host.replaceChildren(...nodes.map(build));
}
