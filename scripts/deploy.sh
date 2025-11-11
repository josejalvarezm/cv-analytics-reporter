#!/bin/bash
# Deployment script for cv-analytics-reporter Lambda function

set -e

# Configuration
STACK_NAME="cv-analytics-reporter"
ENVIRONMENT="${1:-production}"
REGION="eu-west-2"
INFRASTRUCTURE_STACK="cv-analytics-infrastructure"

# Email configuration (update these values)
RECIPIENT_EMAIL="${RECIPIENT_EMAIL:-your-email@example.com}"
SENDER_EMAIL="${SENDER_EMAIL:-<PLACEHOLDER_NOREPLY_EMAIL>}"

echo "🚀 Deploying CV Analytics Reporter Lambda"
echo "Environment: $ENVIRONMENT"
echo "Region: $REGION"
echo "Recipient: $RECIPIENT_EMAIL"

# Step 1: Install dependencies
echo "📦 Installing dependencies..."
npm install --production

# Step 2: Build TypeScript
echo "🔨 Building TypeScript..."
npm run build

# Step 3: Package Lambda function (including templates)
echo "📦 Creating deployment package..."
cd dist
zip -r ../function.zip . -x "*.map"
cd ..

# Add templates directory to the package
zip -r function.zip templates/

# Add node_modules (excluding AWS SDK)
zip -r function.zip node_modules -x "node_modules/@aws-sdk/*"

# Step 4: Get infrastructure exports
echo "🔍 Retrieving infrastructure stack outputs..."
aws cloudformation describe-stacks \
  --stack-name $INFRASTRUCTURE_STACK \
  --region $REGION \
  --query 'Stacks[0].Outputs' > /tmp/infrastructure-outputs.json

# Step 5: Update Lambda function code (if stack exists)
if aws cloudformation describe-stacks --stack-name $STACK_NAME --region $REGION >/dev/null 2>&1; then
  echo "📤 Updating existing Lambda function code..."
  FUNCTION_NAME=$(aws cloudformation describe-stacks \
    --stack-name $STACK_NAME \
    --region $REGION \
    --query 'Stacks[0].Outputs[?OutputKey==`ReporterFunctionName`].OutputValue' \
    --output text)
  
  aws lambda update-function-code \
    --function-name $FUNCTION_NAME \
    --zip-file fileb://function.zip \
    --region $REGION
  
  echo "⏳ Waiting for function update to complete..."
  aws lambda wait function-updated \
    --function-name $FUNCTION_NAME \
    --region $REGION
else
  echo "ℹ️  Stack does not exist yet, will create with CloudFormation..."
fi

# Step 6: Deploy CloudFormation stack
echo "☁️  Deploying CloudFormation stack..."
aws cloudformation deploy \
  --template-file infrastructure/lambda.yaml \
  --stack-name $STACK_NAME \
  --parameter-overrides \
    Environment=$ENVIRONMENT \
    InfrastructureStackName=$INFRASTRUCTURE_STACK \
    RecipientEmail=$RECIPIENT_EMAIL \
    SenderEmail=$SENDER_EMAIL \
  --capabilities CAPABILITY_IAM \
  --region $REGION \
  --no-fail-on-empty-changeset

# Step 7: Update Lambda code again (for new stacks)
if [ -z "$FUNCTION_NAME" ]; then
  echo "📤 Updating new Lambda function code..."
  FUNCTION_NAME=$(aws cloudformation describe-stacks \
    --stack-name $STACK_NAME \
    --region $REGION \
    --query 'Stacks[0].Outputs[?OutputKey==`ReporterFunctionName`].OutputValue' \
    --output text)
  
  aws lambda update-function-code \
    --function-name $FUNCTION_NAME \
    --zip-file fileb://function.zip \
    --region $REGION
  
  aws lambda wait function-updated \
    --function-name $FUNCTION_NAME \
    --region $REGION
fi

# Step 8: Verify deployment
echo "✅ Verifying deployment..."
aws lambda get-function \
  --function-name $FUNCTION_NAME \
  --region $REGION \
  --query 'Configuration.[FunctionName,Runtime,LastModified,State]' \
  --output table

# Step 9: Get EventBridge schedule
SCHEDULE_RULE=$(aws cloudformation describe-stacks \
  --stack-name $STACK_NAME \
  --region $REGION \
  --query 'Stacks[0].Outputs[?OutputKey==`ScheduleRuleName`].OutputValue' \
  --output text)

echo ""
echo "✨ Deployment complete!"
echo "Function: $FUNCTION_NAME"
echo "Schedule: $SCHEDULE_RULE (Every Monday at 9 AM UTC)"
echo "Recipient: $RECIPIENT_EMAIL"
echo "Stack: $STACK_NAME"
echo "Region: $REGION"
echo ""
echo "⚠️  IMPORTANT: Verify $SENDER_EMAIL is verified in SES!"

# Cleanup
rm -f function.zip

