// Zoo Breeding Master: one move asked of the game (ZBM.Moves, zbm.moves.lua; release 1 plan Z5) and its answer. Pure (Node
// tests).

export const SILENT_MS = 30000;     // Lua starts a move within 10 s or not at all, and looks at it for 12 s

// env: { trigger(event, text), setTimeout, clearTimeout }
export function createMoves(env) {
    const waiting = new Map();      // id -> { resolve, timer }
    let seq = 0;
    return {
        // todo: { id (entity id), guid, to (a habitat's entity id or 'trade') } -> { moved, why, again: ask later, paused: the zoo is }
        move(todo) {
            seq += 1;
            const id = `m${seq}`;
            return new Promise(resolve => {
                const timer = env.setTimeout(() => {
                    waiting.delete(id);
                    resolve({ moved: false, why: 'No answer from the game', again: true });
                }, SILENT_MS);
                waiting.set(id, { resolve, timer });
                env.trigger('ZBM_Move', [id, todo.id, todo.guid, todo.to].join('\t'));
            });
        },
        // ZBM_Moved(id, moved, why); "busy", "wait", "paused": the zoo isn't ready for it
        onAnswer(id, moved, why) {
            const w = waiting.get(String(id));
            if (!w) return;
            waiting.delete(String(id));
            env.clearTimeout(w.timer);
            w.resolve({ moved: moved === true, why: String(why || ''), again: moved !== true && ['busy', 'wait', 'paused'].includes(why), paused: moved !== true && why === 'paused' });
        },
    };
}
