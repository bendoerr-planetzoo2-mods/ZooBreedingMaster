// A small stand-in for the page's DOM, for the page's tests: elements with classes, children, listeners and styles.
export function node(tag = 'div') {
    const classes = new Set();
    const listeners = {};
    const n = {
        tag, children: [], parentNode: null, textContent: '', value: '', type: '', style: {}, scrollTop: 0,
        get className() { return [...classes].join(' '); },
        set className(v) { classes.clear(); for (const c of String(v).split(/\s+/).filter(Boolean)) classes.add(c); },
        classList: { contains: c => classes.has(c), add: c => classes.add(c), remove: c => classes.delete(c) },
        get firstChild() { return n.children[0] || null; },
        appendChild(c) { if (!c || typeof c !== 'object') throw new TypeError('not a node'); if (c.parentNode) c.parentNode.removeChild(c); n.children.push(c); c.parentNode = n; return c; },
        removeChild(c) { const i = n.children.indexOf(c); if (i < 0) throw new Error('not a child'); n.children.splice(i, 1); c.parentNode = null; return c; },
        addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
        fire(ev, extra = {}) { for (const fn of listeners[ev] || []) fn({ preventDefault() {}, stopPropagation() {}, ...extra }); return (listeners[ev] || []).length; },
        // every element under this one with the class, in page order
        all(cls) { return n.children.flatMap(c => (c.classList.contains(cls) ? [c] : []).concat(c.all(cls))); },
        one(cls) { return n.all(cls)[0] || null; },
        // the text under it, a space between elements
        text() { return [n.textContent].concat(n.children.map(c => c.text())).filter(Boolean).join(' '); },
    };
    return n;
}
export const fakeDocument = () => ({ createElement: node, body: node('body') });
