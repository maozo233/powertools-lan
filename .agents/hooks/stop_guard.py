import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKELETON_PREFIXES = ('src/', 'bin/', 'desktop/')
SKELETON_EXACT = set()
CHECK_EXTS = ('.mjs', '.js')
CHECK_KIND = 'node'
HOOK_PREFIXES = (
    ".agents/hooks/",
    ".cursor/hooks/",
    ".claude/hooks/",
    ".codex/hooks/",
    ".github/hooks/",
    ".windsurf/hooks/",
    ".agents/skills/",
    ".cursor/skills/",
    ".claude/skills/",
)
CHEAT_RE = re.compile(
    r"(?:\.skip\s*\(|\bxit\s*\(|\bit\.only\s*\(|@ts-ignore\b|@unittest\.skip\b|pytest\.mark\.skip\b)"
)


def parse_host(argv):
    if "--host" in argv:
        idx = argv.index("--host")
        if idx + 1 < len(argv):
            return argv[idx + 1].strip().lower()
    return "antigravity"


def is_excluded(rel):
    return any(rel.startswith(p) for p in HOOK_PREFIXES)


def should_bypass(host, payload):
    if not isinstance(payload, dict):
        return True
    if host == "cursor":
        return int(payload.get("loop_count") or 0) > 0
    if host in ("claude", "codex"):
        return payload.get("stop_hook_active") is True
    return (
        payload.get("continuationActive") is True
        or int(payload.get("executionNum") or 0) > 0
        or payload.get("terminationReason") in ("USER_CANCELED", "ERROR")
    )


def emit_followup(host, reason):
    if host == "cursor":
        print(json.dumps({"followup_message": reason}, ensure_ascii=False))
    elif host in ("claude", "codex"):
        print(json.dumps({"decision": "block", "reason": reason}, ensure_ascii=False))
    else:
        print(json.dumps({"decision": "continue", "reason": reason}, ensure_ascii=False))


def scan_file_cheats(rel):
    hits = []
    if is_excluded(rel) or not rel.endswith((".py", ".ts", ".tsx", ".js", ".jsx", ".mjs")):
        return hits
    target = ROOT / rel
    if not target.is_file():
        return hits
    try:
        for idx, txt in enumerate(target.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
            if CHEAT_RE.search(txt):
                hits.append(f"{rel}:{idx}: {txt.strip()[:120]}")
    except Exception:
        return hits
    return hits


def scan_added_cheats(payload):
    hits = []
    has_git = (ROOT / ".git").exists()
    if has_git:
        try:
            diff = subprocess.run(
                ["git", "diff", "--unified=0", "--no-color"],
                cwd=str(ROOT),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=10,
            ).stdout
        except Exception:
            diff = ""
        cur = ""
        for line in diff.splitlines():
            if line.startswith("+++ b/"):
                cur = line[6:].strip()
                continue
            if not cur or is_excluded(cur) or not line.startswith("+") or line.startswith("+++"):
                continue
            body = line[1:]
            if CHEAT_RE.search(body):
                hits.append(f"{cur}: {body.strip()[:120]}")
        try:
            status = subprocess.run(
                ["git", "status", "--porcelain"],
                cwd=str(ROOT),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=10,
            ).stdout
        except Exception:
            status = ""
        for row in status.splitlines():
            if not row.startswith("?? "):
                continue
            rel = row[3:].strip().strip('"').replace("\\", "/")
            hits.extend(scan_file_cheats(rel))
        return hits

    if isinstance(payload.get("modified_files"), list):
        for raw in payload["modified_files"]:
            rel = str(raw).replace("\\", "/")
            try:
                p = Path(rel)
                if p.is_absolute():
                    rel = p.resolve().relative_to(ROOT).as_posix()
            except Exception:
                continue
            hits.extend(scan_file_cheats(rel))
    return hits


def collect_touched_skeleton(payload):
    candidates = []
    if isinstance(payload.get("modified_files"), list):
        for raw in payload["modified_files"]:
            rel = str(raw).replace("\\", "/")
            try:
                p = Path(rel)
                if p.is_absolute():
                    rel = p.resolve().relative_to(ROOT).as_posix()
            except Exception:
                continue
            candidates.append(rel)
    elif (ROOT / ".git").exists():
        try:
            out = subprocess.run(
                ["git", "status", "--porcelain"],
                cwd=str(ROOT),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=10,
            ).stdout
            for row in out.splitlines():
                if len(row) > 3:
                    candidates.append(row[3:].strip().strip('"').replace("\\", "/"))
        except Exception:
            pass
    targets = []
    for rel in candidates:
        if is_excluded(rel):
            continue
        if (rel in SKELETON_EXACT or rel.startswith(SKELETON_PREFIXES)) and rel.endswith(CHECK_EXTS):
            p = ROOT / rel
            if p.is_file():
                targets.append(p)
    return targets


def check_targets(targets):
    for p in targets[:15]:
        if CHECK_KIND == "node":
            cmd = ["node", "--check", str(p)]
        elif CHECK_KIND == "py_compile":
            cmd = [sys.executable, "-B", "-m", "py_compile", str(p)]
        else:
            continue
        try:
            proc = subprocess.run(
                cmd,
                cwd=str(ROOT),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=14,
            )
        except Exception:
            continue
        if proc.returncode != 0:
            return (proc.stdout + "\n" + proc.stderr).strip()[:1200]
    return ""


def main():
    host = parse_host(sys.argv[1:])
    try:
        raw = sys.stdin.read().strip()
        payload = json.loads(raw) if raw else {}
    except Exception:
        print("{}")
        return 0

    if should_bypass(host, payload):
        print("{}")
        return 0

    cheats = scan_added_cheats(payload)
    if cheats:
        reason = "Stop guard detected newly added test-skip or type-ignore cheat:\n" + "\n".join(cheats[:8])
        emit_followup(host, reason)
        return 0

    targets = collect_touched_skeleton(payload)
    if targets:
        err = check_targets(targets)
        if err:
            emit_followup(host, "Stop guard skeleton check failed:\n" + err)
            return 0

    print("{}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
