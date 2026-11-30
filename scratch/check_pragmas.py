import sqlite3

conn = sqlite3.connect("backend/smart_classroom.db")
cursor = conn.cursor()

cursor.execute("PRAGMA journal_mode")
print("journal_mode:", cursor.fetchone()[0])

cursor.execute("PRAGMA busy_timeout")
print("busy_timeout:", cursor.fetchone()[0])

cursor.execute("PRAGMA synchronous")
print("synchronous:", cursor.fetchone()[0])

conn.close()

