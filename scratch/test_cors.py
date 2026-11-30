import sys
sys.path.insert(0, "backend")

from fastapi.testclient import TestClient
from app.main import app

c = TestClient(app)
r = c.options('/api/health', headers={'Origin': 'http://localhost:5174', 'Access-Control-Request-Method': 'GET'})
print('OPTIONS status:', r.status_code)
print('Access-Control-Allow-Origin:', r.headers.get('access-control-allow-origin'))
print('All headers:', dict(r.headers))

r2 = c.get('/api/health', headers={'Origin': 'http://localhost:5174'})
print('GET status:', r2.status_code)
print('GET Access-Control-Allow-Origin:', r2.headers.get('access-control-allow-origin'))

