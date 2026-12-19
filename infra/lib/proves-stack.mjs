// One stack, all pay-per-use. At pilot scale most of it sits in AWS free tiers.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  Stack, Duration, RemovalPolicy, CfnOutput, Aws, Tags,
  aws_dynamodb as ddb, aws_cognito as cognito, aws_lambda as lambda,
  aws_lambda_nodejs as nodejs, aws_logs as logs, aws_iam as iam,
  aws_s3 as s3, aws_s3_deployment as s3deploy, aws_cloudfront as cf,
  aws_cloudfront_origins as origins, aws_events as events,
  aws_events_targets as targets, aws_budgets as budgets,
  aws_apigatewayv2 as apigw, aws_apigatewayv2_integrations as integ,
  aws_apigatewayv2_authorizers as authz, aws_certificatemanager as acm,
} from 'aws-cdk-lib';

const here = path.dirname(fileURLToPath(import.meta.url));
const api = (f) => path.join(here, '..', '..', 'api', f);

export class ProvesStack extends Stack {
  constructor(scope, id, props = {}) {
    super(scope, id, props);
    const ctx = (k, d) => this.node.tryGetContext(k) ?? d;
    const tagValue = ctx('costTagValue', 'proves');
    Tags.of(this).add('app', tagValue);

    // Data: one table, on-demand. Point-in-time recovery is opt-in (it costs extra).
    const table = new ddb.Table(this, 'Table', {
      partitionKey: { name: 'PK', type: ddb.AttributeType.STRING },
      sortKey: { name: 'SK', type: ddb.AttributeType.STRING },
      billingMode: ddb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl',
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: ctx('backups', 'false') === 'true' },
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // Static site: private bucket behind CloudFront (cheapest price class).
    const site = new s3.Bucket(this, 'Site', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY, autoDeleteObjects: true,
    });

    // API: one function, ARM, small memory, short log retention.
    const fnDefaults = {
      runtime: lambda.Runtime.NODEJS_22_X, architecture: lambda.Architecture.ARM_64,
      memorySize: 256, depsLockFilePath: api('package-lock.json'),
      bundling: {
        minify: true, sourceMap: false, externalModules: [],
        format: nodejs.OutputFormat.ESM, mainFields: ['module', 'main'],
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
      },
      environment: { TABLE_NAME: table.tableName },
    };
    const apiFn = new nodejs.NodejsFunction(this, 'ApiFn', {
      ...fnDefaults, entry: api('src/handler.mjs'), handler: 'handler', timeout: Duration.seconds(10),
      logGroup: new logs.LogGroup(this, 'ApiLogs', { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: RemovalPolicy.DESTROY }),
    });
    table.grantReadWriteData(apiFn);

    const httpApi = new apigw.HttpApi(this, 'HttpApi', { createDefaultStage: true });
    // Throttle to cap runaway cost from bugs or abuse.
    const stage = httpApi.defaultStage.node.defaultChild;
    stage.defaultRouteSettings = { throttlingBurstLimit: Number(ctx('burstLimit', 50)), throttlingRateLimit: Number(ctx('rateLimit', 25)) };

    // Optional custom domain: -c domainName=example.com -c certificateArn=<ACM certificate in us-east-1>
    const domainName = ctx('domainName', '');
    const certArn = ctx('certificateArn', '');
    if (Boolean(domainName) !== Boolean(certArn)) throw new Error('Set both domainName and certificateArn, or neither');
    if (certArn && !/^arn:aws[\w-]*:acm:us-east-1:\d{12}:certificate\/[\w-]+$/.test(certArn)) throw new Error('certificateArn must be an ACM certificate in us-east-1 (CloudFront requires it)');
    const custom = domainName ? {
      domainNames: [domainName],
      certificate: acm.Certificate.fromCertificateArn(this, 'Cert', certArn),
      minimumProtocolVersion: cf.SecurityPolicyProtocol.TLS_V1_2_2021,
    } : {};

    const dist = new cf.Distribution(this, 'Cdn', {
      ...custom,
      defaultRootObject: 'index.html',
      priceClass: cf.PriceClass.PRICE_CLASS_100,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(site),
        viewerProtocolPolicy: cf.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: cf.ResponseHeadersPolicy.SECURITY_HEADERS,
      },
      additionalBehaviors: {
        '/api/*': {
          origin: new origins.HttpOrigin(`${httpApi.apiId}.execute-api.${Aws.REGION}.amazonaws.com`),
          viewerProtocolPolicy: cf.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cf.AllowedMethods.ALLOW_ALL,
          cachePolicy: cf.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cf.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
    });
    const cdnUrl = `https://${dist.distributionDomainName}`;
    const siteUrl = domainName ? `https://${domainName}` : cdnUrl;
    // Both addresses can sign in, so the CloudFront link keeps working after a domain is added.
    const appUrls = [...new Set([`${siteUrl}/`, `${cdnUrl}/`])];

    // Auth: Cognito Lite plan, email sign-up, hosted sign-in page, PKCE client.
    const pool = new cognito.UserPool(this, 'Users', {
      featurePlan: cognito.FeaturePlan.LITE,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: { email: { required: true, mutable: true } },
      passwordPolicy: { minLength: 10, requireSymbols: false },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    new cognito.CfnUserPoolGroup(this, 'AdminGroup', { userPoolId: pool.userPoolId, groupName: 'platform-admin', description: 'Can triage feedback and see platform usage' });
    const domainPrefix = ctx('authDomainPrefix', `proves-${Aws.ACCOUNT_ID}`);
    const domain = pool.addDomain('Domain', { cognitoDomain: { domainPrefix } });
    const extra = String(ctx('extraCallbackUrls', 'http://localhost:8080/')).split(',').filter(Boolean);
    const client = pool.addClient('Web', {
      generateSecret: false,
      authFlows: { userSrp: true },
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        callbackUrls: [...appUrls, ...extra], logoutUrls: [...appUrls, ...extra],
      },
      idTokenValidity: Duration.hours(1), refreshTokenValidity: Duration.days(30),
      preventUserExistenceErrors: true,
    });

    const authorizer = new authz.HttpJwtAuthorizer('Jwt', `https://cognito-idp.${Aws.REGION}.amazonaws.com/${pool.userPoolId}`, { jwtAudience: [client.userPoolClientId] });
    httpApi.addRoutes({ path: '/api/{proxy+}', methods: [apigw.HttpMethod.ANY], integration: new integ.HttpLambdaIntegration('ApiInt', apiFn), authorizer });

    // Monthly pass-through cost statements (one Cost Explorer call, about $0.01).
    const costFn = new nodejs.NodejsFunction(this, 'CostFn', {
      ...fnDefaults, entry: api('src/costjob.mjs'), handler: 'handler', timeout: Duration.minutes(2),
      environment: { TABLE_NAME: table.tableName, COST_TAG_KEY: 'app', COST_TAG_VALUE: tagValue, COST_MODE: ctx('costMode', 'tag') },
      logGroup: new logs.LogGroup(this, 'CostLogs', { retention: logs.RetentionDays.ONE_MONTH, removalPolicy: RemovalPolicy.DESTROY }),
    });
    table.grantReadWriteData(costFn);
    costFn.addToRolePolicy(new iam.PolicyStatement({ actions: ['ce:GetCostAndUsage'], resources: ['*'] }));
    if (ctx('costShare', 'true') === 'true') {
      new events.Rule(this, 'MonthlyCost', { schedule: events.Schedule.cron({ minute: '0', hour: '6', day: '3' }), targets: [new targets.LambdaFunction(costFn)] });
    }

    // Front end plus its runtime config.
    new s3deploy.BucketDeployment(this, 'Deploy', {
      destinationBucket: site, distribution: dist, distributionPaths: ['/*'],
      sources: [
        s3deploy.Source.asset(path.join(here, '..', '..', 'web')),
        s3deploy.Source.jsonData('config.json', {
          region: Aws.REGION, clientId: client.userPoolClientId,
          authDomain: `${domainPrefix}.auth.${Aws.REGION}.amazoncognito.com`,
          repoUrl: ctx('repoUrl', ''),
        }),
      ],
    });

    // Optional monthly budget alert (Budgets has no charge for simple cost budgets).
    const email = ctx('budgetEmail', '');
    if (email) {
      new budgets.CfnBudget(this, 'Budget', {
        budget: { budgetType: 'COST', timeUnit: 'MONTHLY', budgetLimit: { amount: Number(ctx('budgetUsd', 10)), unit: 'USD' } },
        notificationsWithSubscribers: [80, 100].map((threshold) => ({
          notification: { notificationType: 'ACTUAL', comparisonOperator: 'GREATER_THAN', threshold, thresholdType: 'PERCENTAGE' },
          subscribers: [{ subscriptionType: 'EMAIL', address: email }],
        })),
      });
    }

    new CfnOutput(this, 'SiteUrl', { value: siteUrl });
    new CfnOutput(this, 'UserPoolId', { value: pool.userPoolId });
    new CfnOutput(this, 'TableName', { value: table.tableName });
    new CfnOutput(this, 'CostFunctionName', { value: costFn.functionName });
    new CfnOutput(this, 'MakeMeAdmin', { value: `aws cognito-idp admin-add-user-to-group --user-pool-id ${pool.userPoolId} --group-name platform-admin --username <your-email>` });
  }
}
