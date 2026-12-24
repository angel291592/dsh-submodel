#Requires -Version 7
<#
.SYNOPSIS
  在隔离的 Docker 容器里运行 DSH Web + dsh-submodel，供插件迭代验证使用。

.DESCRIPTION
  默认把当前仓库作为插件挂载到容器的 /plugin（只读），每个 DSH 版本使用独立的
  容器、镜像和持久化卷。开发用的 DSH Desktop profile 不会被触碰，也不需要重启
  开发中的 DSH Desktop。

.PARAMETER Action
  up      构建镜像并启动/重建测试容器（默认）
  refresh 同 up：重新挂载当前仓库并重启测试容器，保留卷里的设置/会话/凭据
  down    停止并删除测试容器（保留卷）
  reset   删除测试容器和该版本的测试数据卷
  logs    查看容器日志（只显示最近内容并持续跟踪）
  shell   进入运行中的测试容器
  verify  用全新临时 DSH_HOME 做离线自检，不启动长期 Web 服务
  status  查看容器、镜像和卷状态

.PARAMETER DshVersion
  容器内安装的 @deepseek-ai/dsh 版本，默认 0.3.0-rc.5。

.PARAMETER Port
  映射到宿主机 127.0.0.1 的 Web 端口，默认 51880。

.PARAMETER PluginSource
  插件来源：本地插件目录（默认当前仓库根目录）或 npm 安装规格（例如 dsh-submodel@1.3.0）。

.PARAMETER NodeImage
  Docker 基础镜像。默认依次使用本机已有的 node:24.22.3-bookworm-slim 或
  docker.m.daocloud.io/library/node:24.22.3-bookworm-slim；也可通过环境变量
  DSH_TEST_NODE_IMAGE 指定。

.PARAMETER SeedPatch
  首次创建测试 profile 时复制到 profiles/web/cordis.patch.yml 的种子补丁文件。

.PARAMETER SeedCredentials
  首次创建测试 DSH_HOME 时复制到 .credentials.yaml 的凭据文件。

.PARAMETER Open
  启动后自动用默认浏览器打开测试 Web 登录链接。
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [ValidateSet('up', 'refresh', 'down', 'reset', 'logs', 'shell', 'verify', 'status')]
  [string]$Action = 'up',
  [string]$DshVersion = '0.3.0-rc.5',
  [int]$Port = 51880,
  [string]$PluginSource,
  [string]$NodeImage,
  [string]$SeedPatch,
  [string]$SeedCredentials,
  [switch]$Open,
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false

$repoRoot = Split-Path -Parent $PSScriptRoot
$dockerDir = Join-Path $repoRoot 'tests\docker'
$containerPort = 51880
if ($Port -lt 1 -or $Port -gt 65535) { throw "端口不合法：$Port" }
$slug = ($DshVersion -replace '[^0-9A-Za-z]+', '-').Trim('-')
$imageTag = "dsh-submodel-test:$DshVersion"
$containerName = "dsh-submodel-test-$slug"
$volumeName = "dsh-submodel-test-home-$slug"

function Assert-Docker {
  & docker info *> $null
  if ($LASTEXITCODE -ne 0) {
    throw 'Docker 不可用：请先启动 Docker Desktop 并确认 `docker info` 成功。'
  }
}

function Resolve-NodeImage {
  if ($NodeImage) { return $NodeImage }
  if ($env:DSH_TEST_NODE_IMAGE) { return $env:DSH_TEST_NODE_IMAGE }
  $candidates = @(
    'node:24.22.3-bookworm-slim',
    'docker.m.daocloud.io/library/node:24.22.3-bookworm-slim'
  )
  foreach ($candidate in $candidates) {
    & docker image inspect $candidate *> $null
    if ($LASTEXITCODE -eq 0) { return $candidate }
  }
  foreach ($candidate in $candidates) {
    Write-Host "拉取基础镜像：$candidate"
    & docker pull $candidate
    if ($LASTEXITCODE -eq 0) { return $candidate }
    Write-Warning "拉取失败：$candidate"
  }
  throw '找不到可用的 Node 24.22.3+ 基础镜像；请用 -NodeImage 或 DSH_TEST_NODE_IMAGE 指定可访问的镜像。'
}

