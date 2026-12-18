#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { ProvesStack } from '../lib/proves-stack.mjs';
import { GithubDeployStack } from '../lib/github-stack.mjs';

const app = new App();
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION || 'us-east-1' };

new ProvesStack(app, app.node.tryGetContext('stackName') || 'Proves', {
  env,
  description: 'PROVES recruiting AI playbook: static site, serverless API, usage metering',
});

// Optional, deployed once by hand: `npx cdk deploy ProvesGithubDeploy -c githubRepo=owner/name`
const repo = app.node.tryGetContext('githubRepo');
if (repo) {
  new GithubDeployStack(app, 'ProvesGithubDeploy', {
    env,
    repo,
    branch: app.node.tryGetContext('githubBranch') || 'main',
    existingProviderArn: app.node.tryGetContext('githubOidcProviderArn'),
    ids: app.node.tryGetContext('githubIds'),
    description: 'Keyless GitHub Actions deploy role for PROVES',
  });
}
