// The local server for the Maestro tests: fakes the dictionary and word-bank-server, so a
// run gives the same answers every time and never posts test words to the live feed.
// Started by scripts/e2e.sh.

import { createServer } from 'node:http';

const PORT = Number(process.env.E2E_PORT ?? 4010);

const SUGGESTIONS = {
    words: ['example'],
    books: [{ title: 'Example Book', author: 'Example Author', year: '2000' }],
    sentences: ['This is an example sentence.'],
};

/**
 * Picks the reply to a request.
 *
 * @param {string} method - The HTTP method.
 * @param {string} path - The path, without the query.
 * @returns {{ status: number, body: unknown }} The status and JSON body to send.
 */
function reply(method, path) {
    const definitions = path.match(/^\/v1\/[\w-]+\/word\/([^/]+)\/definitions$/);
    if (definitions) {
        const word = decodeURIComponent(definitions[1]);
        const senses = [{ glosses: [`Test definition of ${word}.`] }];
        return { status: 200, body: { word, definitions: [{ pos: 'noun', senses }] } };
    }
    if (/^\/v1\/[\w-]+\/word\/[^/]+\/pronunciations$/.test(path)) {
        return { status: 200, body: { pronunciations: [] } };
    }
    if (/^\/v1\/[\w-]+\/search$/.test(path)) {
        return { status: 200, body: { results: [] } };
    }
    if (path === '/v1/suggestions') {
        return { status: 200, body: SUGGESTIONS };
    }
    if (path === '/v1/words') {
        return method === 'POST' ? { status: 201, body: {} } : { status: 200, body: [] };
    }
    if (path === '/health') {
        return { status: 200, body: { server: 'word-bank-e2e' } };
    }
    return { status: 404, body: { error: 'Not found' } };
}

createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    const { status, body } = reply(req.method ?? 'GET', pathname);
    console.log(`${req.method} ${req.url} -> ${status}`);
    req.resume(); // the POST body isn't needed, but has to be read
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
}).listen(PORT, () => console.log(`e2e server on port ${PORT}`));
