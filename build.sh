#!/bin/bash
# Builds the tablet app (StockDeck.apk) and the laptop app (StockDeck.exe) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
SDK=/usr/lib/android-sdk
JAR=$SDK/platforms/android-23/android.jar
DX=$(command -v dalvik-exchange || command -v dx)

rm -rf build dist server/web server/apk && mkdir -p build/gen build/classes dist server/apk
# Translate the app's JavaScript so it also runs on older Android tablets (Chrome 58+ web engine).
cp -r web build/www
ESBUILD=${ESBUILD:-$(command -v esbuild || echo "npx --yes esbuild@0.24.0")}
for f in core.js ui.js extras.js pos.js; do $ESBUILD "web/$f" --target=chrome58 --log-level=warning --outfile="build/www/$f" --allow-overwrite; done
cp -r build/www server/web
rm -rf android/assets && mkdir -p android/assets && cp -r build/www android/assets/www

echo "== Tablet app (APK)"
aapt package -f -m -J build/gen -M android/AndroidManifest.xml -S android/res -A android/assets -I "$JAR" -F build/unsigned.apk
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d build/classes $(find build/gen android/src -name '*.java')
"$DX" --dex --min-sdk-version=21 --output=build/classes.dex build/classes
(cd build && aapt add -k unsigned.apk classes.dex >/dev/null)
zipalign -f -p 4 build/unsigned.apk build/aligned.apk
if [ ! -f android/stockdeck-release.jks ]; then
  keytool -genkeypair -keystore android/stockdeck-release.jks -alias stockdeck -keyalg RSA -keysize 2048 -validity 20000 \
    -storepass stockdeck -keypass stockdeck -dname "CN=Stock Deck" >/dev/null 2>&1
fi
apksigner sign --ks android/stockdeck-release.jks --ks-pass pass:stockdeck --key-pass pass:stockdeck --out dist/StockDeck.apk build/aligned.apk
apksigner verify dist/StockDeck.apk && echo "   APK signed OK"
cp dist/StockDeck.apk server/apk/StockDeck.apk

echo "== Laptop app (EXE)"
cd server
[ -f go.mod ] || go mod init stockdeck >/dev/null 2>&1
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H=windowsgui" -o ../dist/StockDeck.exe .
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -o ../build/stockdeck-linux .
cd ..
ls -la dist
