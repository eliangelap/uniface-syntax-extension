const { readFileSync } = require('node:fs');

const TRIGGER = 'create-branch';
const BASE_REF = 'refs/heads/develop';
const READ_ISSUE = `query ($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) {
        id
        ref(qualifiedName: "refs/heads/develop") { target { oid } }
        issue(number: $number) {
            id number title state
            labels(first: 100) { nodes { name } pageInfo { hasNextPage } }
            linkedBranches(first: 1) { totalCount }
            closedByPullRequestsReferences(first: 1) { totalCount }
        }
    }
}`;
const CREATE_BRANCH = `mutation ($input: CreateLinkedBranchInput!) {
    createLinkedBranch(input: $input) { linkedBranch { ref { name } } }
}`;

function branchName(number, title, labels) {
    if (!Number.isSafeInteger(number) || number < 1) {
        throw new Error('Invalid issue number.');
    }
    const bug = labels.includes('bug');
    const enhancement = labels.includes('enhancement');
    if (bug === enhancement) {
        throw new Error('Use exactly one of the bug or enhancement labels.');
    }
    const slug = title.normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64)
        .replace(/-+$/g, '') || 'issue';

    return (bug ? 'hotfix/' : 'feature/') + number + '-' + slug;
}

async function createIssueBranch({ event, repository, graphql }) {
    if (event.action !== 'labeled' || event.label?.name !== TRIGGER) {
        return { status: 'skipped', reason: 'Not a create-branch event.' };
    }
    if (event.repository?.full_name !== repository ||
        !Number.isSafeInteger(event.issue?.number) || event.issue.number < 1) {
        throw new Error('Invalid issue event or repository.');
    }
    const [owner, repo] = repository.split('/');
    const data = await graphql(READ_ISSUE, { owner, repo, number: event.issue.number });
    const target = data.repository;
    const issue = target?.issue;
    if (!issue || issue.number !== event.issue.number || issue.id !== event.issue.node_id) {
        throw new Error('Issue could not be verified.');
    }
    if (issue.state !== 'OPEN') {
        return { status: 'skipped', reason: 'Issue is closed.' };
    }
    if (issue.labels.pageInfo.hasNextPage) {
        throw new Error('Too many labels to classify the issue safely.');
    }
    const labels = issue.labels.nodes.map((label) => label.name);
    if (!labels.includes(TRIGGER)) {
        return { status: 'skipped', reason: 'Creation label was removed.' };
    }
    if (!issue.closedByPullRequestsReferences) {
        throw new Error('Could not verify linked pull requests.');
    }
    if (issue.linkedBranches.totalCount > 0 || issue.closedByPullRequestsReferences.totalCount > 0) {
        return { status: 'skipped', reason: 'Issue already has a linked branch or open pull request.' };
    }
    const name = branchName(issue.number, issue.title, labels);
    const oid = target.ref?.target?.oid;
    if (!/^[a-f0-9]{40}$/.test(oid ?? '')) {
        throw new Error('Could not verify ' + BASE_REF + '.');
    }
    // The GraphQL mutation creates the branch and its issue link atomically.
    // An existing name is rejected by GitHub; never overwrite an existing ref.
    const result = await graphql(CREATE_BRANCH, {
        input: { issueId: issue.id, repositoryId: target.id, name, oid },
    });
    if (result.createLinkedBranch?.linkedBranch?.ref?.name !== name) {
        throw new Error('Branch creation could not be confirmed. Check Development before retrying.');
    }
    return { status: 'created', name };
}

function githubClient(endpoint, token, fetchImpl = fetch) {
    return async (query, variables) => {
        const response = await fetchImpl(endpoint, {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            body: JSON.stringify({ query, variables }),
            signal: AbortSignal.timeout(30000),
        });
        if (!response.ok) throw new Error('GitHub API returned HTTP ' + response.status + '.');
        const result = await response.json();
        if (result.errors?.length || !result.data) {
            // Do not print API payloads, issue content or authentication data.
            throw new Error('GitHub GraphQL request failed. Check permissions or existing branch name.');
        }
        return result.data;
    };
}

async function main(env = process.env) {
    if (!env.GITHUB_TOKEN || !env.GITHUB_GRAPHQL_URL || !env.GITHUB_EVENT_PATH || !env.GITHUB_REPOSITORY) {
        throw new Error('Required GitHub Actions context is missing.');
    }
    const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
    return createIssueBranch({
        event,
        repository: env.GITHUB_REPOSITORY,
        graphql: githubClient(env.GITHUB_GRAPHQL_URL, env.GITHUB_TOKEN),
    });
}

if (require.main === module) {
    main().then((result) => {
        console.log(result.status === 'created' ? 'Linked branch created successfully.' : result.reason);
    }).catch(() => {
        console.error('Branch automation failed. Check the issue labels, Development section, develop ref and workflow permissions.');
        process.exitCode = 1;
    });
}

module.exports = { branchName, createIssueBranch, githubClient };
