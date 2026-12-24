// JSON in printable ASCII: BEAST stores each other byte as four characters
export const toText = v => JSON.stringify(v).replace(/[\u007f-\uffff]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// a text's characters in the slot: a quote or a backslash takes two
export const textSize = text => text.length + (text.match(/["\\]/g) || []).length;

export const sizeOf = v => textSize(toText(v));
