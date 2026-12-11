"""Deploy the Kestrova bundle to the authorized Windows ECS instance.

The script uses the ECS Cloud Assistant APIs only:

1. make sure the Cloud Assistant agent is installed;
2. create the target directories;
3. send ``.env`` (secrets) as one small file — never inside the code zip;
4. send the code zip in base64 chunks (the SendFile content limit is 32 KB);
5. reassemble + verify SHA-256 + extract + run ``deploy/install.ps1``;
6. open TCP 8000 in the security group if it is not already open;
7. verify the public URL.

Credentials are read from ``ALIYUN_ACCESS_KEY_ID`` and
``ALIYUN_ACCESS_KEY_SECRET``.  They are never written to disk or printed.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import secrets
import sys
import time
from pathlib import Path

import httpx
from aliyunsdkcore.client import AcsClient
from aliyunsdkecs.request.v20140526.AuthorizeSecurityGroupRequest import (
    AuthorizeSecurityGroupRequest,
)
from aliyunsdkecs.request.v20140526.DescribeCloudAssistantStatusRequest import (
    DescribeCloudAssistantStatusRequest,
)
from aliyunsdkecs.request.v20140526.DescribeInvocationResultsRequest import (
    DescribeInvocationResultsRequest,
)
from aliyunsdkecs.request.v20140526.DescribeSecurityGroupAttributeRequest import (
    DescribeSecurityGroupAttributeRequest,
)
from aliyunsdkecs.request.v20140526.InstallCloudAssistantRequest import (
    InstallCloudAssistantRequest,
)
from aliyunsdkecs.request.v20140526.RunCommandRequest import RunCommandRequest
from aliyunsdkecs.request.v20140526.SendFileRequest import SendFileRequest

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
ZIP_PATH = DIST / "kestrova-deploy.zip"

REGION = os.getenv("KESTROVA_REGION", "cn-hangzhou")
INSTANCE_ID = os.getenv("KESTROVA_INSTANCE_ID", "")
SECURITY_GROUP_ID = os.getenv("KESTROVA_SECURITY_GROUP_ID", "")
PUBLIC_IP = os.getenv("KESTROVA_PUBLIC_IP", "")
UI_PORT = int(os.getenv("KESTROVA_UI_PORT", "8000"))
REMOTE_ROOT = r"C:\kestrova"
REMOTE_CHUNKS = r"C:\kestrova\chunks"

CHUNK_BYTES = 20_000
BASIC_USER = os.getenv("KESTROVA_BASIC_USER", "kestrova")


def log(message: str) -> None:
    print(message, flush=True)


def call(client: AcsClient, request) -> dict:
    request.set_accept_format("json")
    body = client.do_action_with_exception(request)
    return json.loads(body.decode("utf-8"))


def cloud_assistant_ready(client: AcsClient) -> bool:
    request = DescribeCloudAssistantStatusRequest()
    request.set_InstanceIds([INSTANCE_ID])
    data = call(client, request)
    # The API returns "Instances.Instance" in some API versions and
    # "InstanceCloudAssistantStatusSet.InstanceCloudAssistantStatus" in others.
    items = data.get("Instances", {}).get("Instance", [])
    if not items:
        items = (
            data.get("InstanceCloudAssistantStatusSet", {})
            .get("InstanceCloudAssistantStatus", [])
        )
    for item in items:
        if str(item.get("CloudAssistantStatus", "")).lower() == "true":
            return True
    return False


def ensure_cloud_assistant(client: AcsClient) -> None:
    if cloud_assistant_ready(client):
        log("Cloud Assistant: already installed")
        return
    log("Cloud Assistant: installing")
    request = InstallCloudAssistantRequest()
    request.set_InstanceIds([INSTANCE_ID])
    call(client, request)
    deadline = time.time() + 600
    while time.time() < deadline:
        time.sleep(5)
        if cloud_assistant_ready(client):
            log("Cloud Assistant: installed")
            time.sleep(10)
            return
    raise RuntimeError("Cloud Assistant did not become installed within 10 minutes.")


def wait_invocation(client: AcsClient, invoke_id: str, timeout: int) -> tuple[str, str, int | None]:
    deadline = time.time() + timeout
    pending = {"Pending", "Scheduled", "Running", "Stopping", "PendingReaction"}
    last_status = "unknown"
    while time.time() < deadline:
        request = DescribeInvocationResultsRequest()
        request.set_InvokeId(invoke_id)
        request.set_InstanceId(INSTANCE_ID)
        request.set_ContentEncoding("PlainText")
        data = call(client, request)
        results = data.get("Invocation", {}).get("InvocationResults", {}).get("InvocationResult", [])
        if isinstance(results, dict):
            results = [results]
        if results:
            result = results[0]
            status = str(result.get("InvocationStatus") or result.get("InvokeRecordStatus") or "")
            last_status = status
            if status not in pending:
                return status, result.get("Output", ""), result.get("ExitCode")
        time.sleep(3)
    raise TimeoutError(f"Command {invoke_id} did not finish (last status: {last_status}).")


def run_powershell(client: AcsClient, script: str, timeout: int = 600) -> tuple[str, str, int | None]:
    request = RunCommandRequest()
    request.set_InstanceIds([INSTANCE_ID])
    request.set_Type("RunPowerShellScript")
    request.set_CommandContent(base64.b64encode(script.encode("utf-8")).decode("ascii"))
    request.set_ContentEncoding("Base64")
    request.set_Timeout(timeout)
    request.set_Name(f"kestrova-{secrets.token_hex(3)}")
    data = call(client, request)
    invoke_id = data["InvokeId"]
    log(f"RunCommand {invoke_id}: running (timeout {timeout}s)")
    return wait_invocation(client, invoke_id, timeout + 60)


def send_file(client: AcsClient, name: str, content: bytes, target_dir: str) -> None:
    encoded = base64.b64encode(content).decode("ascii")
    if len(encoded) > 32 * 1024:
        raise ValueError(f"{name}: base64 payload exceeds the 32 KB SendFile limit")
    last_error: Exception | None = None
    for attempt in range(4):
        try:
            request = SendFileRequest()
            request.set_InstanceIds([INSTANCE_ID])
            request.set_Name(name)
            request.set_TargetDir(target_dir)
            request.set_ContentType("Base64")
            request.set_Content(encoded)
            request.set_Overwrite(True)
            request.set_Timeout(600)
            call(client, request)
            time.sleep(0.2)
            return
        except Exception as exc:  # throttling and transient agent errors
            last_error = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"SendFile failed for {name}: {last_error}")


def read_local_env() -> dict[str, str]:
    values: dict[str, str] = {}
    path = ROOT / ".env"
    for raw in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def remote_env(basic_password: str) -> bytes:
    local = read_local_env()
    api_key = local.get("APIKey") or local.get("DASHSCOPE_API_KEY")
    workspace = local.get("workspaceID") or local.get("DASHSCOPE_WORKSPACE_ID")
    if not api_key or not workspace:
        raise RuntimeError("Local .env is missing APIKey/workspaceID.")
    lines = [
        f"APIKey={api_key}",
        f"workspaceID={workspace}",
        "region=cn-beijing",
        "ENVIRONMENT=cloud",
        "UI_HOST=0.0.0.0",
        f"UI_PORT={UI_PORT}",
        "BACKEND_BASE_URL=http://127.0.0.1:8001",
        f"BASIC_AUTH_USER={BASIC_USER}",
        f"BASIC_AUTH_PASSWORD={basic_password}",
    ]
    return ("\n".join(lines) + "\n").encode("utf-8")


def describe_ingress(client: AcsClient) -> list[dict]:
    request = DescribeSecurityGroupAttributeRequest()
    request.set_SecurityGroupId(SECURITY_GROUP_ID)
    request.set_Direction("ingress")
    data = call(client, request)
    permissions = data.get("Permissions", {}).get("Permission", [])
    if isinstance(permissions, dict):
        permissions = [permissions]
    return permissions


def ensure_port_open(client: AcsClient) -> str:
    for permission in describe_ingress(client):
        if (
            str(permission.get("IpProtocol", "")).lower() == "tcp"
            and str(permission.get("PortRange", "")) == f"{UI_PORT}/{UI_PORT}"
            and str(permission.get("SourceCidrIp", "")) in {"0.0.0.0/0", "0.0.0.0/0"}
        ):
            log(f"Security group: TCP {UI_PORT} already open")
            return "existing"
    request = AuthorizeSecurityGroupRequest()
    request.set_SecurityGroupId(SECURITY_GROUP_ID)
    request.set_IpProtocol("tcp")
    request.set_PortRange(f"{UI_PORT}/{UI_PORT}")
    request.set_SourceCidrIp("0.0.0.0/0")
    request.set_Description("Kestrova Invoice Advance Desk (HTTP Basic auth)")
    call(client, request)
    log(f"Security group: TCP {UI_PORT} opened to 0.0.0.0/0")
    return "created"


def verify_public(basic_password: str) -> None:
    base = f"http://{PUBLIC_IP}:{UI_PORT}"
    deadline = time.time() + 90
    last_error = ""
    while time.time() < deadline:
        try:
            with httpx.Client(timeout=15.0, trust_env=False) as client:
                health = client.get(f"{base}/health")
                protected = client.get(f"{base}/")
                authenticated = client.get(base + "/", auth=(BASIC_USER, basic_password))
            log(f"public GET /health              -> {health.status_code}")
            log(f"public GET / (no credentials)   -> {protected.status_code}")
            log(f"public GET / (Basic auth)       -> {authenticated.status_code}")
            if (
                health.status_code == 200
                and protected.status_code == 401
                and authenticated.status_code == 200
            ):
                return
            last_error = "unexpected status codes"
        except httpx.HTTPError as exc:
            last_error = f"{type(exc).__name__}: {exc}"
        time.sleep(5)
    raise RuntimeError(f"Public verification failed: {last_error}")


def main() -> int:
    access_key = os.getenv("ALIYUN_ACCESS_KEY_ID", "").strip()
    access_secret = os.getenv("ALIYUN_ACCESS_KEY_SECRET", "").strip()
    if not access_key or not access_secret:
        log("Set ALIYUN_ACCESS_KEY_ID and ALIYUN_ACCESS_KEY_SECRET before running this script.")
        return 2
    required = {
        "KESTROVA_INSTANCE_ID": INSTANCE_ID,
        "KESTROVA_SECURITY_GROUP_ID": SECURITY_GROUP_ID,
        "KESTROVA_PUBLIC_IP": PUBLIC_IP,
    }
    missing = [name for name, value in required.items() if not value]
    if missing:
        log("Set the deployment target: " + ", ".join(missing))
        return 2

    # Build a fresh bundle so the hash, size and chunks always match.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import build_bundle

    build_bundle.main()
    if not ZIP_PATH.exists():
        raise RuntimeError(f"Bundle missing: {ZIP_PATH}")
    zip_bytes = ZIP_PATH.read_bytes()
    zip_sha = hashlib.sha256(zip_bytes).hexdigest()
    expected_sha = (DIST / "kestrova-deploy.sha256").read_text(encoding="ascii").split()[0]
    if zip_sha != expected_sha:
        raise RuntimeError("Bundle SHA-256 does not match the manifest.")

    basic_password = os.getenv("KESTROVA_BASIC_PASSWORD") or secrets.token_urlsafe(15)
    client = AcsClient(access_key, access_secret, REGION)

    ensure_cloud_assistant(client)

    log("Creating remote directories")
    mkdir = (
        "$ErrorActionPreference='Stop'; "
        f"New-Item -ItemType Directory -Force -Path '{REMOTE_ROOT}','{REMOTE_CHUNKS}' | Out-Null; "
        f"Remove-Item -Path '{REMOTE_CHUNKS}\\part_*.bin' -Force -ErrorAction SilentlyContinue; "
        "Write-Output 'directories ready'"
    )
    status, output, code = run_powershell(client, mkdir, timeout=120)
    log(f"mkdir -> {status} (exit {code}) {output.strip()[:300]}")
    if status != "Success":
        raise RuntimeError("Could not create remote directories.")

    log("Sending .env")
    send_file(client, ".env", remote_env(basic_password), REMOTE_ROOT)

    chunks = [zip_bytes[i : i + CHUNK_BYTES] for i in range(0, len(zip_bytes), CHUNK_BYTES)]
    log(f"Sending bundle: {len(zip_bytes):,} bytes in {len(chunks)} chunks")
    for index, chunk in enumerate(chunks):
        send_file(client, f"part_{index:04d}.bin", chunk, REMOTE_CHUNKS)
        if index % 10 == 0 or index == len(chunks) - 1:
            log(f"  sent chunk {index + 1}/{len(chunks)}")

    assembly = f"""
