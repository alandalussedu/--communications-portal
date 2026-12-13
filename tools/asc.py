"""App Store Connect API for the iOS app (sa.edu.andalus.portal), from GitHub Actions only.

  python3 tools/asc.py status            read only: store versions and their state, review submissions, latest builds
  python3 tools/asc.py release <version> release a version Apple approved that waits for the developer
                                         (PENDING_DEVELOPER_RELEASE); refuses any other state

The key comes from the environment (ASC_KEY_P8, ASC_KEY_ID, ASC_ISSUER_ID: the secrets ios.yml uses) and is never printed.
Releasing publishes the version to everyone in the App Store and cannot be undone: only on the platform owner's word.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

import jwt

BUNDLE = "sa.edu.andalus.portal"
API = "https://api.appstoreconnect.apple.com"


def _token() -> str:
    body = re.sub(r"[^A-Za-z0-9+/=]", "", re.sub(r"-----[A-Z ]+-----", "", os.environ["ASC_KEY_P8"]))
    pem = "-----BEGIN PRIVATE KEY-----\n" + "\n".join(body[i:i + 64] for i in range(0, len(body), 64)) + "\n-----END PRIVATE KEY-----\n"
    now = int(time.time())
    return jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 900, "aud": "appstoreconnect-v1"},
                      pem, algorithm="ES256", headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"})


TOKEN = _token()


def call(method: str, path: str, body: dict | None = None) -> dict:
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body else None,
                                 headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as res:
            text = res.read()
            return json.loads(text) if text else {}
    except urllib.error.HTTPError as e:
        sys.exit(f"{method} {path.split('?')[0]}: HTTP {e.code} {e.read().decode(errors='replace')[:800]}")


def state(attrs: dict) -> str:
    return attrs.get("appVersionState") or attrs.get("appStoreState") or "?"


def status(aid: str) -> str:
    out = ["## App Store versions", "| version | state | created |", "|---|---|---|"]
    for v in call("GET", f"/v1/apps/{aid}/appStoreVersions?limit=5&fields[appStoreVersions]=versionString,appStoreState,appVersionState,createdDate")["data"]:
        a = v["attributes"]
        out.append(f"| {a.get('versionString')} | {state(a)} | {(a.get('createdDate') or '')[:16]} |")
    out += ["", "## Review submissions", "| state | submitted |", "|---|---|"]
    for s in call("GET", f"/v1/reviewSubmissions?filter[app]={aid}&limit=5&fields[reviewSubmissions]=state,submittedDate")["data"]:
        a = s["attributes"]
        out.append(f"| {a.get('state')} | {(a.get('submittedDate') or '')[:16]} |")
    out += ["", "## Builds", "| build | processing | uploaded | expired |", "|---|---|---|---|"]
    for b in call("GET", f"/v1/builds?filter[app]={aid}&sort=-uploadedDate&limit=6&fields[builds]=version,processingState,uploadedDate,expired")["data"]:
        a = b["attributes"]
        out.append(f"| {a.get('version')} | {a.get('processingState')} | {(a.get('uploadedDate') or '')[:16]} | {a.get('expired')} |")
    return "\n".join(out)


def release(aid: str, version: str) -> str:
    found = call("GET", f"/v1/apps/{aid}/appStoreVersions?filter[versionString]={version}&fields[appStoreVersions]=versionString,appStoreState,appVersionState")["data"]
    if not found:
        sys.exit(f"version {version} not found")
    v = found[0]
    st = state(v["attributes"])
    if st != "PENDING_DEVELOPER_RELEASE":
        sys.exit(f"version {version} is {st}, not PENDING_DEVELOPER_RELEASE: nothing released")
    call("POST", "/v1/appStoreVersionReleaseRequests",
         {"data": {"type": "appStoreVersionReleaseRequests", "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": v["id"]}}}}})
    return f"## Released {version}\nRelease request accepted (was {st}). Apple now processes it for distribution; the store shows it within hours."


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    aid = call("GET", f"/v1/apps?filter[bundleId]={BUNDLE}")["data"][0]["id"]
    if cmd == "status":
        text = status(aid)
    elif cmd == "release" and len(sys.argv) == 3 and re.fullmatch(r"\d+(\.\d+){1,2}", sys.argv[2]):
        text = release(aid, sys.argv[2]) + "\n\n" + status(aid)
    else:
        sys.exit("usage: asc.py status | asc.py release <version>")
    print(text)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as f:
            f.write(text + "\n")


if __name__ == "__main__":
    main()
