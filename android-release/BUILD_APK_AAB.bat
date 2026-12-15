@echo off
setlocal
echo ============================================================
echo  RENOARMAN (renoarman.ir) - Auto Build APK & AAB v10.0.1
echo ============================================================
cd /d "%~dp0\..\android"
call gradlew.bat --no-daemon bundleGooglePlayRelease bundleCafeBazaarRelease assembleCafeBazaarRelease assembleCafeBazaarDebug
if errorlevel 1 (
  echo [ERROR] Build failed. Ensure Java 21 and Android SDK are installed.
  pause
  exit /b 1
)
mkdir "%~dp0\..\release\android-builds" 2>nul
copy /Y "app\build\outputs\bundle\googlePlayRelease\*.aab" "%~dp0\..\release\android-builds\renoarman-google-play-v10.0.1.aab" >nul
copy /Y "app\build\outputs\bundle\cafeBazaarRelease\*.aab" "%~dp0\..\release\android-builds\renoarman-cafe-bazaar-v10.0.1.aab" >nul
copy /Y "app\build\outputs\apk\cafeBazaar\release\*.apk" "%~dp0\..\release\android-builds\renoarman-cafe-bazaar-v10.0.1-release.apk" >nul
copy /Y "app\build\outputs\apk\cafeBazaar\debug\*.apk" "%~dp0\..\release\android-builds\renoarman-v10.0.1-installable.apk" >nul
echo.
echo [SUCCESS] APK and AAB files are ready in: release\android-builds\
pause
