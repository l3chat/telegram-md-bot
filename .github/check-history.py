"""Read local tracked blobs only. Never print matched data or filenames."""
import re
import subprocess as sp
import sys

patterns = [
    rb"(?<!\d)\d{7,12}:[\w-]{35}(?![\w-])",
    rb"\b(?:gh[pousr]_[a-zA-Z0-9]{36,}|github_pat_\w{50,})\b",
    rb"-----BEGIN (?:OPENSSH |RSA |EC )?PRIVATE KEY-----",
    rb"""(?i)(?:BOT_TOKEN|WEBHOOK_SECRET|CLOUDFLARE_API_TOKEN)["']?\s*[:=]\s*["']?[A-Za-z0-9_:.-]{20,}""",
]
pattern = re.compile(b"|".join(b"(?:" + p.replace(b"(?i)", b"") + b")" for p in patterns), re.I)
objects = sp.check_output(["git", "rev-list", "--objects", "--all", "--no-object-names"])
proc = sp.Popen(["git", "cat-file", "--batch"], stdin=sp.PIPE, stdout=sp.PIPE)
count = matches = 0
for oid in objects.splitlines():
    proc.stdin.write(oid + b"\n")
    proc.stdin.flush()
    _, kind, size = proc.stdout.readline().split()
    content = proc.stdout.read(int(size))
    if proc.stdout.read(1) != b"\n":
        sys.exit("Incomplete object stream")
    if kind == b"blob":
        count += 1
        matches += bool(pattern.search(content))
proc.stdin.close()
if proc.wait():
    sys.exit("Git history read failed")
print(f"Scanned {count} blobs, {matches} require private review")
sys.exit(bool(matches))
