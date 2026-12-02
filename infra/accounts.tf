# Optional accounts (email + password), so people can keep their progress across devices.
# Nothing here is needed to use the site: the app works without an account, and hides every account
# feature until GET /api/config answers.
#
#   Amazon Cognito user pool  -> sign up, verify email by code, sign in, forgot password, delete account
#   DynamoDB table            -> one item per person (their Cognito "sub"): the app's progress backup JSON
#   Lambda + HTTP API         -> /api/config (public) and /api/progress (GET/PUT/DELETE, Cognito sign-in required)
#   CloudFront /api/*         -> the same address as the site, so the browser needs no CORS
#
# Cost at this size: $0. Cognito's free tier covers 10,000 monthly active users (Lite tier, no add-ons);
# DynamoDB on-demand, Lambda and the HTTP API stay far inside their free tiers, and both the Lambda's
# concurrency and the API's request rate are capped so a flood of requests cannot run up a bill.

locals {
  acct_name = "${replace(var.domain, ".", "-")}-accounts"
}

# ---------- Sign-in: Cognito ----------
resource "aws_cognito_user_pool" "accounts" {
  name                     = local.acct_name
  username_attributes      = ["email"] # people sign in with their email address
  auto_verified_attributes = ["email"]
  deletion_protection      = "INACTIVE"
  mfa_configuration        = "OFF"

  password_policy {
    minimum_length                   = 8
    require_lowercase                = false
    require_uppercase                = false
    require_numbers                  = false
    require_symbols                  = false
    temporary_password_validity_days = 7
  }

  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }
  }

  # Cognito's own sender: no setup, about 50 emails a day. Amazon SES can be added later for more (see DEPLOY.md).
  email_configuration {
    email_sending_account = "COGNITO_DEFAULT"
  }

  # one message for both languages (the same code is used to verify the email and to reset a password)
  verification_message_template {
    default_email_option = "CONFIRM_WITH_CODE"
    email_subject        = "The Daily Catholic: your code / tu código"
    email_message        = "Your Daily Catholic code is {####}\n\nTu código de The Daily Catholic es {####}"
  }

  admin_create_user_config {
    allow_admin_create_user_only = false
  }

  user_attribute_update_settings {
    attributes_require_verification_before_update = ["email"]
  }
}

resource "aws_cognito_user_pool_client" "web" {
  name                          = "web"
  user_pool_id                  = aws_cognito_user_pool.accounts.id
  generate_secret               = false # a public web app cannot keep a secret
  explicit_auth_flows           = ["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]
  prevent_user_existence_errors = "ENABLED"
  enable_token_revocation       = true
  supported_identity_providers  = ["COGNITO"]
  read_attributes               = ["email", "email_verified"]
  write_attributes              = ["email"]

  access_token_validity  = 60
  id_token_validity      = 60
  refresh_token_validity = 365
  token_validity_units {
    access_token  = "minutes"
    id_token      = "minutes"
    refresh_token = "days"
  }
}

# ---------- Storage: one item per person ----------
# Point-in-time recovery is left off: it is billed per GB stored, and this table is a convenience copy
# of data that also lives on each person's devices (each device merges before it uploads), not the only copy.
resource "aws_dynamodb_table" "progress" {
  name         = "${local.acct_name}-progress"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "sub"

  attribute {
    name = "sub"
    type = "S"
  }

  point_in_time_recovery {
    enabled = false
  }
}

# ---------- The API: one small Lambda ----------
data "archive_file" "progress" {
  type        = "zip"
  source_file = "${path.module}/lambda/progress/app.py"
  output_path = "${path.module}/.build/progress.zip"
}

resource "aws_cloudwatch_log_group" "progress" {
  name              = "/aws/lambda/${local.acct_name}-progress"
  retention_in_days = 14
}

data "aws_iam_policy_document" "lambda_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "progress" {
  name               = "${local.acct_name}-progress"
  assume_role_policy = data.aws_iam_policy_document.lambda_trust.json
}

# only its own table (read, write, delete one item) and its own log group
data "aws_iam_policy_document" "progress" {
  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:DeleteItem"]
    resources = [aws_dynamodb_table.progress.arn]
  }
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.progress.arn}:*"]
  }
}

resource "aws_iam_role_policy" "progress" {
  role   = aws_iam_role.progress.id
  policy = data.aws_iam_policy_document.progress.json
}

resource "aws_lambda_function" "progress" {
  function_name    = "${local.acct_name}-progress"
  role             = aws_iam_role.progress.arn
  runtime          = "python3.12"
  handler          = "app.handler"
  filename         = data.archive_file.progress.output_path
  source_code_hash = data.archive_file.progress.output_base64sha256
  memory_size      = 128
  timeout          = 5
  # -1 = no reservation. setup.sh sets 10 when the account allows it (a new AWS account's limit of 10 in total
  # cannot be reserved); the API's rate limit below bounds use either way.
  reserved_concurrent_executions = var.accounts_lambda_concurrency

  environment {
    variables = {
      TABLE        = aws_dynamodb_table.progress.name
      REGION       = var.region
      USER_POOL_ID = aws_cognito_user_pool.accounts.id
      CLIENT_ID    = aws_cognito_user_pool_client.web.id
    }
  }

  depends_on = [aws_cloudwatch_log_group.progress, aws_iam_role_policy.progress]
}

resource "aws_apigatewayv2_api" "accounts" {
  name          = local.acct_name
  protocol_type = "HTTP"
}

# The app sends its Cognito ID token in "x-bpm-token" rather than "Authorization": CloudFront does not pass
# the Authorization header on to the origin for GET requests unless it is part of the cache key, and these
# responses must never be cached.
resource "aws_apigatewayv2_authorizer" "cognito" {
  api_id           = aws_apigatewayv2_api.accounts.id
  name             = "cognito"
  authorizer_type  = "JWT"
  identity_sources = ["$request.header.x-bpm-token"]
  jwt_configuration {
    audience = [aws_cognito_user_pool_client.web.id]
    issuer   = "https://${aws_cognito_user_pool.accounts.endpoint}"
  }
}

resource "aws_apigatewayv2_integration" "progress" {
  api_id                 = aws_apigatewayv2_api.accounts.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.progress.invoke_arn
  payload_format_version = "2.0"
  timeout_milliseconds   = 6000
}

resource "aws_apigatewayv2_route" "config" {
  api_id    = aws_apigatewayv2_api.accounts.id
  route_key = "GET /api/config"
  target    = "integrations/${aws_apigatewayv2_integration.progress.id}"
}

resource "aws_apigatewayv2_route" "progress" {
  for_each           = toset(["GET", "PUT", "DELETE"])
  api_id             = aws_apigatewayv2_api.accounts.id
  route_key          = "${each.value} /api/progress"
  target             = "integrations/${aws_apigatewayv2_integration.progress.id}"
  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.accounts.id
  name        = "$default"
  auto_deploy = true
  # at most 10 requests a second (bursts of 20) across everyone; far above what the app needs
  default_route_settings {
    throttling_burst_limit = 20
    throttling_rate_limit  = 10
  }
}

resource "aws_lambda_permission" "api" {
  statement_id  = "api-gateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.progress.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.accounts.execution_arn}/*/*"
}

# used by the /api/* behavior on the site's CloudFront distribution (main.tf)
data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "all_but_host" {
  name = "Managed-AllViewerExceptHostHeader"
}
