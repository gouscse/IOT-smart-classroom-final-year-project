import socket

def test_bind(ip, port, sock_type):
    try:
        s = socket.socket(socket.AF_INET, sock_type)
        s.bind((ip, port))
        print(f"SUCCESS: Bound to {ip}:{port} ({'UDP' if sock_type == socket.SOCK_DGRAM else 'TCP'})")
        s.close()
    except Exception as e:
        print(f"FAILED: Cannot bind to {ip}:{port}: {e}")

test_bind("0.0.0.0", 8000, socket.SOCK_STREAM)
test_bind("127.0.0.1", 8000, socket.SOCK_STREAM)
test_bind("0.0.0.0", 4210, socket.SOCK_DGRAM)
test_bind("127.0.0.1", 4210, socket.SOCK_DGRAM)

