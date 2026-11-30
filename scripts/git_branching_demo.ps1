# ==============================================================================
# Git Branching Strategy & Merge Conflict Resolution Demo (PowerShell)
# Designed for a 3-Developer Collaborative Team
# ==============================================================================

$DemoDir = "git_demo_repo"

Write-Host "=== 1. Initializing Git Repository ===" -ForegroundColor Cyan
if (Test-Path $DemoDir) {
    Remove-Item -Path $DemoDir -Recurse -Force
}
New-Item -ItemType Directory -Path $DemoDir | Out-Null
Set-Location -Path $DemoDir

# Initialize repository with default branch 'main'
git init
git branch -M main

# Configure initial developer identity (Alice - Dev 1)
git config user.name "Alice (Dev 1)"
git config user.email "alice@team.local"

# Create baseline files
@"
# Team Project

Collaborative application managed by a 3-developer team.
Workflow follows Feature Branch Workflow with protected main.
"@ | Set-Content -Path "README.md" -Encoding utf8

@"
*.pyc
__pycache__/
.env
.DS_Store
node_modules/
dist/
"@ | Set-Content -Path ".gitignore" -Encoding utf8

@"
"""Core Application Configuration."""

APP_NAME = "CloudService"
APP_ENV = "development"
DEBUG = True

# --- Security & Session Settings ---
SESSION_TIMEOUT_MINUTES = 30
"@ | Set-Content -Path "config.py" -Encoding utf8

git add README.md .gitignore config.py
git commit -m "feat: initial repository setup with configuration baseline"

Write-Host "Baseline commit created on 'main'." -ForegroundColor Green
Write-Host ""

Write-Host "=== 2. Creating Feature Branch for Developer 2 (Bob) ===" -ForegroundColor Cyan
git checkout -b feature/user-auth
git config user.name "Bob (Dev 2)"
git config user.email "bob@team.local"

@"
"""Authentication and token utilities."""
import hashlib

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def verify_password(password: str, hashed: str) -> bool:
    return hash_password(password) == hashed
"@ | Set-Content -Path "auth.py" -Encoding utf8

git add auth.py
git commit -m "feat(auth): implement user authentication model and password hashing"

@"
"""Core Application Configuration."""

APP_NAME = "CloudService"
APP_ENV = "development"
DEBUG = True

# --- Security & Session Settings ---
SESSION_TIMEOUT_MINUTES = 45
JWT_SECRET_KEY = "secret-token-key-2026"
JWT_ALGORITHM = "HS256"
"@ | Set-Content -Path "config.py" -Encoding utf8

git add config.py
git commit -m "feat(auth): add JWT settings and token expiration to config"

Write-Host "Bob completed 2 commits on 'feature/user-auth'." -ForegroundColor Green
Write-Host ""

Write-Host "=== 3. Simulating Concurrent Update on 'main' by Developer 1 (Alice) ===" -ForegroundColor Cyan
git checkout main
git config user.name "Alice (Dev 1)"
git config user.email "alice@team.local"

@"
"""Core Application Configuration."""

APP_NAME = "CloudService"
APP_ENV = "development"
DEBUG = True

# --- Security & Session Settings ---
SESSION_TIMEOUT_MINUTES = 60
ENFORCE_HTTPS = True
ENABLE_RATE_LIMITING = True
"@ | Set-Content -Path "config.py" -Encoding utf8

git add config.py
git commit -m "chore(config): update session timeout and enforce HTTPS"

Write-Host "Alice committed concurrent changes to 'main'." -ForegroundColor Green
Write-Host ""

Write-Host "=== 4. Merging Feature Branch into 'main' (Triggering Conflict) ===" -ForegroundColor Cyan
git merge --no-ff feature/user-auth
Write-Host ">> Merge conflict detected as expected in config.py!" -ForegroundColor Yellow
Write-Host ""

Write-Host "=== 5. Inspecting Conflict in config.py ===" -ForegroundColor Cyan
Get-Content -Path "config.py"
Write-Host ""

Write-Host "=== 6. Resolving Conflict and Finalizing Merge ===" -ForegroundColor Cyan
@"
"""Core Application Configuration."""

APP_NAME = "CloudService"
APP_ENV = "development"
DEBUG = True

# --- Security & Session Settings ---
SESSION_TIMEOUT_MINUTES = 60
ENFORCE_HTTPS = True
ENABLE_RATE_LIMITING = True
JWT_SECRET_KEY = "secret-token-key-2026"
JWT_ALGORITHM = "HS256"
"@ | Set-Content -Path "config.py" -Encoding utf8

git add config.py
git commit -m "merge: resolve merge conflict in config.py by unifying session security and JWT settings"

Write-Host "Merge conflict resolved and committed." -ForegroundColor Green
Write-Host ""

Write-Host "=== 7. Cleaning Up Feature Branch ===" -ForegroundColor Cyan
git branch -d feature/user-auth
Write-Host "Branch 'feature/user-auth' safely deleted post-merge." -ForegroundColor Green
Write-Host ""

Write-Host "=== 8. Visualizing Git Commit History (git log --graph) ===" -ForegroundColor Cyan
git log --graph --pretty=format:"%h %ad | %s%d [%an]" --date=short --all
Write-Host ""
Write-Host "--- One-line graph format ---" -ForegroundColor Yellow
git log --graph --oneline --decorate --all

Set-Location -Path ".."
Write-Host ""
Write-Host "=== Demo completed successfully! ===" -ForegroundColor Green
