@echo off
setlocal EnableDelayedExpansion
title StreamHdrFix installer
cd /d "%~dp0"

echo.
echo  ==================================================
echo   StreamHdrFix - Vencord plugin installer
echo   Enables Discord's HDR tone-mapping experiments
echo  ==================================================
echo.

REM ---------- check prerequisites ----------
where git >nul 2>nul
if errorlevel 1 (
    echo [ERROR] git was not found on PATH.
    echo         Install it from: https://git-scm.com/downloads
    echo.
    pause
    exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js was not found on PATH.
    echo         Install it from: https://nodejs.org
    echo.
    pause
    exit /b 1
)

where pnpm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] pnpm was not found on PATH.
    echo         Install it with:  npm install -g pnpm
    echo.
    pause
    exit /b 1
)

REM ---------- get Vencord ----------
set "VENCORD=%CD%\Vencord"
if not exist "%VENCORD%" (
    echo [1/5] Cloning Vencord...
    git clone https://github.com/Vendicated/Vencord "%VENCORD%"
    if errorlevel 1 (
        echo [ERROR] Failed to clone Vencord.
        pause
        exit /b 1
    )
) else (
    echo [1/5] Vencord already present at "%VENCORD%".
)

REM ---------- install dependencies ----------
if not exist "%VENCORD%\node_modules" (
    echo [2/5] Installing Vencord dependencies ^(may take several minutes^)...
    pushd "%VENCORD%"
    call pnpm install --frozen-lockfile
    if errorlevel 1 (
        popd
        echo [ERROR] pnpm install failed.
        pause
        exit /b 1
    )
    popd
) else (
    echo [2/5] Dependencies already installed.
)

REM ---------- copy plugin ----------
echo [3/5] Copying StreamHdrFix into Vencord...
set "DEST=%VENCORD%\src\userplugins\streamHdrFix"
if not exist "%VENCORD%\src\userplugins" mkdir "%VENCORD%\src\userplugins"
xcopy /s /e /y /i /q "%~dp0streamHdrFix" "%DEST%" >nul
if errorlevel 1 (
    echo [ERROR] Failed to copy the plugin.
    pause
    exit /b 1
)

REM ---------- build ----------
echo [4/5] Building Vencord...
pushd "%VENCORD%"
call pnpm build
if errorlevel 1 (
    popd
    echo [ERROR] Build failed.
    pause
    exit /b 1
)
popd

REM ---------- inject ----------
echo [5/5] Launching the Vencord installer to patch Discord...
echo.
echo   In the window that opens, pick your Discord install and click Install.
echo.
pushd "%VENCORD%"
call pnpm inject
popd

echo.
echo  Done! Restart Discord, then enable:
echo    Settings -^> Vencord -^> Plugins -^> StreamHdrFix
echo.
pause
