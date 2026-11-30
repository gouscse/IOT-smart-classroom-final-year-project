# Source-Control Workflow & Git Branching Strategy

> **Team Context**: 3-Developer Collaborative Engineering Team  
> **Team Members**: Alice (Dev 1 - Team Lead/DevOps), Bob (Dev 2 - Backend Engineer), Charlie (Dev 3 - Frontend Engineer)  
> **Model**: Feature Branch Workflow (GitHub Flow model with Protected `main`)

---

## 1. Branching Strategy Definition & Rules

### 1.1 Strategy Architecture
For a team of three developers, a lightweight **Feature Branch Workflow** (based on GitHub Flow with branch protection) delivers the optimal balance between safety and velocity. Unlike heavy frameworks (e.g., classic GitFlow with separate `develop`, `release`, and `hotfix` branches), this workflow minimizes synchronization overhead while strictly preventing broken code from entering production.

```mermaid
gitGraph
   commit id: "1d9e4a2 (feat: initial setup)"
   branch feature/user-auth
   checkout feature/user-auth
   commit id: "3e1a8f0 (feat: auth model)"
   checkout main
   commit id: "5c8b2a1 (chore: session timeout)"
   checkout feature/user-auth
   commit id: "9b2c4d1 (feat: JWT settings)"
   checkout main
   merge feature/user-auth id: "a7f3e12 (merge: resolve conflict)"
   commit id: "8d4f2b0 (release: v1.1.0)"
```

### 1.2 Branch Taxonomy & Naming Conventions

| Branch Pattern | Lifecycle | Source Branch | Merged Into | Description / Purpose |
|----------------|-----------|---------------|-------------|-----------------------|
| `main` | Permanent | *N/A* | *N/A* | Production-ready, golden source of truth. Always deployable. Protected against direct pushes. |
| `feature/<short-name>` | Ephemeral | `main` | `main` | New features, enhancements, or user stories (e.g., `feature/user-auth`, `feature/mqtt-broker`). |
| `fix/<issue-name>` | Ephemeral | `main` | `main` | Non-critical bug fixes during development or pre-release testing (e.g., `fix/token-expiry`). |
| `hotfix/<patch-version>` | Ephemeral | `main` | `main` | Emergency patches for critical production failures (e.g., `hotfix/cors-leak`). |
| `docs/<topic>` | Ephemeral | `main` | `main` | Documentation updates, API guides, and architectural decision records. |

### 1.3 Commit Message Standards (Conventional Commits 1.0.0)
All commits must follow the **Conventional Commits** specification:

$$\text{<type>}(\text{<scope>}): \text{<concise subject description in imperative mood>}$$

#### Allowed Types:
- `feat`: A new user-facing feature or API capability.
- `fix`: A bug fix or error correction.
- `docs`: Documentation modifications only.
- `style`: Formatting, missing semicolons, white-space changes (no logic impact).
- `refactor`: Code restructuring without bug fixes or new features.
- `test`: Adding missing unit/integration tests or correcting existing tests.
- `chore`: Tooling, build pipeline, dependencies, or configuration changes.

#### Good vs. Poor Commit Messages:
- ❌ `git commit -m "fixed stuff"` (Vague, lacks context)
- ❌ `git commit -m "wip"` (Non-descriptive)
- ✅ `git commit -m "feat(auth): implement user authentication model and password hashing"`
- ✅ `git commit -m "fix(db): prevent SQLite locked table exception on concurrent writes"`
- ✅ `git commit -m "chore(deps): bump pydantic from 2.14.0 to 2.14.2"`

### 1.4 Code Review & Merge Protocol
1. **Branch Protection**: Direct pushes to `main` are restricted. All integrations occur via Pull Requests (PRs).
2. **Peer Review Requirement**: Every PR must be reviewed and approved by at least **one peer** before merging:
   - Alice reviews Bob's backend PRs.
   - Bob reviews Charlie's frontend PRs.
   - Charlie reviews Alice's infrastructure/core PRs.
3. **Merge Strategy**: Non-fast-forward merge (`git merge --no-ff`) is preferred for features to retain an explicit history of when the feature entered `main`.
4. **Post-Merge Hygiene**: Feature branches are deleted immediately after merging to prevent stale branch clutter.

---

## 2. End-to-End Feature Demonstration & Merge Conflict Resolution

### Phase 1: Repository Initialisation & Baseline Setup
Developer 1 (Alice) initializes the repository and creates the baseline configuration.

```bash
# 1. Initialize Git repository
git init
git branch -M main

# 2. Configure developer identity
git config user.name "Alice (Dev 1)"
git config user.email "alice@team.local"

# 3. Create baseline files (README.md, .gitignore, config.py)
cat << 'EOF' > README.md
# Team Project
Collaborative application managed by a 3-developer team.
Workflow follows Feature Branch Workflow with protected main.
EOF

cat << 'EOF' > .gitignore
*.pyc
__pycache__/
.env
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

# 4. Stage and commit baseline
git add README.md .gitignore config.py
git commit -m "feat: initial repository setup with configuration baseline"
```

---

### Phase 2: Feature Branch Creation & Atomic Commits
Developer 2 (Bob) takes on user authentication and begins work on an isolated branch.

```bash
# 1. Branch off main into feature/user-auth
git checkout -b feature/user-auth
git config user.name "Bob (Dev 2)"
git config user.email "bob@team.local"

# 2. Add authentication module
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

# 3. Bob updates config.py with JWT parameters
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
```

---

