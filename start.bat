@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 이상이 필요합니다. https://nodejs.org 에서 LTS를 설치해주세요.
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 24 (
  echo 현재 Node.js 버전이 낮습니다. bedrock-protocol 3.62.0은 Node.js 24 이상이 필요합니다.
  node --version
  pause
  exit /b 1
)

if not exist node_modules (
  echo 처음 실행이라 패키지를 설치합니다...
  call npm install --ignore-scripts
  if errorlevel 1 (
    echo 패키지 설치에 실패했습니다.
    pause
    exit /b 1
  )
)

echo bedrock-announce-bot을 시작합니다. 종료하려면 Ctrl+C를 누르세요.
node src\index.js
pause
