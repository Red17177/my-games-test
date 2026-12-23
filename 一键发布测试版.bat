@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ========================================
echo    正在发布到【测试版】GitHub Pages
echo    测试网址: https://red17177.github.io/my-games-test/
echo ========================================
echo.

git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 goto :NOT_GIT

git add -A
if errorlevel 1 goto :FAIL_ADD

git diff --cached --quiet
if errorlevel 1 goto :DO_COMMIT

echo 没有检测到新的改动，将直接同步当前提交...
goto :DO_PUSH

:DO_COMMIT
git commit -m "测试版更新: %date% %time%"
if errorlevel 1 goto :FAIL_COMMIT

:DO_PUSH
git push origin main
if errorlevel 1 goto :FAIL_PUSH

echo.
echo ========================================
echo    测试版推送完成！约 1 分钟后刷新生效
echo    测试网址: https://red17177.github.io/my-games-test/
echo    （正式站不受影响，测试成绩不入正式榜）
echo ========================================
pause
exit /b 0

:NOT_GIT
echo [错误] 当前目录不是有效的 Git 仓库。
pause
exit /b 1

:FAIL_ADD
echo.
echo [失败] git add 执行失败，请检查文件权限或仓库状态。
pause
exit /b 1

:FAIL_COMMIT
echo.
echo [失败] git commit 执行失败，请检查上方错误信息。
pause
exit /b 1

:FAIL_PUSH
echo.
echo [失败] 推送到测试仓库失败！请检查网络或远端权限后重试。
pause
exit /b 1