function Build-TestImage {
  if ($SkipBuild) {
    & docker image inspect $imageTag *> $null
    if ($LASTEXITCODE -ne 0) { throw "镜像 $imageTag 不存在，且指定了 -SkipBuild。" }
    return
  }
  $baseImage = Resolve-NodeImage
  Write-Host "构建测试镜像 $imageTag（基础镜像 $baseImage，DSH $DshVersion）..."
  & docker build --build-arg "NODE_IMAGE=$baseImage" --build-arg "DSH_VERSION=$DshVersion" -t $imageTag $dockerDir
  if ($LASTEXITCODE -ne 0) { throw '构建测试镜像失败。' }
}

function Resolve-PluginSource {
  $source = if ($PluginSource) { $PluginSource } else { $repoRoot }
  if (Test-Path -LiteralPath $source -PathType Container) {
    $resolved = (Resolve-Path -LiteralPath $source).Path
    $manifestPath = Join-Path $resolved 'package.json'
    if (-not (Test-Path -LiteralPath $manifestPath)) {
      throw "插件目录缺少 package.json：$resolved"
    }
    $manifest = Get-Content -Raw -LiteralPath $manifestPath | ConvertFrom-Json
    if ($manifest.name -ne 'dsh-submodel') {
      throw "插件目录的 package.json name=$($manifest.name)，不是 dsh-submodel。"
    }
    return [pscustomobject]@{ Kind = 'directory'; Value = $resolved; Spec = '/plugin' }
  }
  return [pscustomobject]@{ Kind = 'spec'; Value = $source; Spec = $source }
}

function Get-LoginUrl {
  param([string]$Name)
  $logs = & docker logs $Name 2>&1 | ForEach-Object { "$_" }
  foreach ($line in $logs) {
    if ($line -match 'dsh web: (http://\S+)') { return $Matches[1] }
  }
  return $null
}

function Remove-TestContainer {
  $existing = & docker ps -a -q --filter "name=^/${containerName}$"
  if ($LASTEXITCODE -ne 0) { throw '查询已有测试容器失败。' }
  if ($existing) {
    & docker rm -f $containerName *> $null
    if ($LASTEXITCODE -ne 0) { throw "删除旧测试容器失败：$containerName" }
  }
}

function Show-LoginInfo {
  param([string]$Url)
  Write-Host ''
  Write-Host "测试环境已就绪：$containerName（DSH $DshVersion，端口 $Port）"
  Write-Host '请在浏览器打开下面这个只供本机登录的链接：'
  Write-Host $Url
  Write-Host ''
  Write-Host '常用操作：'
  Write-Host "  更新插件代码后重启：pwsh scripts/dsh-docker.ps1 refresh"
  Write-Host "  查看日志：pwsh scripts/dsh-docker.ps1 logs"
  Write-Host "  停止：pwsh scripts/dsh-docker.ps1 down"
  Write-Host "  清空测试数据：pwsh scripts/dsh-docker.ps1 reset"
}

