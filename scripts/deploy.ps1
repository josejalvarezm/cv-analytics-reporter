# PowerShell deployment script for cv-analytics-reporter Lambda function

param(
    [string]$Environment = "production",
    [string]$Region = "us-east-1",
    [string]$RecipientEmail = "",
    [string]$SenderEmail = ""
)

$ErrorActionPreference = "Stop"

$StackName = "cv-analytics-reporter"
$InfrastructureStack = "cv-analytics-infrastructure"

# Validate email parameters
if ([string]::IsNullOrEmpty($RecipientEmail)) {
    Write-Host "❌ Error: RecipientEmail parameter is required" -ForegroundColor Red
    Write-Host "Usage: .\deploy.ps1 -RecipientEmail 'your@email.com' -SenderEmail '<PLACEHOLDER_NOREPLY_EMAIL>'" -ForegroundColor Yellow
    exit 1
}

if ([string]::IsNullOrEmpty($SenderEmail)) {
    Write-Host "❌ Error: SenderEmail parameter is required" -ForegroundColor Red
    Write-Host "Usage: .\deploy.ps1 -RecipientEmail 'your@email.com' -SenderEmail '<PLACEHOLDER_NOREPLY_EMAIL>'" -ForegroundColor Yellow
    exit 1
}

Write-Host "🚀 Deploying CV Analytics Reporter Lambda" -ForegroundColor Cyan
Write-Host "Environment: $Environment" -ForegroundColor Yellow
Write-Host "Region: $Region" -ForegroundColor Yellow
Write-Host "Recipient: $RecipientEmail" -ForegroundColor Yellow
Write-Host "Sender: $SenderEmail" -ForegroundColor Yellow

# Step 1: Install dependencies
Write-Host "`n📦 Installing dependencies..." -ForegroundColor Cyan
npm install --production

# Step 2: Build TypeScript
Write-Host "`n🔨 Building TypeScript..." -ForegroundColor Cyan
npm run build

# Step 3: Package Lambda function
Write-Host "`n📦 Creating deployment package..." -ForegroundColor Cyan
if (Test-Path "function.zip") { Remove-Item "function.zip" }

# Create zip with compiled code
Compress-Archive -Path "dist\*" -DestinationPath "function.zip"

# Add templates directory
Compress-Archive -Path "templates\*" -DestinationPath "function.zip" -Update

# Add node_modules (excluding AWS SDK)
$tempDir = New-Item -ItemType Directory -Path "temp-package" -Force
Copy-Item -Path "node_modules\*" -Destination $tempDir -Recurse -Exclude "@aws-sdk"
Compress-Archive -Path "$tempDir\*" -DestinationPath "function.zip" -Update
Remove-Item -Path $tempDir -Recurse -Force

# Step 4: Check if stack exists
Write-Host "`n🔍 Checking for existing stack..." -ForegroundColor Cyan
try {
    $existingStack = aws cloudformation describe-stacks `
        --stack-name $StackName `
        --region $Region `
        --output json 2>$null | ConvertFrom-Json
    $stackExists = $true
    Write-Host "Stack exists: $StackName" -ForegroundColor Green
} catch {
    $stackExists = $false
    Write-Host "Stack does not exist, will create: $StackName" -ForegroundColor Yellow
}

# Step 5: Update Lambda code (if function exists)
if ($stackExists) {
    Write-Host "`n📤 Updating Lambda function code..." -ForegroundColor Cyan
    $functionName = ($existingStack.Stacks[0].Outputs | Where-Object { $_.OutputKey -eq "ReporterFunctionName" }).OutputValue
    
    aws lambda update-function-code `
        --function-name $functionName `
        --zip-file fileb://function.zip `
        --region $Region
    
    Write-Host "⏳ Waiting for function update..." -ForegroundColor Cyan
    aws lambda wait function-updated `
        --function-name $functionName `
        --region $Region
}

# Step 6: Deploy CloudFormation stack
Write-Host "`n☁️  Deploying CloudFormation stack..." -ForegroundColor Cyan
aws cloudformation deploy `
    --template-file infrastructure/lambda.yaml `
    --stack-name $StackName `
    --parameter-overrides `
        Environment=$Environment `
        InfrastructureStackName=$InfrastructureStack `
        RecipientEmail=$RecipientEmail `
        SenderEmail=$SenderEmail `
        ReporterRoleArn=arn:aws:iam::474741569357:role/cv-analytics-reporter-lambda-role `
        AnalyticsTableName=cv-analytics-analytics `
    --capabilities CAPABILITY_IAM `
    --region $Region `
    --no-fail-on-empty-changeset

# Step 7: Update Lambda code for new stacks
if (-not $stackExists) {
    Write-Host "`n📤 Updating new Lambda function code..." -ForegroundColor Cyan
    $stack = aws cloudformation describe-stacks `
        --stack-name $StackName `
        --region $Region `
        --output json | ConvertFrom-Json
    
    $functionName = ($stack.Stacks[0].Outputs | Where-Object { $_.OutputKey -eq "ReporterFunctionName" }).OutputValue
    
    aws lambda update-function-code `
        --function-name $functionName `
        --zip-file fileb://function.zip `
        --region $Region
    
    aws lambda wait function-updated `
        --function-name $functionName `
        --region $Region
}

# Step 8: Verify deployment
Write-Host "`n✅ Verifying deployment..." -ForegroundColor Cyan
$functionConfig = aws lambda get-function `
    --function-name $functionName `
    --region $Region `
    --output json | ConvertFrom-Json

Write-Host "`nFunction Details:" -ForegroundColor Green
Write-Host "  Name: $($functionConfig.Configuration.FunctionName)"
Write-Host "  Runtime: $($functionConfig.Configuration.Runtime)"
Write-Host "  Last Modified: $($functionConfig.Configuration.LastModified)"
Write-Host "  State: $($functionConfig.Configuration.State)"

# Step 9: Get EventBridge schedule
$stack = aws cloudformation describe-stacks `
    --stack-name $StackName `
    --region $Region `
    --output json | ConvertFrom-Json

$scheduleRule = ($stack.Stacks[0].Outputs | Where-Object { $_.OutputKey -eq "ScheduleRuleName" }).OutputValue

Write-Host "`n✨ Deployment complete!" -ForegroundColor Green
Write-Host "Function: $functionName" -ForegroundColor Cyan
Write-Host "Schedule: $scheduleRule (Every Monday at 9 AM UTC)" -ForegroundColor Cyan
Write-Host "Recipient: $RecipientEmail" -ForegroundColor Cyan
Write-Host "Stack: $StackName" -ForegroundColor Cyan
Write-Host "Region: $Region" -ForegroundColor Cyan
Write-Host "`n⚠️  IMPORTANT: Verify $SenderEmail is verified in SES!" -ForegroundColor Yellow

# Cleanup
Remove-Item "function.zip" -Force