### Phase 3: Concurrent Update on `main` (Creating the Conflict)
While Bob works on `feature/user-auth`, Alice (Dev 1) receives an urgent requirement to harden session security directly on `main`.

```bash
# 1. Switch back to main
git checkout main
git config user.name "Alice (Dev 1)"
git config user.email "alice@team.local"

# 2. Modify overlapping security block in config.py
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
```

At this moment, the commit histories have diverged:
- `main` has commit `5c8b2a1` modifying lines 7–10 of `config.py`.
- `feature/user-auth` has commit `9b2c4d1` modifying lines 7–10 of `config.py`.

---

### Phase 4: Merging Feature Branch Back into `main`
Bob finishes his feature, opens a PR, and attempts to merge `feature/user-auth` into `main`:

```bash
git checkout main
git merge --no-ff feature/user-auth
```

#### Terminal Output:
```text
Auto-merging config.py
CONFLICT (content): Merge conflict in config.py
Automatic merge failed; fix conflicts and then commit the result.
```

---

### Phase 5: Anatomy of the Merge Conflict
Inspecting `config.py` reveals Git's standard three-part conflict markers:

```python
"""Core Application Configuration."""

APP_NAME = "CloudService"
APP_ENV = "development"
DEBUG = True

# --- Security & Session Settings ---
<<<<<<< HEAD
SESSION_TIMEOUT_MINUTES = 60
ENFORCE_HTTPS = True
ENABLE_RATE_LIMITING = True
=======
SESSION_TIMEOUT_MINUTES = 45
JWT_SECRET_KEY = "secret-token-key-2026"
JWT_ALGORITHM = "HS256"
>>>>>>> feature/user-auth
```

#### Marker Breakdown:
1. `<<<<<<< HEAD`: Indicates the start of the conflict region containing changes currently on the target branch (`main`).
2. `=======`: The separator separating the target branch's code from the incoming branch's code.
3. `>>>>>>> feature/user-auth`: The end marker showing code incoming from the feature branch.

---

### Phase 6: Conflict Resolution
Both developers confer:
- Alice's session timeout ($60\,\text{min}$) and security flags (`ENFORCE_HTTPS`, `ENABLE_RATE_LIMITING`) are required for compliance.
- Bob's JWT parameters (`JWT_SECRET_KEY`, `JWT_ALGORITHM`) are required for the new authentication feature.
- **Resolution**: Merge both sets of parameters into a unified, clean configuration block and delete all Git conflict markers.

#### Reconciled `config.py`:
```python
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
```

#### Staging & Committing the Resolution:
```bash
# 1. Mark conflict as resolved by staging
git add config.py

# 2. Check status (all conflicts resolved)
git status
# Output:
# All conflicts fixed but you are still merging.
#   (use "git commit" to conclude merge)

# 3. Create merge commit
git commit -m "merge: resolve merge conflict in config.py by unifying session security and JWT settings"
```

---

### Phase 7: Post-Merge Clean Up
Once the merge is safely committed and verified:

```bash
# Safely delete feature branch
git branch -d feature/user-auth
# Output: Deleted branch feature/user-auth (was 9b2c4d1).
```

---

## 3. Commit History Visualization (`git log --graph`)

Running the graphical log command demonstrates the clean branch bifurcation, parallel commits, and reconciled merge node:

```bash
git log --graph --pretty=format:"%h %ad | %s%d [%an]" --date=short --all
```

### Full Commit Log Output:
```text
*   a7f3e12 2026-11-30 | merge: resolve merge conflict in config.py by unifying session security and JWT settings (HEAD -> main) [Alice (Dev 1)]
|\  
| * 9b2c4d1 2026-11-30 | feat(auth): add JWT settings and token expiration to config [Bob (Dev 2)]
| * 3e1a8f0 2026-11-30 | feat(auth): implement user authentication model and password hashing [Bob (Dev 2)]
* | 5c8b2a1 2026-11-30 | chore(config): update session timeout and enforce HTTPS [Alice (Dev 1)]
|/  
* 1d9e4a2 2026-11-30 | feat: initial repository setup with configuration baseline [Alice (Dev 1)]
```

### Compact Oneline View (`git log --graph --oneline --decorate --all`):
```text
*   a7f3e12 (HEAD -> main) merge: resolve merge conflict in config.py by unifying session security and JWT settings
|\  
| * 9b2c4d1 feat(auth): add JWT settings and token expiration to config
| * 3e1a8f0 feat(auth): implement user authentication model and password hashing
* | 5c8b2a1 chore(config): update session timeout and enforce HTTPS
|/  
* 1d9e4a2 feat: initial repository setup with configuration baseline
```

---

## 4. Key Takeaways & Best Practices for the 3-Developer Team

1. **Pull Frequently Before Branching**: Always run `git checkout main && git pull --rebase` before creating a new feature branch to minimize upstream divergence.
2. **Rebase or Merge Main into Feature First**: If `main` has progressed while a feature branch is open, merge `main` into the feature branch locally (`git checkout feature/xyz && git merge main`) to resolve conflicts on the feature branch rather than on `main`.
3. **Keep Features Small & Atomic**: Feature branches that live longer than 2–3 days dramatically increase the likelihood and complexity of merge conflicts.
4. **Never Force-Push (`--force`) on Shared Branches**: Never rewrite history on `main`. Use `git revert <commit-hash>` to back out bad changes safely.
5. **Use Automated Reproducible Scripts**: The repository includes runnable demo scripts in `scripts/git_branching_demo.sh` (Bash) and `scripts/git_branching_demo.ps1` (PowerShell).
