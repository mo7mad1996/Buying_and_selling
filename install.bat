@echo off
setlocal
rem Deploys this copy on the till: builds it locally, removes the source code and
rem everything not needed to run, then starts the dashboard (start.bat).
rem Needs Node.js and MongoDB on this computer. Put the "secret" file next to this one
rem before the first start: the dashboard opens the activation form with it.
cd /d "%~dp0"
echo Starting deployment process...

where node >nul 2>nul
if errorlevel 1 (
    echo Error: Node.js is not installed. Install it from https://nodejs.org and run this again.
    pause
    exit /b 1
)

REM Settings: .env.pro becomes .env, otherwise .env is made from .env.example once.
if exist .env.pro (
    echo Found .env.pro, renaming to .env...
    if exist .env del /q .env
    rename .env.pro .env
    if errorlevel 1 (
        echo Error: Failed to rename .env.pro to .env
        pause
        exit /b 1
    )
) else if not exist .env (
    if exist .env.example (
        echo .env not found, creating it from .env.example...
        copy /y .env.example .env >nul
    )
)
REM A placeholder session secret is replaced with a random one (signs the login cookie).
if exist .env node -e "const f=require('fs'),c=require('crypto');let s=f.readFileSync('.env','utf8');const n=s.replace(/^SESSION_SECRET=change-me.*$/m,'SESSION_SECRET='+c.randomBytes(32).toString('hex'));if(n!==s)f.writeFileSync('.env',n)"

echo Installing dependencies...
call npm ci
if errorlevel 1 goto :fail

echo Building the app...
call npm run build
if errorlevel 1 goto :fail

echo Bundling the network certificate helper...
call node node_modules\esbuild\bin\esbuild scripts\lan-cert.mjs --bundle --platform=node --format=cjs --target=node18 --outfile=scripts\lan-cert.cjs --log-level=warning
if errorlevel 1 goto :fail

echo Removing the source code and development files...
call node remove.js
if errorlevel 1 goto :fail

echo Deployment finished. Starting the dashboard...
call start.bat
exit /b 0

:fail
echo.
echo Deployment failed. Nothing was removed; fix the error above and run install.bat again.
pause
exit /b 1
