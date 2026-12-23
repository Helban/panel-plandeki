/** Children are nodes or plain strings: visitor text can only ever become a text node. */
export const element = (tag, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};
