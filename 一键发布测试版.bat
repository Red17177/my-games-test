@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================
echo    正在发布到【测试版】GitHub Pages...
echo    测试网址: https://red17177.github.io/my-games-test/
echo ========================================
echo.

git add .
git diff --cached --quiet
if errorlevel 1 (
    git commit -m "测试版更新: %date% %time%"
    if errorlevel 1 (
        echo.
        echo [失败] git commit 失败，请检查错误信息。
        pause
        exit /b 1
    )
) else (
    echo 没有检测到新的改动，将直接尝试同步当前提交...
)

git push origin main
if errorlevel 1 (
    echo.
    echo [失败] 推送到测试仓库失败！请检查网络或远端权限后重试。
    pause
    exit /b 1
)

echo.
echo ========================================
echo    测试版推送完成！约 1 分钟后刷新生效
echo    测试网址: https://red17177.github.io/my-games-test/
echo    （正式站不受影响，测试成绩不入正式榜）
echo ========================================
pause