$ErrorActionPreference = 'Stop'
$dir = '{REMOTE_CHUNKS}'
$zip = '{REMOTE_ROOT}\\kestrova-deploy.zip'
$deadline = (Get-Date).AddMinutes(4)
while ($true) {{
  $parts = @(Get-ChildItem -Path $dir -Filter 'part_*.bin' -ErrorAction SilentlyContinue | Sort-Object Name)
  $total = ($parts | Measure-Object -Property Length -Sum).Sum
  if ($parts.Count -eq {len(chunks)} -and $total -eq {len(zip_bytes)}) {{ break }}
  if ((Get-Date) -gt $deadline) {{
    throw "timed out waiting for chunks: found $($parts.Count) files / $total bytes, expected {len(chunks)} / {len(zip_bytes)}"
  }}
  Start-Sleep -Seconds 2
}}
$parts = @(Get-ChildItem -Path $dir -Filter 'part_*.bin' | Sort-Object Name)
if ($parts.Count -ne {len(chunks)}) {{ throw "expected {len(chunks)} chunks, found $($parts.Count)" }}
$total = ($parts | Measure-Object -Property Length -Sum).Sum
if ($total -ne {len(zip_bytes)}) {{ throw "expected {len(zip_bytes)} bytes, found $total" }}
$out = [System.IO.File]::Create($zip)
try {{
  foreach ($part in $parts) {{
    $bytes = [System.IO.File]::ReadAllBytes($part.FullName)
    $out.Write($bytes, 0, $bytes.Length)
  }}
}} finally {{
  $out.Close()
}}
$hash = (Get-FileHash -Path $zip -Algorithm SHA256).Hash.ToLower()
Write-Output "SHA256=$hash"
if ($hash -ne '{zip_sha}') {{ throw 'SHA256 mismatch' }}
Expand-Archive -Path $zip -DestinationPath '{REMOTE_ROOT}' -Force
Write-Output 'bundle extracted'
& '{REMOTE_ROOT}\\deploy\\install.ps1'
"""
    log("Assembling and installing (this can take several minutes)")
    status, output, code = run_powershell(client, assembly, timeout=1800)
    log(f"install -> {status} (exit {code})")
    if output:
        log("---- install output (tail) ----")
        log(output[-12000:])
        log("---- end install output ----")
    if status != "Success":
        raise RuntimeError(f"Remote installation failed: {status}")

    ensure_port_open(client)
    verify_public(basic_password)

    (DIST / "deployment.json").write_text(
        json.dumps(
            {
                "instance_id": INSTANCE_ID,
                "public_url": f"http://{PUBLIC_IP}:{UI_PORT}",
                "basic_auth_user": BASIC_USER,
                "deployed_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "bundle_sha256": zip_sha,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    log("")
    log("Deployment complete.")
    log(f"URL:      http://{PUBLIC_IP}:{UI_PORT}")
    log(f"Username: {BASIC_USER}")
    log(f"Password: {basic_password}")
    log("The password is shown once. It is stored only in the instance .env.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
