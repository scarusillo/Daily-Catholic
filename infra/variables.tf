variable "domain" {
  description = "Your domain, e.g. thedailycatholic.com (registered in, or delegated to, Route 53)"
  type        = string
}

variable "region" {
  description = "Region for the S3 bucket"
  type        = string
  default     = "us-east-1"
}

variable "github_repo" {
  description = "GitHub repository allowed to deploy, owner/name"
  type        = string
  default     = "scarusillo/Daily-Catholic"
}

variable "github_repo_ids" {
  description = "The same repository with GitHub's permanent ids, as GitHub's deploy sign-in names it (owner@id/name@id)"
  type        = string
  default     = "scarusillo@140547250/Daily-Catholic@1428373722"
}

variable "create_github_oidc_provider" {
  description = "Set false if this AWS account already has the GitHub OIDC provider (e.g. from another project)"
  type        = bool
  default     = true
}

variable "budget_email" {
  description = "Email for a spending alert at 80% of budget_usd ('' to skip)"
  type        = string
  default     = ""
}

variable "budget_usd" {
  description = "Monthly budget for the alert"
  type        = number
  default     = 5
}

variable "dns_provider" {
  description = "\"route53\" when the domain's DNS is in Route 53; \"external\" (e.g. Cloudflare) to print the records instead"
  type        = string
  default     = "route53"
  validation {
    condition     = contains(["route53", "external"], var.dns_provider)
    error_message = "dns_provider must be \"route53\" or \"external\"."
  }
}

variable "accounts_lambda_concurrency" {
  description = "Reserved concurrency for the accounts Lambda (-1 = none). setup.sh sets 10 when the account's Lambda limit allows it."
  type        = number
  default     = -1
}
