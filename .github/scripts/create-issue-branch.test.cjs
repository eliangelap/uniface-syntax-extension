const assert = require('node:assert/strict');
const { test } = require('node:test');
const { branchName, createIssueBranch, githubClient } = require('./create-issue-branch.cjs');

const repository = 'example/project';
const oid = 'a'.repeat(40);
const event = { action: 'labeled', label: { name: 'create-branch' },
    repository: { full_name: repository }, issue: { number: 123, node_id: 'issue-id' } };
function fixture(overrides = {}) {
    const issue = { id: 'issue-id', number: 123, title: 'Corrigir formatação e ação',
        state: 'OPEN', labels: { nodes: [{ name: 'bug' }, { name: 'create-branch' }],
            pageInfo: { hasNextPage: false } }, linkedBranches: { totalCount: 0 },
        closedByPullRequestsReferences: { totalCount: 0 }, ...overrides };
    const calls = [];
    const graphql = async (query, variables) => {
        calls.push({ query, variables });
        return calls.length === 1
            ? { repository: { id: 'repo-id', ref: { target: { oid } }, issue } }
            : { createLinkedBranch: { linkedBranch: { ref: { name: variables.input.name } } } };
    };
    return { calls, graphql };
}

test('bug and enhancement use the required ASCII format', () => {
    assert.equal(branchName(80, 'Corrigir indentação de #define', ['bug']), 'hotfix/80-corrigir-indentacao-de-define');
    assert.equal(branchName(78, 'Renomear variáveis', ['enhancement']), 'feature/78-renomear-variaveis');
});
test('normalize combining accents, uppercase, symbols, slash and whitespace', () => {
    assert.equal(branchName(4, '  AÇÃO: cafe\u0301 / TESTE! 🔧  ', ['bug']), 'hotfix/4-acao-cafe-teste');
    assert.equal(branchName(4, '🚀', ['enhancement']), 'feature/4-issue');
    assert.match(branchName(4, 'a'.repeat(63) + '-long', ['bug']), /^hotfix\/4-a{63}$/);
});
test('reject missing, ambiguous labels and invalid issue numbers', () => {
    assert.throws(() => branchName(1, 'Example', []));
    assert.throws(() => branchName(1, 'Example', ['bug', 'enhancement']));
    assert.throws(() => branchName(-1, 'Example', ['bug']));
});
test('creates a native linked branch from the exact develop commit', async () => {
    const { calls, graphql } = fixture();
    const result = await createIssueBranch({ event, repository, graphql });
    assert.deepEqual(result, { status: 'created', name: 'hotfix/123-corrigir-formatacao-e-acao' });
    assert.match(calls[0].query, /refs\/heads\/develop/);
    assert.deepEqual(calls[1].variables.input, { issueId: 'issue-id', repositoryId: 'repo-id',
        oid, name: result.name });
    assert.match(calls[1].query, /createLinkedBranch/);
});
test('ignores unrelated label events without an API call', async () => {
    const { calls, graphql } = fixture();
    assert.equal((await createIssueBranch({ event: { ...event, label: { name: 'bug' } }, repository, graphql })).status, 'skipped');
    assert.equal(calls.length, 0);
});
test('rejects cross-repository events', async () => {
    const { calls, graphql } = fixture();
    await assert.rejects(createIssueBranch({ event, repository: 'other/project', graphql }));
    assert.equal(calls.length, 0);
});
for (const [name, overrides] of [
    ['closed issue', { state: 'CLOSED' }],
    ['existing linked branch', { linkedBranches: { totalCount: 1 } }],
    ['existing linked pull request', { closedByPullRequestsReferences: { totalCount: 1 } }],
    ['removed trigger label', { labels: { nodes: [{ name: 'bug' }], pageInfo: { hasNextPage: false } } }],
]) {
    test('does not create a branch for ' + name, async () => {
        const { calls, graphql } = fixture(overrides);
        assert.equal((await createIssueBranch({ event, repository, graphql })).status, 'skipped');
        assert.equal(calls.length, 1);
    });
}
test('fails closed on ambiguous classification', async () => {
    const { calls, graphql } = fixture({ labels: { nodes: ['bug', 'enhancement', 'create-branch'].map((name) => ({ name })),
        pageInfo: { hasNextPage: false } } });
    await assert.rejects(createIssueBranch({ event, repository, graphql }), /exactly one/);
    assert.equal(calls.length, 1);
});
test('does not retry or overwrite if GitHub rejects branch creation', async () => {
    const { calls, graphql } = fixture();
    let attempts = 0;
    await assert.rejects(createIssueBranch({ event, repository, graphql: async (...args) => {
        if (++attempts === 2) throw new Error('Conflict');
        return graphql(...args);
    } }), /Conflict/);
    assert.equal(attempts, 2);
    assert.equal(calls.length, 1);
});
test('GitHub transport passes variables independently and hides error payloads', async () => {
    const variables = { input: { name: 'feature/123-example' } };
    const graphql = githubClient('https://example.invalid/graphql', 'test-token', async (_, options) => {
        assert.deepEqual(JSON.parse(options.body), { query: 'mutation', variables });
        return { ok: true, json: async () => ({ errors: [{ message: 'private details' }] }) };
    });
    await assert.rejects(graphql('mutation', variables), (err) => !err.message.includes('private details'));
});
