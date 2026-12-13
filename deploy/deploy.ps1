# 铺绘（puhui-design）· 腾讯云服务器部署脚本（Windows PowerShell 7）
# 部署方式：独立 Nginx 站点，每个环境一份站点目录与端口
# 用法：
#   pwsh ./deploy/deploy.ps1 -Server my-server                                  # main：8081
#   pwsh ./deploy/deploy.ps1 -Server my-server -SiteName puhui-design-dev -WebPort 8082   # dev：8082
#   pwsh ./deploy/deploy.ps1 -Server SERVER_IP -User USERNAME -WebPort 8081
# 前置条件：
#   1. 本机已安装 Node.js、npm，并执行过 npm install
#   2. 本机 OpenSSH 可用（Windows 10/11 自带 ssh、scp）
#   3. 服务器已安装 Nginx，登录用户可 sudo（免密）
#   4. 腾讯云安全组与服务器防火墙已放行 WebPort
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Server,
  # 传 SSH 主机别名（如 my-server）时可省略 User，直接复用 ~/.ssh/config
  [string]$User = '',
  [int]$SshPort = 22,
  # 站点名：main 用 puhui-design，dev 用 puhui-design-dev；同时决定站点目录与 Nginx 配置文件名
  [string]$SiteName = 'puhui-design',
  [int]$WebPort = 8081,
  [string]$RemotePath = ''
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$target = if ($User) { "$User@$Server" } else { $Server }
if (-not $RemotePath) { $RemotePath = "/var/www/$SiteName" }
$confName = "$SiteName.conf"
$archiveName = "$SiteName-dist.tar.gz"
# ClearAllForwardings 避免 ~/.ssh/config 里的本地端口转发与已占用端口冲突
$sshArgs = @('-p', $SshPort, '-o', 'ClearAllForwardings=yes', '-o', 'StrictHostKeyChecking=accept-new', $target)
$scpArgs = @('-P', $SshPort, '-o', 'ClearAllForwardings=yes', '-o', 'StrictHostKeyChecking=accept-new')

Write-Host '[1/5] 构建生产包（含类型检查）'
Push-Location $projectRoot
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw 'npm run build 失败，已中止部署' }
} finally {
  Pop-Location
}

Write-Host '[2/5] 打包 dist 目录'
$archive = Join-Path $env:TEMP $archiveName
if (Test-Path $archive) { Remove-Item $archive -Force }
tar -czf $archive -C (Join-Path $projectRoot 'dist') .
if ($LASTEXITCODE -ne 0) { throw '打包 dist 失败' }

Write-Host "[3/5] 生成 $SiteName 站点的 Nginx 配置（端口 $WebPort）"
$conf = Join-Path $env:TEMP $confName
# Windows 检出的文件是 CRLF，统一换成 LF 再发到服务器
$template = (Get-Content (Join-Path $PSScriptRoot 'nginx-puhui-design.conf') -Raw).Replace("`r`n", "`n")
$template.Replace('__WEB_PORT__', "$WebPort").Replace('__SITE_ROOT__', $RemotePath) |
  Set-Content $conf -Encoding utf8 -NoNewline

Write-Host '[4/5] 上传构建产物与配置到服务器 /tmp'
scp @scpArgs $archive $conf "${target}:/tmp/"
if ($LASTEXITCODE -ne 0) { throw '文件上传失败，请检查服务器地址、端口和登录方式' }

Write-Host '[5/5] 替换站点目录并重载 Nginx'
# 先解压到 next 目录再整体替换，避免旧哈希文件残留
$remoteScript = @"
set -e
sudo rm -rf '$RemotePath.next'
sudo mkdir -p '$RemotePath.next'
sudo tar -xzf /tmp/$archiveName -C '$RemotePath.next'
sudo rm -rf '$RemotePath'
sudo mv '$RemotePath.next' '$RemotePath'
sudo chmod -R 755 '$RemotePath'
sudo mv /tmp/$confName /etc/nginx/conf.d/$confName
sudo nginx -t
sudo systemctl reload nginx
"@
# 远程执行的是 bash：CRLF 会让每行结尾变成参数的一部分，必须转成 LF
$remoteScript = $remoteScript.Replace("`r`n", "`n")
ssh @sshArgs $remoteScript
if ($LASTEXITCODE -ne 0) { throw '服务器端执行失败，请查看上方 nginx 报错' }

Write-Host ''
Write-Host "部署完成（$SiteName）：http://${Server}:$WebPort/"
