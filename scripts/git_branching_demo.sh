#!/usr/bin/env bash
# ==============================================================================
# Git Branching Strategy & Merge Conflict Resolution Demo
# Designed for a 3-Developer Collaborative Team
# ==============================================================================
set -e

DEMO_DIR="git_demo_repo"

echo "=== 1. Initializing Git Repository ==="
rm -rf "$DEMO_DIR"
mkdir "$DEMO_DIR"
cd "$DEMO_DIR"

# Initialize repository with default branch 'main'
git init
git branch -M main

# Configure initial developer identity (Alice - Dev 1)
git config user.name "Alice (Dev 1)"
git config user.email "alice@team.local"

# Create baseline files
cat << 'EOF' > README.md
# Team Project

Collaborative application managed by a 3-developer team.
Workflow follows Feature Branch Workflow with protected main.
EOF

cat << 'EOF' > .gitignore
*.pyc
__pycache__/
.env
.DS_Store
node_modules/
dist/
EOF

cat << 'EOF' > config.py
"""Core Application Configuration."""

APP_NAME = "CloudService"
APP_ENV = "development"
DEBUG = True

# --- Security & Session Settings ---
SESSION_TIMEOUT_MINUTES = 30
EOF

git add README.md .gitignore config.py
git commit -m "feat: initial repository setup with configuration baseline"

echo "Baseline commit created on 'main'."
echo ""

echo "=== 2. Creating Feature Branch for Developer 2 (Bob) ==="
# Bob creates and switches to feature branch
git checkout -b feature/user-auth
git config user.name "Bob (Dev 2)"
git config user.email "bob@team.local"

# Bob adds authentication module
cat << 'EOF' > auth.py
"""Authentication and token utilities."""
import hashlib

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def verify_password(password: str, hashed: str) -> bool:
    return hash_password(password) == hashed
EOF

git add auth.py
git commit -m "feat(auth): implement user authentication model and password hashing"

# Bob updates config.py with JWT settings
cat << 'EOF' > config.py
"""Core Application Configuration."""

APP_NAME = "CloudService"
APP_ENV = "development"
DEBUG = True

# --- Security & Session Settings ---
SESSION_TIMEOUT_MINUTES = 45
JWT_SECRET_KEY = "secret-token-key-2026"
JWT_ALGORITHM = "HS256"
EOF

git add config.py
git commit -m "feat(auth): add JWT settings and token expiration to config"

echo "Bob completed 2 commits on 'feature/user-auth'."
echo ""

echo "=== 3. Simulating Concurrent Update on 'main' by Developer 1 (Alice) ==="
# Switch back to main
git checkout main
git config user.name "Alice (Dev 1)"
git config user.email "alice@team.local"

# Alice modifies the same section in config.py
cat << 'EOF' > config.py
"""Core Application Configuration."""

APP_NAME = "CloudService"
APP_ENV = "development"
DEBUG = True

# --- Security & Session Settings ---
SESSION_TIMEOUT_MINUTES = 60
ENFORCE_HTTPS = True
ENABLE_RATE_LIMITING = True
EOF

git add config.py
git commit -m "chore(config): update session timeout and enforce HTTPS"

echo "Alice committed concurrent changes to 'main'."
echo ""

echo "=== 4. Merging Feature Branch into 'main' (Triggering Conflict) ==="
set +e
git merge --no-ff feature/user-auth
MERGE_STATUS=$?
set -e

if [ $MERGE_STATUS -ne 0 ]; then
    echo ">> Merge conflict detected as expected in config.py!"
fi

echo ""
echo "=== 5. Inspecting Conflict in config.py ==="
cat config.py
echo ""

echo "=== 6. Resolving Conflict and Finalizing Merge ==="
# Resolve conflict by combining both feature additions:
# Retain Alice's HTTPS/Rate limiting & 60m timeout, plus Bob's JWT configurations.
cat << 'EOF' > config.py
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
EOF

# Stage the resolved file
git add config.py

# Complete the merge commit
git commit -m "merge: resolve merge conflict in config.py by unifying session security and JWT settings"

echo "Merge conflict resolved and committed."
echo ""

echo "=== 7. Cleaning Up Feature Branch ==="
git branch -d feature/user-auth
echo "Branch 'feature/user-auth' safely deleted post-merge."
echo ""

echo "=== 8. Visualizing Git Commit History (git log --graph) ==="
git log --graph --pretty=format:"%h %ad | %s%d [%an]" --date=short --all
echo ""
echo "--- One-line graph format ---"
git log --graph --oneline --decorate --all

echo ""
echo "=== Demo completed successfully! ==="
