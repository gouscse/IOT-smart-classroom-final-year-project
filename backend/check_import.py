from app.main import app
print("Import OK:", app.title)
for r in app.routes:
    path = getattr(r, "path", str(r))
    methods = getattr(r, "methods", None)
    print(f"  {methods or ''} {path}")
