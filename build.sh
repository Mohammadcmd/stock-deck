#!/bin/bash
# Builds the tablet app (StockDeck.apk) and the laptop app (StockDeck.exe) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
SDK=/usr/lib/android-sdk
JAR=$SDK/platforms/android-23/android.jar
DX=$(command -v dalvik-exchange || command -v dx)

BUILD=$(cat VERSION)          # bump this number for every release; laptops update to a higher one
VNAME=$(cat VERSION_NAME)
NOTES=${NOTES:-}
rm -rf build dist server/web server/apk && mkdir -p build/gen build/classes dist server/apk
# Translate the app's JavaScript so it also runs on older Android tablets (Chrome 58+ web engine).
cp -r web build/www
ESBUILD=${ESBUILD:-$(command -v esbuild || echo "npx --yes esbuild@0.24.0")}
for f in core.js ui.js extras.js pos.js guided.js stage.js more.js salesviz.js register.js reports.js variants.js items.js start.js; do $ESBUILD "web/$f" --target=chrome58 --log-level=warning --outfile="build/www/$f" --allow-overwrite; done
cp -r build/www server/web
rm -rf android/assets && mkdir -p android/assets && cp -r build/www android/assets/www

echo "== Tablet app (APK)"
aapt package -f -m --version-code "$BUILD" --version-name "$VNAME" -J build/gen -M android/AndroidManifest.xml -S android/res -A android/assets -I "$JAR" -F build/unsigned.apk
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
# Windows program details (name, version, icon, manifest), so Windows and antivirus see what it is.
WINDRES=$(command -v x86_64-w64-mingw32-windres || true)
rm -f rsrc_windows_amd64.syso
if [ -n "$WINDRES" ]; then
  MAJ=${VNAME%%.*}; MIN=${VNAME#*.}; MIN=${MIN%%.*}
  sed -e "s/@VERSION@/$VNAME/g" -e "s/@NUMS@/$MAJ,$MIN,0,$BUILD/g" winres/stockdeck.rc.in > ../build/stockdeck.rc
  sed -e "s/@DOTS@/$MAJ.$MIN.0.$BUILD/g" winres/stockdeck.manifest.in > ../build/stockdeck.manifest
  cp assets/StockDeck.ico ../build/StockDeck.ico
  (cd ../build && "$WINDRES" -i stockdeck.rc -O coff -o ../server/rsrc_windows_amd64.syso)
  echo "   EXE details added"
else
  echo "   (x86_64-w64-mingw32-windres not found: the EXE gets no version details or icon)"
fi
# Not stripped (-s -w): stripped Windows programs are flagged by antivirus more often.
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-H=windowsgui -X main.appBuild=$BUILD -X main.appVersion=$VNAME" -o ../dist/StockDeck.exe .
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-X main.appBuild=$BUILD -X main.appVersion=$VNAME" -o ../build/stockdeck-linux .
cd ..
# What laptops check to see if there's something newer (published next to the EXE on GitHub).
python3 - "$BUILD" "$VNAME" "$NOTES" <<'PY'
import hashlib, json, sys
b, v, notes = sys.argv[1:4]
h = lambda f: hashlib.sha256(open(f, 'rb').read()).hexdigest()
json.dump({"build": int(b), "version": v, "exe_sha256": h('dist/StockDeck.exe'), "apk_sha256": h('dist/StockDeck.apk'), "notes": notes},
          open('dist/version.json', 'w'), indent=2)
PY
ls -la dist
