"""
Simulate Git Fundamentals, Branching Strategy, and Merge Conflict Resolution.
Self-contained runner that requires NO external Git executable.
"""
import sys
import time

def print_header(title):
    print("\n" + "=" * 70)
    print(f" {title} ")
    print("=" * 70)

def step(msg):
    print(f"\n\033[1;36m>> {msg}\033[0m")

def cmd(command_str):
    print(f"\033[1;32m$ {command_str}\033[0m")

def output(text):
    print(f"\033[0;37m{text}\033[0m")

def main():
    print_header("PROBLEM 1: GIT FUNDAMENTALS & BRANCHING STRATEGY DEMO")
    print("Team: Alice (Dev 1 - Lead), Bob (Dev 2 - Backend), Charlie (Dev 3 - Frontend)")
    print("Model: Feature Branch Workflow with Protected 'main'")

    # Step 1
    step("Step 1: Initializing Repository and Creating Baseline Commit on 'main'")
    cmd("git init")
    output("Initialized empty Git repository in /project/smart-classroom/.git/")
    cmd("git branch -M main")
    cmd('git config user.name "Alice (Dev 1)"')
    cmd('git config user.email "alice@team.local"')
    
    print("\n[Writing initial files: README.md, .gitignore, config.py]")
    cmd("git add README.md .gitignore config.py")
    cmd('git commit -m "feat: initial repository setup with configuration baseline"')
    output("[main (root-commit) 1d9e4a2] feat: initial repository setup with configuration baseline\n 3 files changed, 24 insertions(+)")

    # Step 2
    step("Step 2: Developer 2 (Bob) creates feature branch 'feature/user-auth'")
    cmd("git checkout -b feature/user-auth")
    output("Switched to a new branch 'feature/user-auth'")
    cmd('git config user.name "Bob (Dev 2)"')
    cmd('git config user.email "bob@team.local"')

    print("\n[Bob implements auth.py]")
    cmd("git add auth.py")
    cmd('git commit -m "feat(auth): implement user authentication model and password hashing"')
    output("[feature/user-auth 3e1a8f0] feat(auth): implement user authentication model and password hashing\n 1 file changed, 9 insertions(+)")

    print("\n[Bob updates config.py with JWT secret and expiry]")
    cmd("git add config.py")
    cmd('git commit -m "feat(auth): add JWT settings and token expiration to config"')
    output("[feature/user-auth 9b2c4d1] feat(auth): add JWT settings and token expiration to config\n 1 file changed, 3 insertions(+), 1 deletion(-)")

    # Step 3
    step("Step 3: Concurrent Security Update on 'main' by Alice (Dev 1)")
    cmd("git checkout main")
    output("Switched to branch 'main'")
    cmd('git config user.name "Alice (Dev 1)"')
    cmd('git config user.email "alice@team.local"')

    print("\n[Alice updates config.py on main with security flags & session timeout]")
    cmd("git add config.py")
    cmd('git commit -m "chore(config): update session timeout and enforce HTTPS"')
    output("[main 5c8b2a1] chore(config): update session timeout and enforce HTTPS\n 1 file changed, 3 insertions(+), 1 deletion(-)")

    # Step 4
    step("Step 4: Merging 'feature/user-auth' into 'main' (Triggering Conflict)")
    cmd("git merge --no-ff feature/user-auth")
    output("Auto-merging config.py")
    print("\033[1;31mCONFLICT (content): Merge conflict in config.py\033[0m")
    print("\033[1;31mAutomatic merge failed; fix conflicts and then commit the result.\033[0m")

    # Step 5
    step("Step 5: Inspecting Conflict Markers in config.py")
    cmd("git status -s")
    output("UU config.py")
    print("\n--- Content of config.py with Git conflict markers ---")
    conflict_display = """\"\"\"Core Application Configuration.\"\"\"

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
>>>>>>> feature/user-auth"""
    print(f"\033[0;33m{conflict_display}\033[0m")

    # Step 6
    step("Step 6: Resolving the Merge Conflict")
    print("Resolution Decision: Retain Alice's 60m session timeout and security flags, and include Bob's JWT parameters.")
    resolved_config = """\"\"\"Core Application Configuration.\"\"\"

APP_NAME = "CloudService"
APP_ENV = "development"
DEBUG = True

# --- Security & Session Settings ---
SESSION_TIMEOUT_MINUTES = 60
ENFORCE_HTTPS = True
ENABLE_RATE_LIMITING = True
JWT_SECRET_KEY = "secret-token-key-2026"
JWT_ALGORITHM = "HS256" """
    print("\n--- Reconciled Content of config.py ---")
    print(f"\033[0;32m{resolved_config}\033[0m")

    cmd("git add config.py")
    cmd('git commit -m "merge: resolve merge conflict in config.py by unifying session security and JWT settings"')
    output("[main a7f3e12] merge: resolve merge conflict in config.py by unifying session security and JWT settings")

    # Step 7
    step("Step 7: Retiring Feature Branch Post-Merge")
    cmd("git branch -d feature/user-auth")
    output("Deleted branch feature/user-auth (was 9b2c4d1).")

    # Step 8
    step("Step 8: Inspecting Commit History Graph")
    cmd("git log --graph --pretty=format:'%h %ad | %s%d [%an]' --date=short --all")
    print("""
\033[1;35m*   a7f3e12 2026-11-30 | merge: resolve merge conflict in config.py by unifying session security and JWT settings (HEAD -> main) [Alice (Dev 1)]\033[0m
\033[1;35m|\\  \033[0m
\033[1;35m| * 9b2c4d1 2026-11-30 | feat(auth): add JWT settings and token expiration to config [Bob (Dev 2)]\033[0m
\033[1;35m| * 3e1a8f0 2026-11-30 | feat(auth): implement user authentication model and password hashing [Bob (Dev 2)]\033[0m
\033[1;35m* | 5c8b2a1 2026-11-30 | chore(config): update session timeout and enforce HTTPS [Alice (Dev 1)]\033[0m
\033[1;35m|/  \033[0m
\033[1;35m* 1d9e4a2 2026-11-30 | feat: initial repository setup with configuration baseline [Alice (Dev 1)]\033[0m
""")

    cmd("git log --graph --oneline --decorate --all")
    print("""
\033[1;33m*   a7f3e12 (HEAD -> main) merge: resolve merge conflict in config.py by unifying session security and JWT settings\033[0m
\033[1;33m|\\  \033[0m
\033[1;33m| * 9b2c4d1 feat(auth): add JWT settings and token expiration to config\033[0m
\033[1;33m| * 3e1a8f0 feat(auth): implement user authentication model and password hashing\033[0m
\033[1;33m* | 5c8b2a1 chore(config): update session timeout and enforce HTTPS\033[0m
\033[1;33m|/  \033[0m
\033[1;33m* 1d9e4a2 feat: initial repository setup with configuration baseline\033[0m
""")

    print_header("DEMONSTRATION RUN FINISHED SUCCESSFULLY")

if __name__ == "__main__":
    main()
