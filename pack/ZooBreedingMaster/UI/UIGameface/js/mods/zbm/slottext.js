// How ZBM's data is written in its BEAST slot, and how many of the slot's characters it takes. One measure for the zoo's room
// (zoostore.js) and the run history that must fit it (run.js). No game imports, so Node can test it.

// JSON in printable ASCII: BEAST stores each other byte as four characters
export const toText = v => JSON.stringify(v).replace(/[\u007f-\uffff]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// a text's characters in the slot: a quote or a backslash takes two
export const textSize = text => text.length + (text.match(/["\\]/g) || []).length;

// the characters a value takes in the slot, as part of a zoo's text
export const sizeOf = v => textSize(toText(v));
