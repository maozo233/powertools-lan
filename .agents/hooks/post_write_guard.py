import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKIN_PREFIXES = ('public/', 'docs/')
SKIN_EXACT = {'README.md', 'README.en.md', 'HANDOFF.md', 'SECURITY.md'}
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
)


def parse_host(argv):
    if "--host" in argv:
        idx = argv.index("--host")
        if idx + 1 < len(argv):
            return argv[idx + 1].strip().lower()
    return "antigravity"


def extract_path(payload):
    if not isinstance(payload, dict):
        return ""
    tc = payload.get("toolCall")
    if isinstance(tc, dict):
        args = tc.get("args")
        if isinstance(args, dict):
            for key in ("Path", "path", "file_path"):
                val = args.get(key)
                if isinstance(val, str) and val:
                    return val
    ti = payload.get("tool_input")
    if isinstance(ti, dict):
        for key in ("file_path", "Path", "path"):
            val = ti.get(key)
            if isinstance(val, str) and val:
                return val
    for key in ("file_path", "Path", "path"):
        val = payload.get(key)
        if isinstance(val, str) and val:
            return val
    return ""


def normalize_rel(raw_path):
    if not raw_path:
        return ""
    p = Path(raw_path)
    try:
        resolved = p.resolve() if p.is_absolute() else (ROOT / p).resolve()
        return resolved.relative_to(ROOT).as_posix()
    except Exception:
        return ""


def run_check(target_path):
    if CHECK_KIND == "node":
        cmd = ["node", "--check", str(target_path)]
    elif CHECK_KIND == "py_compile":
        cmd = [sys.executable, "-B", "-m", "py_compile", str(target_path)]
    else:
        return 0, ""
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
        return 0, ""
    detail = (proc.stdout + "\n" + proc.stderr).strip()
    return proc.returncode, detail


def emit_failure(host, detail):
    if len(detail) > 2000:
        detail = detail[:2000] + "\n...[truncated]"
    msg = "PostToolUse check failed:\n" + detail
    if host == "claude":
        print(json.dumps({"decision": "block", "reason": msg}, ensure_ascii=False))
    elif host == "cursor":
        print(json.dumps({"followup_message": msg}, ensure_ascii=False))
    else:
        print(json.dumps({"overwriteResult": msg}, ensure_ascii=False))


def main():
    host = parse_host(sys.argv[1:])
    try:
        raw = sys.stdin.read().strip()
        payload = json.loads(raw) if raw else {}
    except Exception:
        print("{}")
        return 0

    rel = normalize_rel(extract_path(payload))
    if not rel or rel in SKIN_EXACT or rel.startswith(SKIN_PREFIXES) or rel.startswith(HOOK_PREFIXES):
        print("{}")
        return 0

    in_skeleton = rel in SKELETON_EXACT or rel.startswith(SKELETON_PREFIXES)
    if not in_skeleton or not rel.endswith(CHECK_EXTS):
        print("{}")
        return 0

    target = ROOT / rel
    if not target.is_file():
        print("{}")
        return 0

    code, detail = run_check(target)
    if code == 0:
        print("{}")
        return 0

    emit_failure(host, detail)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