function Start-TestContainer {
  $source = Resolve-PluginSource
  $resolvedPatch = $null
  $resolvedCredentials = $null
  if ($SeedPatch) {
    if (-not (Test-Path -LiteralPath $SeedPatch -PathType Leaf)) { throw "找不到种子补丁文件：$SeedPatch" }
    $resolvedPatch = (Resolve-Path -LiteralPath $SeedPatch).Path
  }
  if ($SeedCredentials) {
    if (-not (Test-Path -LiteralPath $SeedCredentials -PathType Leaf)) { throw "找不到凭据文件：$SeedCredentials" }
    $resolvedCredentials = (Resolve-Path -LiteralPath $SeedCredentials).Path
  }

  Build-TestImage
  Remove-TestContainer

  $listener = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue
  if ($listener) { throw "宿主机端口 $Port 已被占用；请换一个 -Port。" }

  $runArgs = @(
    'run', '-d', '--name', $containerName,
    '-p', "127.0.0.1:${Port}:${containerPort}",
    '-e', "DSH_PUBLIC_PORT=$Port",
    '-e', "DSH_TEST_VERSION=$DshVersion",
    '-v', "${volumeName}:/data/dsh"
  )
  if ($source.Kind -eq 'directory') {
    $runArgs += @('-v', "$($source.Value):/plugin:ro")
  } else {
    $runArgs += @('-e', "DSH_PLUGIN_SPEC=$($source.Spec)")
  }
  if ($resolvedPatch) {
    $runArgs += @('-v', "${resolvedPatch}:/seed/cordis.patch.yml:ro", '-e', 'DSH_SEED_PATCH=/seed/cordis.patch.yml')
  }
  if ($resolvedCredentials) {
    $runArgs += @('-v', "${resolvedCredentials}:/seed/credentials.yaml:ro", '-e', 'DSH_SEED_CREDENTIALS=/seed/credentials.yaml')
  }
  $runArgs += @($imageTag, 'web')

  $containerId = & docker @runArgs
  if ($LASTEXITCODE -ne 0 -or -not $containerId) { throw '启动测试容器失败。' }

  $loginUrl = $null
  for ($i = 0; $i -lt 120; $i++) {
    Start-Sleep -Milliseconds 750
    $running = (& docker inspect -f '{{.State.Running}}' $containerName 2>$null)
    if ($running -ne 'true') { break }
    $loginUrl = Get-LoginUrl $containerName
    if ($loginUrl) { break }
  }
  if (-not $loginUrl) {
    Write-Host '测试容器没有就绪，以下为容器日志：'
    & docker logs $containerName 2>&1 | Select-Object -Last 80 | ForEach-Object { "$_" }
    throw '测试容器启动失败或超时。'
  }
  Show-LoginInfo $loginUrl
  if ($Open) { Start-Process $loginUrl }
}

function Invoke-Verify {
  $source = Resolve-PluginSource
  Build-TestImage
  $runArgs = @('run', '--rm')
  if ($source.Kind -eq 'directory') {
    $runArgs += @('-v', "$($source.Value):/plugin:ro")
  } else {
    $runArgs += @('-e', "DSH_PLUGIN_SPEC=$($source.Spec)")
  }
  $runArgs += @($imageTag, 'verify')
  & docker @runArgs
  if ($LASTEXITCODE -ne 0) { throw 'Docker 离线自检失败。' }
}

Assert-Docker

switch ($Action) {
  'up' {
    Start-TestContainer
  }
  'refresh' {
    Start-TestContainer
  }
  'down' {
    Remove-TestContainer
    Write-Host "已停止并删除测试容器：$containerName（数据卷保留）"
  }
  'reset' {
    Remove-TestContainer
    $vol = & docker volume ls -q --filter "name=^${volumeName}$"
    if ($vol) {
      & docker volume rm $volumeName *> $null
      if ($LASTEXITCODE -ne 0) { throw "删除测试数据卷失败：$volumeName" }
    }
    Write-Host "已删除测试容器和数据卷：$containerName / $volumeName"
  }
  'logs' {
    $exists = & docker ps -a -q --filter "name=^/${containerName}$"
    if (-not $exists) { throw "测试容器不存在：$containerName（先运行 up）" }
    & docker logs --tail 100 -f $containerName
  }
  'shell' {
    $running = (& docker inspect -f '{{.State.Running}}' $containerName 2>$null)
    if ($running -ne 'true') { throw "测试容器未运行：$containerName（先运行 up）" }
    & docker exec -it $containerName bash
  }
  'verify' {
    Invoke-Verify
  }
  'status' {
    Write-Host "镜像：$imageTag"
    & docker image inspect -f '  存在（{{.Id}}）' $imageTag 2>$null
    Write-Host "容器：$containerName"
    $info = & docker ps -a --filter "name=^/${containerName}$" --format '  {{.Status}}  {{.Ports}}' 2>$null
    if ($info) { $info | ForEach-Object { Write-Host $_ } } else { Write-Host '  不存在' }
    Write-Host "数据卷：$volumeName"
    $vol = & docker volume ls -q --filter "name=^${volumeName}$"
    if ($vol) { Write-Host '  存在' } else { Write-Host '  不存在' }
    $running = (& docker inspect -f '{{.State.Running}}' $containerName 2>$null)
    if ($running -eq 'true') {
      $loginUrl = Get-LoginUrl $containerName
      if ($loginUrl) { Write-Host "当前登录链接：$loginUrl" }
    }
  }
}
