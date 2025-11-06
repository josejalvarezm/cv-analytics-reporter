# CI/CD Setup Instructions

This repository uses GitHub Actions for automated deployment to AWS.

## Required GitHub Secrets

You need to configure the following secrets in your GitHub repository:

### For All Repositories

Navigate to: **Settings → Secrets and variables → Actions → New repository secret**

Add these secrets:

1. **AWS_ACCESS_KEY_ID**
   - Your AWS IAM user access key ID
   - Should have permissions to deploy Lambda functions and CloudFormation stacks

2. **AWS_SECRET_ACCESS_KEY**
   - Your AWS IAM user secret access key
   - Keep this secure and never commit it to the repository

## How to Get AWS Credentials

### Option 1: Create New IAM User (Recommended)

```bash
# Create IAM user for GitHub Actions
aws iam create-user --user-name github-actions-cv-analytics

# Attach necessary policies
aws iam attach-user-policy \
  --user-name github-actions-cv-analytics \
  --policy-arn arn:aws:iam::aws:policy/AWSLambda_FullAccess

aws iam attach-user-policy \
  --user-name github-actions-cv-analytics \
  --policy-arn arn:aws:iam::aws:policy/AWSCloudFormationFullAccess

aws iam attach-user-policy \
  --user-name github-actions-cv-analytics \
  --policy-arn arn:aws:iam::aws:policy/IAMFullAccess

# Create access key
aws iam create-access-key --user-name github-actions-cv-analytics
```

The output will contain `AccessKeyId` and `SecretAccessKey`.

### Option 2: Use Existing AWS Profile Credentials

```powershell
# Get credentials from your cv-analytics profile
cat ~/.aws/credentials | Select-String -Pattern "cv-analytics" -Context 0,2
```

## Workflow Triggers

### Infrastructure Repository

- **On PR**: Runs `terraform validate` and `terraform plan`
- **On Push to main**: Runs `terraform apply` for changed infrastructure

### Processor Repository

- **On PR**: Runs tests and builds TypeScript
- **On Push to main**: Deploys Lambda function to AWS

### Reporter Repository

- **On PR**: Runs tests and builds TypeScript
- **On Push to main**: Deploys Lambda function to AWS

## Manual Workflow Trigger

You can manually trigger deployments from GitHub:

1. Go to **Actions** tab
2. Select the workflow
3. Click **Run workflow**
4. Select branch and click **Run workflow**

## Monitoring Deployments

### View Logs

1. Go to **Actions** tab
2. Click on the workflow run
3. Click on the job name to see detailed logs

### Deployment Status

Each deployment includes:
- ✅ Build and test phase
- ✅ AWS credentials verification
- ✅ CloudFormation deployment
- ✅ Lambda code update
- ✅ Smoke tests

## Troubleshooting

### Deployment Fails with "AccessDenied"

- Verify AWS credentials are configured correctly in GitHub secrets
- Check IAM user has necessary permissions

### Terraform State Lock

If Terraform deployment fails with "state locked":

```bash
# Unlock state manually
cd <infra-directory>
terraform force-unlock <LOCK_ID>
```

### Lambda Update Times Out

- Check CloudWatch Logs for the Lambda function
- Verify Lambda function exists in us-east-1 region
- Ensure IAM role has correct permissions

## Security Best Practices

1. **Rotate AWS credentials regularly**
2. **Use least-privilege IAM policies**
3. **Enable MFA on AWS account**
4. **Review GitHub Actions logs for sensitive data**
5. **Use GitHub's secret scanning**

## Next Steps

After configuring secrets:

1. Make a small change to test CI/CD
2. Create a PR to verify PR checks work
3. Merge to main to verify deployment works
4. Check AWS Console to confirm resources updated
