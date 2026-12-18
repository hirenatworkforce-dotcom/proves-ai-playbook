// Lets GitHub Actions deploy PROVES without stored AWS keys.
// GitHub signs a short-lived OIDC token; AWS trusts it only for one repository
// and one branch, and the role may only assume the CDK bootstrap roles.
import { Stack, CfnOutput, Duration } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';

export class GithubDeployStack extends Stack {
  constructor(scope, id, props) {
    super(scope, id, props);
    const { repo, branch = 'main', existingProviderArn, ids } = props;
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('githubRepo must look like owner/name');
    const [owner, name] = repo.split('/');
    // GitHub's subject claim now carries immutable IDs: repo:<owner>@<ownerId>/<repo>@<repoId>:ref:...
    // With ids ("<ownerId>/<repoId>") we trust that exact identity; the older form stays for compatibility.
    if (ids && !/^\d+\/\d+$/.test(ids)) throw new Error('githubIds must look like <ownerId>/<repoId>');
    const [oid, rid] = ids ? ids.split('/') : ['*', '*'];
    const subs = [`repo:${repo}:ref:refs/heads/${branch}`, `repo:${owner}@${oid}/${name}@${rid}:ref:refs/heads/${branch}`];

    const provider = existingProviderArn
      ? iam.OpenIdConnectProvider.fromOpenIdConnectProviderArn(this, 'Provider', existingProviderArn)
      : new iam.OpenIdConnectProvider(this, 'Provider', {
          url: 'https://token.actions.githubusercontent.com',
          clientIds: ['sts.amazonaws.com'],
        });

    const role = new iam.Role(this, 'DeployRole', {
      description: `GitHub Actions deploy for ${repo} (${branch} only)`,
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.WebIdentityPrincipal(provider.openIdConnectProviderArn, {
        StringEquals: { 'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com' },
        StringLike: { 'token.actions.githubusercontent.com:sub': subs },
      }),
    });
    // Only the roles that `cdk bootstrap` created. CloudFormation does the rest.
    role.addToPolicy(new iam.PolicyStatement({
      actions: ['sts:AssumeRole'],
      resources: [`arn:${this.partition}:iam::${this.account}:role/cdk-*`],
    }));

    new CfnOutput(this, 'DeployRoleArn', {
      value: role.roleArn,
      description: 'Save as the AWS_DEPLOY_ROLE repository variable in GitHub',
    });
  }
}
