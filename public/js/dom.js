/** Children are nodes or plain strings: visitor text can only ever become a text node. */
export const element = (tag, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};

/** Says something that appeared while the person was already moving on to the next field. */
export const announce = (text) => {
  document.getElementById('announcer').textContent = text;
};
